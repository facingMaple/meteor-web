'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, mkdir, writeFile, readFile, rm } = require('node:fs/promises');
const { gzipSync, gunzipSync } = require('node:zlib');
const { dirname, join } = require('node:path');
const { tmpdir } = require('node:os');

const base = 'assets/original/';
const music = 'sounds/music/qiyetingxue/';
const hero = 'assets/enhanced/fighter-one/';
const motion = base + 'characters/common/character.v1.ambpack.gz';
const model = '{"positions":[0,1.23456789],"name":"英"}';
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'offline-game-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'dist'), out = join(dir, 'game');
  const put = async (rel, data) => {
    const path = join(source, rel);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  };
  const manifest = {
    maps: [{model:'maps/a/map.gmb', collision:'maps/a/a.cob'}],
    sounds: {
      music: ['menu','s9'].map(id => ({ id, url: music + id + '.mp3' })),
      effectDefinitions: [{ id:'Hit', url:'sounds/definitions/hit.ef', soundCues:[{time:0.125}] }],
    },
    assets: [{url:music+'menu.mp3',bytes:4}, {url:music+'s9.mp3',bytes:4}],
    stats: { assetCount:2, bytes:8 }
  };
  await put(base+'manifest.json',JSON.stringify(manifest));
  for (const name of ['scene-models','weapon-models']) await put(base+name+'/manifest.json','{"assets":[],"stats":{}}');
  for (const file of ['maps/a/map.gmb','maps/a/a.cob','sounds/definitions/hit.ef','ui/native/a.bmp',
    'ui/a.png','ui/native/b.bmp',music+'menu.mp3',music+'s9.mp3']) await put(base+file,'test');
  await put(motion, gzipSync('required'));
  await put(hero+'manifest.json','{"mesh":"mesh.json"}');
  await put(hero+'mesh.json',model);
  await put(hero+'mesh.json.gz',gzipSync('stale'));
  await put(hero+'fit.json','{}');
  await put(hero+'fit.json.gz','truncated');
  await put('removed.js.gz','orphan');
  await put('removed.js.br','orphan');
  return {source,out,put,read:rel=>readFile(join(out,rel))};
}

test('offline assets are lossless, refresh stale caches and retain BGM choices and sound cues', async t => {
  const { stageGame, verifyGame } = await import('../scripts/stage-game.mjs');
  const { source, out, read } = await fixture(t);
  const report = await stageGame(source,out,false);
  assert.equal(report.packed,2);
  assert.equal(gunzipSync(await read(hero+'mesh.json.gz')).toString(),model);
  assert.equal(gunzipSync(await read(hero+'fit.json.gz')).toString(),'{}');
  assert.equal(gunzipSync(await read(motion)).toString(),'required');
  assert.equal((await read(base+'ui/native/b.bmp')).toString(),'test');
  for (const file of ['removed.js.gz','removed.js.br',hero+'mesh.json',base+'ui/native/a.bmp',
    base+'sounds/definitions/hit.ef',base+'maps/a/a.cob',base+music+'s9.mp3']) {
    await assert.rejects(read(file),{code:'ENOENT'});
  }
  const manifest = JSON.parse(await read(base+'manifest.json'));
  assert.deepEqual(manifest.sounds.music.map(x=>x.id),['menu','s9']);
  assert.deepEqual(manifest.sounds.music.map(x=>x.url),[music+'menu.mp3',music+'menu.mp3']);
  assert.deepEqual(manifest.sounds.effectDefinitions,[{id:'Hit',soundCues:[{time:0.125}]}]);
  assert.deepEqual(manifest.stats,{assetCount:1,bytes:4});
  assert.equal(JSON.parse(await readFile(join(source,base+'manifest.json'))).stats.assetCount,2);
  await writeFile(join(out,hero+'mesh.json.gz'),gzipSync('damaged'));
  await assert.rejects(verifyGame(source,out,false),/Model mismatch/);
});

test('different tracks keep both files, and reuse rejects an orphaned cache', async t => {
  const { stageGame, verifyGame } = await import('../scripts/stage-game.mjs');
  const {source,out,put,read} = await fixture(t);
  await put(base+music+'s9.mp3','song');
  await stageGame(source,out,false);
  assert.equal((await read(base+music+'s9.mp3')).toString(),'song');
  assert.equal(JSON.parse(await read(base+'manifest.json')).sounds.music[1].url,music+'s9.mp3');
  await writeFile(join(out,'removed.js.br'),'stale');
  await assert.rejects(verifyGame(source,out,false),/Unexpected files/);
});
