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

// Catch a legacy re-import before a release silently filters out the old files.
const { NATIVE_APPEARANCES, NATIVE_CHARACTERS, resolveCharacterModel, MOVEMENT_STYLES, characterMovementStyle } = await import('../dist/character-catalog.js');
for (const {id, name} of NATIVE_CHARACTERS) {
  assert.ok(Object.hasOwn(MOVEMENT_STYLES, characterMovementStyle(id)), `请为原版人物 ${name} 选择身法预设`);
}
for (const {id, movementStyle} of Object.values(NATIVE_APPEARANCES)) {
  if (id !== 'original') assert.ok(Object.hasOwn(MOVEMENT_STYLES, movementStyle), `请为外观 ${id} 设置 movementStyle（${Object.keys(MOVEMENT_STYLES).join(' / ')}）`);
}
const dist = new URL('dist/', root);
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
