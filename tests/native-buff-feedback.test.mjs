import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import { NativeBuffFeedback } from '../dist/native-buff-feedback.js';
import { NativeItemSystem, useNativeScriptItem, updateNativeScriptItems } from '../dist/native-items.js';

const res = JSON.parse(await readFile(new URL('../dist/assets/original/characters/meteor-res-data.json', import.meta.url)));
const items = new Map(res.allRecords.filter(record => record.type === 2).map(record => [record.id, record]));

function fighter() {
  const root = new THREE.Group();
  for (const [name, x, y] of [['b', 0, 1.6], ['bbu_L_Finger01', -0.7, 1], ['bbu_R_Finger01', 0.7, 1.2]]) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, 0);
    root.add(bone);
  }
  return { root, hp: 1000, maxHp: 1000, character: { getAttachment: name => root.getObjectByName(name) } };
}

function pickUp(actor, id) {
  const instance = {
    name: 'pickup-' + id,
    source: { properties: { model: items.get(id).model } },
    root: actor.root.clone(false),
    attributes: { active: 1, interactive: 1, collision: 1 },
    setActive(value) { this.attributes.active = Number(value); },
    setCollision(value) { this.attributes.collision = Number(value); }
  };
  const system = new NativeItemSystem({ itemRecords: items, getInstances: () => [instance] });
  return system.tryPickup(actor);
}

const counts = vfx => [vfx.shields.count, vfx.hands.count];
function instancePosition(batch, index) {
  const transform = new THREE.Matrix4();
  batch.getMatrixAt(index, transform);
  return new THREE.Vector3().setFromMatrixPosition(transform).toArray();
}

test('铜皮和嗜战从地面拾取后立即显示，刷新和各自到期保持独立', () => {
  const actor = fighter(), vfx = new NativeBuffFeedback(new THREE.Scene());
  assert.equal(pickUp(actor, 3).ok, true);
  vfx.update(0, [actor], actor);
  assert.deepEqual(counts(vfx), [1, 0]);
  assert.equal(pickUp(actor, 4).ok, true);
  vfx.update(0, [actor], actor);
  assert.deepEqual(counts(vfx), [1, 2]);
  updateNativeScriptItems(actor, 10);
  assert.equal(pickUp(actor, 4).refreshed, true);
  vfx.update(.1, [actor], actor);
  assert.deepEqual(counts(vfx), [1, 2]);
  updateNativeScriptItems(actor, 61);
  vfx.update(.1, [actor], actor);
  assert.deepEqual(counts(vfx), [1, 0]);
  updateNativeScriptItems(actor, 20);
  vfx.update(.1, [actor], actor);
  assert.deepEqual(counts(vfx), [0, 0]);
  assert.equal(vfx.shields.visible, false);
  vfx.dispose();
});

test('特效绑定当前渲染骨骼，两侧手光独立跟随动作及替换外观的显示骨骼', () => {
  const actor = fighter(), vfx = new NativeBuffFeedback(new THREE.Scene());
  useNativeScriptItem(actor, items.get(3));
  useNativeScriptItem(actor, items.get(4));
  actor.root.position.set(5, 1, -2);
  actor.character.getAttachment('bbu_R_Finger01').position.y = 2;
  actor.character.getVisualAttachmentMatrix = (name, target) => name === 'bbu_L_Finger01' ? target.makeTranslation(4, 4, -2) : null;
  vfx.update(.1, [actor], actor);
  assert.deepEqual(instancePosition(vfx.shields, 0).map(n => Math.round(n * 10) / 10), [5, 2.6, -2]);
  assert.deepEqual(instancePosition(vfx.hands, 0), [4, 4, -2]);
  assert.deepEqual(instancePosition(vfx.hands, 1).map(n => Math.round(n * 10) / 10), [5.7, 3, -2]);
  vfx.dispose();
});

test('联机只读取权威增益，死亡、隐身与离场时清除，两个渲染批次可复用', () => {
  const scene = new THREE.Scene(), actor = fighter(), vfx = new NativeBuffFeedback(scene);
  useNativeScriptItem(actor, items.get(4));
  actor.networkItemStatuses = [];
  vfx.update(0, [actor]);
  assert.deepEqual(counts(vfx), [0, 0]);
  actor.networkItemStatuses = [...actor.scriptItems];
  vfx.update(0, [actor]);
  assert.deepEqual(counts(vfx), [0, 2]);
  actor.dead = true;
  vfx.update(0, [actor]);
  assert.deepEqual(counts(vfx), [0, 0]);
  actor.dead = false;
  actor.networkItemStatuses.push({ statKey: 10, value: 1, remaining: 20 });
  vfx.update(0, [actor]);
  assert.deepEqual(counts(vfx), [0, 0]);
  vfx.update(0, [actor], actor);
  assert.deepEqual(counts(vfx), [0, 2]);
  vfx.update(0, []);
  assert.deepEqual(counts(vfx), [0, 0]);
  assert.deepEqual(scene.children, [vfx.shields, vfx.hands, vfx.auras]);
  vfx.clear();
  vfx.dispose();
  assert.deepEqual(scene.children, []);
});

test('移速跟双脚、气血上限跟身体，立即拾取光效独立到期',()=>{
  const actor=fighter(), vfx=new NativeBuffFeedback(new THREE.Scene());
  for(const side of ['L','R']) {
    const foot=new THREE.Bone();
    foot.name=`bad_${side}_Foot`;
    foot.position.set(side==='L'?-.5:.5,.25,0);
    actor.root.add(foot);
  }
  assert.equal(pickUp(actor,5).ok,true);
  assert.equal(pickUp(actor,2).ok,true);
  vfx.playPickup(actor,'rage');
  vfx.update(.1,[actor],actor);
  assert.equal(vfx.hands.count,2);
  assert.deepEqual(instancePosition(vfx.hands,0),[-.5,.25,0]);
  assert.equal(vfx.auras.count,2);
  const sustain=new THREE.Color(), burst=new THREE.Color();
  vfx.auras.getColorAt(0,sustain);vfx.auras.getColorAt(1,burst);
  assert.notEqual(sustain.getHex(),burst.getHex());
  vfx.update(.8,[actor],actor);
  assert.equal(vfx.auras.count,1);
  actor.dead=true;
  vfx.update(0,[actor],actor);
  assert.equal(vfx.visible,false);
  vfx.dispose();
});
