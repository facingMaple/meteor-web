import * as THREE from './vendor/three.module.js';
import { nativeIsInvisible, PICKUP_CUE_SECONDS } from './native-items.js';

const ACTOR_LIMIT = 32;
const HANDS = ['L', 'R'];
const PICKUP_COLORS = new Map([
  ['heal', 0x83efad], ['rage', 0xffb75c], ['refine', 0xe5b7ff], ['weapon', 0xffdf9b]
]);

function createBatch(geometry, capacity, name, vertexShader, fragmentShader) {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  return mesh;
}

function finishBatch(mesh, count, time) {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.material.uniforms.time.value = time;
}

// 1.07 DefUP uses a sphere on bone b. PowUP uses red light on the
// two finger bones. The materials below are Web adaptations.
export class NativeBuffFeedback {
  constructor(scene) {
    this.shields = createBatch(new THREE.SphereGeometry(1, 20, 14), ACTOR_LIMIT, '铜皮 · 防护罩', `
      varying vec3 spherePoint;
      varying vec3 viewDirection;
      varying vec3 viewNormal;
      void main() {
        vec4 point = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        spherePoint = position;
        viewDirection = -point.xyz;
        viewNormal = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal;
        gl_Position = projectionMatrix * point;
      }
    `, `
      uniform float time;
      varying vec3 spherePoint;
      varying vec3 viewDirection;
      varying vec3 viewNormal;
      void main() {
        float facing = max(0.0, dot(normalize(viewDirection), normalize(viewNormal)));
        float rim = pow(1.0 - facing, 2.7);
        float wave = pow(0.5 + 0.5 * cos(spherePoint.y * 17.0 - time * 3.0), 14.0);
        float pulse = 0.82 + 0.18 * cos(time * 2.2);
        float alpha = (0.018 + 0.42 * rim + 0.08 * wave * (0.45 + 0.55 * rim)) * pulse;
        gl_FragColor = vec4(mix(vec3(0.56, 0.62, 0.64), vec3(0.92, 0.94, 0.91), rim), alpha);
      }
    `);
    this.hands = createBatch(new THREE.PlaneGeometry(1, 1), ACTOR_LIMIT * 4, '攻击与速度增益 · 手脚红光', `
      varying vec2 glowPoint;
      void main() {
        vec4 center = modelViewMatrix * instanceMatrix[3];
        center.xy += position.xy * instanceMatrix[0].x;
        center.z += 0.09;
        glowPoint = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * center;
      }
    `, `
      uniform float time;
      varying vec2 glowPoint;
      void main() {
        float distanceFromHand = length(glowPoint);
        float falloff = max(0.0, 1.0 - distanceFromHand);
        float core = pow(falloff, 7.0);
        float pulse = 0.78 + 0.22 * cos(time * 3.2);
        gl_FragColor = vec4(1.0, 0.065 + 0.65 * core, 0.025 + 0.30 * core,
          (0.75 * pow(falloff, 2.1) + 0.25 * core) * pulse);
      }
    `);
    this.auras = createBatch(new THREE.PlaneGeometry(1, 1), ACTOR_LIMIT * 4, '道具 · 气血、怒气与装备光效', `
      varying vec2 glowPoint;
      varying vec3 glowColor;
      varying float strength;
      void main() {
        vec4 center = modelViewMatrix * instanceMatrix[3];
        center.xy += position.xy * instanceMatrix[0].x;
        center.z += instanceMatrix[2].z;
        glowPoint = uv * 2.0 - 1.0;
        glowColor = instanceColor;
        strength = instanceMatrix[1].y;
        gl_Position = projectionMatrix * center;
      }
    `, `
      uniform float time;
      varying vec2 glowPoint;
      varying vec3 glowColor;
      varying float strength;
      void main() {
        float radius = length(glowPoint / vec2(1.0, 0.85));
        float ring = 1.0 - smoothstep(0.025, 0.15, abs(radius - 0.72));
        float core = pow(max(0.0, 1.0 - radius), 2.5);
        float pulse = 0.82 + 0.18 * cos(time * 5.0 + glowPoint.y * 3.0);
        gl_FragColor = vec4(glowColor, (0.68 * ring + 0.5 * core) * strength * pulse);
      }
    `);
    // Seed the per-instance color before Three.js first compiles this batch.
    this.color = new THREE.Color();
    this.auras.setColorAt(0, this.color);
    this.auras.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.pickups = new Map();
    this.matrix = new THREE.Matrix4();
    this.position = new THREE.Vector3();
    this.time = 0;
    scene.add(this.shields, this.hands, this.auras);
  }

  get visible() { return this.shields.visible || this.hands.visible || this.auras.visible; }

  playPickup(actor, effect) {
    if (!this.disposed && actor && PICKUP_COLORS.has(effect)) this.pickups.set(actor, { effect, expires: this.time + PICKUP_CUE_SECONDS });
  }

  attachmentPosition(actor, name) {
    const node = actor.character?.getAttachment?.(name);
    if (!node) return null;
    node.getWorldPosition(this.position);
    const visual = actor.character.getVisualAttachmentMatrix?.(name, this.matrix);
    if (visual) this.position.setFromMatrixPosition(visual);
    return this.position;
  }

  update(dt, actors, observer) {
    if (this.disposed) return;
    this.time += dt;
    let shields = 0, hands = 0, auras = 0;
    for (const [actor, pickup] of this.pickups) {
      if (pickup.expires <= this.time || actor.dead || actor.disposed || actor.scriptRemoved || !actors.includes(actor)) this.pickups.delete(actor);
    }
    for (const actor of actors) {
      if (!actor?.root || !actor.root.visible || actor.dead || actor.disposed || actor.scriptRemoved || !(actor.hp > 0)) continue;
      const statuses = actor.networkItemStatuses ?? actor.scriptItems ?? [];
      const pickup = this.pickups.get(actor);
      if ((!statuses.length && !pickup) || (actor !== observer && nativeIsInvisible(actor))) continue;
      let defense = false, attack = false, speed = false, maxHp = false, recovery = false, rage = false;
      for (const item of statuses) {
        if (!Number.isFinite(item.remaining) || item.remaining <= 0 || !(item.value > 0)) continue;
        if (item.statKey === 4) defense = true;
        if (item.statKey === 3) attack = true;
        if (item.statKey === 5 && item.value > 100) speed = true;
        if (item.statKey === 1) maxHp = true;
        if (item.id === 32 && item.statKey === 2) recovery = true;
        if ((item.id === 33 || item.id === 39) && item.statKey === 6) rage = true;
      }

      if (defense && shields < ACTOR_LIMIT) {
        const center = this.attachmentPosition(actor, 'b');
        if (!center) actor.root.getWorldPosition(this.position).y += 1.6;
        this.matrix.makeScale(1.6, 1.6, 1.6).setPosition(this.position);
        this.shields.setMatrixAt(shields++, this.matrix);
      }
      for (const side of HANDS) {
        if (attack && hands < this.hands.instanceMatrix.count &&
            (this.attachmentPosition(actor, `bbu_${side}_Finger01`) ?? this.attachmentPosition(actor, `bau_${side}_Hand`))) {
          this.matrix.makeScale(1.12, 1.12, 1.12).setPosition(this.position);
          this.hands.setMatrixAt(hands++, this.matrix);
        }
        if (speed && hands < this.hands.instanceMatrix.count && this.attachmentPosition(actor, `bad_${side}_Foot`)) {
          this.matrix.makeScale(.92, .92, .92).setPosition(this.position);
          this.hands.setMatrixAt(hands++, this.matrix);
        }
      }
      if (maxHp) auras = this._aura(auras, actor, 'b', 1.6, 2.3, .38, 0xd9f3e7);
      if (recovery) auras = this._aura(auras, actor, 'bau_Head', 2.8, .95, .65, 0x83efad);
      if (rage) auras = this._aura(auras, actor, 'bad_Pelvis', 1.5, 1.15, .65, 0xf1af69);
      if (pickup) {
        const remaining = (pickup.expires - this.time) / PICKUP_CUE_SECONDS;
        auras = this._aura(auras, actor, 'b', 1.6, 2 + (1 - remaining) * 1.1, remaining, PICKUP_COLORS.get(pickup.effect));
      }
    }
    finishBatch(this.shields, shields, this.time);
    finishBatch(this.hands, hands, this.time);
    finishBatch(this.auras, auras, this.time);
    if (auras) this.auras.instanceColor.needsUpdate = true;
  }

  _aura(index, actor, attachment, height, size, strength, color) {
    if (index >= this.auras.instanceMatrix.count) return index;
    if (!this.attachmentPosition(actor, attachment)) actor.root.getWorldPosition(this.position).y += height;
    this.matrix.makeScale(size, strength, .32).setPosition(this.position);
    this.auras.setMatrixAt(index, this.matrix);
    this.auras.setColorAt(index, this.color.setHex(color));
    return index + 1;
  }

  clear() {
    this.time = 0;
    finishBatch(this.shields, 0, 0);
    finishBatch(this.hands, 0, 0);
    finishBatch(this.auras, 0, 0);
    this.pickups.clear();
  }

  dispose() {
    if (this.disposed) return;
    this.clear();
    for (const mesh of [this.shields, this.hands, this.auras]) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.disposed = true;
  }
}
