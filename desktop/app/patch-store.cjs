'use strict';

// A patch only supplies game resources. The packaged Electron application,
// the LAN service, player preferences and saved games are never rewritten.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { fileURLToPath } = require('node:url');
const { promisify } = require('node:util');
const gunzip = promisify(require('node:zlib').gunzip);
const { MAX_PATCH_BYTES, MAX_UNPACKED_BYTES, MAX_HEADER_BYTES, MAX_ENTRIES, isSafeGamePath, DEFAULT_FEED, compareVersions } = require('./update-format.cjs');
const { verifyEnvelope } = require('./update-check.cjs');
const hash = data => createHash('sha256').update(data).digest('hex');

function requireValid(ok, message = '补丁数据校验失败') {
  if (!ok) throw new Error(message);
}

async function atomicWrite(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(tmp, data, { flag: 'wx', mode: 0o600, flush: true });
    await fs.rename(tmp, file);
  } finally {
    await fs.rm(tmp, { force: true });
  }
}

function descriptor(envelope, options) {
  const release = verifyEnvelope(envelope, options.publicKey);
  const patch = release.patches.find(p => p.baseVersion === options.baseVersion && p.baseId === options.baseId);
  requireValid(patch && patch.bytes <= MAX_PATCH_BYTES, '请下载完整客户端');
  return { ...patch, version: release.version };
}

// Read exactly the signed length. A server that ignores Range causes a safe
// restart from byte zero. A broken transfer leaves the verified-length prefix
// on disk for a later retry; it is never used until the whole digest matches.
async function download(file, patch, { fetchImpl = globalThis.fetch, feed = DEFAULT_FEED, onProgress = () => {} }) {
  let offset = 0;
  const prior = await fs.lstat(file).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (prior) {
    requireValid(prior.isFile());
    if (prior.size > patch.bytes) await fs.unlink(file);
    else offset = prior.size;
  }
  if (offset === patch.bytes) return;
  const url = new URL(patch.path, feed);
  let stream;
  if (url.protocol === 'file:') {
    stream = createReadStream(fileURLToPath(url), { start: offset });
  } else {
    requireValid(feed === DEFAULT_FEED);
    const headers = { 'Accept-Encoding': 'identity' };
    if (offset) headers.Range = 'bytes=' + offset + '-';
    const response = await fetchImpl(url.href, {
      headers, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15 * 60 * 1000)
    });
    try {
      if (response.status === 200) offset = 0;
      else requireValid(response.status === 206 && response.headers.get('content-range') ===
        `bytes ${offset}-${patch.bytes - 1}/${patch.bytes}`, '补丁下载范围无效');
      const length = response.headers.get('content-length');
      requireValid(length === null || Number(length) === patch.bytes - offset, '补丁长度不符');
      stream = response.body;
    } catch (error) {
      await response.body?.cancel();
      throw error;
    }
  }
  const handle = await fs.open(file, offset ? 'a' : 'w', 0o600);
  let last = 0;
  try {
    for await (const chunk of stream) {
      requireValid(offset + chunk.length <= patch.bytes, '补丁超出清单大小');
      await handle.writeFile(chunk);
      offset += chunk.length;
      if (Date.now() - last >= 100 || offset === patch.bytes) {
        last = Date.now();
        onProgress({ version: patch.version, received: offset, total: patch.bytes });
      }
    }
    requireValid(offset === patch.bytes, '补丁下载中断');
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function unpack(file, patch) {
  const stat = await fs.lstat(file);
  requireValid(stat.isFile() && stat.size === patch.bytes);
  const bytes = await fs.readFile(file);
  requireValid(hash(bytes) === patch.sha256);
  const raw = await gunzip(bytes, { maxOutputLength: MAX_UNPACKED_BYTES });
  let pos = raw.indexOf(10);
  requireValid(pos > 0 && pos <= MAX_HEADER_BYTES);
  const header = JSON.parse(raw.toString('utf8', 0, pos++));
  requireValid(header.schema === 1 && header.version === patch.version && header.baseVersion === patch.baseVersion &&
    header.baseId === patch.baseId && Array.isArray(header.files) && Array.isArray(header.deleted) &&
    header.files.length + header.deleted.length <= MAX_ENTRIES);
  const files = new Map(), seen = new Set();
  function checkPath(name) {
    requireValid(isSafeGamePath(name), '无效的补丁资源路径');
    const key = name.normalize('NFC').toLowerCase();
    requireValid(!seen.has(key), '补丁路径冲突');
    seen.add(key);
  }
  for (const item of header.files) {
    checkPath(item.path);
    requireValid(Number.isSafeInteger(item.bytes) && item.bytes >= 0 && pos + item.bytes <= raw.length);
    const content = raw.subarray(pos, pos + item.bytes);
    requireValid(hash(content) === item.sha256);
    files.set(item.path, content);
    pos += item.bytes;
  }
  for (const name of header.deleted) {
    checkPath(name);
    requireValid(!['index.html', 'app.js'].includes(name.toLowerCase()));
  }
  requireValid(pos === raw.length);
  return { files, deleted: new Set(header.deleted) };
}

function createPatchStore(options) {
  const { baseId, baseVersion, userData } = options;
  requireValid(/^[a-f0-9]{64}$/.test(baseId), '缺少完整客户端标识');
  const dir = path.join(userData, 'desktop-updates', baseId);
  const stateFile = path.join(dir, 'state.json');
  const blob = patch => path.join(dir, patch.sha256 + '.patch');
  let running = baseVersion, state = {}, busy = false;

  async function save(next) {
    await atomicWrite(stateFile, JSON.stringify(next));
    state = next;
  }

  async function install(envelope, onProgress) {
    requireValid(!busy && !state.pending, '补丁已就绪或正在下载');
    const patch = descriptor(envelope, options);
    requireValid(compareVersions(patch.version, running) > 0, '补丁版本已过期');
    busy = true;
    try {
      await fs.mkdir(dir, { recursive: true });
      const partial = blob(patch) + '.part';
      await download(partial, patch, { ...options, onProgress });
      try {
        await unpack(partial, patch);
      } catch (error) {
        await fs.rm(partial, { force: true });
        throw error;
      }
      await fs.rename(partial, blob(patch));
      await save({ ...state, pending: envelope });
    } finally {
      busy = false;
    }
  }

  async function open() {
    try { state = JSON.parse(await fs.readFile(stateFile, 'utf8')) || {}; }
    catch (error) {
      if (error.code !== 'ENOENT') console.warn('更新记录不可用，使用内置资源。');
      state = {};
    }
    const { pending, active, previous } = state;
    // Consume the trial BEFORE loading. A crash, a power loss or a missing
    // lobby acknowledgement automatically preserves the last working version.
    if (pending) await save({ active, previous });
    for (const entry of [pending, active, previous]) {
      if (!entry) continue;
      let root;
      try {
        const patch = descriptor(entry, options);
        const { files, deleted } = await unpack(blob(patch), patch);
        // Never execute a mutable cached script without checking its signed source.
        root = await fs.mkdtemp(path.join(dir, 'run-'));
        for (const [name, content] of files) {
          const target = path.join(root, name);
          await fs.mkdir(path.dirname(target), { recursive: true });
          await fs.writeFile(target, content, { flag: 'wx' });
        }
        running = patch.version;
        if (entry === previous) await save({ active: previous });
        return {
          overlay: { root, files: new Set(files.keys()), deleted, version: running },
          confirm: entry === pending ? async () => {
            await save({ active: entry, previous: active });
            if (previous) try {
              const old = descriptor(previous, options);
              if (previous.release.version !== patch.version && previous.release.version !== active?.release.version)
                await fs.rm(blob(old), { force: true }).catch(() => {});
            } catch {}
          } : null
        };
      } catch (error) {
        if (root) await fs.rm(root, { recursive: true, force: true }).catch(() => {});
        console.warn('无法加载补丁，回退到上一版本：', error.message);
      }
    }
    running = baseVersion;
    if (active || previous) await save({});
    return {};
  }
  return { open, install };
}

module.exports = { createPatchStore };
