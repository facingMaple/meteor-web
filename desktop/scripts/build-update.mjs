// Signed, cumulative updates for the shared macOS and Windows game tree.
// Only the file inventory survives a full build. No old application or ZIP is needed.
import { createHash, createPrivateKey, createPublicKey, randomUUID, sign } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createGzip } from 'node:zlib';
import format from '../app/update-format.cjs';
import updates from '../app/update-check.cjs';
import { stageGame } from './stage-game.mjs';

const { MAX_PATCH_BYTES, MAX_UNPACKED_BYTES, MAX_HEADER_BYTES, MAX_ENTRIES, FULL_URL,
  isSafeGamePath, isFullUrl, normalizeVersion, compareVersions } = format;
const root = fileURLToPath(new URL('../../', import.meta.url));
const app = path.join(root, 'desktop/app');
const digest = data => createHash('sha256').update(data).digest('hex');
const contentDigest = ({ shellId, files }) => digest(JSON.stringify({ shellId, files }));
const readJSON = async file => JSON.parse(await readFile(file, 'utf8'));
const foldedName = rel => rel.normalize('NFC').toLowerCase();

// These three shipped inventories use the same Electron, update format, public
// key and room protocol. Their own update UI and LAN server stay installed.
// Voice is optional: lx-room.js requires the native supportsRoomMicrophone flag.
// The 1.3.9 guestbook proxy changes only native routing. The game still calls
// the same /api/messages endpoints on all clients.
// In 1.4.2 network-rooms.js only splits the existing loadout rejection into
// two messages. Older LAN hosts still reject both cases with HTTP 409.
// Pin BOTH ends: changing any native file, Electron or LAN dependency makes
// the new shell ID different and requires another compatibility review.
const compatibleGameShells = new Set([
  'd3151e5ef2cb59fcfa33db821ad1b9055477d15a138fae51bb9510ad5ea57434', // 1.3.8
  '184de7a3b80f148ba45d20aff2d95450ccf7f076229ce2673fa1298433a22b21', // 1.3.9
  'f8d799a9926ca0006db1747e481fa00f03a09a59307a8b15c5a2fe8e0a7dbc81', // 1.4.2
]);
const preVoiceBases = new Set([
  'eaf2681a4fbbf0a9e4eec344848472345f10c94bb3275204e7e9ab19230501e5', // 1.3.0
  '83edf504afa489479d8e9f814142a781549247bcf57301289819f1e060e96a0b', // 1.3.2
  '67c3a1417534b076422839362e0daa424b8c11f70244e3ebbffb066a94db4c68', // 1.3.4
]);

export function canPatchGame(base, target) {
  return base.shellId === target.shellId ||
    (compatibleGameShells.has(target.shellId) && preVoiceBases.has(base.baseId));
}

// These modules also ship outside the game tree in resources/lan/dist.
export const LAN_SHARED_FILES = Object.freeze([
  'network-rules.js', 'network-rooms.js', 'native-weapon-menu.js', 'weapon-selections.js',
  'suchou-style-catalog.js', 'character-appearances.js', 'character-catalog.js', 'native-weapon-appearances.js'
]);

async function writeAtomic(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(tmp, data, { flag: 'wx' });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}

function checkVersion(version) {
  if (!version || typeof version !== 'string' || version !== normalizeVersion(version)) {
    throw new Error('请提供三段数字的版本号，例如 1.3.1');
  }
}

async function inventory(dir, shell = false) {
  const files = [], seen = new Set();
  async function walk(prefix) {
    for (const entry of await readdir(path.join(dir, prefix), { withFileTypes: true })) {
      const rel = prefix + entry.name;
      if (entry.name === '.DS_Store' || entry.name.endsWith('.miora')) continue;
      if (!isSafeGamePath(rel)) throw new Error('无效的资源路径：' + rel);
      if (!shell && /\.(?:pem|p12|pfx|key|app|asar|exe|dmg|msi|zip|apk)$/i.test(rel)) {
        throw new Error('游戏更新目录不能包含密钥或安装包：' + rel);
      }
      const folded = foldedName(rel);
      if (seen.has(folded)) throw new Error('跨平台资源路径冲突：' + rel);
      seen.add(folded);
      if (entry.isDirectory()) {
        await walk(rel + '/');
        continue;
      }
      if (!entry.isFile()) throw new Error('资源目录不能包含链接或特殊文件：' + rel);
      let bytes = await readFile(path.join(dir, rel));
      if (bytes.includes('-----BEGIN PRIVATE KEY-----')) throw new Error('不能发布签名私钥：' + rel);
      if (shell && rel === 'package.json') {
        const pkg = JSON.parse(bytes);
        delete pkg.version;
        bytes = Buffer.from(JSON.stringify(pkg));
      }
      files.push({ path: rel, bytes: bytes.length, sha256: digest(bytes) });
    }
  }
  await walk('');
  return files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

async function snapshot(stageDir, version) {
  const files = await inventory(stageDir);
  const byName = new Map(files.map(file => [file.path, file.sha256]));
  const shellId = digest(JSON.stringify({
    app: await inventory(app, true),
    electron: (await readJSON(path.join(root, 'desktop/node_modules/electron/package.json'))).version,
    server: digest(await readFile(path.join(root, 'network-server.mjs'))),
    lan: LAN_SHARED_FILES.map(name => [name, byName.get(name)])
  }));
  const data = { schema: 1, version, shellId, files };
  return { ...data, baseId: digest(JSON.stringify(data)) };
}

export async function writeBaseline(stageDir, version, outputFile) {
  checkVersion(version);
  const base = await snapshot(stageDir, version);
  await writeAtomic(outputFile, JSON.stringify(base) + '\n');
  return base;
}

async function loadBaseline(file) {
  const { schema, version, shellId, files, baseId } = await readJSON(file);
  checkVersion(version);
  if (schema !== 1 || !Array.isArray(files) || !files.every(item => isSafeGamePath(item.path)) ||
      baseId !== digest(JSON.stringify({ schema, version, shellId, files }))) {
    throw new Error('完整包的基准清单无效：' + file);
  }
  return { version, shellId, files, baseId };
}

async function pack(stageDir, base, target, out) {
  const old = new Map(base.files.map(file => [file.path, file.sha256]));
  const files = target.files.filter(file => {
    const changed = old.get(file.path) !== file.sha256;
    old.delete(file.path);
    return changed;
  });
  const deleted = [...old.keys()];
  const { version } = target, { version: baseVersion, baseId } = base;
  // A case-only rename conflicts with its own deletion on Mac and Windows.
  // The installer also requires the original game entry points to survive.
  const changed = new Set(files.map(file => foldedName(file.path)));
  if (deleted.some(name => changed.has(foldedName(name)) || /^(?:index\.html|app\.js)$/i.test(name))) return null;
  const header = Buffer.from(JSON.stringify({ schema: 1, baseVersion, baseId, version, files, deleted }) + '\n');
  if (header.length - 1 > MAX_HEADER_BYTES || files.length + deleted.length > MAX_ENTRIES ||
      files.reduce((size, file) => size + file.bytes, header.length) > MAX_UNPACKED_BYTES) return null;

  async function* payload() {
    yield header;
    for (const file of files) {
      const data = await readFile(path.join(stageDir, file.path));
      if (digest(data) !== file.sha256) throw new Error('生成补丁时资源发生变化：' + file.path);
      yield data;
    }
  }

  // Count the actual compressed transfer size, including the header. Keep at
  // most one downloadable patch in memory and never publish oversized bodies.
  const hash = createHash('sha256'), chunks = [];
  let bytes = 0;
  await pipeline(payload(), createGzip({ level: 9 }), async stream => {
    for await (const chunk of stream) {
      bytes += chunk.length;
      hash.update(chunk);
      if (bytes <= MAX_PATCH_BYTES) chunks.push(chunk);
    }
  });
  const sha256 = hash.digest('hex'), rel = version + '/' + sha256 + '.patch';
  if (bytes <= MAX_PATCH_BYTES) await writeAtomic(path.join(out, rel), Buffer.concat(chunks));
  return { baseVersion, baseId, bytes, sha256, path: rel };
}

export async function buildUpdate({
  stageDir, version, baselines = [], full = false, previousRelease,
  out = path.join(root, 'artifacts/desktop-updates'),
  keyPath = path.join(root, '.deploy/desktop-update-private.pem'),
  publicKeyPath = path.join(app, 'update-public.pem'),
  title = '桌面版 v' + version, notes = '', fullUrl = FULL_URL
}) {
  checkVersion(version);
  if (full === Boolean(baselines.length)) throw new Error('请指定 --base 清单或 --full，二选一');
  if (!isFullUrl(fullUrl)) throw new Error('完整客户端下载页必须使用本站的 HTTPS 地址');
  const target = full ? null : await snapshot(stageDir, version);
  const contentId = target && contentDigest(target);
  if (target && previousRelease?.contentId === contentId) return null;
  const bases = await Promise.all(baselines.map(loadBaseline));
  // The caller verifies the previous release signature. A full release may
  // predate content IDs. Only its primary matching baseline identifies it.
  if (target && previousRelease?.patches.length === 0) {
    const primary = bases.find(base => base.version === previousRelease.version);
    if (primary && contentDigest(primary) === contentId) return null;
  }
  for (const base of bases) {
    if (compareVersions(base.version, version) >= 0) throw new Error('补丁版本必须高于完整包版本 ' + base.version);
  }
  if (path.resolve(keyPath).startsWith(path.resolve(out) + path.sep)) throw new Error('签名私钥不能放在发布目录内');
  const key = createPrivateKey(await readFile(keyPath)), publicKey = createPublicKey(await readFile(publicKeyPath));
  if (key.asymmetricKeyType !== 'ed25519' || !createPublicKey(key).equals(publicKey)) {
    throw new Error('签名密钥与客户端的 Ed25519 公钥不匹配');
  }
  const patches = [], seen = new Set();
  for (const base of bases) {
    if (seen.has(base.baseId) || !canPatchGame(base, target)) continue;
    seen.add(base.baseId);
    const patch = await pack(stageDir, base, target, out);
    if (patch) patches.push(patch);
  }
  const release = { schema: 1, version, title, notes, publishedAt: new Date().toISOString(), fullUrl, patches };
  if (target) release.contentId = contentId;
  const data = Buffer.from(JSON.stringify(release));
  const signature = sign(null, data, key);
  const signed = { release, signature: signature.toString('base64') };
  const feed = JSON.stringify(signed) + '\n';
  updates.verifyEnvelope(signed, publicKey);
  if (Buffer.byteLength(feed) > updates.MAX_FEED_BYTES) throw new Error('更新清单过大');
  // Publish the pointer only after every downloadable payload is complete.
  await writeAtomic(path.join(out, 'latest.json'), feed);
  return signed;
}

async function main() {
  const { values } = parseArgs({ options: {
    version: { type: 'string' }, base: { type: 'string', multiple: true }, full: { type: 'boolean' },
    title: { type: 'string' }, notes: { type: 'string' }, 'full-url': { type: 'string' },
    key: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' }
  } });
  if (values.help) {
    console.log(`node desktop/scripts/build-update.mjs --version 1.3.1 --base artifacts/desktop-baselines/1.3.0.json --notes "更新说明"
--base 可重复指定多个完整包的基准清单。只提示下载完整客户端时用 --full 代替 --base。
可选 --title 标题、--full-url 本站下载页、--key 私钥文件、--out 输出目录。此命令仅生成本地文件。`);
    return;
  }
  checkVersion(values.version);
  const out = path.resolve(values.out ?? path.join(root, 'artifacts/desktop-updates'));
  if (Boolean(values.full) === Boolean(values.base?.length)) throw new Error('请指定 --base 清单或 --full，二选一');
  const stageDir = values.full ? undefined : await mkdtemp(path.join(tmpdir(), 'meteor-update-'));
  try {
    if (stageDir) await stageGame(path.join(root, 'dist'), stageDir, true);
    const { release } = await buildUpdate({
      stageDir, out, version: values.version, baselines: values.base, full: values.full,
      keyPath: values.key, title: values.title, notes: values.notes, fullUrl: values['full-url']
    });
    for (const patch of release.patches) {
      console.log('v' + patch.baseVersion, patch.bytes + ' 字节', patch.bytes <= MAX_PATCH_BYTES ? patch.path : '超过 20 MB，提示下载完整客户端');
    }
    if (values.base?.length > release.patches.length) console.log('未匹配的完整包需要下载新版客户端，请确认下载页已就绪。');
    console.log('v' + release.version, release.patches.length ? '更新清单' : '完整客户端更新通知', path.join(out, 'latest.json'));
  } finally {
    if (stageDir) await rm(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
