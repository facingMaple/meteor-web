'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign } = require('node:crypto');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { PassThrough } = require('node:stream');
const { pathToFileURL } = require('node:url');
const { createStaticHandler } = require('../app/local-server.cjs');
const { createPatchStore } = require('../app/patch-store.cjs');
const { checkForUpdates } = require('../app/update-check.cjs');
const { DEFAULT_FEED, MAX_PATCH_BYTES } = require('../app/update-format.cjs');

async function fixture(t) {
  const { writeBaseline, buildUpdate } = await import('../scripts/build-update.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'meteor-patch-store-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, 'bundled'), stageDir = join(dir, 'stage'), out = join(dir, 'updates');
  const keyPath = join(dir, 'private.pem'), publicKeyPath = join(dir, 'public.pem');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  await writeFile(keyPath, privateKey);
  await writeFile(publicKeyPath, publicKey);
  for (const target of [root, stageDir]) {
    await mkdir(join(target, 'assets'), { recursive: true });
    await writeFile(join(target, 'index.html'), 'original');
    await writeFile(join(target, 'app.js'), 'base');
    await writeFile(join(target, 'assets', 'first.txt'), 'first');
  }
  const baseVersion = '1.3.0', baseline = join(dir, 'base.json');
  const { baseId } = await writeBaseline(root, baseVersion, baseline);
  const feed = pathToFileURL(join(out, 'latest.json')).href;
  const userData = join(dir, 'user');
  const create = (options = {}) => createPatchStore({ userData, baseId, baseVersion, publicKey, feed, ...options });
  const publish = async (version, script) => {
    await writeFile(join(stageDir, 'app.js'), script);
    const signed = await buildUpdate({ version, stageDir, baselines: [baseline], out, keyPath, publicKeyPath });
    const next = await checkForUpdates({ currentVersion: baseVersion, baseId, publicKey, feed });
    assert.equal(next.kind, 'patch');
    assert.deepEqual(next.envelope, signed);
    return next.envelope;
  };
  const download = signed => readFile(join(out, signed.release.patches[0].path));
  return { userData, root, stageDir, publish, create, privateKey, download, baseId };
}

// Exercise the same handler as the desktop browser without requiring a socket.
async function get(root, gameOverlay, path) {
  const handler = createStaticHandler({ root, gameOverlay });
  const res = new PassThrough();
  res.writeHead = status => { res.statusCode = status; };
  await handler({ method: 'GET', headers: {} }, res, new URL(path, 'http://127.0.0.1/'));
  const chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  return [res.statusCode, Buffer.concat(chunks).toString()];
}

test('签名补丁重启后覆盖、添加和删除资源，累计更新不继承已撤回的修改', async t => {
  const { stageDir, root, create, publish } = await fixture(t);
  await rm(join(stageDir, 'assets/first.txt'));
  await writeFile(join(stageDir, 'assets/second.txt'), 'second');
  const first = await publish('1.3.1', 'patched');
  const initial = create();
  assert.equal((await initial.open()).overlay, undefined);
  await initial.install(first);
  await assert.rejects(initial.install(first), /已就绪/);
  assert.deepEqual(await get(root, undefined, '/app.js'), [200, 'base']);

  const { overlay, confirm } = await create().open();
  assert.equal(overlay.version, '1.3.1');
  assert.deepEqual(await get(root, overlay, '/'), [200, 'original']);
  assert.deepEqual(await get(root, overlay, '/app.js?version=1'), [200, 'patched']);
  assert.equal((await get(root, overlay, '/assets/first.txt'))[0], 404);
  assert.deepEqual(await get(root, overlay, '/assets/second.txt'), [200, 'second']);
  await confirm();

  const active = create();
  assert.equal((await active.open()).overlay.version, '1.3.1');
  await assert.rejects(active.install(first), /过期/);
  await rm(join(stageDir, 'assets/second.txt'));
  await writeFile(join(stageDir, 'assets/first.txt'), 'first');
  await writeFile(join(stageDir, 'index.html'), 'new page');
  await active.install(await publish('1.3.3', 'base'));
  const next = await create().open();
  assert.equal(next.overlay.version, '1.3.3');
  assert.deepEqual(await get(root, next.overlay, '/'), [200, 'new page']);
  assert.deepEqual(await get(root, next.overlay, '/app.js'), [200, 'base']);
  assert.deepEqual(await get(root, next.overlay, '/assets/first.txt'), [200, 'first']);
  assert.equal((await get(root, next.overlay, '/assets/second.txt'))[0], 404);
  assert.equal(await readFile(join(root, 'index.html'), 'utf8'), 'original');
});

test('未经大厅确认的试运行自动回退到内置版本或上一个确认版本', async t => {
  const { create, publish } = await fixture(t);
  const first = await publish('1.3.1', 'works');
  await create().install(first);
  assert.equal((await create().open()).overlay.version, '1.3.1');
  const rolledBack = create();
  assert.equal((await rolledBack.open()).overlay, undefined);
  await rolledBack.install(first);
  const stable = create();
  await (await stable.open()).confirm();
  await stable.install(await publish('1.3.2', 'trial'));
  assert.equal((await create().open()).overlay.version, '1.3.2');
  const restored = await create().open();
  assert.equal(restored.overlay.version, '1.3.1');
  assert.equal(await readFile(join(restored.overlay.root, 'app.js'), 'utf8'), 'works');
});

test('清单篡改和已签名超限补丁在下载前即被拒绝，损坏数据不能进入试运行', async t => {
  const { create, publish, privateKey, download } = await fixture(t);
  const signed = await publish('1.3.1', 'patched');
  const invalid = structuredClone(signed);
  invalid.release.title = 'tampered';
  const oversized = structuredClone(signed);
  oversized.release.patches[0].bytes = MAX_PATCH_BYTES + 1;
  oversized.signature = sign(null, Buffer.from(JSON.stringify(oversized.release)), privateKey).toString('base64');
  const body = await download(signed);
  let requests = 0;
  const client = create({ feed: DEFAULT_FEED, fetchImpl: async () => {
    requests++;
    return new Response(body);
  } });
  await assert.rejects(client.install(invalid), /签名/);
  await assert.rejects(client.install(oversized), /完整客户端/);
  assert.equal(requests, 0);
  body[0] ^= 1;
  await assert.rejects(client.install(signed), /校验失败/);
  assert.equal((await create().open()).overlay, undefined);
  body[0] ^= 1;
  await client.install(signed);
  assert.equal((await create().open()).overlay.version, '1.3.1');
});

test('重启时重新校验本地补丁，损坏的当前版本回退到上一个可用版本', async t => {
  const { create, publish, userData, baseId } = await fixture(t);
  const first = await publish('1.3.1', 'works');
  await create().install(first);
  const v1 = create();
  await (await v1.open()).confirm();
  const second = await publish('1.3.2', 'stable');
  await v1.install(second);
  await (await create().open()).confirm();
  const file = join(userData, 'desktop-updates', baseId, second.release.patches[0].sha256 + '.patch');
  await writeFile(file, 'damaged');
  const recovered = await create().open();
  assert.equal(recovered.overlay.version, '1.3.1');
  assert.equal((await create().open()).overlay.version, '1.3.1');
});

for (const resume of [true, false]) {
  test('下载中断后重试，服务器' + (resume ? '返回 206 时继续下载' : '忽略 Range 时从头下载'), async t => {
    const { create, publish, download } = await fixture(t);
    const signed = await publish('1.3.1', 'patched');
    const body = await download(signed), cut = Math.floor(body.length / 2), progress = [];
    let attempts = 0;
    const options = { feed: DEFAULT_FEED, fetchImpl: async (url, { headers, redirect }) => {
      assert.equal(url, new URL(signed.release.patches[0].path, DEFAULT_FEED).href);
      assert.equal(redirect, 'error');
      if (++attempts === 1) {
        assert.equal(headers.Range, undefined);
        return new Response(body.subarray(0, cut));
      }
      assert.equal(headers.Range, 'bytes=' + cut + '-');
      if (!resume) return new Response(body, { headers: { 'Content-Length': String(body.length) } });
      return new Response(body.subarray(cut), { status: 206, headers: {
        'Content-Length': String(body.length - cut),
        'Content-Range': 'bytes ' + cut + '-' + (body.length - 1) + '/' + body.length
      } });
    } };
    await assert.rejects(create(options).install(signed), /中断/);
    await create(options).install(signed, step => progress.push(step));
    assert.equal(attempts, 2);
    assert.deepEqual(progress.at(-1), { version: '1.3.1', received: body.length, total: body.length });
    assert.equal((await create().open()).overlay.version, '1.3.1');
  });
}
