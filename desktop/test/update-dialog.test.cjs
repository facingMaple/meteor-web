'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const preload = readFileSync(join(__dirname, '../app/preload.cjs'), 'utf8');
const offer = { version: '1.3.1', currentVersion: '1.3.0', htmlUrl: 'https://example.org/download', kind: 'patch', bytes: 180_000 };
const settle = () => new Promise(resolve => setImmediate(resolve));

// Exercise the isolated preload and its actual IPC listeners without Electron,
// a running game, external downloads or writes to the application profile.
function dialog(invoke = () => true) {
  const calls = [], elements = new Map(), ipc = new EventEmitter();
  ipc.sendSync = () => ({ appName: '陨星' });
  ipc.invoke = async (...args) => { calls.push(args); return invoke(...args); };
  let languageChanged;
  class Target extends EventEmitter {
    addEventListener(...args) { this.on(...args); }
  }
  const document = new Target(), window = new Target();
  class Element extends Target {
    attributes = new Map();
    controls = new Map();
    classList = { add() {}, remove() {}, toggle() {} };
    appendChild(el) { elements.set(el.id, el); }
    showModal() { this.open = true; }
    close() { this.open = false; }
    remove() { elements.delete(this.id); }
    setAttribute(key, value) { this.attributes.set(key, value); }
    getAttribute(key) { return this.attributes.get(key); }
    toggleAttribute(key, value) { if (key === 'hidden') this.hidden = value; }
    focus() { document.activeElement = this; }
    contains(el) { return [...this.controls.values()].includes(el); }
    closest(selector) { return selector === '[data-mdl]' && this.getAttribute('data-mdl') ? this : null; }
    click() { elements.get('mdl-root').emit('click', { target: this, preventDefault() {} }); }
    querySelector(selector) {
      if (selector === '[data-mdl="download"]') selector = '.mdl-primary';
      if (!this.controls.has(selector)) {
        const el = new Element();
        const action = { '.mdl-primary': 'download', '.mdl-secondary': 'later', '.mdl-link': 'skip' }[selector];
        if (action) el.setAttribute('data-mdl', action);
        this.controls.set(selector, el);
      }
      return this.controls.get(selector);
    }
    querySelectorAll() {
      return ['.mdl-notes', '.mdl-primary', '.mdl-secondary', '.mdl-link'].map(s => this.querySelector(s)).filter(el => !el.hidden);
    }
  }
  Object.assign(document, {
    readyState: 'complete', documentElement: new Element(), head: new Element(), body: new Element(),
    createElement: () => new Element(), querySelector: () => null, contains: () => true
  });
  runInNewContext(preload, {
    require(name) {
      assert.equal(name, 'electron');
      return { ipcRenderer: ipc, contextBridge: { exposeInMainWorld() {} } };
    },
    document, window, requestAnimationFrame: fn => fn(), setTimeout() {}, clearTimeout() {},
    MutationObserver: class { constructor(fn) { languageChanged = fn; } observe() {} }
  });
  const root = () => elements.get('mdl-root');
  return {
    calls, document, root, control: selector => root().querySelector(selector),
    stage: () => root()?.getAttribute('data-stage'), toast: () => elements.get('mdl-toast')?.textContent,
    language(lang) { document.documentElement.lang = lang; languageChanged(); },
    show(data = {}) { ipc.emit('desktop:update-available', {}, { ...offer, ...data }); },
    progress(received, version = offer.version) { ipc.emit('desktop:patch-progress', {}, { version, received, total: offer.bytes }); },
    key(key, shiftKey = false) { window.emit('keydown', { key, shiftKey, preventDefault() {}, stopImmediatePropagation() {} }); },
  };
}

test('patch download survives Escape and a manual check, filters progress, and restarts only by explicit choice', async () => {
  const install = Promise.withResolvers();
  const ui = dialog(channel => channel === 'desktop:install-patch' ? install.promise : true);
  ui.document.pointerLockElement = {};
  ui.show();
  assert.equal(ui.root(), undefined);
  ui.document.pointerLockElement = null;
  ui.document.emit('pointerlockchange');
  assert.match(ui.control('.mdl-status').textContent, /180 KB/);
  ui.key('Enter');
  ui.key('Enter');
  assert.equal(ui.stage(), 'installing');
  assert.equal(ui.control('.mdl-link').hidden, true);
  ui.progress(90_000);
  ui.progress(0, 'another-version');
  assert.equal(ui.control('.mdl-progress').value, 90_000);
  ui.key('Escape');
  assert.equal(ui.root(), undefined);
  ui.progress(135_000);
  ui.show({ stage: 'installing' });
  ui.language('en');
  assert.match(ui.control('.mdl-status').textContent, /Downloading 75%/);
  ui.progress(offer.bytes);
  assert.match(ui.control('.mdl-status').textContent, /Preparing/);
  install.resolve({ status: 'ready' });
  await settle();
  assert.equal(ui.stage(), 'ready');
  assert.equal(ui.control('.mdl-primary span').textContent, 'Restart now');
  assert.equal(ui.control('.mdl-progress').hidden, true);
  ui.key('Tab');
  ui.key('Enter');
  assert.equal(ui.root(), undefined);
  assert.deepEqual(ui.calls, [['desktop:install-patch', offer.version]]);
  ui.show({ stage: 'ready' });
  ui.key(' ');
  assert.equal(ui.stage(), 'restarting');
  assert.deepEqual(ui.calls.at(-1), ['desktop:restart-updated']);
});

test('patch failures are retryable, hide internal errors and support a background download', async () => {
  let attempt = 0;
  const ui = dialog(() => ++attempt === 1 ? { status: 'error', error: 'private filesystem path' } : { status: 'ready' });
  ui.show({ bytes: 20_000_000 });
  ui.key('Enter');
  await settle();
  assert.equal(ui.stage(), 'error');
  assert.doesNotMatch(ui.control('.mdl-status').textContent, /private/);
  assert.equal(ui.control('.mdl-primary span').textContent, '重试下载');
  ui.key('Enter');
  ui.control('.mdl-secondary').click();
  await settle();
  assert.equal(ui.root(), undefined);
  assert.match(ui.toast(), /补丁已就绪/);
  assert.deepEqual(ui.calls, Array(2).fill(['desktop:install-patch', offer.version]));
});

test('large or incompatible updates open the full download page, and skip still works', async () => {
  const ui = dialog();
  for (const [data, expected] of [
    [{ kind: 'full', reason: 'size' }, /20 MB/],
    [{ bytes: 20_000_001 }, /20 MB/],
    [{ kind: 'full', reason: 'incompatible' }, /不兼容/],
    [{ kind: 'full', reason: 'missing' }, /没有可用的补丁/],
    [{ kind: 'full', reason: 'full' }, /完整客户端/]
  ]) {
    ui.show(data);
    assert.match(ui.control('.mdl-status').textContent, expected);
    ui.key('Enter');
    await settle();
    assert.equal(ui.root(), undefined);
    assert.deepEqual(ui.calls.at(-1), ['desktop:open-release', offer.htmlUrl]);
    assert.match(ui.toast(), /客户端下载页/);
  }
  ui.show();
  ui.control('.mdl-link').click();
  assert.deepEqual(ui.calls.at(-1), ['desktop:skip-version', offer.version]);
});
