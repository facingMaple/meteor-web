// Builds the offline desktop clients (macOS arm64/x64 + Windows x64) into
// <repo>/Windows_Mac. Usage:
//   ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node build.mjs
//   node build.mjs --targets=darwin-arm64 --no-zip
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { pruneReplacedZips } from './scripts/release-files.mjs';
import { writeBaseline, LAN_SHARED_FILES } from './scripts/build-update.mjs';
import { stageGame, verifyGame } from './scripts/stage-game.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const APP_DIR = path.join(HERE, 'app');
const DIST_DIR = path.join(ROOT, 'dist');
// Keep a local test release separate from the signed/published output.
const OUT_ROOT = process.argv.includes('--local') ? path.join(ROOT, 'artifacts', 'compact', 'desktop') : path.join(ROOT, 'Windows_Mac');
const BUILD_DIR = path.join(HERE, 'build');
const STAGE_DIR = path.join(BUILD_DIR, 'game');
const LAN_DIR = path.join(BUILD_DIR, 'lan');
const RAW_DIR = path.join(BUILD_DIR, 'raw');
const ASSETS_DIR = path.join(APP_DIR, 'assets');
const RELEASES_DIR = path.join(OUT_ROOT, 'GitHub-Releases');

const APP_ID = 'cn.linfengya.meteor-sword';

const args = new Map(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.length ? rest.join('=') : 'true'];
}));
const LOCAL_APP = 'darwin-arm64';
const ALL_TARGETS = [LOCAL_APP, 'darwin-x64', 'win32-x64'];
const requested = (args.get('targets') || ALL_TARGETS.join(',')).split(',').map(item => item.trim()).filter(Boolean);
const makeZips = !args.has('no-zip');
const targets = requested.filter(target => makeZips || target === LOCAL_APP);
const keepStage = args.has('keep-stage');
const skipStage = args.has('skip-stage');

const { productName: APP_NAME, version: VERSION } = JSON.parse(await fsp.readFile(path.join(APP_DIR, 'package.json'), 'utf8'));

function log(message) {
  console.log(`[build] ${message}`);
}

function formatBytes(bytes) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${(bytes / 1e3).toFixed(1)} KB`;
}

function run(command, commandArgs, options = {}) {
  return execFileSync(command, commandArgs, { stdio: options.stdio || 'pipe', cwd: options.cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

// Mark the generated items themselves. The release directory also contains handwritten notes.
function excludeFromTimeMachine(item) {
  if (process.platform !== 'darwin') return;
  try {
    run('/usr/bin/tmutil', ['addexclusion', item]);
  } catch (error) {
    console.warn(`[build] Time Machine 未能排除 ${item}：${error.message}`);
  }
}

function zipNameFor(platform, arch) {
  if (platform === 'darwin') {
    const chip = arch === 'arm64' ? 'Mac Apple芯片' : 'Mac Intel芯片';
    return `${APP_NAME}-${VERSION}-${chip}.zip`;
  }
  return `${APP_NAME}-${VERSION}-win-${arch}-portable.zip`;
}

async function buildTarget(target, rawOut) {
  const [platform, arch] = target.split('-');
  log(`打包 ${platform}/${arch} …`);
  await fsp.rm(rawOut, { recursive: true, force: true });
  await fsp.mkdir(rawOut, { recursive: true });

  const electronVersion = JSON.parse(await fsp.readFile(path.join(HERE, 'node_modules', 'electron', 'package.json'), 'utf8')).version;
  const options = {
    dir: APP_DIR,
    out: rawOut,
    name: APP_NAME,
    executableName: APP_NAME,
    electronVersion,
    appVersion: VERSION,
    platform,
    arch,
    overwrite: true,
    asar: false,
    prune: true,
    quiet: true,
    // 预览面板会生成 *.miora 索引，Finder/系统会产生 .DS_Store，都不应打进客户端。
    ignore: [/\.miora$/i, /(^|\/)\.DS_Store$/i],
    extraResource: [STAGE_DIR, LAN_DIR],
    appCopyright: `Copyright © ${new Date().getFullYear()} facingMaple`,
  };
  // Allow offline builds to reuse the exact Electron archives from the cache.
  if (process.env.ELECTRON_ZIP_DIR) {
    options.electronZipDir = path.resolve(process.env.ELECTRON_ZIP_DIR);
    const zip = `electron-v${electronVersion}-${platform}-${arch}.zip`;
    const sums = JSON.parse(await fsp.readFile(path.join(HERE, 'node_modules/electron/checksums.json'), 'utf8'));
    if (sums[zip] !== await sha256(path.join(options.electronZipDir, zip))) {
      throw new Error('Electron 校验失败 ' + zip);
    }
  }
  if (platform === 'darwin') {
    Object.assign(options, {
      icon: path.join(ASSETS_DIR, 'icon.icns'),
      appBundleId: APP_ID,
      appCategoryType: 'public.app-category.games',
      extendInfo: {
        CFBundleDisplayName: APP_NAME,
        CFBundleName: APP_NAME,
        LSApplicationCategoryType: 'public.app-category.games',
        NSHighResolutionCapable: true,
        NSLocalNetworkUsageDescription: '在局域网中发现、创建和加入游戏房间，与同网玩家对战。',
        NSMicrophoneUsageDescription: '开启房间语音后，使用麦克风与同房间的玩家通话。',
        LSMinimumSystemVersion: '11.0',
        NSHumanReadableCopyright: `Copyright © ${new Date().getFullYear()} facingMaple`,
      },
    });
  } else {
    Object.assign(options, {
      icon: path.join(ASSETS_DIR, 'icon.ico'),
      win32metadata: {
        CompanyName: 'facingMaple',
        FileDescription: `${APP_NAME} 桌面离线版`,
        ProductName: APP_NAME,
        InternalName: 'MeteorSword',
        OriginalFilename: `${APP_NAME}.exe`,
        ShortCutName: APP_NAME,
      },
    });
  }
  const [rawApp] = await packager(options);
  log(`  raw: ${path.relative(ROOT, rawApp)}`);

  if (platform === 'darwin') {
    const appBundle = path.join(rawApp, `${APP_NAME}.app`);
    if (!fs.existsSync(path.join(appBundle, 'Contents', 'MacOS', APP_NAME))) {
      throw new Error(`未找到打包后的应用：${appBundle}`);
    }
    const gameIndex = path.join(appBundle, 'Contents', 'Resources', 'game', 'index.html');
    if (!fs.existsSync(gameIndex)) throw new Error(`应用缺少离线资源：${gameIndex}`);
    // Ad-hoc signature: required for Apple Silicon and keeps the bundle
    // internally consistent after renaming / adding resources.
    run('xattr', ['-cr', appBundle]);
    log('  临时签名（ad-hoc）…');
    run('codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', appBundle]);
    run('codesign', ['--verify', '--deep', '--strict', appBundle]);
    if (target !== LOCAL_APP) return appBundle;

    const deployDir = path.join(OUT_ROOT, 'macOS · Apple 芯片');
    await fsp.rm(deployDir, { recursive: true, force: true });
    await fsp.mkdir(deployDir, { recursive: true });
    excludeFromTimeMachine(deployDir);
    const destination = path.join(deployDir, `${APP_NAME}.app`);
    run('ditto', [appBundle, destination]);
    // The copied bundle must stay valid.
    run('codesign', ['--verify', '--deep', '--strict', destination]);
    log(`本机应用：${destination}`);
    return destination;
  }

  const executable = path.join(rawApp, `${APP_NAME}.exe`);
  const gameIndex = path.join(rawApp, 'resources', 'game', 'index.html');
  if (!fs.existsSync(executable)) throw new Error(`未找到打包后的程序：${executable}`);
  if (!fs.existsSync(gameIndex)) throw new Error(`程序缺少离线资源：${gameIndex}`);
  await fsp.copyFile(path.join(HERE, 'usage', 'windows.txt'), path.join(rawApp, '使用说明.txt'));
  return rawApp;
}

function zipTarget(target, source, pending) {
  const [platform, arch] = target.split('-');
  const folder = platform === 'darwin' ? `${APP_NAME}.app` : APP_NAME;
  const name = zipNameFor(platform, arch);
  const staged = path.join(pending, name);
  log(`压缩 ${name} …`);
  // Keep the in-progress ZIP under the excluded build tree until compression succeeds.
  const script = path.join(HERE, 'scripts', 'zip_dir.py');
  run('python3', [script, source, staged, folder], { stdio: 'inherit' });
  return name;
}

async function buildTargets() {
  const rebuilt = new Set();
  const pending = makeZips ? await fsp.mkdtemp(path.join(RAW_DIR, 'zips-')) : null;
  try {
    for (const target of targets) {
      const rawOut = path.join(RAW_DIR, target);
      try {
        const source = await buildTarget(target, rawOut);
        if (makeZips) rebuilt.add(zipTarget(target, source, pending));
      } finally {
        // Release each temporary client before starting the next platform.
        if (!keepStage || target !== LOCAL_APP) await fsp.rm(rawOut, { recursive: true, force: true });
      }
    }
    if (makeZips) await fsp.mkdir(RELEASES_DIR, { recursive: true });
    for (const name of rebuilt) {
      const destination = path.join(RELEASES_DIR, name);
      await fsp.rename(path.join(pending, name), destination);
      excludeFromTimeMachine(destination);
      log(`发布包：${destination}`);
    }
    return rebuilt;
  } finally {
    // If a later target fails, don't leave earlier ZIPs in the build tree.
    if (pending) await fsp.rm(pending, { recursive: true, force: true });
  }
}

async function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });
}

async function main() {
  for (const target of requested) {
    if (!ALL_TARGETS.includes(target)) throw new Error(`未知打包目标：${target}`);
  }
  if (!args.has('stage-only') && requested.length !== targets.length) {
    log('--no-zip 只保留 Apple 芯片版应用，跳过仅生成 ZIP 的 Intel 和 Windows 目标。');
    if (!targets.length) return;
  }
  log(`版本 ${VERSION} · 目标 ${targets.join(', ')} · Electron ${JSON.parse(await fsp.readFile(path.join(HERE, 'node_modules', 'electron', 'package.json'), 'utf8')).version}`);
  await fsp.mkdir(OUT_ROOT, { recursive: true });
  await fsp.mkdir(RAW_DIR, { recursive: true });
  excludeFromTimeMachine(BUILD_DIR);

  const reuse = skipStage && fs.existsSync(path.join(STAGE_DIR, 'index.html'));
  if (!reuse) await fsp.rm(STAGE_DIR, {recursive:true, force:true});
  log(reuse ? '检查已有的离线游戏目录…' : '整理离线游戏资源，校验无损压缩后的人物模型…');
  const game = await (reuse ? verifyGame : stageGame)(DIST_DIR, STAGE_DIR, true);
  log(`游戏数据 ${game.files} 个文件，${formatBytes(game.bytes)}，已校验 ${game.packed} 个压缩模型或适配文件`);
  if (args.has('stage-only')) return;
  // Keep the room server outside the static game tree. Copy its shared ESM
  // dependencies from the same snapshot as the renderer.
  await fsp.rm(LAN_DIR, {recursive:true, force:true});
  await fsp.mkdir(path.join(LAN_DIR, 'dist'), {recursive:true});
  await fsp.writeFile(path.join(LAN_DIR, 'package.json'), '{"type":"module"}');
  await fsp.copyFile(path.join(ROOT, 'network-server.mjs'),path.join(LAN_DIR,'network-server.mjs'));
  for (const name of LAN_SHARED_FILES) {
    await fsp.copyFile(path.join(STAGE_DIR,name),path.join(LAN_DIR,'dist',name));
  }
  // Bind the three packages to the exact same staged game and shell. Only
  // the identifier is shipped. The release tool keeps hashes, never old binaries.
  const baseline = path.join(BUILD_DIR, 'baseline.json');
  const { baseId } = await writeBaseline(STAGE_DIR, VERSION, baseline);
  await fsp.writeFile(path.join(LAN_DIR, 'update-base.json'), JSON.stringify({ version: VERSION, baseId }));
  const rebuilt = await buildTargets();
  if (rebuilt.size && !args.has('local')) {
    const bases = path.join(ROOT, 'artifacts', 'desktop-baselines');
    await fsp.mkdir(bases, { recursive: true });
    // A same-version rebuild can differ from installers already in players'
    // hands. Never lose the earlier inventory, even on a partial rebuild.
    let dest = path.join(bases, VERSION + '.json');
    try {
      await fsp.copyFile(baseline, dest, fs.constants.COPYFILE_EXCL);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const original = await fsp.readFile(dest);
      if (!original.equals(await fsp.readFile(baseline))) {
        dest = path.join(bases, VERSION + '-' + baseId + '.json');
        await fsp.rename(baseline, dest);
        log('同一版本存在不同资源，请为已分发的每个基准分别指定 --base。');
      }
    }
    await fsp.rm(baseline, { force: true });
    log('增量更新基准清单：' + dest);
  } else {
    await fsp.rm(baseline, { force: true });
  }

  if (makeZips) {
    const releaseNames = new Set(ALL_TARGETS.map(target => zipNameFor(...target.split('-'))));
    const zipFiles = (await fsp.readdir(RELEASES_DIR)).filter(name => releaseNames.has(name)).sort();
    const lines = [];
    const manifest = [];
    for (const name of zipFiles) {
      const abs = path.join(RELEASES_DIR, name);
      const digest = await sha256(abs);
      const { size } = await fsp.stat(abs);
      lines.push(`${digest}  ${name}`);
      manifest.push({ name, bytes: size, sha256: digest });
    }
    await fsp.writeFile(path.join(RELEASES_DIR, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`);
    await fsp.writeFile(path.join(RELEASES_DIR, 'artifacts.json'), `${JSON.stringify({ version: VERSION, tag: `desktop-v${VERSION}`, artifacts: manifest }, null, 2)}\n`);
    for (const item of manifest) log(`  ${item.name}  ${formatBytes(item.bytes)}  sha256 ${item.sha256.slice(0, 12)}…`);
    // A partial build must leave the other platforms' last releases untouched.
    const replacements = manifest.filter(item => rebuilt.has(item.name) && item.bytes > 0);
    const removed = args.has('preserve-releases') ? [] : await pruneReplacedZips(RELEASES_DIR, APP_NAME, VERSION, replacements);
    for (const name of removed) log(`已清理旧版桌面包 ${name}`);
  }

  if (!keepStage) {
    await fsp.rm(LAN_DIR, { recursive:true, force:true });
    await fsp.rm(RAW_DIR, { recursive: true, force: true });
    if (!args.has('keep-game')) await fsp.rm(STAGE_DIR, { recursive: true, force: true });
    try {
      const rest = await fsp.readdir(BUILD_DIR);
      if (!rest.length) await fsp.rm(BUILD_DIR, { recursive: true, force: true });
    } catch {}
  }
  log('全部完成。');
}

await main();
