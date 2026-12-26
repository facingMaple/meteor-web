// Builds the offline desktop clients (macOS arm64/x64 + Windows x64) into
// <repo>/Windows_Mac. Usage:
//   ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node build.mjs
//   node build.mjs --targets=darwin-arm64,win32-x64 --no-zip --keep-stage
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const APP_DIR = path.join(HERE, 'app');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_ROOT = path.join(ROOT, 'Windows_Mac');
const debuggerFiles = ['tools.js', 'tools.css', 'playback.js', 'orbit.js', 'orbit-panel.js']
  .map(name => 'debugger/' + name);
const BUILD_DIR = path.join(HERE, 'build');
const STAGE_DIR = path.join(BUILD_DIR, 'game');
const LAN_DIR = path.join(BUILD_DIR, 'lan');
const RAW_DIR = path.join(BUILD_DIR, 'raw');
const ASSETS_DIR = path.join(APP_DIR, 'assets');
const RELEASES_DIR = path.join(OUT_ROOT, 'GitHub-Releases');

const APP_NAME = '流星蝴蝶剑-2027重制版';
const APP_ID = 'cn.linfengya.meteor-sword';

const args = new Map(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.length ? rest.join('=') : 'true'];
}));
const ALL_TARGETS = ['darwin-arm64', 'darwin-x64', 'win32-x64'];
const targets = (args.get('targets') || ALL_TARGETS.join(',')).split(',').map((item) => item.trim()).filter(Boolean);
const makeZips = !args.has('no-zip');
const keepStage = args.has('keep-stage');
const skipStage = args.has('skip-stage');

const appPkg = JSON.parse(await fsp.readFile(path.join(APP_DIR, 'package.json'), 'utf8'));
const VERSION = appPkg.version;

// Mirrors scripts/private-runtime-files.json (authoring files never ship) plus
// desktop-only exclusions: precompressed sidecars (the local server sends the
// originals), source maps and standalone lab pages.
const EXCLUDED = [
  /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i,
  /(^|\/)(\.git|\.svn|work|evidence|source-models|authoring|debugger)(\/|$)/i,
  /\.(pmx|pmd|blend\d*|fbx|obj|mtl|max|ma|mb|c4d|psd|psb|kra|xcf|zip|7z|rar|tar|bak|backup|tap|log)$/i,
  /\.pre-[^/]+$|(~|\.swp)$/i,
  /^assets\/original\/characters\/preview\.html$/i,
  /^(performance-lab|pose-lab)\.html$/i,
  /\.(map|miora)$/i,
];

function log(message) {
  console.log(`[build] ${message}`);
}

function formatBytes(bytes) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${(bytes / 1e3).toFixed(1)} KB`;
}

async function collectRuntimeFiles() {
  const files = [];
  let bytes = 0;
  async function walk(dir) {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(DIST_DIR, abs).split(path.sep).join('/');
      if (EXCLUDED.some((pattern) => pattern.test(rel))) continue;
      if (entry.isDirectory()) {
        await walk(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      if (/\.(gz|br)$/i.test(rel)) {
        // Keep compressed-only runtime data (e.g. character.v1.ambpack.gz) and
        // drop precompress sidecars whose original file is shipped.
        const base = abs.replace(/\.(gz|br)$/i, '');
        if (fs.existsSync(base)) continue;
      }
      const stat = await fsp.stat(abs);
      files.push(rel);
      bytes += stat.size;
    }
  }
  await walk(DIST_DIR);
  // The directory stays excluded. Only these runtime files may be added.
  for (const rel of debuggerFiles) {
    const stat = await fsp.lstat(path.join(DIST_DIR, rel)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      throw new Error('缺少开发者模式运行文件 dist/' + rel + '，请检查本地 dist/debugger 目录。');
    });
    if (!stat.isFile()) throw new Error('无效的开发者模式运行文件 ' + rel);
    files.push(rel);
    bytes += stat.size;
  }
  files.sort();
  return { files, bytes };
}

async function stageGame(files) {
  await fsp.rm(STAGE_DIR, { recursive: true, force: true });
  await fsp.mkdir(STAGE_DIR, { recursive: true });
  let cursor = 0;
  let copied = 0;
  const workers = Array.from({ length: 12 }, async () => {
    while (cursor < files.length) {
      const rel = files[cursor];
      cursor += 1;
      const source = path.join(DIST_DIR, ...rel.split('/'));
      const destination = path.join(STAGE_DIR, ...rel.split('/'));
      await fsp.mkdir(path.dirname(destination), { recursive: true });
      await fsp.copyFile(source, destination);
      copied += 1;
      if (copied % 1500 === 0) log(`  staged ${copied}/${files.length}`);
    }
  });
  await Promise.all(workers);
  return STAGE_DIR;
}

async function verifyStage() {
  // Verify even when reusing a previous build with --skip-stage.
  const forbidden = [];
  async function check(dir) {
    for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(STAGE_DIR, abs).split(path.sep).join('/');
      if (entry.isDirectory() && rel === 'debugger') { await check(abs); continue; }
      if (entry.isFile() && debuggerFiles.includes(rel)) continue;
      if (/\.(pmx|pmd|blend\d*|fbx|obj|mtl|max|psd|psb|kra|xcf|miora|swp|bak|log|map)$/i.test(rel) || /(^|\/)(debugger|\.DS_Store)(\/|$)/.test(rel) || /(^|\/)\.DS_Store$/.test(rel)) forbidden.push(rel);
      if (entry.isDirectory()) await check(abs);
    }
  }
  await check(STAGE_DIR);
  if (forbidden.length) throw new Error(`Staging contains excluded files: ${forbidden.slice(0, 5).join(', ')}`);
  for (const rel of debuggerFiles) await fsp.access(path.join(STAGE_DIR, rel));
}

function run(command, commandArgs, options = {}) {
  return execFileSync(command, commandArgs, { stdio: options.stdio || 'pipe', cwd: options.cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function deployPathFor(platform, arch) {
  if (platform === 'darwin') return path.join(OUT_ROOT, arch === 'arm64' ? 'macOS · Apple 芯片' : 'macOS · Intel 芯片');
  return path.join(OUT_ROOT, 'Windows-x64');
}

function zipNameFor(platform, arch) {
  if (platform === 'darwin') {
    const chip = arch === 'arm64' ? 'Mac Apple芯片' : 'Mac Intel芯片';
    return `${APP_NAME}-${VERSION}-${chip}.zip`;
  }
  return `${APP_NAME}-${VERSION}-win-${arch}-portable.zip`;
}

async function buildTarget(target) {
  const [platform, arch] = target.split('-');
  const started = Date.now();
  log(`打包 ${platform}/${arch} …`);
  const rawOut = path.join(RAW_DIR, `${platform}-${arch}`);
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

  const deployDir = deployPathFor(platform, arch);
  await fsp.rm(deployDir, { recursive: true, force: true });
  await fsp.mkdir(deployDir, { recursive: true });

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
    const destination = path.join(deployDir, `${APP_NAME}.app`);
    run('ditto', [appBundle, destination]);
    // The copied bundle must stay valid.
    run('codesign', ['--verify', '--deep', '--strict', destination]);
  } else {
    // On Windows the packager output folder itself is the application folder.
    const sourceDir = rawApp;
    const executable = path.join(sourceDir, `${APP_NAME}.exe`);
    const gameIndex = path.join(sourceDir, 'resources', 'game', 'index.html');
    if (!fs.existsSync(executable)) throw new Error(`未找到打包后的程序：${executable}`);
    if (!fs.existsSync(gameIndex)) throw new Error(`程序缺少离线资源：${gameIndex}`);
    const destination = path.join(deployDir, APP_NAME);
    await fsp.mkdir(destination, { recursive: true });
    run('cp', ['-R', `${sourceDir}/.`, destination]);
    await fsp.copyFile(path.join(HERE, 'usage', 'windows.txt'), path.join(destination, '使用说明.txt'));
  }
  log(`  完成 ${target} → ${path.relative(ROOT, deployDir)}（${((Date.now() - started) / 1000).toFixed(1)}s）`);
  return { platform, arch, deployDir };
}

async function zipDarwin(built) {
  const fsName = `${APP_NAME}.app`;
  const zipPath = path.join(RELEASES_DIR, zipNameFor('darwin', built.arch));
  const full = path.join(built.deployDir, fsName);
  log(`压缩 ${path.basename(zipPath)} …`);
  await fsp.rm(zipPath, { force: true });
  // 用 Python zip 写入 UTF-8 文件名标记、保留可执行位与符号链接；
  // ditto 生成的 zip 不写 UTF-8 标记，中文文件名在非 Finder 工具里会乱码。
  const script = path.join(HERE, 'scripts', 'zip_dir.py');
  run('python3', [script, full, zipPath, fsName], { stdio: 'inherit' });
  return zipPath;
}

async function zipWindows(built) {
  const zipPath = path.join(RELEASES_DIR, zipNameFor('win32', built.arch));
  const full = path.join(built.deployDir, APP_NAME);
  log(`压缩 ${path.basename(zipPath)} …`);
  await fsp.rm(zipPath, { force: true });
  const script = path.join(HERE, 'scripts', 'zip_dir.py');
  run('python3', [script, full, zipPath, APP_NAME], { stdio: 'inherit' });
  return zipPath;
}

async function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });
}

async function main() {
  log(`版本 ${VERSION} · 目标 ${targets.join(', ')} · Electron ${JSON.parse(await fsp.readFile(path.join(HERE, 'node_modules', 'electron', 'package.json'), 'utf8')).version}`);
  await fsp.mkdir(OUT_ROOT, { recursive: true });
  await fsp.mkdir(RAW_DIR, { recursive: true });

  if (!skipStage || !fs.existsSync(path.join(STAGE_DIR, 'index.html'))) {
    log('整理离线游戏资源（包含开发者模式，排除工程文件、开发预览与压缩副本）…');
    const { files, bytes } = await collectRuntimeFiles();
    log(`  运行时文件 ${files.length} 个，共 ${formatBytes(bytes)}`);
    await stageGame(files);
  } else {
    log(`复用已整理的资源目录 ${path.relative(ROOT, STAGE_DIR)}`);
  }

  await verifyStage();
  // Keep the room server outside the static game tree. Copy its shared ESM
  // dependencies from the same snapshot as the renderer.
  await fsp.rm(LAN_DIR, {recursive:true, force:true});
  await fsp.mkdir(path.join(LAN_DIR, 'dist'), {recursive:true});
  await fsp.writeFile(path.join(LAN_DIR, 'package.json'), '{"type":"module"}');
  await fsp.copyFile(path.join(ROOT, 'network-server.mjs'),path.join(LAN_DIR,'network-server.mjs'));
  for (const name of ['network-rules.js','network-rooms.js','native-weapon-menu.js','weapon-selections.js','suchou-style-catalog.js','character-appearances.js','character-catalog.js','native-weapon-appearances.js']) {
    await fsp.copyFile(path.join(STAGE_DIR,name),path.join(LAN_DIR,'dist',name));
  }
  const built = [];
  for (const target of targets) built.push(await buildTarget(target));

  if (makeZips) {
    await fsp.mkdir(RELEASES_DIR, { recursive: true });
    for (const item of built) {
      if (item.platform === 'darwin') await zipDarwin(item);
      else await zipWindows(item);
    }
    const zipFiles = (await fsp.readdir(RELEASES_DIR)).filter((name) => name.endsWith('.zip')).sort();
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
