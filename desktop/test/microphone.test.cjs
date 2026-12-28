'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { createMicrophonePermission } = require('../app/microphone.cjs');

test('Preload only arms a trusted click on the enable voice button', () => {
  const listeners = [], sent = [];
  const ipcRenderer = { on() {}, sendSync() {}, send: (...args) => sent.push(args) };
  const contextBridge = { exposeInMainWorld() {} };
  runInNewContext(readFileSync(join(__dirname, '../app/preload.cjs'), 'utf8'), {
    require: () => ({ ipcRenderer, contextBridge }),
    document: { readyState: 'loading', addEventListener() {}, documentElement: { lang: 'en' } },
    window: { addEventListener(name, handler, capture) {
      if (name === 'click' && capture) listeners.push(handler);
    } },
  });
  const click = (isTrusted, selector) => {
    for (const handler of listeners) handler({ isTrusted, target: { closest: value => value === selector } });
  };
  click(false, 'button[data-room-mic="start"]');
  click(true, 'button[data-voice-toggle]');
  assert.deepEqual(sent, []);
  click(true, 'button[data-room-mic="start"]');
  assert.deepEqual(sent, [['desktop:room-mic-click', true]]);
});

function setup(platform = 'darwin') {
  const url = 'http://127.0.0.1:51011/';
  const frame = { url };
  const contents = { mainFrame: frame, isDestroyed: () => false };
  const win = { webContents: contents, isDestroyed: () => false, isFocused: () => true };
  const details = { isMainFrame: true, requestingUrl: url, securityOrigin: new URL(url).origin, mediaTypes: ['audio'] };
  const dialog = { showMessageBox: test.mock.fn(async () => ({ response: 1 })) };
  const systemPreferences = {
    askForMediaAccess: test.mock.fn(async () => true),
    getMediaAccessStatus: test.mock.fn(() => 'granted'),
  };
  const now = test.mock.fn(() => 1000);
  const mic = createMicrophonePermission({
    getGameURL: () => url, getWindow: () => win, dialog, platform, systemPreferences, now,
  });
  const arm = (senderFrame = frame, sender = contents) => mic.arm({ senderFrame, sender }, false);
  const request = (changes, sender = contents) => mic.request(sender, { ...details, ...changes });
  return { mic, arm, request, dialog, win, contents, frame, now, systemPreferences };
}

test('Room voice requires a recent one-time click in the focused game window', async () => {
  const { arm, request, dialog, systemPreferences, now, win } = setup();
  assert.equal(await request(), false);
  win.isFocused = () => false;
  arm();
  win.isFocused = () => true;
  assert.equal(await request(), false);
  arm();
  now.mock.mockImplementation(() => 6100);
  assert.equal(await request(), false);
  assert.equal(dialog.showMessageBox.mock.callCount(), 0);
  arm();
  assert.equal(await request(), true);
  assert.equal(await request(), false);
  const [window, options] = dialog.showMessageBox.mock.calls[0].arguments;
  assert.equal(window, win);
  assert.equal(options.defaultId, 0);
  assert.equal(options.cancelId, 0);
  assert.deepEqual(systemPreferences.askForMediaAccess.mock.calls[0].arguments, ['microphone']);
  assert.equal(dialog.showMessageBox.mock.callCount(), 1);
});

test('Subframes, other windows, other origins and mixed, video or missing media types are denied', async () => {
  const { arm, request, frame, contents, dialog } = setup();
  arm({ ...frame });
  assert.equal(await request(), false);
  arm(frame, { ...contents });
  assert.equal(await request(), false);
  const trusted = frame.url;
  frame.url = new URL('/other.html', trusted).href;
  arm();
  frame.url = trusted;
  assert.equal(await request(), false);
  arm();
  assert.equal(await request({}, { ...contents }), false);
  for (const overrides of [
    { isMainFrame: false }, { isMainFrame: undefined },
    { requestingUrl: 'http://127.0.0.1:47173/' }, { requestingUrl: 'https://example.org/' },
    { requestingUrl: trusted + 'other.html' }, { securityOrigin: 'https://example.org' },
    { mediaTypes: undefined }, { mediaTypes: [] }, { mediaTypes: ['audio', 'video'] }, { mediaTypes: ['video'] },
  ]) assert.equal(await request(overrides), false);
  assert.equal(dialog.showMessageBox.mock.callCount(), 0);
});

test('Canceling a native prompt never asks macOS for a device or reuses the click', async () => {
  const { arm, request, systemPreferences, dialog } = setup();
  dialog.showMessageBox.mock.mockImplementation(async () => ({ response: 0 }));
  arm();
  assert.equal(await request(), false);
  assert.equal(await request(), false);
  assert.equal(systemPreferences.askForMediaAccess.mock.callCount(), 0);
  assert.equal(dialog.showMessageBox.mock.callCount(), 1);
});

test('An OS refusal cannot be overridden by the voice button', async () => {
  for (const platform of ['darwin', 'win32']) {
    const { arm, request, systemPreferences } = setup(platform);
    systemPreferences.askForMediaAccess.mock.mockImplementation(async () => false);
    systemPreferences.getMediaAccessStatus.mock.mockImplementation(() => 'denied');
    arm();
    assert.equal(await request(), false);
    assert.equal(systemPreferences.askForMediaAccess.mock.callCount(), platform === 'darwin' ? 1 : 0);
    assert.equal(systemPreferences.getMediaAccessStatus.mock.callCount(), platform === 'win32' ? 1 : 0);
  }
});

test('Concurrent requests and a reply after a reload cannot start capture', async () => {
  const { mic, arm, request, systemPreferences, dialog } = setup();
  const confirmation = Promise.withResolvers();
  dialog.showMessageBox.mock.mockImplementation(() => confirmation.promise);
  arm();
  const pending = request();
  arm();
  assert.equal(await request(), false);
  mic.reset();
  confirmation.resolve({ response: 1 });
  assert.equal(await pending, false);
  assert.equal(systemPreferences.askForMediaAccess.mock.callCount(), 0);
  assert.equal(dialog.showMessageBox.mock.callCount(), 1);
  const os = Promise.withResolvers();
  systemPreferences.askForMediaAccess.mock.mockImplementation(() => os.promise);
  arm();
  const pendingOS = request();
  await new Promise(resolve => setImmediate(resolve));
  mic.reset();
  os.resolve(true);
  assert.equal(await pendingOS, false);
});
