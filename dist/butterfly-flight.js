import * as THREE from './vendor/three.module.js';

const SAMPLES = 18;
const MAX_BUTTERFLIES = 5;
const TAIL_SECONDS = 0.58;
const ICE = new THREE.Color(0x9cecff);
const VIOLET = new THREE.Color(0x8173ff);

export function sampleButterflyFlight(target, index, time, start, end, scale = 1) {
  const length = end - start;
  const cycle = (length > 30 ? 8.6 : 6.6) + index % 3 * .43;
  const travel = .5 - .5 * Math.cos(2 * Math.PI * (time / cycle + index * .194));
  const angle = time * (2.95 + index % 3 * .23) + index * 2.39996;
  const radius = (1.35 + (index % 3) * .43 + .42 * Math.sin(time * 1.7 + index)
    + .38 * Math.sin(Math.PI * travel)) * scale;
  return target.set(radius * Math.cos(angle), radius * Math.sin(angle),
    THREE.MathUtils.lerp(start, end, travel));
}

export class ButterflyFlightTrails {
  constructor(scene) {
    this.geometry = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(MAX_BUTTERFLIES * SAMPLES * 9), 3).setUsage(THREE.DynamicDrawUsage);
    this.colors = new THREE.BufferAttribute(new Float32Array(MAX_BUTTERFLIES * SAMPLES * 12), 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('color', this.colors);
    const indices = [];
    for (let i = 0; i < MAX_BUTTERFLIES; i++) {
      for (let row = 0; row < SAMPLES - 1; row++) {
        const a = (i * SAMPLES + row) * 3;
        indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
      }
    }
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'butterfly-flight-trails';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.hide();
    scene.add(this.mesh);
    this.previous = new THREE.Vector3();
    this.point = new THREE.Vector3();
    this.side = new THREE.Vector3();
    this.view = new THREE.Vector3();
    this.color = new THREE.Color();
  }

  update(weapon, time, start, end, count, camera, scale = 1) {
    if (camera) camera.getWorldDirection(this.view);
    else this.view.set(0, 1, 0);
    const world = weapon.matrixWorld;
    const rows = SAMPLES - 1;
    const interval = TAIL_SECONDS / rows;
    for (let i = 0; i < count; i++) {
      sampleButterflyFlight(this.previous, i, time - TAIL_SECONDS - interval, start, end, scale).applyMatrix4(world);
      for (let row = 0; row < SAMPLES; row++) {
        const t = row / rows;
        sampleButterflyFlight(this.point, i, time - (1 - t) * TAIL_SECONDS, start, end, scale).applyMatrix4(world);
        this.side.subVectors(this.point, this.previous).cross(this.view);
        const width = .013 * t ** .68;
        if (this.side.lengthSq() < 1e-10) this.side.set(1, 0, 0);
        this.side.normalize().multiplyScalar(width);
        this.previous.copy(this.point);

        const k = (i * SAMPLES + row) * 3;
        const { x, y, z } = this.point;
        this.positions.setXYZ(k, x - this.side.x, y - this.side.y, z - this.side.z);
        this.positions.setXYZ(k + 1, x, y, z);
        this.positions.setXYZ(k + 2, x + this.side.x, y + this.side.y, z + this.side.z);
        const glint = Math.max(0, Math.cos(t * 27 - time * 9 + i)) ** 9;
        const alpha = t ** 1.55 * (.53 + .28 * glint);
        const { r, g, b } = this.color.copy(VIOLET).lerp(ICE, .18 + .68 * t);
        this.colors.setXYZW(k, r, g, b, 0);
        this.colors.setXYZW(k + 1, r, g, b, alpha);
        this.colors.setXYZW(k + 2, r, g, b, 0);
      }
    }
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
    this.geometry.setDrawRange(0, count * rows * 12);
    this.mesh.visible = count > 0;
  }

  hide() {
    this.mesh.visible = false;
    this.geometry.setDrawRange(0, 0);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
