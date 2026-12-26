// Produce a self-contained offline tree without changing dist or its HTTP cache.
import { readFile, readdir, mkdir, copyFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';

const compress = promisify(gzip), decompress = promisify(gunzip);
const root = fileURLToPath(new URL('../../', import.meta.url));
const policy = JSON.parse(await readFile(path.join(root, 'scripts/private-runtime-files.json'), 'utf8'));
const privateFiles = policy.excludePatterns.map(p => new RegExp(p, 'i'));
const tools = new Set(['tools.js','tools.css','playback.js','orbit.js','orbit-panel.js'].map(n => 'debugger/' + n));
const original = 'assets/original/';
const mainManifest = original + 'manifest.json';
const manifests = [mainManifest, original + 'weapon-models/manifest.json', original + 'scene-models/manifest.json'];
const animation = original + 'characters/common/character.v1.ambpack.gz';
const model = /^assets\/enhanced\/[\w-]+\/(?:mesh|fit)\.json$/;
const menu = 'sounds/music/qiyetingxue/menu.mp3', duplicate = 'sounds/music/qiyetingxue/s9.mp3';

function excluded(rel, desktop) {
  if (desktop && tools.has(rel)) return false;
  if (desktop && (/^(performance-lab|pose-lab)\.html$/i.test(rel) || /\.(map|miora)$/i.test(rel))) return true;
  if (/\.(gz|br)$/i.test(rel)) return rel !== animation;
  return privateFiles.some(pattern => pattern.test(rel));
}

async function listFiles(dir, prefix = '') {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) result.push(...await listFiles(path.join(dir, entry.name), rel + '/'));
    else if (entry.isFile()) result.push(rel);
  }
  return result;
}

// Only omit source material with a runtime representation. Preserve identifiers,
// cue timings, imported material names and script provenance used by the engine.
async function prepareManifests(source, files) {
  const data = new Map();
  for (const name of manifests) data.set(name, JSON.parse(await readFile(path.join(source, name), 'utf8')));
  const game = data.get(mainManifest);
  const omit = new Set();
  for (const rel of files) {
    if (!rel.startsWith(original) || !/\.(bmp|tga)$/i.test(rel)) continue;
    const png = rel.replace(/\/native\//, '/').replace(/\.(bmp|tga)$/i, '.png');
    if (files.has(png)) omit.add(rel);
  }
  for (const map of game.maps) {
    if (map.collision?.endsWith('.cob') && files.has(original + map.model)) {
      omit.add(original + map.collision);
      delete map.collision;
    }
  }
  for (const fx of game.sounds.effectDefinitions) {
    if (fx.url?.endsWith('.ef') && Array.isArray(fx.soundCues)) {
      omit.add(original + fx.url);
      delete fx.url;
    }
  }
  if (files.has(original + menu) && files.has(original + duplicate)) {
    const [a, b] = await Promise.all([menu, duplicate].map(n => readFile(path.join(source, original + n))));
    if (a.equals(b)) {
      for (const track of game.sounds.music) if (track.url === duplicate) track.url = menu;
      omit.add(original + duplicate);
    }
  }
  for (const [name, manifest] of data) {
    const dir = path.posix.dirname(name) + '/';
    manifest.assets = manifest.assets.filter(record => !omit.has(dir + record.url));
    manifest.stats.bytes = manifest.assets.reduce((n, file) => n + file.bytes, 0);
    for (const field of ['assetCount', 'uniqueFiles']) {
      if (field in manifest.stats) manifest.stats[field] = manifest.assets.length;
    }
  }
  return { data, omit };
}

async function packedModel(input) {
  const bytes = await readFile(input);
  // A cached .gz can be stale after artwork is updated. Verify by bytes, not mtime.
  const cache = await readFile(input + '.gz').catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (cache && (await decompress(cache).catch(() => null))?.equals(bytes)) return cache;
  return compress(bytes, { level: 9 });
}

export async function verifyGame(source, out, desktop) {
  const files = new Set(await listFiles(out));
  const expected = new Set((await listFiles(source)).filter(rel => !excluded(rel, desktop)));
  const { data, omit } = await prepareManifests(source, expected);
  if (desktop) for (const file of tools) expected.add(file);
  for (const rel of omit) expected.delete(rel);
  let packed = 0, bytes = 0;
  for (const rel of expected) {
    const compressed = model.test(rel);
    const name = compressed ? rel + '.gz' : rel;
    if (!files.delete(name)) throw new Error('Missing game file: ' + name);
    const output = path.join(out, name);
    bytes += (await stat(output)).size;
    if (compressed) {
      const raw = await decompress(await readFile(output));
      if (!raw.equals(await readFile(path.join(source, rel)))) throw new Error('Model mismatch: ' + name);
      packed++;
    } else if (data.has(rel) && await readFile(output, 'utf8') !== JSON.stringify(data.get(rel))) {
      throw new Error('Stale offline manifest: ' + name);
    }
  }
  if (files.size) throw new Error('Unexpected files in game directory: ' + [...files].slice(0, 5).join(', '));
  if (bytes >= 700_000_000) throw new Error('Offline game exceeds 700 MB: ' + bytes);
  return { files: expected.size, bytes, packed };
}

// Caller supplies a fresh directory. Never follow or overwrite a previous release.
export async function stageGame(source, out, desktop) {
  await mkdir(out, { recursive: true });
  if ((await readdir(out)).length) throw new Error('Staging directory must be empty');
  const files = new Set((await listFiles(source)).filter(rel => !excluded(rel, desktop)));
  const { data, omit } = await prepareManifests(source, files);
  for (const rel of omit) files.delete(rel);
  const queue = files.values();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const rel of queue) {
      const input = path.join(source, rel);
      const output = path.join(out, rel);
      await mkdir(path.dirname(output), { recursive: true });
      if (model.test(rel)) await writeFile(output + '.gz', await packedModel(input));
      else if (data.has(rel)) await writeFile(output, JSON.stringify(data.get(rel)));
      else await copyFile(input, output);
    }
  }));
  return verifyGame(source, out, desktop);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = await stageGame(path.join(root, 'dist'), path.resolve(process.argv[2]), false);
  console.log('Web offline data:', result);
}
