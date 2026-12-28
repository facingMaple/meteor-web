'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync, randomBytes, verify } = require('node:crypto');
const { mkdtemp, mkdir, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { gunzipSync } = require('node:zlib');
const { MAX_PATCH_BYTES, FULL_URL } = require('../app/update-format.cjs');
const { selectUpdate } = require('../app/update-check.cjs');

const hash = data => createHash('sha256').update(data).digest('hex');
const keys = () => generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

async function fixture(t) {
  const { writeBaseline, buildUpdate } = await import('../scripts/build-update.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'desktop-update-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const stageDir = join(dir, 'game'), out = join(dir, 'public');
  const keyPath = join(dir, 'private.pem'), publicKeyPath = join(dir, 'public.pem');
  const baseline = join(dir, '1.3.0.json');
  const { privateKey, publicKey } = keys();
  await writeFile(keyPath, privateKey);
  await writeFile(publicKeyPath, publicKey);
  const put = (name, data) => writeFile(join(stageDir, name), data);
  await mkdir(join(stageDir, 'assets'), { recursive: true });
  await put('index.html', 'start');
  await put('engine.js', 'old');
  await put('network-rules.js', 'lan');
  await put('assets/obsolete.png', 'obsolete');
  const base = await writeBaseline(stageDir, '1.3.0', baseline);
  const build = options => buildUpdate({
    stageDir, out, version: '1.3.1', baselines: [baseline], keyPath, publicKeyPath, ...options
  });
  return { stageDir, out, keyPath, publicKey, baseline, base, put, build, writeBaseline };
}

async function readPatch(out, patch) {
  const bytes = await readFile(join(out, patch.path));
  assert.equal(bytes.length, patch.bytes);
  assert.equal(hash(bytes), patch.sha256);
  const payload = gunzipSync(bytes);
  const newline = payload.indexOf(10);
  const header = JSON.parse(payload.subarray(0, newline));
  const files = new Map();
  let offset = newline + 1;
  for (const file of header.files) {
    const data = payload.subarray(offset, offset + file.bytes);
    assert.equal(hash(data), file.sha256);
    files.set(file.path, data);
    offset += file.bytes;
  }
  assert.equal(payload.length, offset);
  return { header, files };
}

test('签名清单对应本地基准，只包含新增、变化和删除的离线游戏资源', async t => {
  const { out, stageDir, put, publicKey, base, build } = await fixture(t);
  await put('engine.js', 'new');
  await put('assets/新 地图.bin', Buffer.from([0, 255, 10]));
  await rm(join(stageDir, 'assets/obsolete.png'));
  const signed = await build({ notes: '修复包子刷新' });
  assert.deepEqual(JSON.parse(await readFile(join(out, 'latest.json'))), signed);
  const { signature, release } = signed;
  assert.ok(verify(null, Buffer.from(JSON.stringify(release)), publicKey, Buffer.from(signature, 'base64')));
  assert.equal(release.fullUrl, FULL_URL);
  assert.equal(release.patches.length, 1);
  const [patch] = release.patches;
  assert.equal(patch.path, '1.3.1/' + patch.sha256 + '.patch');
  assert.equal(patch.baseId, base.baseId);
  const { header, files } = await readPatch(out, patch);
  assert.equal(header.baseId, patch.baseId);
  assert.equal(header.baseVersion, '1.3.0');
  assert.equal(header.version, release.version);
  assert.deepEqual([...files.keys()], ['assets/新 地图.bin', 'engine.js']);
  assert.equal(files.get('engine.js').toString(), 'new');
  assert.deepEqual(files.get('assets/新 地图.bin'), Buffer.from([0, 255, 10]));
  assert.deepEqual(header.deleted, ['assets/obsolete.png']);
  assert.deepEqual((await readdir(out)).sort(), ['1.3.1', 'latest.json']);
});

test('跨过中间补丁也能更新，每个完整包都只需要下载一个累计补丁', async t => {
  const { out, stageDir, baseline, put, writeBaseline, build } = await fixture(t);
  await put('engine.js', 'new');
  await build();
  const second = join(stageDir, '..', '1.3.1.json');
  await writeBaseline(stageDir, '1.3.1', second);
  await put('index.html', 'new title');
  const { release } = await build({ version: '1.3.2', baselines: [baseline, second] });
  assert.deepEqual(release.patches.map(p => p.baseVersion), ['1.3.0', '1.3.1']);
  const [older, newer] = await Promise.all(release.patches.map(p => readPatch(out, p)));
  assert.deepEqual([...older.files.keys()], ['engine.js', 'index.html']);
  assert.deepEqual([...newer.files.keys()], ['index.html']);
});

test('内容相同时跳过自动更新，版本号和说明变化不影响内容标识', async t => {
  const { out, build, put } = await fixture(t);
  await put('engine.js', 'fixed');
  const previous = await build();
  const { contentId } = previous.release;
  assert.match(contentId, /^[a-f0-9]{64}$/);
  const next = { version: '1.3.2', notes: '只改说明' };
  assert.equal(await build({ ...next, previousRelease: previous.release }), null);
  assert.deepEqual(JSON.parse(await readFile(join(out, 'latest.json'))), previous);
  assert.deepEqual((await readdir(out)).sort(), ['1.3.1', 'latest.json']);
  // Explicit builds without a previous release remain possible.
  assert.equal((await build(next)).release.contentId, contentId);
});

test('完整包没有内容标识时只比较同版本的第一份基准，跳过时不创建输出目录', async t => {
  const { out, stageDir, build, put, baseline, writeBaseline } = await fixture(t);
  const { release } = await build({ version: '1.3.0', baselines: [], full: true, out: join(out, '..', 'full') });
  assert.equal(Object.hasOwn(release, 'contentId'), false);
  const older = join(stageDir, '..', 'older.json'), secondary = join(stageDir, '..', 'other.json');
  await put('engine.js', 'different');
  await writeBaseline(stageDir, '1.2.9', older);
  await writeBaseline(stageDir, '1.3.0', secondary);
  await put('engine.js', 'old');
  assert.equal(await build({ previousRelease: release, baselines: [older, baseline, secondary] }), null);
  await assert.rejects(readdir(out), { code: 'ENOENT' });
  const changed = await build({ previousRelease: release, baselines: [older, secondary, baseline] });
  assert.equal(changed.release.patches.length, 3);
});

test('恢复完整包原始资源时可发布空覆盖补丁，撤回上一版的变更', async t => {
  const { out, base, build, put } = await fixture(t);
  await put('engine.js', 'unwanted change');
  const { release: previousRelease } = await build();
  await put('engine.js', 'old');
  const { release } = await build({ version: '1.3.2', previousRelease });
  assert.notEqual(release.contentId, previousRelease.contentId);
  assert.equal(release.contentId, hash(JSON.stringify({ shellId: base.shellId, files: base.files })));
  const { header } = await readPatch(out, release.patches[0]);
  assert.deepEqual(header.files, []);
  assert.deepEqual(header.deleted, []);
});

test('按实际传输字节执行 20 MB 限制，超限仅发布提示信息', async t => {
  const { out, build, put, publicKey, base } = await fixture(t);
  const client = { publicKey, baseId: base.baseId, baseVersion: base.version, currentVersion: base.version };
  assert.equal(MAX_PATCH_BYTES, 20_000_000);
  await put('assets/map.bin', Buffer.alloc(MAX_PATCH_BYTES + 1));
  const small = await build();
  assert.ok(small.release.patches[0].bytes < MAX_PATCH_BYTES);
  assert.equal(selectUpdate(small, client).kind, 'patch');
  await put('assets/map.bin', randomBytes(MAX_PATCH_BYTES + 1));
  const large = await build({ version: '1.3.2' });
  assert.ok(large.release.patches[0].bytes > MAX_PATCH_BYTES);
  assert.equal(selectUpdate(large, client).kind, 'full');
  assert.equal(selectUpdate(large, client).reason, 'size');
  await assert.rejects(readFile(join(out, large.release.patches[0].path)), { code: 'ENOENT' });
  assert.deepEqual(JSON.parse(await readFile(join(out, 'latest.json'))), large);
});

test('跨桌面程序的资源补丁仅匹配已核对的三个旧包和指定版本的目标程序', async () => {
  const { canPatchGame } = await import('../scripts/build-update.mjs');
  const targets = [
    { shellId: 'd3151e5ef2cb59fcfa33db821ad1b9055477d15a138fae51bb9510ad5ea57434' },
    { shellId: '184de7a3b80f148ba45d20aff2d95450ccf7f076229ce2673fa1298433a22b21' },
    { shellId: 'f8d799a9926ca0006db1747e481fa00f03a09a59307a8b15c5a2fe8e0a7dbc81' },
  ];
  for (const baseId of [
    'eaf2681a4fbbf0a9e4eec344848472345f10c94bb3275204e7e9ab19230501e5',
    '83edf504afa489479d8e9f814142a781549247bcf57301289819f1e060e96a0b',
    '67c3a1417534b076422839362e0daa424b8c11f70244e3ebbffb066a94db4c68',
  ]) {
    const base = { baseId, shellId: hash('old shell') };
    for (const target of targets) {
      assert.equal(canPatchGame(base, target), true);
      assert.equal(canPatchGame({ ...base, baseId: hash('new build') }, target), false);
    }
    assert.equal(canPatchGame(base, { shellId: hash('new LAN') }), false);
  }
});

test('完整包通知和局域网服务依赖改变时不生成无法兼容的覆盖包', async t => {
  const { out, build, put } = await fixture(t);
  await put('network-rules.js', 'new protocol');
  const { release } = await build();
  assert.deepEqual(release.patches, []);
  assert.match(release.contentId, /^[a-f0-9]{64}$/);
  const full = await build({ version: '2.0.0', stageDir: undefined, baselines: [], full: true });
  assert.deepEqual(full.release.patches, []);
  assert.deepEqual(await readdir(out), ['latest.json']);
});

test('仅大小写不同的重命名和入口文件删除会触发完整包提示', async t => {
  const { stageDir, out, build, put } = await fixture(t);
  await rm(join(stageDir, 'engine.js'));
  await put('Engine.js', 'new');
  assert.deepEqual((await build()).release.patches, []);
  await rm(join(stageDir, 'Engine.js'));
  await rm(join(stageDir, 'index.html'));
  assert.deepEqual((await build({ version: '1.3.2' })).release.patches, []);
  assert.deepEqual(await readdir(out), ['latest.json']);
});

test('损坏的基准、错误公钥、不受信任的下载地址都不替换已发布清单', async t => {
  const { out, build, put, keyPath, baseline, base } = await fixture(t);
  await put('engine.js', 'new');
  const signed = await build();
  await assert.rejects(build({ version: '1.3.0' }), /版本必须高于/);
  await assert.rejects(build({ fullUrl: 'https://unrelated.example/download' }), /本站/);
  await writeFile(baseline, JSON.stringify({ ...base, files: [] }));
  await assert.rejects(build(), /基准清单/);
  await writeFile(baseline, JSON.stringify(base));
  await writeFile(keyPath, keys().privateKey);
  await assert.rejects(build(), /公钥/);
  assert.deepEqual(JSON.parse(await readFile(join(out, 'latest.json'))), signed);
});

test('发布工具拒绝将私钥或桌面安装文件写入资源补丁', async t => {
  const { out, put, build, keyPath, stageDir } = await fixture(t);
  for (const [name, data, message] of [
    ['assets/signing.txt', await readFile(keyPath), /签名私钥/],
    ['assets/tool.exe', 'invalid', /安装包/]
  ]) {
    await put(name, data);
    await assert.rejects(build(), message);
    await rm(join(stageDir, name));
  }
  await assert.rejects(readdir(out), { code: 'ENOENT' });
});
