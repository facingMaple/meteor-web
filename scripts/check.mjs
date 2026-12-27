import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const modules = (await readdir(new URL('dist/', root))).filter(name => name.endsWith('.js'));
const files = ['server.mjs','network-server.mjs', ...modules.map(name => `dist/${name}`)];
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', fileURLToPath(new URL(file, root))], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`Syntax checked ${files.length} runtime modules.`);

// The year is a separate edition mark on the cover and in written references.
const source = name => readFile(new URL(name, root), 'utf8');
const { productName, version } = JSON.parse(await source('desktop/app/package.json'));
const [, mainTitle, subtitle, year] = productName.match(/^(.+)·(.+) (\d{4})$/);
const html = await source('dist/index.html');
assert.equal(html.match(/<meta name="game-version" content="([^"]+)">/)?.[1], version, 'Game and desktop source versions must match');
assert.equal(html.match(/<title\b[^>]*>([^<]+)<\/title>/)?.[1], productName);
assert.equal(html.match(/class="moon-wordmark">([^<]+)/)?.[1], productName);
assert.ok(html.includes(`<span>${subtitle}</span> <b>${year}</b>`), 'Check the cover subtitle and edition');
const strings = await source('android/app/src/main/res/values/strings.xml');
assert.equal(strings.match(/<string name="app_name">([^<]+)/)?.[1], productName);
const webApp = JSON.parse(await source('dist/app-manifest.json'));
assert.equal(webApp.name, productName);
for (const { src, sizes } of webApp.icons.concat(
  { src: './assets/icons/icon-32.png', sizes: '32x32' },
  { src: './assets/icons/icon-180.png', sizes: '180x180' }
)) {
  const png = await readFile(new URL(src, new URL('dist/', root)));
  assert.equal(png.toString('ascii', 1, 4), 'PNG', src);
  assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
}
for (const file of ['README.md', 'desktop/README.md', 'android/README.md', 'Windows_Mac/GitHub-Releases/RELEASE_NOTES.md']) {
  assert.ok((await source(file)).startsWith(`# 《${mainTitle}·${subtitle}》${year}`), file);
}

const dist = new URL('dist/', root);
const { NATIVE_MISSIONS } = await import('../dist/native-missions.js');
const { SIDE_MISSIONS } = await import('../dist/side-stories.js');
for (const { mapId } of [...NATIVE_MISSIONS, ...SIDE_MISSIONS]) {
  await access(new URL(`assets/menu/thumbs/${mapId}.webp`, dist));
}

// Catch a legacy re-import before a release silently filters out the old files.
const { NATIVE_APPEARANCES, NATIVE_CHARACTERS, resolveCharacterModel } = await import('../dist/character-catalog.js');
const original = new URL('assets/original/', dist);
const roster = JSON.parse(await readFile(new URL('characters/roster.json', original), 'utf8'));
const portraits = await readdir(new URL('characters/portraits/', original));
const images = await readdir(new URL('ui/image/', original));
for (const [id, appearance] of ['xinghun-new', 'lengyan-new'].entries()) {
  assert.deepEqual(roster[id], NATIVE_CHARACTERS[id]);
  assert.deepEqual(resolveCharacterModel(id), { character: 0, characterAppearance: appearance });
  const bundle = new URL(NATIVE_APPEARANCES[appearance].assetPath, dist);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', bundle), 'utf8'));
  assert.equal(manifest.appearance, appearance);
  for (const file of [manifest.mesh, 'fit.json']) await access(new URL(file, bundle));
  const rigFiles = await readdir(new URL(`characters/p${id}/`, original));
  assert.ok(!rigFiles.some(file => /\.skc(\.|$)|^textures$/i.test(file)), `Legacy skin in p${id}`);
  assert.ok(!portraits.some(file => file.toLowerCase().startsWith(`p${id}.jpg`)), `Legacy portrait for p${id}`);
  assert.ok(!images.some(file => file.toLowerCase().startsWith(`p00${id + 1}.jpg`)), `Legacy UI image for p${id}`);
}
