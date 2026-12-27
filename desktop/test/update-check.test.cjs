'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const updates = require('../app/update-check.cjs');
const { productName } = require('../app/package.json');

function release(overrides) {
  return {
    tag_name: 'desktop-v1.1.0',
    name: `${productName} 桌面版 v1.1.0`,
    body: '修复若干问题\n\n- 优化加载',
    draft: false,
    prerelease: false,
    html_url: 'https://github.com/facingMaple/meteor-web/releases/tag/desktop-v1.1.0',
    published_at: '2026-12-20T10:00:00Z',
    assets: [
      { name: `${productName}-1.1.0-win-x64-portable.zip`, browser_download_url: `https://github.com/facingMaple/meteor-web/releases/download/desktop-v1.1.0/${productName}-1.1.0-win-x64-portable.zip`, size: 800 },
      { name: `${productName}-1.1.0-Mac Apple芯片.dmg`, browser_download_url: `https://github.com/facingMaple/meteor-web/releases/download/desktop-v1.1.0/${productName}-1.1.0-Mac Apple芯片.dmg`, size: 810 },
      { name: `${productName}-1.1.0-Mac Apple芯片.zip`, browser_download_url: `https://github.com/facingMaple/meteor-web/releases/download/desktop-v1.1.0/${productName}-1.1.0-Mac Apple芯片.zip`, size: 820 },
      { name: `${productName}-1.1.0-Mac Intel芯片.dmg`, browser_download_url: `https://github.com/facingMaple/meteor-web/releases/download/desktop-v1.1.0/${productName}-1.1.0-Mac Intel芯片.dmg`, size: 830 },
    ],
    ...overrides,
  };
}

test('normalizeVersion / compareVersions follow semantic ordering', () => {
  assert.equal(updates.normalizeVersion('v1.2.3'), '1.2.3');
  assert.equal(updates.normalizeVersion('01.02.03'), '1.2.3');
  assert.equal(updates.normalizeVersion('1.2'), null);
  assert.equal(updates.normalizeVersion('1.2.3-beta'), null);
  assert.equal(updates.normalizeVersion({ major: 2, minor: 0, patch: 1 }), '2.0.1');
  assert.equal(updates.compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(updates.compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(updates.compareVersions('1.0.0', '2.0.0'), -1);
  assert.equal(updates.compareVersions('0.9.9', '0.10.0'), -1);
  assert.throws(() => updates.compareVersions('abc', '1.0.0'), TypeError);
});

test('only desktop-v* release tags are desktop updates', () => {
  assert.equal(updates.versionFromTag('desktop-v1.2.3'), '1.2.3');
  assert.equal(updates.versionFromTag('Desktop-V2.0.0'), '2.0.0');
  assert.equal(updates.versionFromTag('v1.2.3'), null);
  assert.equal(updates.versionFromTag('desktop-v1.2'), null);
  assert.equal(updates.versionFromTag('desktop-v1.2.3-rc1'), null);
  assert.equal(updates.versionFromTag(null), null);
});

test('selectRelease picks the highest newer stable desktop release', () => {
  const releases = [
    release({ tag_name: 'desktop-v1.0.5' }),
    release({ tag_name: 'desktop-v1.2.0', name: 'v1.2.0' }),
    release({ tag_name: 'desktop-v0.9.0' }),
    release({ tag_name: 'v9.9.9', name: 'web release' }),
    release({ tag_name: 'desktop-v3.0.0', draft: true }),
    release({ tag_name: 'desktop-v2.5.0', prerelease: true }),
    release({ tag_name: 'desktop-v1.1.0' }),
  ];
  const picked = updates.selectRelease(releases, '1.0.0');
  assert.equal(picked.version, '1.2.0');
  assert.equal(picked.tag, 'desktop-v1.2.0');
  assert.equal(picked.title, 'v1.2.0');
  assert.equal(picked.assets.length, 4);
  assert.equal(updates.selectRelease(releases, '1.2.0'), null);
  assert.equal(updates.selectRelease(releases, '1.2.1'), null);
  assert.equal(updates.selectRelease([], '1.0.0'), null);
  assert.equal(updates.selectRelease(null, '1.0.0'), null);
  assert.equal(updates.selectRelease([release({ tag_name: 'v0.7.9' })], '1.0.0'), null);
});

test('release notes are trimmed and capped', () => {
  const long = '甲'.repeat(updates.NOTES_LIMIT + 50);
  const notes = updates.notesFromRelease(`\n\n${long}\r\n\r\n\r\n`);
  assert.ok(notes.length <= updates.NOTES_LIMIT + 1);
  assert.ok(notes.endsWith('…'));
  assert.equal(updates.notesFromRelease('  '), '');
  assert.equal(updates.notesFromRelease(null), '');
  assert.equal(updates.notesFromRelease('a\r\n\r\n\r\n\r\nb'), 'a\n\nb');
});

test('pickAsset matches the platform and architecture', () => {
  const assets = release().assets;
  assert.match(updates.pickAsset(assets, 'win32', 'x64').name, /win-x64-portable\.zip$/);
  assert.match(updates.pickAsset(assets, 'darwin', 'arm64').name, /Mac Apple芯片\.dmg$/);
  assert.match(updates.pickAsset(assets, 'darwin', 'x64').name, /Mac Intel芯片\.dmg$/);
  assert.equal(updates.pickAsset(assets, 'darwin', 'ia32'), null);
  assert.equal(updates.pickAsset([{ name: `${productName}-1.1.0-Mac Apple芯片.zip`, browser_download_url: 'https://x/y.zip' }], 'darwin', 'arm64').name, `${productName}-1.1.0-Mac Apple芯片.zip`);
  assert.equal(updates.pickAsset([{ name: 'old-mac-arm64.zip', browser_download_url: 'https://x/y.zip' }], 'darwin', 'arm64').name, 'old-mac-arm64.zip');
  assert.equal(updates.pickAsset([{ name: 'old-mac-x64.zip', browser_download_url: 'https://x/y.zip' }], 'darwin', 'x64').name, 'old-mac-x64.zip');
  assert.equal(updates.pickAsset([{ name: 'unrelated.zip', browser_download_url: 'https://x/y.zip' }], 'win32', 'x64'), null);
  assert.equal(updates.pickAsset(null, 'win32', 'x64'), null);
  assert.match(updates.pickAsset([{ name: `${productName}-1.1.0-win-x64-setup.exe`, browser_download_url: 'https://x/y.exe' }], 'win32', 'x64').name, /setup\.exe$/);
});

test('checkForUpdates reads a file feed and reports availability', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-update-test-'));
  const feed = path.join(dir, 'releases.json');
  fs.writeFileSync(feed, JSON.stringify([release()]));
  const url = pathToFileURL(feed).href;
  try {
    const result = await updates.checkForUpdates({ currentVersion: '1.0.0', platform: 'darwin', arch: 'arm64', feed: url, now: () => 12345 });
    assert.equal(result.status, 'available');
    assert.equal(result.version, '1.1.0');
    assert.equal(result.currentVersion, '1.0.0');
    assert.equal(result.checkedAt, 12345);
    assert.equal(result.assetName, `${productName}-1.1.0-Mac Apple芯片.dmg`);
    assert.equal(result.downloadUrl, `https://github.com/facingMaple/meteor-web/releases/download/desktop-v1.1.0/${result.assetName}`);
    assert.equal(result.htmlUrl, 'https://github.com/facingMaple/meteor-web/releases/tag/desktop-v1.1.0');

    const current = await updates.checkForUpdates({ currentVersion: '1.1.0', platform: 'darwin', arch: 'arm64', feed: url });
    assert.equal(current.status, 'current');

    const win = await updates.checkForUpdates({ currentVersion: '1.0.0', platform: 'win32', arch: 'x64', feed: url });
    assert.equal(win.assetName, `${productName}-1.1.0-win-x64-portable.zip`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('checkForUpdates falls back to the release page when no asset matches', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-update-test-'));
  const feed = path.join(dir, 'releases.json');
  fs.writeFileSync(feed, JSON.stringify([release({ assets: [] })]));
  try {
    const result = await updates.checkForUpdates({ currentVersion: '1.0.0', platform: 'linux', arch: 'x64', feed: pathToFileURL(feed).href });
    assert.equal(result.status, 'available');
    assert.equal(result.asset, null);
    assert.equal(result.assetName, '');
    assert.equal(result.downloadUrl, 'https://github.com/facingMaple/meteor-web/releases/tag/desktop-v1.1.0');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('checkForUpdates reports errors without throwing', async () => {
  const timeout = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
  const timedOut = await updates.checkForUpdates({
    currentVersion: '1.0.0', platform: 'darwin', arch: 'arm64',
    fetchImpl: async () => { throw timeout; },
  });
  assert.equal(timedOut.status, 'error');
  assert.equal(timedOut.error, '连接更新服务超时');

  const httpError = await updates.checkForUpdates({
    currentVersion: '1.0.0', platform: 'darwin', arch: 'arm64',
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => [] }),
  });
  assert.equal(httpError.status, 'error');
  assert.match(httpError.error, /HTTP 503/);

  const missing = await updates.checkForUpdates({
    currentVersion: '1.0.0', platform: 'darwin', arch: 'arm64',
    feed: pathToFileURL(path.join(os.tmpdir(), 'meteor-update-does-not-exist.json')).href,
  });
  assert.equal(missing.status, 'error');

  const invalid = await updates.checkForUpdates({ currentVersion: 'dev', platform: 'darwin', arch: 'arm64' });
  assert.equal(invalid.status, 'error');
});

test('checkForUpdates sends GitHub API headers and parses JSON', async () => {
  let seen = null;
  const result = await updates.checkForUpdates({
    currentVersion: '1.0.0', platform: 'win32', arch: 'x64',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { ok: true, status: 200, json: async () => [release()] };
    },
  });
  assert.match(seen.url, /^https:\/\/api\.github\.com\/repos\/facingMaple\/meteor-web\/releases\?/);
  assert.equal(seen.options.headers.Accept, 'application/vnd.github+json');
  assert.equal(seen.options.headers['User-Agent'], 'MeteorSwordDesktop');
  assert.equal(seen.options.headers['X-GitHub-Api-Version'], '2022-11-28');
  assert.ok(seen.options.signal);
  assert.equal(result.status, 'available');
});
