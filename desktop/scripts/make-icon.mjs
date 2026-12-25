// Renders scripts/icon.html to app/assets/icon.png (1024) and derives the
// macOS .icns and Windows .ico used by @electron/packager.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, '..', 'app', 'assets');
const html = path.join(here, 'icon.html');
const png = path.join(assets, 'icon.png');

const chromeCandidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean);
const chrome = chromeCandidates.find((candidate) => fs.existsSync(candidate));
if (!chrome) throw new Error('找不到 Chrome/Chromium，可用 CHROME_PATH 指定');

fs.mkdirSync(assets, { recursive: true });
execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--default-background-color=00000000', '--force-device-scale-factor=1',
  '--window-size=1024,1024', `--screenshot=${png}`, pathToFileURL(html).href,
], { stdio: 'pipe' });
const size = fs.statSync(png).size;
if (size < 20000) throw new Error(`图标渲染失败（${size} 字节）`);
console.log(`icon.png ${size} bytes`);

// macOS .icns via iconutil
const iconset = path.join(os.tmpdir(), `meteor-icon-${process.pid}.iconset`);
fs.rmSync(iconset, { recursive: true, force: true });
fs.mkdirSync(iconset, { recursive: true });
for (const [name, px] of [['icon_16x16.png', 16], ['icon_16x16@2x.png', 32], ['icon_32x32.png', 32], ['icon_32x32@2x.png', 64], ['icon_128x128.png', 128], ['icon_128x128@2x.png', 256], ['icon_256x256.png', 256], ['icon_256x256@2x.png', 512], ['icon_512x512.png', 512], ['icon_512x512@2x.png', 1024]]) {
  execFileSync('sips', ['-z', String(px), String(px), png, '--out', path.join(iconset, name)], { stdio: 'pipe' });
}
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(assets, 'icon.icns')], { stdio: 'pipe' });
fs.rmSync(iconset, { recursive: true, force: true });
console.log(`icon.icns ${fs.statSync(path.join(assets, 'icon.icns')).size} bytes`);

// Windows .ico: multi-size container of PNG images (16..256 px), which
// Explorer picks from for lists, taskbar and large thumbnails.
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const icoImages = icoSizes.map((px) => {
  const tmp = path.join(os.tmpdir(), `meteor-icon-${px}-${process.pid}.png`);
  execFileSync('sips', ['-z', String(px), String(px), png, '--out', tmp], { stdio: 'pipe' });
  const data = fs.readFileSync(tmp);
  fs.rmSync(tmp, { force: true });
  return { px, data };
});
const header = Buffer.alloc(6 + icoImages.length * 16);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(icoImages.length, 4);
let offset = header.length;
icoImages.forEach(({ px, data }, index) => {
  const entry = 6 + index * 16;
  header.writeUInt8(px >= 256 ? 0 : px, entry);
  header.writeUInt8(px >= 256 ? 0 : px, entry + 1);
  header.writeUInt8(0, entry + 2); // palette
  header.writeUInt8(0, entry + 3); // reserved
  header.writeUInt16LE(1, entry + 4); // planes
  header.writeUInt16LE(32, entry + 6); // bpp
  header.writeUInt32LE(data.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += data.length;
});
fs.writeFileSync(path.join(assets, 'icon.ico'), Buffer.concat([header, ...icoImages.map((image) => image.data)]));
console.log(`icon.ico ${fs.statSync(path.join(assets, 'icon.ico')).size} bytes (${icoSizes.join('/')}px)`);
