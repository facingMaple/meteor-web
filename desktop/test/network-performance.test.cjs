'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('A guest draws the last due snapshot once, retaining the next interpolation target and transient events', async () => {
  const { NetworkFrameBuffer } = await import('../../dist/network-frame-buffer.js');
  const drawn = [], buffer = new NetworkFrameBuffer(frame => drawn.push(frame), { delay: 0, maxFrames: 4 });
  const shot = { id: 3, kind: 'dart', endTime: .02 };
  const frame = (sequence, extra) => ({ sequence, time: sequence / 100, ...extra });
  buffer.receive(frame(1));
  buffer.receive(frame(2, { impacts: [{ id: 1 }], projectileFlights: [shot] }));
  buffer.receive(frame(3, { impacts: [{ id: 1 }, { id: 2 }] }));
  buffer.receive(frame(4, { projectileFlights: [shot, { ...shot, kind: 'wheel' }] }));
  buffer.receive(frame(5));
  const latest = frame(6, { impacts: [{ id: 2 }, { id: 3 }] });
  buffer.receive(latest);
  buffer.receive(frame(7));
  buffer.update(.055);
  assert.deepEqual(drawn.map(f => f.sequence), [1, 6]);
  assert.deepEqual(drawn[1].impacts.map(hit => hit.id), [1, 2, 3]);
  assert.deepEqual(drawn[1].projectileFlights.map(f => f.kind), ['dart', 'wheel']);
  assert.deepEqual(latest.impacts.map(hit => hit.id), [2, 3]);
  assert.equal(buffer.sample.to.sequence, 7);
  assert.ok(Math.abs(buffer.sample.weight - .5) < 1e-6);
  buffer.receive(frame(8, { impacts: [{ id: 4 }] }));
  buffer.receive(frame(9, { result: { reason: 'time' } }));
  buffer.update(1);
  assert.deepEqual(drawn.map(f => f.sequence), [1, 6, 9]);
  assert.equal(drawn[2].impacts[0].id, 4);
  assert.equal(drawn[2].result.reason, 'time');
});

async function duel(t, host = false) {
  const { NetworkGame } = await import('../../dist/network-game.js');
  const { Group, Scene } = await import('../../dist/vendor/three.module.js');
  const pose = { id: 6, source: 0, start: 0, end: 100, loopStart: 1, loopEnd: 99, valid: true,
    phases: [], drags: [], cancels: [], attacks: [] };
  const actors = ['a', 'b'].map(networkId => ({
    networkId, root: new Group(), grounded: true,
    combat: { data: { poses: new Map([[6, pose]]) }, timeline: { pose }, play() {} },
    character: {
      frame: 0, source: 0, calls: 0,
      setPoseFrame(source, frame) { this.calls++; Object.assign(this, { source, frame }); },
      setPoseBlend(from, to) { this.setPoseFrame(to.source, to.frame); }
    }
  }));
  const game = {
    scene: new Scene(), hero: actors[0], enemies: [actors[1]], matchElapsed: 0, cameraAngle: 0,
    pause() {}, _stepWorld() {}, _predictGroundMovement() {}, _groundPose: () => 6,
    _hud: t.mock.fn(), _updatePresentation: t.mock.fn(),
    _actionFighter(actor, control, key, down) { if (down) control.keys.add(key); else control.keys.delete(key); }
  };
  const client = { host, playerId: 'a', streamActive: true, now: () => game.matchElapsed, flushFrame: t.mock.fn() };
  const session = new NetworkGame(game, client, { players: actors.map(a => ({ id: a.networkId })) });
  session.play();
  t.after(() => session.dispose());
  const frame = (i, extra = {}) => ({ sequence: i, time: i / 60, players: actors.map(a => ({
    id: a.networkId, position: [0, 0, 0], angle: 0, grounded: true, moveTime: i / 60, pose: 6,
    frame: i, serial: 1, source: 0, effectTime: 0, hp: 100 - i, maxHp: 100, ...extra
  })) });
  return { client, session, game, frame };
}

test('Round equipment cannot be changed by local keys, a legacy peer or a late inventory snapshot', async t => {
  const host = await duel(t, true), guest = await duel(t);
  guest.client.send = t.mock.fn();
  const action = t.mock.method(host.game, '_actionFighter');
  for (const key of ['switch', 'drop', 'weapon1']) {
    host.game.action(key);
    guest.game.action(key);
    host.session.inputs([{playerId:'b', action:key, active:true, angle:0}]);
  }
  assert.equal(guest.client.send.mock.callCount(), 0);
  assert.equal(action.mock.callCount(), 0);
  host.session.inputs([{playerId:'b', action:'pickup', active:true, angle:0}]);
  assert.equal(action.mock.callCount(), 1);
  guest.game.weaponItems = new Map([[42, {}]]);
  guest.game._equip = t.mock.fn(async () => {});
  Object.assign(guest.game.hero, {weaponId:7,weapon2Id:0});
  guest.session.receive(guest.frame(1,{weaponId:42,weapon2Id:4,weaponMode:'sheath',weaponRefined:true}));
  assert.equal(guest.game._equip.mock.callCount(), 0);
  assert.equal(guest.game.hero.weaponId, 7);
  assert.equal(guest.game.hero.weapon2Id, 0);
  assert.equal(guest.game.hero.combat.weaponMode, 'sheath');
});

test('Equipment lock skips weapons and crystals without blocking nearby healing or offline pickups', async () => {
  const { NativeItemSystem } = await import('../../dist/native-items.js');
  const { MeteorGame } = await import('../../dist/engine.js');
  const root = x => ({position:{x,y:0,z:0}});
  const instances = ['blade_1','crystal','bun'].map((model,i)=>({
    name:model, root:root(.1*i), source:{properties:{model}}
  }));
  const items = new NativeItemSystem({getInstances:()=>instances,
    weaponItems:[1,2].map(i=>({itemId:i,modelId:'blade_'+i,available:true}))});
  items.itemsByModel.set('crystal',{kind:'refinement',variant:1});
  items.itemsByModel.set('bun',{kind:'immediate',itemId:1,heal:20});
  const actor = {root:root(0),hp:40,maxHp:100,grounded:true,combat:{},weapon:'knuckle',weaponId:2,weapon2Id:0};
  const game = Object.assign(Object.create(MeteorGame.prototype), {
    items,weaponItems:items.weaponItems,networkCombat:true,running:true,hero:actor,mode:'training'
  });
  assert.equal(items.peek(actor,'network').objectName,'bun');
  assert.equal(game._tryPickupActor(actor).healed,20);
  assert.equal(game._tryPickupActor(actor).reason,'no-item');
  assert.equal(items.peek(actor,'story').kind,'weapon');
  assert.ok(items.tryPickup(actor,'training').ok);
  assert.equal(items.peek(actor,'story').kind,'refinement');
  assert.equal(items.peek(actor,'network'),null);
  await game._switchInventoryWeapon(actor);
  await game.dropWeapon();
  await game._switchWeaponForMove(actor);
  assert.equal(await game._refineWeapon(actor),false);
  assert.equal(await game._equip(actor,1),false);
  assert.deepEqual([actor.weaponId,actor.weapon2Id],[2,1]);
});

test('Repeated look input keeps the movement clock current without doubling the host publish rate', async t => {
  const { session, client, game } = await duel(t, true);
  const send = (sequence, action = 'look', held = []) => {
    session.inputs([{ sequence, time: sequence / 30, playerId: 'b', action, held, angle: sequence / 8, active: true }]);
    game._stepWorld(1 / 60);
  };
  for (let i = 1; i <= 30; i++) send(i);
  assert.equal(client.flushFrame.mock.callCount(), 1);
  assert.equal(session.remote.cameraAngle, 30 / 8);
  assert.equal(session.remote.moveClock.clientTime, 1);
  send(31, 'look', ['forward']);
  send(32, 'look', ['forward']);
  send(33, 'look', []);
  send(34, 'attack');
  assert.equal(client.flushFrame.mock.callCount(), 4);
});

test('Slow guest uses real elapsed time, skins predicted movement once and restores the host pose on suspension', async t => {
  const { game, session, frame } = await duel(t);
  session.receive(frame(1));
  const apply = t.mock.method(session, 'apply');
  game.hero.character.calls = 0;
  for (let i = 2; i <= 9; i++) session.receive(frame(i));
  game._updatePresentation(.05, undefined, true, .13);
  assert.equal(apply.mock.callCount(), 1);
  assert.equal(session.lastFrame, 5);
  assert.equal(game.hero.hp, 95);
  assert.equal(game.hero.character.calls, 1);
  assert.deepEqual(session.original._updatePresentation.mock.calls[0].arguments, [.05, undefined, true]);
  assert.equal(game._hud.mock.callCount(), 0);
  session.inputSuspended = true;
  game._updatePresentation(.05);
  assert.ok(Math.abs(game.hero.character.frame - 8.5) < 1e-6);
  session.receive({ ...frame(10), result: { reason: 'time', winnerIds: [] } });
  assert.equal(game.hero.hp, 90);
  assert.equal(game._hud.mock.callCount(), 1);
});

test('A blended replica advances the effect clock without reapplying the same skeleton', async t => {
  const { game, session, frame } = await duel(t);
  const { NativeRageVfx } = await import('../../dist/native-rage-vfx.js');
  const vfx = game.rageVfx = new NativeRageVfx({ scene: game.scene, manifest: { effects: {} } });
  const sample = t.mock.method(vfx, '_sampleSegment', () => null);
  t.mock.method(vfx, '_effectId', () => 'test');
  vfx.manifest.effects.test = {};
  const blend = { from: { source: 0, frame: 0 }, to: { source: 0, frame: 1 }, duration: .1, weight: .2 };
  session.receive(frame(1, { blend }));
  assert.equal(game.hero.character.calls, 1);
  assert.equal(game.enemies[0].character.calls, 1);
  assert.equal(sample.mock.callCount(), 2);
});

test('Diagnostics count new frames, include a network stall, and disappear with the FPS overlay', async t => {
  const { game, session, frame } = await duel(t);
  game.frameOverlay = { visible: true };
  session.board = { ownerDocument: { documentElement: { lang: 'zh' } }, remove() {} };
  session.updateBoard();
  game.matchElapsed = .02;
  session.receive(frame(1));
  session.receive(frame(1));
  game.matchElapsed = .05;
  session.receive(frame(2));
  game.matchElapsed = 1;
  session.updateBoard();
  assert.match(session.board.textContent, /收帧 2 Hz · 最长间隔 950 ms/);
  game.frameOverlay.visible = false;
  session.updateBoard();
  assert.doesNotMatch(session.board.textContent, /收帧/);
});

test('按键回包等待房主模拟确认，等帧只统计没有新状态的绘制', async t => {
  const {client,game,session,frame}=await duel(t);
  let now=0;
  client.now=()=>now;
  client.send=()=>7;
  game.frameOverlay={visible:true};
  session.board={ownerDocument:{documentElement:{lang:'zh'}},remove(){}};
  session.updateBoard();
  game.action('forward',true);
  now=.015;
  session.receive(frame(1,{inputAck:6}));
  game._updatePresentation(.1);
  game._updatePresentation(1/60);
  assert.equal(session.rx.ackMs,undefined);
  now=.041;
  session.receive(frame(2,{inputAck:7}));
  now=1;
  session.updateBoard();
  assert.match(session.board.textContent,/按键回包 41 ms · 等帧 1 次/);
  game.frameOverlay.visible=false;
  session.updateBoard();
  assert.doesNotMatch(session.board.textContent,/按键回包/);
});

test('Sparse foreground GPU timeouts can trigger recovery even at one frame per second', async () => {
  const { FrameMeter, GpuQueueProbe, RenderScaleController } = await import('../../dist/frame-meter.js');
  const meter = new FrameMeter(), scale = new RenderScaleController(1);
  const gl = { TIMEOUT_EXPIRED: 1, WAIT_FAILED: 2, clientWaitSync: () => 1, fenceSync: () => ({}), deleteSync() {} };
  const probe = new GpuQueueProbe(gl);
  meter.sample(0);
  probe.sample(0);
  for (let i = 1; i <= 4; i++) {
    const stats = meter.sample(i * 1100, { foreground: true });
    assert.ok(stats.fps < 1);
    probe.sample(i * 1100);
    scale.update(stats, true, probe.takePressure());
    if (i < 4) assert.equal(scale.ratio, 1);
  }
  assert.equal(scale.ratio, .85);
  probe.reset();
  assert.equal(probe.takePressure(), false);
  assert.equal(meter.sample(6600), null);
});

test('高频帧突发到达时保留正在插值的招式尾帧和命中事件', async t => {
  const { game, session, frame } = await duel(t);
  const feedback = game._playCombatFeedback = t.mock.fn();
  const buffer = session.frameBuffer;
  session.receive(frame(1));
  session.receive({ ...frame(2), impacts: [{ id: 1, time: 2/60 }] });
  buffer.update(buffer.delay + 1/120);
  const sample = buffer.sample;
  assert.equal(sample.to.sequence, 2);
  assert.ok(sample.weight > .4 && sample.weight < .6);
  for (let i = 3; i <= 14; i++) session.receive(frame(i, { serial: 2, frame: 1 }));
  assert.deepEqual(buffer.sample, sample);
  buffer.update(1/60);
  assert.equal(game.hero.networkSerial, 1);
  assert.equal(feedback.mock.callCount(), 1);
  buffer.update(1/60);
  assert.equal(game.hero.networkSerial, 2);
  assert.equal(feedback.mock.callCount(), 1);
});

test('同一招的最后一段混合平滑收尾，切换招式不继承旧权重', async t => {
  const { game, session, frame } = await duel(t);
  const blend = { from: { source: 0, frame: 0 }, to: { source: 0, frame: 1 }, duration: .1, weight: .6 };
  const from = frame(1, { blend }), to = frame(2);
  session.receive(from);
  const peer = game.enemies[0];
  const weights = [];
  peer.character.setPoseBlend = (_, pose, weight) => weights.push([pose.frame, weight]);
  const draw = (target, preview) => session.presentation.present(peer, from.players[1], target, .5, false, preview);
  draw(to.players[1], false);
  assert.deepEqual(weights, [[1.5, .8]]);
  assert.equal(draw(to.players[1], true).blend.weight, .8);
  assert.equal(draw({ ...to.players[1], serial: 2 }, true).blend.weight, .6);
});

test('手动锁定和解除不被旧快照覆盖，收到确认或超时仍服从房主', async t => {
  const { game, client, session, frame } = await duel(t);
  let seq = 0;
  client.send = () => ++seq;
  const peer = game.enemies[0];
  game._toggleCombatLock = () => { game.locked = game.locked ? null : peer; };
  const show = (i, inputAck, lockTargetId) => session.apply(frame(i, { inputAck, lockTargetId }));
  game.action('lock');
  show(1, 0, null);
  assert.equal(game.locked, peer);
  game.action('lock');
  show(2, 1, 'b');
  assert.equal(game.locked, null);
  show(3, 2, 'b');
  assert.equal(game.locked, peer);
  game.action('lock');
  show(34, 2, 'b');
  assert.equal(game.locked, peer);
});

test('联机剑击预热复用隐藏网格且不生成打击事件', async () => {
  const { SwordImpacts } = await import('../../dist/sword-impact.js');
  const { Scene } = await import('../../dist/vendor/three.module.js');
  const scene = new Scene(), impacts = new SwordImpacts(scene);
  const meshes = impacts.prepare();
  assert.equal(meshes.length, 3);
  impacts.prepare().forEach((mesh, i) => assert.equal(mesh, meshes[i]));
  assert.equal(scene.children.length, 3);
  assert.ok(meshes.every(m => !m.visible));
  assert.equal(impacts.active.length, 0);
  impacts.dispose();
  assert.equal(scene.children.length, 0);
});

test('房主刚切到追砍下一刀时，快照使用新招式的时间轴与序号', async t => {
  const { game, session } = await duel(t, true);
  const actor = game.hero;
  // The outgoing pose is still on the skeleton until the next skinning pass.
  Object.assign(actor.character, { source: 0, frame: 9982 });
  Object.assign(actor.combat, {
    busy: true, serial: 14,
    timeline: { pose: { id: 266, source: 1 }, frame: 9951 }
  });
  const self = session.snapshot().players.find(p => p.id === actor.networkId);
  assert.deepEqual([self.serial, self.pose, self.source, self.frame], [14, 266, 1, 9951]);
  assert.equal(actor.character.frame, 9982);
});
