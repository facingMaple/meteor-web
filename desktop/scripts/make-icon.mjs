// Derive the desktop and web icons from the same full-bleed art.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, '..', 'app', 'assets');
const webIcons = path.resolve(here, '..', '..', 'dist', 'assets', 'icons');
const source = path.join(assets, 'icon-source.png');
const html = pathToFileURL(path.join(here, 'icon.html')).href;
const chrome = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].find(candidate => candidate && fs.existsSync(candidate));
if (!chrome) throw new Error('找不到 Chrome/Chromium，可用 CHROME_PATH 指定');

function verifyPng(file, px) {
  const data = fs.readFileSync(file);
  if (data.length < 24 || data.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      data.readUInt32BE(16) !== data.readUInt32BE(20) || (px && data.readUInt32BE(16) !== px)) {
    throw new Error('图标不是预期尺寸的方形 PNG ' + path.basename(file));
  }
  return data;
}

verifyPng(source);
const work = fs.mkdtempSync(path.join(here, '.icon-work-'));
function render(file, target = '') {
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--disable-background-networking', '--disable-component-update',
    '--user-data-dir=' + path.join(work, 'chrome'),
    '--default-background-color=00000000', '--force-device-scale-factor=1',
    '--window-size=1024,1024', '--screenshot=' + file, html + target,
  ], { stdio: 'pipe', timeout: 30000 });
  if (verifyPng(file, 1024).length < 20000) throw new Error('图标渲染失败 ' + path.basename(file));
}

function resize(input, px, output) {
  execFileSync('sips', ['-z', String(px), String(px), input, '--out', output], { stdio: 'pipe' });
  return verifyPng(output, px);
}

function makeMacIcon(png) {
  const iconset = path.join(work, 'app.iconset');
  fs.mkdirSync(iconset);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const name = 'icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png';
      resize(png, size * scale, path.join(iconset, name));
    }
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(work, 'icon.icns')], { stdio: 'pipe' });
}

// ICO with independently scaled PNG frames for Explorer and the taskbar.
function makeWindowsIcon(png) {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const frames = sizes.map((px, index) => {
    const file = path.join(work, px + '.png');
    const data = resize(png, px, file);
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = px === 256 ? 0 : px;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
    return data;
  });
  fs.writeFileSync(path.join(work, 'icon.ico'), Buffer.concat([header, ...frames]));
}

try {
  const mac = path.join(work, 'icon.png');
  const windows = path.join(work, 'windows.png');
  render(mac);
  render(windows, '#windows');
  makeMacIcon(mac);
  makeWindowsIcon(windows);
  // Let browsers and home screens apply their own masks to the original square.
  const webFiles = [32, 180, 192, 512].map(px => {
    const name = 'icon-' + px + '.png';
    resize(source, px, path.join(work, name));
    return name;
  });
  fs.mkdirSync(webIcons, { recursive: true });
  for (const [folder, files] of [[assets, ['icon.png', 'icon.icns', 'icon.ico']], [webIcons, webFiles]]) {
    for (const name of files) {
      const output = path.join(folder, name);
      fs.copyFileSync(path.join(work, name), output);
      console.log(name, fs.statSync(output).size, 'bytes');
    }
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
