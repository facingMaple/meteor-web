// One invocation builds and verifies a cumulative patch for every currently
// supported desktop bundle. Only --publish can modify the server.
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildUpdate } from './build-update.mjs';
import { fetchPublishedEnvelope, publishUpdate, verifyPublishedUpdate } from './publish-update.mjs';
import { stageGame } from './stage-game.mjs';
import { MAX_PATCH_BYTES } from '../app/update-format.cjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const publicKeyFile = fileURLToPath(new URL('../app/update-public.pem', import.meta.url));
const checkProject = () => execFileSync(process.execPath, ['scripts/check.mjs'], { cwd: root, stdio: 'inherit' });

async function activeBases(dir, release) {
  // After the first patch, retain exactly the cohorts named in the live feed.
  // The original full release has no patches, so use its build inventories.
  const versions = new Set(release.patches.length ? release.patches.map(p => p.baseVersion) : [release.version]);
  const names = await readdir(dir).catch(error => {
    if (error.code === 'ENOENT') throw new Error('找不到完整包基准目录 ' + dir);
    throw error;
  });
  const available = new Map();
  for (const version of versions) {
    const primary = version + '.json';
    const extras = names.filter(name => name.startsWith(version + '-') && /-[a-f0-9]{64}\.json$/.test(name));
    for (const file of [primary, ...extras.sort()]) {
      if (!names.includes(file)) continue;
      const target = path.join(dir, file);
      const base = JSON.parse(await readFile(target, 'utf8'));
      if (base.version !== version || (file !== primary && file !== version + '-' + base.baseId + '.json')) {
        throw new Error('完整包基准与文件名不匹配 ' + file);
      }
      available.set(base.baseId, target);
    }
  }
  if (!release.patches.length) {
    if (!available.size) throw new Error('缺少 v' + release.version + ' 的完整包基准，请检查 ' + dir);
    return [...available.values()];
  }
  return release.patches.map(({ baseId, baseVersion }) => {
    if (!available.has(baseId)) throw new Error('缺少正在使用的完整包基准 v' + baseVersion + ' (' + baseId + ')');
    return available.get(baseId);
  });
}

export async function releasePatch({ publish = false, notes } = {}, {
  artifactsDir = path.join(root, 'artifacts'), stage = stageGame, check = checkProject,
  publicKeyPath = publicKeyFile, keyPath, fetchImpl, transport, log = console.log
} = {}) {
  log(publish ? '正在读取 linfengya.cn 上的正式版本…' : '预览模式，只读取线上版本，不上传。');
  const publicKey = await readFile(publicKeyPath);
  const online = await fetchPublishedEnvelope({ publicKey, fetchImpl });
  const current = online.release;
  const [major, minor, patch] = current.version.split('.');
  const version = [major, minor, Number(patch) + 1].join('.');
  const baselines = await activeBases(path.join(artifactsDir, 'desktop-baselines'), current);
  log('线上 v' + current.version + '，正在检查游戏代码和 ' + baselines.length + ' 份完整包基准…');
  await check();
  const output = path.join(artifactsDir, 'desktop-updates');
  const work = await mkdtemp(path.join(tmpdir(), 'meteor-release-'));
  let candidate;
  try {
    const stageDir = path.join(work, 'game');
    await stage(path.join(root, 'dist'), stageDir, true);
    // A failed build or dry run must never replace the real latest.json.
    if (publish) await mkdir(output, { recursive: true });
    candidate = await mkdtemp(path.join(publish ? output : work, '.candidate-'));
    const envelope = await buildUpdate({
      stageDir, baselines, version, out: candidate, previousRelease: current,
      notes: notes?.trim() || '游戏内容更新。下载补丁后，可在本局结束时重启游戏。', keyPath, publicKeyPath
    });
    if (!envelope) {
      if (publish) await verifyPublishedUpdate(online, { publicKey, fetchImpl });
      log('游戏内容与线上 v' + current.version + ' 一致，无需发布。');
      return { status: 'unchanged', version: current.version };
    }
    const patches = envelope.release.patches;
    if (patches.length !== baselines.length) {
      throw new Error('有客户端与本次补丁不兼容。请先准备新版完整包，再发布整包通知。');
    }
    for (const patch of patches) {
      log('完整包 v' + patch.baseVersion + ' → v' + version + '，补丁 ' + patch.bytes.toLocaleString('en-US') + ' 字节。');
      if (patch.bytes > MAX_PATCH_BYTES) {
        throw new Error('补丁超过 20 MB，未上传。请先准备新版完整包，再发布整包通知。');
      }
    }
    // publishUpdate authenticates the feed and checks all local digests before
    // sending anything. The server checks the version again under its lock.
    if (publish) log('正在校验并上传补丁，所有文件到齐后才切换版本…');
    await publishUpdate({ source: candidate, publish }, { publicKey, transport });
    if (!publish) {
      log('预览通过，未发布 v' + version + '。');
      return { status: 'preview', version };
    }
    await verifyPublishedUpdate(envelope, { publicKey, fetchImpl });
    try {
      await mkdir(path.join(output, version), { recursive: true });
      for (const { path: rel } of patches) await rename(path.join(candidate, rel), path.join(output, rel));
      await rename(path.join(candidate, 'latest.json'), path.join(output, 'latest.json'));
    } catch (error) {
      throw new Error('v' + version + ' 已上线并通过校验，但本地发布文件保存失败。' + error.message);
    }
    log('v' + version + ' 已上线。已核对官网清单签名和补丁大小。玩家可在首页左下角或「游戏设置」中点击「检查更新」。');
    return { status: 'published', version };
  } finally {
    if (candidate) await rm(candidate, { recursive: true, force: true });
    await rm(work, { recursive: true, force: true });
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    publish: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, notes: { type: 'string' },
    help: { type: 'boolean', short: 'h' }
  } });
  if (values.help) {
    console.log('node desktop/scripts/release-patch.mjs [--dry-run | --publish] [--notes "更新说明"]\n默认仅预览。--publish 自动递增线上版本号末位、签名、上传并检查官网。');
    return;
  }
  if (values.publish && values['dry-run']) throw new Error('不能同时选择预览和发布。');
  await releasePatch(values);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error('增量发布流程已停止。' + error.message, error.cause?.code || '');
    process.exitCode = 1;
  });
}
