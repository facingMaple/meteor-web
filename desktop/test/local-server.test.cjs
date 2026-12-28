'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { startLocalServer } = require('../app/local-server.cjs');

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function request(port, { method = 'GET', path: target = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: target, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function startMockUpstream() {
  const seen = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString();
      seen.push({ method: req.method, url: req.url, headers: req.headers, body });
      const send = (status, type, payload) => {
        res.writeHead(status, { 'Content-Type': type });
        res.end(payload);
      };
      if (req.url.startsWith('/old/api/')) {
        // Simulates an old base URL that redirects every API call to the new prefix.
        res.writeHead(302, { Location: req.url.replace('/old/', '/lx/') });
        res.end('moved');
        return;
      }
      if (req.url === '/lx/api/rooms/list') {
        send(200, 'application/json; charset=utf-8', JSON.stringify({ rooms: [], origin: req.headers.origin, host: req.headers.host, body }));
      } else if (req.url === '/lx/api/rooms/create') {
        send(200, 'application/json; charset=utf-8', JSON.stringify({ token: 't', room: { code: 'ABC123' }, echo: body }));
      } else if (req.url === '/lx/api/rooms/ABC123/events') {
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
        res.write(`${JSON.stringify({ room: { code: 'ABC123', sequence: 1 } })}\n`);
        setTimeout(() => {
          res.write(`${JSON.stringify({ room: { code: 'ABC123', sequence: 2 } })}\n`);
          res.end();
        }, 140);
      } else if (req.url === '/lx/api/rooms/redirect') {
        res.writeHead(302, { Location: '/lx/api/rooms/list' });
        res.end('redirecting');
      } else if (req.url === '/lx/api/html404') {
        send(404, 'text/html', '<html><body>404 Not Found</body></html>');
      } else if (req.url === '/lx/api/html200') {
        send(200, 'text/html; charset=utf-8', '<!doctype html><title>spa</title>');
      } else if (req.url === '/lx/api/error') {
        send(404, 'application/json; charset=utf-8', JSON.stringify({ error: '房间不存在或房主已离开' }));
      } else {
        send(404, 'text/html', 'nope');
      }
    });
  });
  return { server, seen };
}

async function setup(t, { remotePath = '/lx', gameOverlay } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-web-root-'));
  fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>游戏首页</title>');
  fs.mkdirSync(path.join(root, 'assets'));
  fs.writeFileSync(path.join(root, 'assets', 'data.json'), JSON.stringify({ ok: true }));
  fs.writeFileSync(path.join(root, 'assets', 'range.bin'), Buffer.from('0123456789'));
  fs.mkdirSync(path.join(root, 'nested'));
  fs.writeFileSync(path.join(root, 'nested', 'index.html'), 'nested index');
  fs.mkdirSync(path.join(root, 'assets', 'dir.html'));

  const upstream = startMockUpstream();
  const upstreamPort = await listen(upstream.server);
  const remoteServer = `http://127.0.0.1:${upstreamPort}${remotePath}`;
  const local = await startLocalServer({
    root, gameOverlay,
    preferredPort: 0,
    getRemoteServer: () => remoteServer,
    logger: { log: () => {} },
  });
  t.after(async () => {
    await local.close();
    await new Promise((resolve) => upstream.server.close(resolve));
    upstream.server.closeAllConnections?.();
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { root, upstream, upstreamPort, remoteServer, port: local.port, local };
}

function writeAsset(root, name, bytes) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  return file;
}

function overlay(t, entries, deleted = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-game-overlay-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [name, bytes] of Object.entries(entries)) writeAsset(root, name, bytes);
  return { root, files: new Set(Object.keys(entries)), deleted: new Set(deleted), version: '1.3.1' };
}

test('game overlay selects only listed files, respects deletions and leaves API routing intact', async t => {
  const patch = overlay(t, {
    'index.html': 'updated', 'new/index.html': 'new page', 'nested/index.html': 'nested update',
    'assets/道具.json': '{}', 'api/rooms/list': 'not an API',
  }, ['assets/range.bin']);
  writeAsset(patch.root, 'assets/data.json', 'unlisted replacement');
  writeAsset(patch.root, 'local-only.txt', 'unlisted addition');
  patch.files.add('missing.js');
  const { root, port } = await setup(t, { gameOverlay: patch });
  writeAsset(root, 'missing.js', 'stale');
  const get = target => request(port, { path: target });
  assert.equal((await get('/')).body.toString(), 'updated');
  assert.equal((await get('/new')).body.toString(), 'new page');
  assert.equal((await get('/nested')).body.toString(), 'nested update');
  assert.equal((await get(encodeURI('/assets/道具.json?v=2'))).body.toString(), '{}');
  assert.equal((await get('/assets/data.json')).body.toString(), '{"ok":true}');
  for (const name of ['assets/range.bin', 'missing.js', 'local-only.txt']) {
    assert.equal((await get('/' + name)).status, 404, name);
  }
  assert.equal((await get('/..%5cindex.html')).status, 400);
  const rooms = await request(port, { path: '/api/rooms/list', method: 'POST' });
  assert.deepEqual(JSON.parse(rooms.body).rooms, []);
});

test('switching game versions revalidates same-size files, preserving HEAD, range and conditional requests', async t => {
  let etag;
  for (const version of ['1.3.1', '1.3.2']) {
    const patch = overlay(t, { 'assets/range.bin': version });
    patch.version = version;
    fs.utimesSync(path.join(patch.root, 'assets/range.bin'), 100, 100);
    const { port } = await setup(t, { gameOverlay: patch });
    const read = (headers, method = 'GET') => request(port, { path: '/assets/range.bin', method, headers });
    const data = await read(etag ? { 'If-None-Match': etag } : {});
    assert.equal(data.status, 200);
    assert.equal(data.body.toString(), version);
    assert.equal(data.headers['cache-control'], 'no-cache');
    assert.notEqual(data.headers.etag, etag);
    etag = data.headers.etag;
    assert.equal((await read({ 'If-None-Match': etag })).status, 304);
    assert.equal((await read({}, 'HEAD')).headers['content-length'], '5');
    const partial = await read({ Range: 'bytes=2-4' });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers['content-range'], 'bytes 2-4/5');
    assert.equal(partial.body.toString(), version.slice(2));
    assert.equal((await read({ Range: 'bytes=5-' })).status, 416);
  }
});

test('packed models resolve their data and manifest independently across game layers', async t => {
  const base = 'assets/enhanced/', packed = gzipSync('{"new":1}');
  const patch = overlay(t, {
    [base + 'first/mesh.json.gz']: packed,
    [base + 'second/manifest.json']: '{}',
    [base + 'third/mesh.json.gz']: packed,
  }, [base + 'first/fit.json.gz', base + 'third/manifest.json']);
  const { root, port } = await setup(t, { gameOverlay: patch });
  writeAsset(root, base + 'first/manifest.json', '{}');
  writeAsset(root, base + 'first/mesh.json', '{"stale":1}');
  writeAsset(root, base + 'first/fit.json.gz', gzipSync('{}'));
  writeAsset(root, base + 'second/mesh.json.gz', packed);
  writeAsset(root, base + 'third/manifest.json', '{}');
  const get = (name, headers = {}) => request(port, { path: '/' + base + name, headers });
  for (const name of ['first/mesh.json', 'second/mesh.json']) {
    const zipped = await get(name, { 'Accept-Encoding': 'gzip', Range: 'bytes=0-3' });
    assert.equal(zipped.status, 200);
    assert.equal(zipped.headers['cache-control'], 'no-cache');
    assert.equal(zipped.headers['content-encoding'], 'gzip');
    assert.equal(zipped.headers['accept-ranges'], 'none');
    assert.deepEqual(zipped.body, packed);
    const cached = await get(name, { 'Accept-Encoding': 'gzip', 'If-None-Match': zipped.headers.etag });
    assert.equal(cached.status, 304);
    const decoded = await get(name, { 'If-None-Match': zipped.headers.etag });
    assert.equal(decoded.body.toString(), '{"new":1}');
  }
  assert.equal((await get('first/fit.json')).status, 404);
  assert.equal((await get('first/fit.json.gz')).status, 404);
  assert.equal((await get('third/mesh.json')).status, 404);
});

test('serves static game files with correct types, HEAD, ETag and range', async (t) => {
  const { port } = await setup(t);
  const index = await request(port, { path: '/' });
  assert.equal(index.status, 200);
  assert.match(index.headers['content-type'], /text\/html/);
  assert.match(index.headers['cache-control'], /no-cache/);
  assert.match(index.body.toString(), /游戏首页/);

  const data = await request(port, { path: '/assets/data.json?v=1' });
  assert.equal(data.status, 200);
  assert.equal(data.headers['content-type'], 'application/json; charset=utf-8');
  assert.match(data.headers['cache-control'], /max-age=3600/);
  assert.equal(data.body.toString(), '{"ok":true}');

  const head = await request(port, { method: 'HEAD', path: '/assets/data.json' });
  assert.equal(head.status, 200);
  assert.equal(head.body.length, 0);
  assert.equal(Number(head.headers['content-length']), Buffer.byteLength('{"ok":true}'));

  const cached = await request(port, { path: '/assets/data.json', headers: { 'If-None-Match': data.headers.etag } });
  assert.equal(cached.status, 304);
  assert.equal(cached.body.length, 0);

  const partial = await request(port, { path: '/assets/range.bin', headers: { Range: 'bytes=2-5' } });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers['content-range'], 'bytes 2-5/10');
  assert.equal(partial.body.toString(), '2345');

  const suffix = await request(port, { path: '/assets/range.bin', headers: { Range: 'bytes=-3' } });
  assert.equal(suffix.status, 206);
  assert.equal(suffix.body.toString(), '789');

  const badRange = await request(port, { path: '/assets/range.bin', headers: { Range: 'bytes=20-30' } });
  assert.equal(badRange.status, 416);

  const nested = await request(port, { path: '/nested/' });
  assert.equal(nested.status, 200);
  assert.equal(nested.body.toString(), 'nested index');

  const missing = await request(port, { path: '/missing.js' });
  assert.equal(missing.status, 404);

  const post = await request(port, { method: 'POST', path: '/index.html', body: 'x' });
  assert.equal(post.status, 405);
});

test('packed models negotiate gzip and stream identity at their original JSON URLs', async (t) => {
  const { root, port } = await setup(t);
  const folder = 'assets/enhanced/xinghun-new';
  const dir = path.join(root, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{"mesh":"mesh.json"}');
  for (const name of ['mesh.json', 'fit.json']) {
    const data = Buffer.from(JSON.stringify({ name, label: '孟星魂', values: [1.25, -8, 0] }));
    const compressed = gzipSync(data);
    fs.writeFileSync(path.join(dir, name + '.gz'), compressed);
    const url = `/${folder}/${name}?v=1&fit=2`;
    const get = (encoding, extras = {}, method = 'GET') => request(port, {
      path: url, method, headers: { 'Accept-Encoding': encoding, ...extras }
    });
    const zipped = await get('br, gzip, deflate');
    assert.equal(zipped.status, 200);
    assert.equal(zipped.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(zipped.headers['content-encoding'], 'gzip');
    assert.equal(zipped.headers.vary, 'Accept-Encoding');
    assert.equal(+zipped.headers['content-length'], compressed.length);
    assert.deepEqual(zipped.body, compressed);

    const head = await get('gzip', {}, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.headers.etag, zipped.headers.etag);
    assert.equal(+head.headers['content-length'], compressed.length);
    assert.equal(head.body.length, 0);
    const cached = await get('gzip', { 'If-None-Match': head.headers.etag });
    assert.equal(cached.status, 304);
    assert.equal(cached.headers.vary, 'Accept-Encoding');
    assert.equal(cached.body.length, 0);
    const plain = await get('gzip;q=0, *;q=1', { 'If-None-Match': zipped.headers.etag });
    assert.equal(plain.status, 200);
    assert.notEqual(plain.headers.etag, zipped.headers.etag);
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.deepEqual(plain.body, data);
    assert.deepEqual((await request(port, { path: url })).body, data);
    assert.equal((await get('identity', { 'If-None-Match': plain.headers.etag })).status, 304);
    assert.equal((await get('identity;q=0, gzip;q=0')).status, 406);
    const ranged = await get('gzip', { Range: 'bytes=0-3' });
    assert.equal(ranged.status, 200);
    assert.equal(ranged.headers['accept-ranges'], 'none');
    assert.deepEqual(ranged.body, compressed);
    assert.deepEqual((await get('identity', { Range: 'bytes=0-3' })).body, data);

    fs.writeFileSync(path.join(dir, name), '{"original":true}');
    const original = await get('gzip');
    assert.equal(original.headers['content-encoding'], undefined);
    assert.equal(original.body.toString(), '{"original":true}');
  }
});

test('gzip fallback excludes other paths, direct animation data and media byte ranges', async (t) => {
  const { root, port } = await setup(t);
  const data = gzipSync('native data');
  const animation = '/assets/original/characters/common/character.v1.ambpack';
  for (const url of [animation, '/assets/enhanced/missing-manifest/mesh.json',
    '/assets/enhanced/test/other.json', '/assets/mesh.json',
    '/assets/enhanced/maps/qiyun/mesh.json']) {
    const file = path.join(root, url + '.gz');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    assert.equal((await request(port, { path: url })).status, 404);
  }
  const binary = await request(port, { path: animation + '.gz', headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(binary.status, 200);
  assert.equal(binary.headers['content-encoding'], undefined);
  assert.deepEqual(binary.body, data);
  fs.writeFileSync(path.join(root, 'assets', 'menu.mp3'), '0123456789');
  const music = await request(port, { path: '/assets/menu.mp3', headers: { Range: 'bytes=4-6' } });
  assert.equal(music.status, 206);
  assert.equal(music.headers['content-type'], 'audio/mpeg');
  assert.equal(music.body.toString(), '456');
});

test('blocks path traversal and invalid encodings', async (t) => {
  const { port } = await setup(t);
  const traversal = await request(port, { path: '/..%2f..%2fetc/passwd' });
  assert.ok([403, 404].includes(traversal.status));
  assert.ok(!traversal.body.toString().includes('root:'));

  const encoded = await request(port, { path: '/%2e%2e/%2e%2e/etc/passwd' });
  assert.ok([400, 403, 404].includes(encoded.status));

  const nul = await request(port, { path: '/index.html%00.js' });
  assert.equal(nul.status, 400);

  const backslash = await request(port, { path: '/..%5c..%5cindex.html' });
  assert.equal(backslash.status, 400);

  const broken = await request(port, { path: '/%E0%A4%A' });
  assert.equal(broken.status, 400);
});

test('proxies room APIs to the configured remote base and rewrites Origin', async (t) => {
  const { port, upstream, upstreamPort } = await setup(t);
  const created = await request(port, {
    method: 'POST',
    path: '/api/rooms/create',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}`, Authorization: 'Bearer secret-token' },
    body: JSON.stringify({ name: '侠客' }),
  });
  assert.equal(created.status, 200);
  const createdBody = JSON.parse(created.body.toString());
  assert.equal(createdBody.room.code, 'ABC123');
  assert.equal(createdBody.echo, JSON.stringify({ name: '侠客' }));

  const last = upstream.seen.at(-1);
  assert.equal(last.method, 'POST');
  assert.equal(last.url, '/lx/api/rooms/create');
  assert.equal(last.headers.host, `127.0.0.1:${upstreamPort}`);
  assert.equal(last.headers.origin, `http://127.0.0.1:${upstreamPort}`);
  assert.equal(last.headers.authorization, 'Bearer secret-token');
  assert.equal(last.headers['content-type'], 'application/json');
  assert.equal(last.headers['accept-encoding'], 'identity');

  const list = await request(port, {
    method: 'POST',
    path: '/api/rooms/list',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}` },
    body: '{}',
  });
  assert.equal(list.status, 200);
  const listBody = JSON.parse(list.body.toString());
  assert.equal(listBody.host, `127.0.0.1:${upstreamPort}`);
  assert.equal(listBody.origin, `http://127.0.0.1:${upstreamPort}`);
  assert.equal(listBody.body, '{}');
  assert.equal(list.headers['cache-control'], 'no-store');
});

test('桌面江湖留言从官网根路径读写，评论和点赞不经过房间线路', async (t) => {
  const { port, upstream } = await setup(t, { remotePath: '/old' });
  // Exercise the actual proxy with a local stand-in for HTTPS. No public writes.
  const site = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    received.push({ path: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() });
    if (req.url.endsWith('/like')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"likes":2}');
    }
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"messages":[{"id":7,"message":"再会"}]}');
    }
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end('{"ok":true,"status":"pending"}');
  });
  const received = [], sitePort = await listen(site);
  t.after(() => site.close());
  t.mock.method(https, 'request', (url, options, callback) => {
    assert.equal(url.origin, 'https://www.linfengya.cn');
    return http.request({
      ...options, host: '127.0.0.1', port: sitePort, path: url.pathname + url.search,
      headers: { ...options.headers, Host: url.host }
    }, callback);
  });
  // Prime the room redirect cache, then keep the two services separate.
  await request(port, { method: 'POST', path: '/api/rooms/list', body: '{}' });
  const roomRequests = upstream.seen.length;
  const headers = { Origin: `http://127.0.0.1:${port}`, Authorization: 'Bearer room-token', 'Content-Type': 'application/json' };
  for (const [path, payload, status, expected] of [
    ['/api/messages', null, 200, { messages: [{ id: 7, message: '再会' }] }],
    ['/api/messages', { message: '江湖见' }, 201, { ok: true, status: 'pending' }],
    ['/api/messages', { message: '再会', parent_id: 7 }, 201, { ok: true, status: 'pending' }],
    ['/api/messages/7/like', { visitor: 'a'.repeat(32) }, 200, { likes: 2 }],
  ]) {
    const method = payload ? 'POST' : 'GET', body = payload ? JSON.stringify(payload) : '';
    const result = await request(port, { path, method, headers, body });
    assert.equal(result.status, status);
    assert.deepEqual(JSON.parse(result.body), expected);
    const sent = received.at(-1);
    assert.equal(sent.path, path);
    assert.equal(sent.method, method);
    assert.equal(sent.body, body);
    assert.equal(sent.headers.origin, 'https://' + sent.headers.host);
    assert.equal(sent.headers.authorization, undefined);
  }
  assert.equal(received.length, 4);
  assert.equal(upstream.seen.length, roomRequests);
});

test('联机关闭时留言仍独立可用，拒绝跨站请求和上游重定向，保留审核服务的错误提示', async (t) => {
  const site = http.createServer((req, res) => {
    if (req.method === 'GET') {
      res.writeHead(302, { Location: '/other', 'Content-Type': 'text/html' });
      return res.end('redirect');
    }
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end('{"error":"提交太频繁，请稍后再来"}');
  });
  const sitePort = await listen(site);
  t.after(() => site.close());
  const mock = t.mock.method(https, 'request', (url, options, callback) =>
    http.request({ ...options, host: '127.0.0.1', port: sitePort, path: url.pathname }, callback));
  const local = await startLocalServer({ root: __dirname, getRemoteServer: () => 'off', logger: null });
  t.after(() => local.close());
  const path = '/api/messages';
  const denied = await request(local.port, { path, method: 'POST', headers: { Origin: 'https://other.example' } });
  assert.equal(denied.status, 403);
  assert.equal(mock.mock.callCount(), 0);
  const moved = await request(local.port, { path });
  assert.equal(moved.status, 502);
  assert.match(JSON.parse(moved.body).error, /留言服务/);
  assert.equal(mock.mock.callCount(), 1);
  const busy = await request(local.port, { path, method: 'POST', body: '{}' });
  assert.equal(busy.status, 429);
  assert.equal(JSON.parse(busy.body).error, '提交太频繁，请稍后再来');
});

test('rejects cross-site API requests', async (t) => {
  const { port, upstream } = await setup(t);
  const before = upstream.seen.length;
  const blocked = await request(port, {
    method: 'POST',
    path: '/api/rooms/create',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: '{}',
  });
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.toString(), /不允许跨站请求/);
  assert.equal(upstream.seen.length, before);
});

test('streams room events without buffering', async (t) => {
  const { port } = await setup(t);
  const arrivals = [];
  const body = await new Promise((resolve, reject) => {
    const started = Date.now();
    http.get({ host: '127.0.0.1', port, path: '/api/rooms/ABC123/events', headers: { Accept: 'application/x-ndjson', Authorization: 'Bearer t' } }, (res) => {
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['content-type'], 'application/x-ndjson');
      assert.match(res.headers['cache-control'], /no-store/);
      let text = '';
      res.on('data', (chunk) => {
        arrivals.push(Date.now() - started);
        text += chunk.toString();
      });
      res.on('end', () => resolve(text));
      res.on('error', reject);
    }).on('error', reject);
  });
  const lines = body.trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines.map((entry) => entry.room.sequence), [1, 2]);
  assert.ok(arrivals.length >= 2, 'chunks must arrive incrementally');
  assert.ok(arrivals.at(-1) - arrivals[0] >= 80, `expected streamed gap, got ${arrivals}`);
});

test('translates non-JSON upstream answers into friendly JSON errors', async (t) => {
  const { port } = await setup(t);
  const html404 = await request(port, { method: 'POST', path: '/api/html404', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(html404.status, 502);
  assert.match(html404.headers['content-type'], /application\/json/);
  const message = JSON.parse(html404.body.toString()).error;
  assert.match(message, /联机服务未开启/);
  assert.match(message, /单机任务与自由演武可离线游玩/);

  const html200 = await request(port, { method: 'POST', path: '/api/html200', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(html200.status, 502);
  assert.match(JSON.parse(html200.body.toString()).error, /返回了网页而不是房间数据/);

  const jsonError = await request(port, { method: 'POST', path: '/api/error', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(jsonError.status, 404);
  assert.equal(JSON.parse(jsonError.body.toString()).error, '房间不存在或房主已离开');
});

test('follows upstream redirects keeping POST and caches the resolved base', async (t) => {
  const { port, upstream, upstreamPort } = await setup(t, { remotePath: '/old' });
  const first = await request(port, {
    method: 'POST',
    path: '/api/rooms/create',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}` },
    body: '{"name":"侠客"}',
  });
  assert.equal(first.status, 200);
  assert.equal(JSON.parse(first.body.toString()).room.code, 'ABC123');
  const oldHops = upstream.seen.filter((entry) => entry.url.startsWith('/old/'));
  const newHops = upstream.seen.filter((entry) => entry.url === '/lx/api/rooms/create');
  assert.equal(oldHops.length, 1);
  assert.equal(newHops.length, 1);
  assert.equal(newHops[0].method, 'POST');
  assert.equal(newHops[0].body, '{"name":"侠客"}');
  assert.equal(newHops[0].headers.origin, `http://127.0.0.1:${upstreamPort}`);
  assert.equal(newHops[0].headers.host, `127.0.0.1:${upstreamPort}`);

  // The redirect target kept the API path, so the resolved base is remembered
  // and the next poll goes straight to the new prefix.
  const second = await request(port, {
    method: 'POST',
    path: '/api/rooms/list',
    headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}` },
    body: '{}',
  });
  assert.equal(second.status, 200);
  const listBody = JSON.parse(second.body.toString());
  assert.equal(listBody.host, `127.0.0.1:${upstreamPort}`);
  assert.equal(listBody.body, '{}');
  assert.equal(upstream.seen.filter((entry) => entry.url.startsWith('/old/')).length, 1);
  assert.equal(upstream.seen.filter((entry) => entry.url === '/lx/api/rooms/list').length, 1);
});

test('reports unreachable or disabled remote servers as JSON errors', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-web-root-'));
  fs.writeFileSync(path.join(root, 'index.html'), 'ok');
  let remote = 'none';
  const local = await startLocalServer({ root, preferredPort: 0, getRemoteServer: () => remote, logger: { log: () => {} } });
  t.after(async () => {
    await local.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const disabled = await request(local.port, { method: 'POST', path: '/api/rooms/list', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(disabled.status, 503);
  assert.match(JSON.parse(disabled.body.toString()).error, /未配置联机服务器地址/);

  remote = 'not a url';
  const invalid = await request(local.port, { method: 'POST', path: '/api/rooms/list', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(invalid.status, 503);
  assert.match(JSON.parse(invalid.body.toString()).error, /格式无效/);

  remote = 'ftp://example.com/lx';
  const protocol = await request(local.port, { method: 'POST', path: '/api/rooms/list', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(protocol.status, 503);

  // A port that was just closed refuses connections.
  const probe = http.createServer();
  const deadPort = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  remote = `http://127.0.0.1:${deadPort}/lx`;
  const refused = await request(local.port, { method: 'POST', path: '/api/rooms/list', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(refused.status, 502);
  const refusedMessage = JSON.parse(refused.body.toString()).error;
  assert.match(refusedMessage, /拒绝连接|无法连接/);
  assert.match(refusedMessage, /单机任务与自由演武可离线游玩/);
});

test('falls back to another port when the preferred one is taken', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-web-root-'));
  fs.writeFileSync(path.join(root, 'index.html'), 'ok');
  const blocker = http.createServer();
  const takenPort = await listen(blocker);
  t.after(async () => {
    await new Promise((resolve) => blocker.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const local = await startLocalServer({ root, preferredPort: takenPort, getRemoteServer: () => 'none', logger: { log: () => {} } });
  t.after(() => local.close());
  assert.notEqual(local.port, takenPort);
  const page = await request(local.port, { path: '/' });
  assert.equal(page.status, 200);
});
