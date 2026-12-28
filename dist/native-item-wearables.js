import * as THREE from './vendor/three.module.js';
import { loadGmb } from './gmc-loader.js';
import { nativeIsInvisible } from './native-items.js';

const MANIFEST = new URL('./assets/original/wearables/manifest.json', import.meta.url);
const WEARABLE_ITEMS = new Set([29, 30, 31, 32, 33]);
// loadGmb has already converted each vertex out of the EF's native basis.
const MODEL_TO_EFFECT = new THREE.Matrix4().makeRotationX(Math.PI / 2);
let manifestPromise;

function releaseParts(parts) {
  const resources = new Set();
  for (const { model } of parts) model.traverse(node => {
    if (!node.isMesh) return;
    resources.add(node.geometry);
    for (const material of [].concat(node.material)) {
      resources.add(material);
      if (material.map) resources.add(material.map);
      if (material.alphaMap) resources.add(material.alphaMap);
    }
  });
  for (const resource of resources) resource.dispose();
}

export async function loadNativeWearable(id) {
  manifestPromise ??= fetch(MANIFEST).then(response => {
    if (!response.ok) throw Error('穿戴模型清单读取失败');
    return response.json();
  }).catch(error => { manifestPromise = undefined; throw error; });
  const { parts } = (await manifestPromise)[id];
  const loaded = await Promise.allSettled(parts.map(async part => {
    const textureMap = {}, textureAlphaMap = {};
    for (const texture of part.textures) {
      textureMap[texture.name] = new URL(texture.url, MANIFEST).href;
      if (texture.alpha) textureAlphaMap[texture.name] = new URL(texture.alpha, MANIFEST).href;
    }
    const response = await fetch(new URL(part.description, MANIFEST));
    if (!response.ok) throw Error(`穿戴模型说明读取失败 ${part.description}`);
    const model = await loadGmb(new URL(part.model, MANIFEST).href, {
      scale: 1, groundZ: 0, unlit: true, skipEffects: false, desText: await response.text(),
      name: part.model.split('/').at(-1), textureMap, textureAlphaMap
    });
    model.traverse(node => { if (node.isMesh) node.castShadow = false; });
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...part.position), new THREE.Quaternion(...part.quaternion).normalize(),
      new THREE.Vector3(...part.scale)
    ).multiply(MODEL_TO_EFFECT);
    return { model, local, bindings: part.bindings };
  }));
  const ready = loaded.filter(result => result.status === 'fulfilled').map(result => result.value);
  if (ready.length !== parts.length) {
    releaseParts(ready);
    throw loaded.find(result => result.status === 'rejected').reason;
  }
  return ready;
}

export class NativeItemWearables {
  constructor(scene, load = loadNativeWearable) {
    this.group = new THREE.Group();
    this.group.name = '战斗道具穿戴模型';
    scene.add(this.group);
    this.load = load;
    this.assets = new Map();
    this.actors = new Map();
    this.anchor = new THREE.Matrix4();
    this.rotation = new THREE.Matrix4();
    this.position = new THREE.Vector3();
  }

  get visible() { return this.group.children.length > 0; }

  _asset(id) {
    let asset = this.assets.get(id);
    if (asset) return asset;
    asset = {};
    this.assets.set(id, asset);
    this.load(id).then(parts => {
      if (this.disposed) releaseParts(parts);
      else asset.parts = parts;
    }).catch(error => console.warn('道具穿戴模型读取失败', id, error));
    return asset;
  }

  _attachment(character, name, target) {
    const bone = character.getAttachment(name);
    if (!bone) return null;
    bone.updateWorldMatrix(true, false);
    return character.getVisualAttachmentMatrix?.(name, target) || target.copy(bone.matrixWorld);
  }

  _updateParts(actor, parts) {
    for (const { model, bindings, local } of parts) {
      const [origin, rotation] = bindings;
      const point = this._attachment(actor.character, origin, this.anchor);
      const basis = origin === rotation ? point : this._attachment(actor.character, rotation, this.rotation);
      model.visible = !!(point && basis);
      if (!model.visible) continue;
      this.position.setFromMatrixPosition(point);
      model.matrix.copy(basis).setPosition(this.position).multiply(local);
      model.matrixWorldNeedsUpdate = true;
    }
  }

  update(actors, observer) {
    if (this.disposed) return;
    for (const actor of this.actors.keys()) if (!actors.includes(actor)) this.clearActor(actor);
    for (const actor of actors) {
      if (!actor?.character?.getAttachment || !actor.root?.visible || actor.dead || actor.disposed ||
          actor.scriptRemoved || !(actor.hp > 0) || (actor !== observer && nativeIsInvisible(actor))) {
        this.clearActor(actor);
        continue;
      }
      const statuses = actor.networkItemStatuses ?? actor.scriptItems;
      let attached = this.actors.get(actor);
      if (attached) for (const [id, parts] of attached) {
        if (!statuses?.some(item => item.id === id && item.remaining > 0)) {
          for (const { model } of parts) model.removeFromParent();
          attached.delete(id);
        }
      }
      for (const item of statuses ?? []) {
        if (!WEARABLE_ITEMS.has(item.id) || !(item.remaining > 0)) continue;
        const asset = this._asset(item.id);
        if (!asset.parts || attached?.has(item.id)) continue;
        if (!attached) { attached = new Map(); this.actors.set(actor, attached); }
        attached.set(item.id, asset.parts.map(part => {
          const model = part.model.clone(true);
          model.matrixAutoUpdate = false;
          this.group.add(model);
          return { ...part, model };
        }));
      }
      if (!attached?.size) { if (attached) this.actors.delete(actor); continue; }
      for (const parts of attached.values()) this._updateParts(actor, parts);
    }
  }

  clearActor(actor) {
    const attached = this.actors.get(actor);
    if (!attached) return;
    for (const parts of attached.values()) for (const { model } of parts) model.removeFromParent();
    this.actors.delete(actor);
  }

  clear() {
    this.group.clear();
    this.actors.clear();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.group.removeFromParent();
    for (const { parts } of this.assets.values()) if (parts) releaseParts(parts);
    this.assets.clear();
  }
}
