'use strict';
const assert = require('node:assert/strict');
const { mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const http = require('node:http');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const test = require('node:test');
const { gzipSync } = require('node:zlib');

const character = '/assets/enhanced/hero-one/';
const json = Buffer.from(JSON.stringify({ name: '人物', vertices: Array(1024).fill(123) }));
const packed = gzipSync(json);

async function fixture(t) {
  const { createNetworkServer } = await import('../../network-server.mjs');
  const root = await mkdtemp(join(tmpdir(), 'meteor-web-packed-'));
  const server = createNetworkServer({ root });
  t.after(async () => {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  async function put(path, data) {
    const file = join(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  await put(character + 'manifest.json', '{"mesh":"mesh.json"}');
  // Use raw HTTP so the client does not silently inflate the response.
  function request(path, encoding, method = 'GET', etag) {
    const headers = {};
    if (encoding) headers['Accept-Encoding'] = encoding;
    if (etag) headers['If-None-Match'] = etag;
    return new Promise((resolve, reject) => {
      const req = http.request({ host:'127.0.0.1', port:server.address().port, path, headers, method }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => resolve({ status:res.statusCode, headers:res.headers, body:Buffer.concat(chunks) }));
      });
      req.on('error', reject);
      req.end();
    });
  }
  return { put, request };
}

test('Packed Web models retain the JSON URL and negotiate gzip or streaming identity', async t => {
  const { put, request } = await fixture(t);
  for (const file of ['mesh.json', 'fit.json']) {
    const path = character + file;
    await put(path + '.gz', packed);
    const url = path + '?v=123&fit=4';
    const gzip = await request(url, 'br, gzip');
    assert.equal(gzip.status, 200);
    assert.equal(gzip.headers['content-encoding'], 'gzip');
    assert.match(gzip.headers['content-type'], /^application\/json/);
    assert.equal(gzip.headers.vary, 'Accept-Encoding');
    assert.equal(Number(gzip.headers['content-length']), packed.length);
    assert.deepEqual(gzip.body, packed);
    for (const encoding of [undefined, 'identity', 'br', '*;q=1, gzip;q=0']) {
      const plain = await request(url, encoding, 'GET', gzip.headers.etag);
      assert.equal(plain.status, 200);
      assert.equal(plain.headers['content-encoding'], undefined);
      assert.match(plain.headers['content-type'], /^application\/json/);
      assert.equal(plain.headers.vary, 'Accept-Encoding');
      assert.notEqual(plain.headers.etag, gzip.headers.etag);
      assert.deepEqual(plain.body, json);
    }
    for (const encoding of ['gzip', 'identity']) {
      const head = await request(url, encoding, 'HEAD');
      assert.equal(head.status, 200);
      assert.equal(head.body.length, 0);
      assert.ok(head.headers.etag);
      assert.equal(head.headers['content-length'], encoding === 'gzip' ? String(packed.length) : undefined);
      const cached = await request(url, encoding, 'GET', head.headers.etag);
      assert.equal(cached.status, 304);
      assert.equal(cached.headers.vary, 'Accept-Encoding');
      assert.equal(cached.headers.etag, head.headers.etag);
      assert.equal(cached.body.length, 0);
    }
  }
});

test('Web fallback leaves ordinary files, missing assets and the standalone animation pack alone', async t => {
  const { put, request } = await fixture(t);
  const model = character + 'mesh.json';
  await put(model + '.gz', packed);
  await put(model, '{}');
  assert.equal((await request(model, 'identity')).body.toString(), '{}');
  for (const path of [character + 'data.json', character + 'textures/mesh.json', '/assets/enhanced/removed/mesh.json', '/index.html']) {
    await put(path + '.gz', packed);
    assert.equal((await request(path, 'gzip')).status, 404);
  }
  const animation = '/assets/original/characters/common/character.v1.ambpack.gz';
  await put(animation, packed);
  const raw = await request(animation, 'gzip');
  assert.equal(raw.headers['content-encoding'], undefined);
  assert.deepEqual(raw.body, packed);
});
