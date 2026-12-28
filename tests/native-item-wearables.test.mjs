import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import * as THREE from '../dist/vendor/three.module.js';
import { parseGmb } from '../dist/gmc-loader.js';
import { NativeItemWearables } from '../dist/native-item-wearables.js';

const root = new URL('../dist/assets/original/wearables/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root)));
const sha256 = data => createHash('sha256').update(data).digest('hex');

test('五件穿戴道具引用九个真实模型部件、贴图和原始骨骼绑定', async () => {
  assert.deepEqual(Object.values(manifest).map(item => item.parts.length), [1, 2, 4, 1, 1]);
  assert.deepEqual(manifest[29].parts[0].bindings, ['bau_Head', 'bau_Neck']);
  for (const definition of Object.values(manifest)) {
    assert.equal(sha256(await readFile(new URL(definition.source, root))), definition.sha256);
    for (const part of definition.parts) {
      const model = await readFile(new URL(part.model, root));
      assert.equal(sha256(model), part.sha256);
      const desText = await readFile(new URL(part.description, root), 'utf8');
      const geometry = parseGmb(model.buffer.slice(model.byteOffset, model.byteOffset + model.byteLength), {
        scale: 1, groundZ: 0, desText, skipEffects: false
      });
      assert.ok(geometry.children.some(mesh => mesh.visible && mesh.geometry.index.count > 0));
      for (const texture of part.textures) {
        assert.ok((await stat(new URL(texture.url, root))).size > 0);
        if (texture.alpha) assert.ok((await stat(new URL(texture.alpha, root))).size > 0);
      }
    }
  }
});

function actor() {
  const root = new THREE.Group();
  const head = new THREE.Bone(), neck = new THREE.Bone();
  head.name = 'bau_Head'; head.position.set(1, 3, 0);
  neck.name = 'bau_Neck'; neck.rotation.z = Math.PI / 2;
  root.add(head, neck);
  return { root, hp: 1000, character: { getAttachment: name => root.getObjectByName(name) } };
}

test('客机穿戴模型跟随位置骨骼及旋转骨骼，到期、隐身和死亡回收实例', async () => {
  const peer = actor(), scene = new THREE.Scene(), template = new THREE.Group();
  let loads = 0;
  const renderer = new NativeItemWearables(scene, async () => {
    loads++;
    return [{ model: template, bindings: manifest[29].parts[0].bindings, local: new THREE.Matrix4().makeTranslation(1, 0, 0) }];
  });
  const copper = { id: 29, remaining: 9 };
  peer.scriptItems = [copper];
  peer.networkItemStatuses = [];
  renderer.update([peer]);
  assert.equal(loads, 0);
  peer.networkItemStatuses = [copper];
  renderer.update([peer]);
  await Promise.resolve();
  renderer.update([peer]);
  const placed = renderer.group.children[0];
  const point = new THREE.Vector3().setFromMatrixPosition(placed.matrix);
  assert.ok(point.distanceTo(new THREE.Vector3(1, 4, 0)) < 1e-12);
  peer.root.position.x = 3;
  renderer.update([peer]);
  assert.equal(renderer.group.children[0], placed);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(placed.matrix).distanceTo(new THREE.Vector3(4, 4, 0)) < 1e-12);
  peer.networkItemStatuses.push({ statKey: 10, value: 1, remaining: 5 });
  renderer.update([peer]);
  assert.equal(renderer.visible, false);
  renderer.update([peer], peer);
  assert.equal(renderer.visible, true);
  peer.dead = true;
  renderer.update([peer], peer);
  assert.equal(renderer.visible, false);
  peer.dead = false;
  peer.networkItemStatuses = [{ ...copper, remaining: 0 }];
  renderer.update([peer], peer);
  assert.equal(renderer.visible, false);
  assert.equal(loads, 1);
  renderer.dispose();
  assert.deepEqual(scene.children, []);
});

test('离场时未完成的模型读取不会生成残留穿戴物', async () => {
  const peer = actor();
  peer.scriptItems = [{ id: 30, remaining: 9 }];
  let finish;
  const renderer = new NativeItemWearables(new THREE.Scene(), () => new Promise(resolve => { finish = resolve; }));
  renderer.update([peer]);
  const template = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  let released = false;
  template.geometry.addEventListener('dispose', () => { released = true; });
  renderer.dispose();
  finish([{ model: template }]);
  await Promise.resolve();
  assert.equal(released, true);
  assert.equal(renderer.visible, false);
});
