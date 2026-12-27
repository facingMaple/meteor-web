'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { DEFAULT_FEED, MAX_PATCH_BYTES, FULL_URL } = require('../app/update-format.cjs');
const { MAX_FEED_BYTES } = require('../app/update-check.cjs');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const { publicKey, privateKey } = generateKeyPairSync('ed25519');

async function fixture(t) {
  const { publishUpdate, receiver } = await import('../scripts/publish-update.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meteor-publish-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'source'), remote = path.join(dir, 'remote');
  fs.mkdirSync(source);
  const latest = path.join(remote, 'latest.json');
  const calls = [];
  function prepare(version = '1.3.1', bodies = ['patch one'], edit = () => {}) {
    const patches = bodies.map((bytes, i) => {
      const sha256 = digest(bytes);
      const file = version + '/' + sha256 + '.patch';
      fs.mkdirSync(path.join(source, version), { recursive: true });
      fs.writeFileSync(path.join(source, file), bytes);
      return { baseVersion: '1.0.' + i, baseId: digest(String(i)), bytes: Buffer.byteLength(bytes), sha256, path: file };
    });
    const release = { schema: 1, version, title: '游戏更新', notes: "one's patch\n‘更新’", fullUrl: FULL_URL,
      publishedAt: '2026-12-27T12:00:00.000Z', patches };
    edit(release);
    const signature = sign(null, Buffer.from(JSON.stringify(release)), privateKey).toString('base64');
    const envelope = { release, signature };
    fs.writeFileSync(path.join(source, 'latest.json'), JSON.stringify(envelope) + '\n');
    return envelope;
  }
  // Run the production receiver against a temporary local directory. The
  // tests never call ssh, use a deployment key, or access a network socket.
  function transport(host, identity, action, hash, input) {
    calls.push(action);
    const result = spawnSync('python3', ['-c', receiver, remote, action, hash], { input, encoding: 'utf8' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr || 'receiver failed');
    return result.stdout;
  }
  const run = (options, send = transport) => publishUpdate({ source, ...options }, { publicKey, transport: send });
  return { source, remote, latest, calls, prepare, transport, run };
}

test('dry run verifies the signed selection offline and skips oversized metadata', async t => {
  const { source, prepare, run, calls } = await fixture(t);
  prepare('1.3.1', ['hello', 'too big'], release => { release.patches[1].bytes = MAX_PATCH_BYTES + 1; });
  fs.unlinkSync(path.join(source, '1.3.1', digest('too big') + '.patch'));
  const summary = await run({ identity: '/nonexistent/identity' });
  assert.deepEqual(summary, { version: '1.3.1', patches: 1, uploaded: 0, published: false });
  assert.deepEqual(calls, []);
  const tampered = prepare();
  tampered.release.version = '9.9.9';
  fs.writeFileSync(path.join(source, 'latest.json'), JSON.stringify(tampered));
  await assert.rejects(run({ publish: true }), /签名/);
  assert.deepEqual(calls, []);
});

test('preflight reads only the signed official feed, rejects redirects, tampering and oversized responses', async t => {
  const { fetchPublishedEnvelope } = await import('../scripts/publish-update.mjs');
  const { prepare } = await fixture(t);
  const data = prepare('1.3.0', []);
  const read = response => fetchPublishedEnvelope({ publicKey, fetchImpl: async (url, options) => {
    assert.equal(url, DEFAULT_FEED);
    assert.equal(options.method, 'GET');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['Cache-Control'], 'no-cache');
    assert.ok(options.signal instanceof AbortSignal);
    return response;
  } });
  assert.deepEqual(await read(Response.json(data)), data);
  await assert.rejects(read(Response.redirect('https://example.org')), /HTTP 302/);
  await assert.rejects(read(new Response(' '.repeat(MAX_FEED_BYTES + 1))), /清单过大/);
  data.release.title = 'other';
  await assert.rejects(read(Response.json(data)), /签名/);
});

test('post-publish check uses HEAD for every downloadable patch including the exact size limit', async t => {
  const { verifyPublishedUpdate } = await import('../scripts/publish-update.mjs');
  const { prepare } = await fixture(t);
  const data = prepare('1.3.1', ['one', 'two', 'three'], ({ patches }) => {
    patches[1].bytes = MAX_PATCH_BYTES;
    patches[2].bytes = MAX_PATCH_BYTES + 1;
  });
  const calls = [];
  const fetchImpl = async (url, options) => {
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['Accept-Encoding'], 'identity');
    if (url === DEFAULT_FEED) return Response.json(data);
    const patch = data.release.patches[calls.length];
    calls.push(url);
    assert.equal(options.method, 'HEAD');
    assert.equal(url, new URL(patch.path, DEFAULT_FEED).href);
    return new Response(null, { headers: { 'Content-Length': patch.bytes } });
  };
  assert.deepEqual(await verifyPublishedUpdate(data, { publicKey, fetchImpl }), data);
  assert.equal(calls.length, 2);
  const full = prepare('1.4.0', []);
  assert.deepEqual(await verifyPublishedUpdate(full, { publicKey, fetchImpl: async url => {
    assert.equal(url, DEFAULT_FEED);
    return Response.json(full);
  } }), full);
});

test('post-commit failures distinguish a published release from a failed upload', async t => {
  const { verifyPublishedUpdate } = await import('../scripts/publish-update.mjs');
  const { prepare } = await fixture(t);
  const data = prepare(), other = prepare('1.3.1', ['same version but different']);
  const check = (feed, head) => verifyPublishedUpdate(data, { publicKey, fetchImpl: async url =>
    url === DEFAULT_FEED ? Response.json(feed) : head });
  await assert.rejects(check(other), /已提交.*核实线上状态.*不一致/);
  await assert.rejects(check({ ...data, signature: 'bad' }), /已提交.*核实线上状态.*签名/);
  await assert.rejects(check(data, new Response(null, { status: 404 })), /已提交.*核实线上状态.*404/);
  for (const headers of [{}, { 'Content-Length': 1 }]) {
    await assert.rejects(check(data, new Response(null, { headers })), /已提交.*核实线上状态.*大小/);
  }
  await assert.rejects(verifyPublishedUpdate(data, { publicKey, fetchImpl: async () => { throw new Error('offline'); } }),
    /已提交.*核实线上状态.*offline/);
});

test('invalid files, hash mismatches, links and host options fail before transport', async t => {
  const { source, prepare, run, calls } = await fixture(t);
  const data = prepare();
  const name = path.join(source, data.release.patches[0].path);
  fs.writeFileSync(name, 'patch two');
  await assert.rejects(run({ publish: true }), /校验/);
  fs.renameSync(name, path.join(source, 'secret.pem'));
  fs.symlinkSync(path.join(source, 'secret.pem'), name);
  await assert.rejects(run({ publish: true }), /链接/);
  prepare('1.3.2', ['hello'], release => { release.patches[0].path = '../secret.pem'; });
  await assert.rejects(run({ publish: true }), /清单/);
  await assert.rejects(run({ publish: true, host: '-invalid' }), /主机名/);
  assert.deepEqual(calls, []);
});

test('publish transfers only selected, verified blobs, then switches the feed and retries idempotently', async t => {
  const { source, remote, latest, calls, prepare, run } = await fixture(t);
  const data = prepare('1.3.1', [Buffer.from([0, 10, 255, 12]), '补丁二', 'oversized'],
    release => { release.patches[2].bytes = MAX_PATCH_BYTES + 1; });
  fs.writeFileSync(path.join(source, 'secret.pem'), 'not public');
  fs.writeFileSync(path.join(source, '1.3.1', 'unlisted.patch'), 'unlisted');
  const [a, b] = data.release.patches;
  assert.deepEqual(await run({ publish: true }), { version: '1.3.1', patches: 2, uploaded: 2, published: true });
  assert.deepEqual(calls, ['check', a.sha256, b.sha256, 'commit']);
  assert.deepEqual(fs.readdirSync(remote).sort(), ['1.3.1', 'latest.json']);
  assert.deepEqual(fs.readdirSync(path.join(remote, '1.3.1')).sort(), [a, b].map(x => x.sha256 + '.patch').sort());
  assert.deepEqual(JSON.parse(fs.readFileSync(latest)), data);
  const inode = fs.statSync(latest).ino;
  calls.length = 0;
  assert.equal((await run({ publish: true })).uploaded, 0);
  assert.deepEqual(calls, ['check', 'commit']);
  assert.equal(fs.statSync(latest).ino, inode);
  fs.writeFileSync(path.join(remote, a.path), 'bad');
  await assert.rejects(run({ publish: true }), /checksum/);
  assert.equal(fs.readFileSync(path.join(remote, a.path), 'utf8'), 'bad');
});

test('bad transfers and lost patches cannot replace latest, and an interrupted update resumes', async t => {
  const { remote, latest, prepare, transport, run } = await fixture(t);
  const previous = prepare('1.3.0', []);
  await run({ publish: true });
  const { release: { patches: [a, b] } } = prepare('1.3.1', ['first', 'second']);
  await assert.rejects(run({ publish: true }, (host, key, action, hash, input) => {
    if (action === b.sha256) input[input.length - 1] ^= 1;
    return transport(host, key, action, hash, input);
  }), /checksum/);
  assert.deepEqual(JSON.parse(fs.readFileSync(latest)), previous);
  assert.ok(fs.existsSync(path.join(remote, a.path)));
  assert.ok(!fs.existsSync(path.join(remote, b.path)));
  await assert.rejects(run({ publish: true }, (...args) => {
    if (args[2] === 'commit') fs.unlinkSync(path.join(remote, a.path));
    return transport(...args);
  }), /Missing patch/);
  assert.deepEqual(JSON.parse(fs.readFileSync(latest)), previous);
  assert.equal((await run({ publish: true })).uploaded, 1);
});

test('version ordering, same-version conflicts and concurrent publication cannot regress latest', async t => {
  const { latest, prepare, transport, run } = await fixture(t);
  prepare('1.9.0', []);
  await run({ publish: true });
  const previous = prepare('1.10.0', []);
  await run({ publish: true });
  prepare('1.9.0', []);
  await assert.rejects(run({ publish: true }), /downgrade/);
  prepare('1.10.0', [], release => { release.notes = 'rewritten'; });
  await assert.rejects(run({ publish: true }), /Different release/);
  assert.deepEqual(JSON.parse(fs.readFileSync(latest)), previous);
  const newer = prepare('1.11.0', []);
  prepare('1.10.1', []);
  await assert.rejects(run({ publish: true }, (...args) => {
    if (args[2] === 'commit') fs.writeFileSync(latest, JSON.stringify(newer));
    return transport(...args);
  }), /downgrade/);
  assert.deepEqual(JSON.parse(fs.readFileSync(latest)), newer);
});
