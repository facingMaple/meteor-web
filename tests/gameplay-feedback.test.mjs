import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import { MeteorGame } from '../dist/engine.js';
import { NetworkGame } from '../dist/network-game.js';
import { NetworkRooms } from '../dist/network-rooms.js';
import { NativeItemSystem, nativePickupCue, nativeItemStatusSnapshot, updateNativeScriptItems } from '../dist/native-items.js';

const res = JSON.parse(await readFile(new URL('../dist/assets/original/characters/meteor-res-data.json', import.meta.url)));
const itemRecords = new Map(res.allRecords.filter(r => r.type === 2).map(r => [r.id, r]));

function pickup(id, name = 'item') {
  const hero = { hp: 975, maxHp: 1000, rage: 80, root: new THREE.Group() };
  const instance = { name, root: new THREE.Group(), attributes: { active: 1, interactive: 1 },
    source: { properties: { model: itemRecords.get(id).model } } };
  const items = new NativeItemSystem({ itemRecords, getInstances: () => [instance] });
  const result = items.tryPickup(hero, 'story');
  assert.equal(result.itemId, id);
  return { hero, items, result, instance };
}

test('回复提示显示实际回血量，剧情酒坛内的包子按原定时间刷新', () => {
  const { hero, items, instance, result } = pickup(1, 'D_itRJug0101');
  assert.deepEqual(nativePickupCue(result), { effect: 'heal', text: '肉包 · 气血 +25' });
  const delay = itemRecords.get(1).parameters.find(p => p.words[0] === 13).words[1];
  hero.hp = 500;
  items.prepareWorld(delay - .01);
  assert.equal(items.peek(hero), null);
  items.prepareWorld(.01);
  assert.equal(instance.attributes.active, 1);
  assert.equal(items.tryPickup(hero).itemId, 1);
});

test('持续回复道具有独立的气血与怒气周期，联机快照保留周期且到期不再回复', () => {
  for (const [id, period, first, hp, rage] of [[32, .2, .2, 1000, 80], [33, .2, .2, 975, 81], [39, 1, 1.2, 975, 81]]) {
    const { hero } = pickup(id);
    assert.equal(nativeItemStatusSnapshot(hero.scriptItems[0]).period, period);
    updateNativeScriptItems(hero, first - .01);
    assert.deepEqual([hero.hp, hero.rage], [975, 80]);
    updateNativeScriptItems(hero, .01);
    assert.deepEqual([hero.hp, hero.rage], [hp, rage]);
    hero.scriptItems[0].remainingTicks = 2;
    updateNativeScriptItems(hero, .2);
    assert.deepEqual(hero.scriptItems, []);
    assert.deepEqual([hero.hp, hero.rage], [hp, rage]);
  }
});

test('低位命中检测不能隔墙、超距、误伤箱子或对同一酒坛重复结算', () => {
  const box = (z, height) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.4, height, .4));
    mesh.position.set(0, height / 2, z);
    mesh.updateMatrixWorld();
    return mesh;
  };
  const collider = box(1.2, .6), wall = box(.6, 2), hand = new THREE.Object3D();
  const jar = { name: 'D_RJug01', attributes: {}, colliders: [{ collider }] };
  collider.userData.nativeSceneInstance = jar;
  let hits = 0, blocked = true;
  const game = Object.assign(Object.create(MeteorGame.prototype), {
    running: true, trainingBreakables: { canHit: () => true },
    currentMap: { props: { getInstancesNear: () => [jar] } },
    raycaster: new THREE.Raycaster(), _applySceneAttack: () => hits++,
    _collisionCandidates: () => blocked ? [collider, wall] : [collider]
  });
  const actor = { root: new THREE.Group(), attackHits: new Set(), character: { getAttachment: () => hand } };
  const swing = z => {
    hand.position.set(0, 1.3, z);
    game._resolveSceneContacts(actor, {}, { index: 1, bones: ['hand'] });
  };
  swing(1.5);
  blocked = false;
  swing(.6);
  jar.name = 'D_Box01';
  swing(1.5);
  assert.equal(hits, 0);
  jar.name = 'D_RJug01';
  swing(1.5);
  swing(1.5);
  assert.equal(hits, 1);
  assert.equal(game.raycaster.far, Infinity);
});

test('拾取提示只给本人，隐身对手不暴露位置，其他角色保留空间音效', () => {
  const sounds = [], announcements = [], hero = { root: new THREE.Group() }, other = { root: new THREE.Group() };
  const game = Object.assign(Object.create(MeteorGame.prototype), {
    hero, _soundDefinition: (_, options) => sounds.push(options.position),
    _emit: text => announcements.push(text)
  });
  game._presentNativePickup(hero, { text: '自身' });
  game._presentNativePickup(other, { text: '对手' });
  other.networkItemStatuses = [{ statKey: 10, value: 1, remaining: 5 }];
  game._presentNativePickup(other, { text: '隐身' });
  assert.deepEqual(announcements, ['自身']);
  assert.deepEqual(sounds, [hero.root.position, other.root.position]);
});


test('房间转发拾取信息给客机，重复帧、过期事件不播放，异常数据被拒绝', () => {
  const rooms = new NetworkRooms(), host = rooms.create('房主', { maxPlayers: 2 });
  const code = host.room.code, guest = rooms.join(code, '客人');
  const call = (player, op, data = {}) => rooms.request(code, player.token, op, {
    round: rooms.rooms.get(code).round, ...data
  });
  for (const player of [host, guest]) call(player, 'ready', { ready: true });
  call(host, 'start');
  for (const player of [host, guest]) call(player, 'loaded');

  const pose = { id: 6, start: 0, end: 100, attacks: [] };
  function actor(player) {
    return {
      networkId: player.playerId, root: new THREE.Group(), hp: 1000, maxHp: 1000, rage: 0, grounded: true,
      combat: { data: { poses: new Map([[6, pose]]) }, serial: 1, timeline: { pose, frame: 0 }, play() {} },
      character: { frame: 0, setPoseFrame() {} }
    };
  }
  const cues = [];
  function session(player, peer) {
    const game = {
      hero: actor(player), enemies: [actor(peer)], matchElapsed: 1, pause() {}, _hud() {},
      _presentNativePickup(fighter, cue) { cues.push([fighter.networkId, cue]); }
    };
    const client = { host: player === host, playerId: player.playerId, send() {} };
    const session = new NetworkGame(game, client, guest.room);
    session.active = true;
    return session;
  }
  const authority = session(host, guest), replica = session(guest, host);
  function publish() {
    const frame = JSON.parse(JSON.stringify(authority.snapshot()));
    call(host, 'sync', { frame });
    replica.apply(call(guest, 'sync').frame);
  }
  try {
    const player = authority.game.enemies[0];
    const cue = { time: .95, effect: 'heal', text: '肉包 · 气血 +25' };
    Object.assign(player, { pickupSerial: 1, pickupCue: cue });
    publish();
    authority.game.matchElapsed = 1.1;
    publish();
    player.pickupSerial++;
    authority.game.matchElapsed = 2;
    publish();
    assert.deepEqual(cues, [[guest.playerId, cue]]);
    for (const invalid of [{ effect: 'invalid' }, { time: -1 }, { text: 'x'.repeat(257) }]) {
      const frame = authority.snapshot();
      frame.players[1].pickupCue = { ...cue, ...invalid };
      assert.throws(() => call(host, 'sync', { frame }), /无效/);
    }
  } finally {
    authority.dispose();
    replica.dispose();
  }
});
