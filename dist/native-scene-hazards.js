import * as THREE from './vendor/three.module.js';

// The PST supplies the switch and damage, but no repeat interval. Use the
// simulation clock per fighter and machine, independent of render frame rate.
const REPEAT_SECONDS = .75;
const body = new THREE.Box3(), bounds = new THREE.Box3(), triangle = new THREE.Triangle();

function touchesMesh(mesh) {
  const { geometry, matrixWorld } = mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  if (!body.intersectsBox(bounds.copy(geometry.boundingBox).applyMatrix4(matrixWorld))) return false;
  // A rotated spike row's world bounds include safe ground. Test the actual
  // triangles, including the spikes that have no blocking mesh at all.
  const { index, attributes: { position } } = geometry;
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i += 3) {
    triangle.a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrixWorld);
    triangle.b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrixWorld);
    triangle.c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(matrixWorld);
    if (body.intersectsTriangle(triangle)) return true;
  }
  return false;
}

export class SceneHazards {
  constructor(items) {
    this.sources = [];
    for (const { instance, source } of items) {
      if (!instance) continue;
      // Scene_OnLoad changes the script class to "machine". Preserve the
      // original DES damageNN value when the PST supplies no damagevalue.
      const base = Number(/^"?damage(\d+)"?$/i.exec(source.properties?.name)?.[1]);
      if (!(base > 0) && !(instance.attributes.damagevalue > 0)) continue;
      const meshes = [];
      instance.model.traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
      this.sources.push({ instance, base, meshes, next: new WeakMap() });
    }
  }

  contact(actor, time, radius, height) {
    const p = actor.root.position;
    // Blocking movement stops up to one normal walking step short of a wall.
    const reach = radius + .14;
    body.min.set(p.x - reach, p.y - .04, p.z - reach);
    body.max.set(p.x + reach, p.y + height, p.z + reach);
    for (const { instance, base, meshes, next } of this.sources) {
      const a = instance.attributes, amount = Number(a.damagevalue ?? base);
      if (!Number(a.active) || !Number(a.damage) || !(amount > 0) || time < next.get(actor)) continue;
      if (!meshes.some(touchesMesh)) continue;
      next.set(actor, time + REPEAT_SECONDS);
      return { objectName: instance.name, amount };
    }
    return null;
  }
}
