'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const { generateKeyPairSync, randomBytes } = require('node:crypto');
const { gunzipSync } = require('node:zlib');
const { DEFAULT_FEED, MAX_PATCH_BYTES } = require('../app/update-format.cjs');

async function fixture(t) {
  const { writeBaseline, buildUpdate } = await import('../scripts/build-update.mjs');
  const { receiver } = await import('../scripts/publish-update.mjs');
  const { releasePatch } = await import('../scripts/release-patch.mjs');
  const dir = fs.mkdtempSync(join(tmpdir(), 'meteor-release-patch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const artifactsDir = join(dir, 'artifacts'), remote = join(dir, 'remote');
  const keyPath = join(dir, 'private.pem'), publicKeyPath = join(dir, 'public.pem');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  fs.writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  fs.writeFileSync(publicKeyPath, publicKey.export({ type: 'spki', format: 'pem' }));
  const files = { 'index.html': 'home', 'app.js': 'base', 'network-rules.js': 'lan' };
  const stage = async (_, stageDir, desktop) => {
    assert.equal(desktop, true);
    fs.mkdirSync(stageDir, { recursive: true });
    for (const [name, data] of Object.entries(files)) fs.writeFileSync(join(stageDir, name), data);
  };
  const game = join(dir, 'game'), baseline = join(artifactsDir, 'desktop-baselines/1.3.0.json');
  await stage(null, game, true);
  const { baseId } = await writeBaseline(game, '1.3.0', baseline);
  await buildUpdate({ version: '1.3.0', full: true, out: remote, keyPath, publicKeyPath });
  const latest = () => JSON.parse(fs.readFileSync(join(remote, 'latest.json'))).release;
  const local = join(artifactsDir, 'desktop-updates/latest.json'), calls = [];
  const fetchImpl = async (url, { method }) => {
    if (method === 'GET') {
      assert.equal(url, DEFAULT_FEED);
      return new Response(fs.readFileSync(join(remote, 'latest.json')));
    }
    assert.equal(method, 'HEAD');
    const [patch] = latest().patches;
    assert.equal(url, new URL(patch.path, DEFAULT_FEED).href);
    calls.push('HEAD');
    return new Response(null, { headers: { 'Content-Length': fs.statSync(join(remote, patch.path)).size } });
  };
  const transport = (_, __, action, hash, input) => {
    calls.push(action);
    return execFileSync('python3', ['-c', receiver, remote, action, hash], { input, encoding: 'utf8' });
  };
  const run = publish => releasePatch({ publish, notes: '调整招式' }, {
    artifactsDir, stage, check() {}, publicKeyPath, keyPath, fetchImpl, transport, log() {}
  });
  return { run, files, latest, remote, local, baseId, baseline, calls };
}

test('一键预览不写正式清单，两次更新沿用同一个完整包，重复执行不发空补丁', async t => {
  const { run, files, latest, remote, local, baseId, calls } = await fixture(t);
  assert.deepEqual(await run(true), { status: 'unchanged', version: '1.3.0' });
  files['app.js'] = 'first';
  const preview = await run(false);
  assert.equal(preview.status, 'preview');
  assert.equal(preview.version, '1.3.1');
  assert.equal(fs.existsSync(local), false);
  assert.equal(latest().version, '1.3.0');
  assert.deepEqual(calls, []);

  for (const version of ['1.3.1', '1.3.2']) {
    if (version === '1.3.2') files['index.html'] = 'second';
    const result = await run(true);
    assert.equal(result.status, 'published');
    assert.equal(result.version, version);
    const release = latest(), [patch] = release.patches;
    assert.equal(release.version, version);
    assert.equal(release.notes, '调整招式');
    assert.deepEqual(JSON.parse(fs.readFileSync(local)).release, release);
    assert.equal(patch.baseId, baseId);
    assert.equal(patch.baseVersion, '1.3.0');
    const raw = gunzipSync(fs.readFileSync(join(remote, patch.path)));
    const header = JSON.parse(raw.subarray(0, raw.indexOf(10)));
    assert.deepEqual(header.files.map(f => f.path), version === '1.3.1' ? ['app.js'] : ['app.js', 'index.html']);
    assert.deepEqual(calls.splice(0), ['check', patch.sha256, 'commit', 'HEAD']);
    assert.deepEqual(await run(true), { status: 'unchanged', version });
    assert.deepEqual(calls.splice(0), ['HEAD']);
  }
});

test('超出 20 MB、需要新版客户端或缺少完整包基准时不触发上传', async t => {
  const { run, files, latest, local, calls, baseline } = await fixture(t);
  files['map.bin'] = randomBytes(MAX_PATCH_BYTES + 1);
  await assert.rejects(run(true), /20 MB/);
  delete files['map.bin'];
  files['network-rules.js'] = 'new protocol';
  await assert.rejects(run(true), /完整/);
  fs.unlinkSync(baseline);
  await assert.rejects(run(true), /基准/);
  assert.equal(fs.existsSync(local), false);
  assert.equal(latest().version, '1.3.0');
  assert.deepEqual(calls, []);
});
