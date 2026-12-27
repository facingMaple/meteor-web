'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign } = require('node:crypto');
const updates = require('../app/update-check.cjs');
const { FULL_URL, MAX_PATCH_BYTES, isSafeGamePath, isFullUrl } = require('../app/update-format.cjs');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const baseVersion = '1.3.0', baseId = 'a'.repeat(64), sha256 = 'b'.repeat(64);
const options = { baseVersion, baseId, currentVersion: '1.3.1', publicKey };
const patch = { baseVersion, baseId, bytes: MAX_PATCH_BYTES, sha256, path: '1.3.2/' + sha256 + '.patch' };

function signed(overrides) {
  const release = { schema: 1, version: '1.3.2', notes: '测试更新', fullUrl: FULL_URL, patches: [patch], ...overrides };
  return { release, signature: sign(null, Buffer.from(JSON.stringify(release)), privateKey).toString('base64') };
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
  assert.throws(() => updates.compareVersions('abc', '1.0.0'), TypeError);
});

test('release notes are trimmed and capped', () => {
  const notes = updates.notesFromRelease('甲'.repeat(updates.NOTES_LIMIT + 50));
  assert.ok(notes.length <= updates.NOTES_LIMIT + 1 && notes.endsWith('…'));
  assert.equal(updates.notesFromRelease('a\r\n\r\n\r\nb'), 'a\n\nb');
  assert.equal(updates.notesFromRelease(null), '');
});

test('Windows、Mac 两种架构都从本站检查版本，共用相同的累积补丁', async () => {
  for (const [platform, arch] of [['win32', 'x64'], ['darwin', 'arm64'], ['darwin', 'x64']]) {
    const result = await updates.checkForUpdates({ ...options, platform, arch, fetchImpl: async (url, init) => {
      assert.equal(url, 'https://linfengya.cn/lx/updates/desktop/latest.json');
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      return Response.json(signed());
    } });
    assert.equal(result.status, 'available');
    assert.equal(result.kind, 'patch');
    assert.equal(result.version, '1.3.2');
    assert.equal(result.bytes, 20_000_000);
  }
});

test('按压缩后的精确字节数判断，超过 20 MB、无兼容包或指定整包均只打开下载页', () => {
  for (const [item, kind, reason] of [
    [{ ...patch, bytes: 19_999_999 }, 'patch', ''], [patch, 'patch', ''],
    [{ ...patch, bytes: 20_000_001 }, 'full', 'size'], [{ ...patch, baseId: sha256 }, 'full', 'incompatible'],
    [null, 'full', 'full']
  ]) {
    const result = updates.selectUpdate(signed({ patches: item ? [item] : [] }), options);
    assert.equal(result.kind, kind);
    assert.equal(result.reason, reason);
    assert.equal(result.htmlUrl, FULL_URL);
  }
  for (const currentVersion of ['1.3.2', '1.4.0']) {
    assert.equal(updates.selectUpdate(signed(), { ...options, currentVersion }).status, 'current');
  }
});

test('拒绝无签名、篡改、外站链接和异常路径，不回退到第三方检查', async () => {
  const changed = signed();
  changed.release.notes += '被改动';
  for (const data of [[], changed, signed({ fullUrl: 'https://other.example/' }),
    signed({ patches: [{ ...patch, path: '/elsewhere' }] }), signed({ patches: [{ ...patch, bytes: -1 }] })]) {
    let count = 0;
    const result = await updates.checkForUpdates({ ...options, fetchImpl: async () => { count++; return Response.json(data); } });
    assert.equal(result.status, 'error');
    assert.equal(count, 1);
  }
  for (const rel of ['../x', 'dir/../x', '/x', 'C:/test', 'd\\x', 'nul.txt', 'a//b', 'file:other', 'x.']) {
    assert.equal(isSafeGamePath(rel), false, rel);
  }
  assert.equal(isSafeGamePath('assets/机关/材质 1.png'), true);
  assert.equal(isFullUrl('https://linfengya.cn.example/'), false);
  assert.equal(isFullUrl('http://linfengya.cn/'), false);
});

test('离线、超时、HTTP 错误和不完整清单不会中断本机启动', async () => {
  for (const fetchImpl of [
    async () => { throw new DOMException('timeout', 'TimeoutError'); },
    async () => new Response('', { status: 503 }),
    async () => new Response('{'), async () => new Response('x'.repeat(updates.MAX_FEED_BYTES + 1))
  ]) {
    assert.equal((await updates.checkForUpdates({ ...options, fetchImpl })).status, 'error');
  }
  assert.equal((await updates.checkForUpdates({ currentVersion: 'dev' })).status, 'error');
});
