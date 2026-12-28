'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function stubGlobal(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
}

test('pose blending presents only the final skeleton on new, cached and interrupted transitions', async t => {
  const { readFile } = require('node:fs/promises');
  const dist = new URL('../../dist/', require('node:url').pathToFileURL(__filename));
  stubGlobal(t, 'fetch', async input => {
    try {
      return new Response(await readFile(new URL(input instanceof Request ? input.url : input, dist)));
    } catch {
      return new Response('', { status: 404 });
    }
  });
  const { loadNativeCharacter } = await import('../../dist/native-character.js');
  const character = await loadNativeCharacter(0, { appearance: 'liuxi-one', loadTextures: false, inPlace: true });
  t.after(() => character.dispose());
  const [from, to] = [144, 269].map(id => {
    const pose = character.combatPoses.get(id);
    return { source: pose.source, frame: pose.start + 1 };
  });
  const updates = [];
  character.onPoseUpdate(pose => updates.push(pose));
  character.setPoseBlend(from, to, .25);
  character.setPoseBlend(from, to, .5);
  character.setPoseBlend(character.capturePose(), from, 1);
  assert.deepEqual(updates.map(pose => pose.blend?.weight), [.25, .5, 1]);
  const joints = [...character.bones, ...character.dummies, ...character.mesh.skeleton.bones];
  const matrices = joints.map(joint => joint.matrixWorld.elements.slice());
  character.setPoseFrame(from.source, from.frame);
  for (const [i, joint] of joints.entries()) {
    assert.ok(joint.matrixWorld.elements.every((x, j) => Math.abs(x - matrices[i][j]) < 1e-5), joint.name);
  }
});

test('combat effects reuse a ready single pose and restore temporary trail frames on errors', async t => {
  const { NativeRageVfx } = await import('../../dist/native-rage-vfx.js');
  const { Group, Scene } = await import('../../dist/vendor/three.module.js');
  const vfx = new NativeRageVfx({ scene: new Scene(), manifest: { effects: { test: {} } } });
  t.after(() => vfx.dispose());
  t.mock.method(vfx, '_effectId', () => 'test');
  const sample = t.mock.method(vfx, '_sampleSegment', () => null);
  const character = {
    source: 0, frame: 16,
    setPoseFrame: t.mock.fn(function (source, frame) { Object.assign(this, { source, frame }); }),
    setPoseBlend: t.mock.fn()
  };
  const actor = { root: new Group(), character };
  const segment = { source: 0, frame: 16, pose: { id: 260 }, serial: 1, facing: 0, consumed: 1 / 60 };
  const run = s => vfx.sample(actor, { ...s, segments: [s] }, 30, { poseReady: true });
  run(segment);
  run({ ...segment, blend: { from: { source: 0, frame: 14 }, to: { source: 0, frame: 16 }, weight: .5 } });
  assert.equal(sample.mock.callCount(), 2);
  assert.equal(character.setPoseFrame.mock.callCount(), 0);
  assert.equal(character.setPoseBlend.mock.callCount(), 0);
  const earlier = { ...segment, facing: 1, frame: 13 };
  vfx.sample(actor, { ...segment, segments: [earlier, segment] }, 30, { poseReady: true });
  assert.deepEqual(character.setPoseFrame.mock.calls.map(c => c.arguments[1]), [13, 16, 16]);
  assert.equal(actor.root.rotation.y, 0);
  t.mock.method(vfx.trails, 'sample', () => {
    character.setPoseFrame(0, 13);
    throw new Error('trail sample failed');
  });
  assert.throws(() => run({
    ...segment, pose: { id: 260, drags: [{ start: 12, end: 16 }] }, frameIntervals: [{ from: 13, to: 16 }]
  }), /trail sample failed/);
  assert.equal(character.frame, 16);
});

test('GPU fences are polled without waiting, released once and ignore isolated delays', async () => {
  const { GpuQueueProbe } = await import('../../dist/frame-meter.js');
  let pending = null, polls = 0, status = 'done';
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 'late', WAIT_FAILED: 'failed',
    fenceSync(condition, flags) {
      assert.deepEqual([condition, flags, pending], [1, 0, null]);
      return pending = {};
    },
    clientWaitSync(sync, flags, timeout) {
      assert.equal(sync, pending);
      assert.deepEqual([flags, timeout], [0, 0]);
      polls++;
      return status;
    },
    deleteSync(sync) { assert.ok(pending); assert.equal(sync, pending); pending = null; }
  };
  const probe = new GpuQueueProbe(gl);
  probe.sample(0);
  probe.sample(8);
  assert.equal(polls, 0);
  probe.sample(100);
  status = 'late';
  probe.sample(150);
  assert.equal(probe.takePressure(), false);
  for (let time = 200; time <= 450; time += 50) probe.sample(time);
  assert.equal(probe.takePressure(), true);
  assert.equal(probe.takePressure(), false);
  status = 'failed';
  probe.sample(500);
  assert.equal(probe.takePressure(), false);
  probe.sample(550);
  probe.reset();
  assert.equal(pending, null);
});

test('desktop startup limits supersampling on large screens and respects the quality ceiling', async () => {
  const { RenderScaleController } = await import('../../dist/frame-meter.js');
  const scale = new RenderScaleController(2);
  const ratio = scale.startDesktop(2560, 1440);
  assert.ok(ratio >= 1 && ratio < 2);
  assert.equal(scale.ratio, ratio);
  assert.equal(scale.startDesktop(960, 540), 2);
  assert.equal(scale.startDesktop(3840, 2160), 1);
  scale.reset(1);
  assert.equal(scale.startDesktop(1920, 1080), 1);
  scale.reset(.75);
  assert.equal(scale.startDesktop(960, 540), .75);
});

test('sustained GPU pressure overrides fast RAF only while active and recovers gradually', async () => {
  const { RenderScaleController } = await import('../../dist/frame-meter.js');
  const scale = new RenderScaleController(2);
  const fast = { fps: 120, frameMs: 8.3, p95Ms: 9, cpuMs: 5 };
  for (let i = 0; i < 10; i++) assert.equal(scale.update(fast, false, true), 2);
  assert.equal(scale.update(fast, true, true), 2);
  assert.equal(scale.update(fast), 2);
  for (let i = 0; i < 6; i++) scale.update(fast, true, true);
  const reduced = scale.ratio;
  assert.ok(reduced >= 1 && reduced < 2);
  assert.equal(scale.update(fast), reduced);
  for (let i = 0; i < 300; i++) scale.update(fast);
  assert.equal(scale.ratio, 2);
  for (let i = 0; i < 60; i++) scale.update(fast, true, true);
  assert.equal(scale.ratio, 1);
  const stalled = { fps: 25, frameMs: 40, p95Ms: 45, cpuMs: 32 };
  for (let i = 0; i < 6; i++) scale.update(stalled);
  assert.equal(scale.ratio, 1, 'CPU work alone should not reduce image quality');
  for (let i = 0; i < 30; i++) scale.update(stalled, true, true);
  assert.equal(scale.ratio, scale.minimum);
});

test('desktop WebP upload releases canceled bitmaps and restores the original source for reuse', async t => {
  const { loadGameTexture, uploadDesktopTexture } = await import('../../dist/mobile-resources.js');
  const image = { width: 2048, height: 2048 };
  const blob = new Blob(['image'], { type: 'image/webp' });
  const bitmaps = [], uploads = [];
  stubGlobal(t, 'meteorDesktop', { isDesktop: true });
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, blob: async () => blob }));
  stubGlobal(t, 'createImageBitmap', async (source, options) => {
    assert.equal(source, blob);
    const bitmap = { options, close: t.mock.fn() };
    bitmaps.push(bitmap);
    return bitmap;
  });
  const loader = { loadAsync: async () => ({ image, flipY: true, premultiplyAlpha: false }) };
  const texture = await loadGameTexture(loader, './map.webp?v=1');
  const renderer = { initTexture: texture => uploads.push(texture.image) };
  let current = true;
  const canceled = uploadDesktopTexture(renderer, texture, () => current);
  current = false;
  await canceled;
  assert.deepEqual(uploads, []);
  assert.equal(texture.image, image);
  const failing = { initTexture() { throw new Error('upload failed'); } };
  await assert.rejects(uploadDesktopTexture(failing, texture, () => true), /upload failed/);
  assert.equal(texture.image, image);
  await uploadDesktopTexture(renderer, texture, () => true);
  assert.equal(uploads[0], bitmaps[2]);
  assert.equal(uploads[0].options.imageOrientation, 'flipY');
  assert.equal(uploads[0].options.premultiplyAlpha, 'none');
  for (const bitmap of bitmaps) assert.equal(bitmap.close.mock.callCount(), 1);
  assert.equal(texture.image, image);
  await uploadDesktopTexture(renderer, texture, () => true);
  assert.equal(uploads[1], image);
});

async function warmupGame(t) {
  const { MeteorGame } = await import('../../dist/engine.js');
  const { RenderScaleController } = await import('../../dist/frame-meter.js');
  const { Scene, Mesh, Texture } = await import('../../dist/vendor/three.module.js');
  stubGlobal(t, 'requestAnimationFrame', callback => queueMicrotask(() => callback(performance.now())));
  const scene = new Scene(), drawn = [], uploaded = [];
  const texture = () => {
    const map = new Texture({ width: 32, height: 32, decode() {} });
    map.needsUpdate = true;
    return map;
  };
  const map = texture(), sky = texture();
  scene.add(new Mesh(undefined, [{ visible: true, map, normalMap: map },
    { visible: true, uniforms: { sky: { value: sky } } }, { visible: false, map: texture() }]));
  const hidden = new Mesh(undefined, { visible: true, map: texture() });
  hidden.visible = false;
  scene.add(hidden);
  return Object.assign(Object.create(MeteorGame.prototype), {
    scene, map, sky, drawn, uploaded, running: true, menuIdle: true,
    canvas: { clientWidth: 1920, clientHeight: 1080 }, renderScale: new RenderScaleController(),
    renderer: { initTexture: tex => uploaded.push(tex) },
    _advanceWorld: assert.fail, _stepWorld: assert.fail,
    _updatePresentation: dt => drawn.push(dt), _renderScene: () => drawn.push('draw'),
    jumpMotion: { restore: () => drawn.push('jump') }, runMotion: { restore: () => drawn.push('run') },
    simulationClock: { reset: () => drawn.push('reset') }
  });
}

test('warmup deduplicates visible textures, restores poses and resets the clock without gameplay', async t => {
  const game = await warmupGame(t);
  await game.prepareDesktopFrame(() => true);
  assert.deepEqual(game.uploaded, [game.map, game.sky]);
  assert.deepEqual(game.drawn, [0, 'draw', 'jump', 'run', 0, 'draw', 'jump', 'run', 'reset']);
  assert.equal(game.menuIdle, true);
});

test('canceling warmup prevents pending uploads or a second draw from affecting another match', async t => {
  const game = await warmupGame(t);
  await game.prepareDesktopFrame(() => false);
  assert.deepEqual(game.uploaded, []);
  assert.deepEqual(game.drawn, []);
  await game.prepareDesktopFrame(() => !game.drawn.includes('draw'));
  assert.deepEqual(game.drawn, [0, 'draw', 'jump', 'run']);
});
