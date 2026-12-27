// Run with Node from any directory. Only the finished WebP icons belong in the local game.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createNetworkServer } from '../network-server.mjs';
import { hasFighterCard } from '../dist/character-appearances.js';

// The source rigs have individual eye heights and head proportions.
const shots = {
  'xinghun-new': { distance:2.06, y:2.825, yaw:-.39, pitch:.05, roll:.012, head:-.18, exposure:1.18, rim:4.7 },
  'lengyan-new': { distance:2.31, y:2.815, yaw:.34, roll:-.03, head:.12, exposure:1.11 },
  liuruyan:      { distance:2.35, y:2.815, yaw:-.27, roll:.025, head:-.13, exposure:1.04 },
  liumu:         { distance:2.45, y:2.79, yaw:.27, pitch:.07, roll:-.08, head:.17, exposure:.94 },
  liuxingling:   { distance:2.43, y:2.79, yaw:-.33, roll:.03, head:-.15, exposure:.92 },
  'liuxi-one':   { distance:2.24, y:2.79, yaw:.33, roll:-.055, head:.08, exposure:.98 },
  'liuchao-new': { distance:2.32, y:2.82, yaw:-.30, roll:-.025, head:-.17, exposure:.97 },
  liuxuanche:    { distance:2.12, y:2.838, yaw:.34, roll:-.01, head:.12, exposure:1.04, rim:3.8 },
  liuhengzhi:    { distance:2.18, y:2.83, yaw:-.34, roll:.02, head:-.14, exposure:1.04, rim:3.8 },
  cizhaoyiseng:  { distance:2.18, y:2.83, yaw:.31, roll:-.02, head:.11, exposure:1.02, rim:3.6 },
  'doujie-new':  { distance:2.23, y:2.82, yaw:.37, roll:.05, head:.23, exposure:1.04 },
  doubao:        { distance:2.23, y:2.816, yaw:.28, pitch:.068, roll:-.045, head:.12, exposure:1, rim:4.1 },
  wukong:        { distance:2.67, y:2.74, yaw:-.36, pitch:.045, roll:.026, head:-.16, exposure:1.12, rim:4.2 }
};

async function photograph({id, shot}) {
  const T = await import('/vendor/three.module.js');
  const {loadNativeCharacter} = await import('/native-character.js');
  const actor = await loadNativeCharacter(0, {inPlace:true, appearance:id});
  if (actor.appearance !== id || !actor.sourceRestAvailable) throw Error('Missing display rig: ' + id);
  const renderer = new T.WebGLRenderer({alpha:true, antialias:true, preserveDrawingBuffer:true});
  renderer.setSize(720, 900, false);
  renderer.toneMapping = T.NeutralToneMapping ?? T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = shot.exposure;
  const scene = new T.Scene();
  scene.add(actor.group, new T.HemisphereLight(0xfff5ec, 0x908d9c, 1.75));
  function light(color, intensity, x, y, z) {
    const source = new T.DirectionalLight(color, intensity);
    source.position.set(x, y, z);
    scene.add(source);
  }
  light(0xffebda, 2.25, -3, 4, 6);
  light(0xb4d7ff, .85, 5, 1, 2);
  light(0xffdfb9, shot.rim ?? 3.5, 3, 4, -4);

  // Pose only this isolated copy. Relax each shoulder from its own A/T pose.
  actor.setSourceRestPose(true);
  actor.resetSecondaryMotion();
  actor.group.updateWorldMatrix(true, true);
  const bones = actor.mesh.skeleton.bones;
  function turn(bone, rotation) {
    const parent = bone.parent.getWorldQuaternion(new T.Quaternion());
    bone.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent)).normalize();
    bone.updateWorldMatrix(false, true);
  }
  for (const i of [15, 23]) {
    const start = bones[i].getWorldPosition(new T.Vector3());
    const dir = bones[i+1].getWorldPosition(new T.Vector3()).sub(start).normalize();
    const relaxed = new T.Vector3(Math.sign(dir.x)*.17, -1, -.06).normalize();
    turn(bones[i], new T.Quaternion().setFromUnitVectors(dir, relaxed));
  }
  turn(bones[13], new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0), shot.head));
  actor.mesh.skeleton.update();
  const camera = new T.PerspectiveCamera(21, .8, .01, 100);
  const target = new T.Vector3(0, shot.y, 0);
  camera.position.set(Math.sin(shot.yaw), Math.sin(shot.pitch ?? .035), Math.cos(shot.yaw))
    .multiplyScalar(shot.distance).add(target);
  camera.lookAt(target);
  camera.rotateZ(shot.roll);
  renderer.render(scene, camera);
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 450;
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
  const result = canvas.toDataURL('image/webp', .91);
  actor.dispose();
  renderer.dispose();
  if (!result.startsWith('data:image/webp;')) throw Error('WebP export failed');
  return result.split(',')[1];
}

const directory = new URL('../dist/assets/menu/fighter-cards/', import.meta.url);
const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(shots);
for (const id of ids) {
  if (!Object.hasOwn(shots,id) || !hasFighterCard(id)) throw Error('Unknown portrait: ' + id);
}
await mkdir(directory, {recursive:true});
const server = createNetworkServer().listen(0, '127.0.0.1');
let browser;
try {
  await once(server, 'listening');
  const host = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({channel:'chrome',headless:true});
  for (const id of ids) {
    const page = await browser.newPage();
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== host) return route.abort();
      if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
      return route.continue();
    });
    await page.goto(host);
    const data = Buffer.from(await page.evaluate(photograph,{id,shot:shots[id]}), 'base64');
    await page.close();
    if (data.length < 1024) throw Error('Empty portrait: ' + id);
    await writeFile(new URL(id+'.webp', directory), data);
    console.log(id, data.length);
  }
} finally {
  await browser?.close();
  server.close();
}
