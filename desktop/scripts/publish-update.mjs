// Verify exactly the files named by the signed feed. Stream those bytes over
// SSH so no directory, signing key or unrelated artifact is ever copied.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import updates from '../app/update-check.cjs';
import format from '../app/update-format.cjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const destination = '/var/www/meteor-web/desktop-updates';
const { DEFAULT_FEED, MAX_PATCH_BYTES } = format;
const { MAX_FEED_BYTES } = updates;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function requestOptions(method) {
  return {
    method, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
    headers: { 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity' }
  };
}

export async function fetchPublishedEnvelope({ publicKey, fetchImpl = globalThis.fetch } = {}) {
  const response = await fetchImpl(DEFAULT_FEED, requestOptions('GET'));
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new Error('官网更新清单返回 HTTP ' + response.status);
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    if ((bytes += chunk.length) > MAX_FEED_BYTES) throw new Error('官网更新清单过大');
    chunks.push(chunk);
  }
  const envelope = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  updates.verifyEnvelope(envelope, publicKey);
  return envelope;
}

export async function verifyPublishedUpdate(envelope, { publicKey, fetchImpl = globalThis.fetch } = {}) {
  try {
    const online = await fetchPublishedEnvelope({ publicKey, fetchImpl });
    if (!isDeepStrictEqual(online, envelope)) throw new Error('官网更新清单与本次发布内容不一致');
    // The SSH receiver already verified each SHA-256. Confirm that Nginx
    // exposes the matching size without downloading the whole patch again.
    for (const patch of online.release.patches) {
      if (patch.bytes > MAX_PATCH_BYTES) continue;
      const url = new URL(patch.path, DEFAULT_FEED).href;
      const response = await fetchImpl(url, requestOptions('HEAD'));
      if (response.status !== 200) throw new Error(patch.path + ' 返回 HTTP ' + response.status);
      if (response.headers.get('content-length') !== String(patch.bytes)) {
        throw new Error(patch.path + ' 的下载大小与清单不符');
      }
    }
    return online;
  } catch (error) {
    throw new Error('更新已提交，官网验证失败，请先核实线上状态。' + error.message, { cause: error });
  }
}

// Python 3.6 on the target. Recheck the current version under a directory
// lock on every operation, including the final atomic switch. A publisher
// interrupted between calls can retry without uploading verified blobs.
export const receiver = String.raw`
import fcntl, hashlib, json, os, re, sys, tempfile
root, action, expected = sys.argv[1:]
stream = sys.stdin.buffer
line = stream.readline(${MAX_FEED_BYTES} + 1)
if len(line) > ${MAX_FEED_BYTES} or hashlib.sha256(line).hexdigest() != expected:
    sys.exit('Feed checksum mismatch')
envelope = json.loads(line.decode('utf-8'))
release = envelope['release']
version = release['version']

def version_tuple(value):
    if not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', value):
        sys.exit('Invalid release version')
    return tuple(map(int, value.split('.')))

def read(name, limit):
    if not os.path.lexists(name):
        return None
    if os.path.islink(name) or not os.path.isfile(name):
        sys.exit('Invalid release file')
    with open(name, 'rb') as f:
        return f.read(limit + 1)

def check(blob, key):
    if len(blob) != patches[key] or hashlib.sha256(blob).hexdigest() != key:
        sys.exit('Patch checksum mismatch: ' + key)

def store(name, blob, replace=False):
    fd, tmp = tempfile.mkstemp(prefix='.incoming-', dir=os.path.dirname(name))
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(blob)
            f.flush()
            os.fsync(f.fileno())
            os.fchmod(f.fileno(), 0o644)
        if replace:
            os.replace(tmp, name)
        else:
            os.link(tmp, name)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)

new = version_tuple(version)
patches = {p['sha256']: p['bytes'] for p in release['patches'] if p['bytes'] <= ${MAX_PATCH_BYTES}}
if not all(re.fullmatch('[0-9a-f]{64}', key) for key in patches):
    sys.exit('Invalid patch name')
if action in patches:
    payload = stream.read(patches[action] + 1)
    check(payload, action)
elif action not in ('check', 'commit'):
    sys.exit('Unknown action')

folder = os.path.join(root, version)
latest = os.path.join(root, 'latest.json')
if os.path.islink(root) or os.path.islink(folder):
    sys.exit('Invalid release directory')
os.umask(0o022)
os.makedirs(root, exist_ok=True)
lock = os.open(root, os.O_RDONLY | os.O_DIRECTORY)
fcntl.flock(lock, fcntl.LOCK_EX)
old = read(latest, ${MAX_FEED_BYTES})
current = None
if old is not None:
    if len(old) > ${MAX_FEED_BYTES}:
        sys.exit('Current feed too large')
    current = json.loads(old.decode('utf-8'))
    previous = version_tuple(current['release']['version'])
    if previous > new:
        sys.exit('Refusing a downgrade')
    if previous == new and current != envelope:
        sys.exit('Different release already exists for this version')

missing = []
for key in ([action] if action in patches else patches):
    name = os.path.join(folder, key + '.patch')
    existing = read(name, patches[key])
    if existing is not None:
        check(existing, key)
    elif key == action:
        os.makedirs(folder, exist_ok=True)
        store(name, payload)
    else:
        missing.append(key)
if action == 'check':
    print(json.dumps(missing))
elif action == 'commit':
    if missing:
        sys.exit('Missing patch, feed left unchanged')
    if current != envelope:
        store(latest, line, replace=True)
`;

function send(host, identity, action, hash, input) {
  // Only the fixed program, a validated digest/action and a constant directory
  // go into the remote command. All release data travels via stdin.
  const command = "python3 -c '" + receiver.replaceAll("'", "'\\''") + "' " + destination + ' ' + action + ' ' + hash;
  const result = spawnSync('ssh', [
    '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=yes',
    '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3',
    '-i', path.resolve(identity), '--', host, command
  ], { input, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || '补丁上传失败');
  return result.stdout;
}

async function load(source, name, limit) {
  const file = path.join(source, name);
  const info = await lstat(file);
  if (!info.isFile() || (await realpath(file)) !== file || info.size > limit) {
    throw new Error('资源不是普通文件、路径含链接或文件过大 ' + name);
  }
  return readFile(file);
}

async function patchBytes(source, patch) {
  const data = await load(source, patch.path, MAX_PATCH_BYTES);
  if (data.length !== patch.bytes || digest(data) !== patch.sha256) throw new Error('补丁校验失败 ' + patch.path);
  return data;
}

export async function publishUpdate({
  source = path.join(root, 'artifacts/desktop-updates'),
  host = 'root@43.142.241.129', identity = path.join(root, '.deploy/fengfengMac.pem'), publish = false
} = {}, { publicKey, transport = send } = {}) {
  if (!/^(?:[\w.-]+@)?[\w][\w.-]*$/.test(host) || host.startsWith('-')) throw new Error('无效的 SSH 主机名');
  source = await realpath(source);
  const raw = await load(source, 'latest.json', MAX_FEED_BYTES);
  const envelope = JSON.parse(raw.toString('utf8'));
  const release = updates.verifyEnvelope(envelope, publicKey);
  const feed = Buffer.from(JSON.stringify({ release, signature: envelope.signature }) + '\n');
  if (feed.length > MAX_FEED_BYTES) throw new Error('更新清单过大');
  const patches = new Map();
  for (const patch of release.patches) {
    if (patch.bytes > MAX_PATCH_BYTES) continue; // Full-client notice only.
    await patchBytes(source, patch);
    patches.set(patch.sha256, patch);
  }
  const result = { version: release.version, patches: patches.size, uploaded: 0, published: false };
  if (publish !== true) return result;

  const hash = digest(feed);
  const run = (action, input = feed) => transport(host, identity, action, hash, input);
  const missing = new Set(JSON.parse(run('check')));
  for (const [sha256, patch] of patches) {
    if (!missing.has(sha256)) continue;
    run(sha256, Buffer.concat([feed, await patchBytes(source, patch)]));
    result.uploaded++;
  }
  run('commit');
  result.published = true;
  return result;
}

async function main() {
  const { values } = parseArgs({ options: {
    source: { type: 'string' }, host: { type: 'string' }, identity: { type: 'string' },
    publish: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' }
  } });
  if (values.help) {
    console.log('node desktop/scripts/publish-update.mjs [--source 目录] [--host 用户@主机] [--identity SSH密钥] [--publish]\n默认仅在本地校验，指定 --publish 才会上传补丁并切换 latest.json。');
    return;
  }
  if (values.publish && values['dry-run']) throw new Error('--dry-run 和 --publish 不能同时使用');
  const { version, patches, uploaded, published } = await publishUpdate(values);
  console.log('v' + version, '已验证补丁', patches, '个。', published ? '已上传 ' + uploaded + ' 个并确认线上清单。' : '仅本地校验，未连接服务器。');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
