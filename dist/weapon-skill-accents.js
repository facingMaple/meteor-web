import * as THREE from './vendor/three.module.js';
import { resolveWeaponSockets } from './native-effect-transforms.js';
import { SPEAR_PILLAR_CUES, SPEAR_PILLAR_POSE_ID, SPEAR_PILLAR_TIP } from './spear-pillar-smash.js';

const TAU = Math.PI * 2;
const LIMIT = 16;
const NATIVE_TO_MODEL = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
// 枪尖轨迹光带：每帧采样一次真实枪尖世界坐标（60fps 下 96 点≈1.6s），
// 保留 1.35s 的余晖，正好让「来回扫一圈」的弧同时在场。
// ground：枪尖擦地才留痕——0.25m 以下满亮，抬到 0.55m 完全消失，
// 举枪/收招那几段不该拖光。
const TIP_ARC = Object.freeze({ maxPoints: 96, keep: 1.35, width: .14, maxJump: 3, groundFull: .25, groundNone: .55 });
const CUES = {
  368: [[3, 'gather', .58], [18, 'feathers', .61]],
  369: [[1, 'crescent', .49], [8, 'feathers', .43]],
  560: [[11, 'cutLeft', .29], [23, 'cutRight', .32]],
  561: [[3, 'gather', .28], [11, 'orbit', .24], [18, 'orbit', .24], [25, 'crescent', .4]],
  562: [[14, 'rise', .55]],
  563: [[18, 'shock', .46]],
  571: [[10, 'gather', .29], [19, 'pierce', .37], [23, 'spiralJet', .33]],
  293: [[7, 'rise', .59], [35, 'rise', .57], [66, 'rise', .56]],
  294: [[7, 'pierce', .48]],
  566: [[26, 'fissure', .27], [30, 'sparks', .30], [34, 'fissure', .40]],
  // 长枪「蛟龙海覆波」（←→A，pose 290）：原版只有一片向前推的 wave 平面。
  // 枪尖实测在 0.8m 高、半径 4~5m 处大幅左右扫掠（覆盖约 300°），
  // 所以光效是"枪尖自己划出来的那道弧"，由 update 每帧采样真实枪尖坐标生成。
  290: [[14, 'tipArc', 1.7]],
};
// 自研招式的点缀在 dist/spear-pillar-smash.js 里按段落定义，这里只登记帧位。
for (const cue of SPEAR_PILLAR_CUES) (CUES[SPEAR_PILLAR_POSE_ID] ||= []).push(cue);
const PALETTES = {
  pillar:  [0xffe2a8, 0xff8a2a],
  sword:   [0xfbd1a0, 0xff784f],
  spear:   [0xbbf5ed, 0x55c4be],
  hammer:  [0xffde96, 0xff942d],
};

function path(kind, lane, t) {
  const taper = Math.sin(Math.PI * t) ** .64;
  if (kind === 'gather') {
    const angle = lane * TAU / 5 + t * .78, radius = .62 + t * .61;
    return [Math.sin(angle) * radius, .88 + t * .98 + .1 * Math.cos(lane), Math.cos(angle) * radius, taper * .095];
  }
  if (kind === 'feathers') {
    const spread = lane - 3, fan = .36 + t * 1.83;
    return [spread * fan * .43, .78 + (1.45 - Math.abs(spread) * .24) * t,
      .36 + fan * (1.12 - Math.abs(spread) * .16), taper * (.20 - Math.abs(spread) * .024)];
  }
  if (kind === 'pierce') {
    const angle = lane * TAU / 5 + 1, spread = (.10 + t * .78) * (lane % 2 ? 1 : .72);
    return [Math.cos(angle) * spread, 1.04 + Math.sin(angle) * spread, 2.75 - t * (2.05 + .21 * Math.sin(lane * 2)), taper * .07];
  }
  if (kind === 'spiralJet') {
    const angle = lane * Math.PI + t * TAU * 1.12, radius = .58 - .45 * t;
    return [Math.cos(angle) * radius, 1.06 + Math.sin(angle) * radius, .72 + 2.25 * t, taper * .10];
  }
  if (kind === 'fissure') {
    const angle = lane * TAU / 9 + Math.sin(t * 18 + lane) * .09, radius = .74 + t * (1.15 + .25 * Math.cos(lane * 7));
    return [Math.cos(angle) * radius, .12 + (lane % 3) * .03 + taper * .08, Math.sin(angle) * radius, taper * .090];
  }
  if (kind === 'sparks') {
    const angle = lane * 2.39996, radius = .68 + t * (.68 + (lane % 3) * .24);
    return [Math.cos(angle) * radius, .18 + t * (.58 + (lane % 4) * .19), Math.sin(angle) * radius, taper * .055];
  }
  if (kind === 'shock' || kind === 'rise') {
    const rising = kind === 'rise', angle = lane * TAU / 3 + t * (rising ? 3.05 : 1.80);
    const radius = rising ? .86 + t * .60 : 1.21 + t * .38;
    return [Math.sin(angle) * radius, rising ? .25 + t * 1.64 + lane * .17 : .17 + lane * .04 + taper * .12, Math.cos(angle) * radius, taper * (rising ? .17 : .10)];
  }
  const tilted = kind === 'cutLeft' || kind === 'cutRight', sign = kind === 'cutRight' ? -1 : 1;
  const arc = kind === 'orbit' ? 3.1 : 2.27, angle = (t - .5) * arc + lane * .22;
  const radius = 1.35 + lane * .37 + .53 * taper;
  const height = .98 + lane * .18 + (tilted ? (t - .5) * 1.7 * sign : .20 * taper);
  return [Math.sin(angle) * radius, height, Math.cos(angle) * radius - .45, taper * (lane === 0 ? .34 : .13)];
}

function geometryFor(kind) {
  const positions = [], uvs = [], indices = [];
  const steps = 22;
  const axial = kind === 'pierce' || kind === 'spiralJet' || kind === 'feathers';
  const lanes = { gather: 5, feathers: 7, pierce: 5, rise: 3, shock: 3, fissure: 9, sparks: 10 }[kind] ?? 2;
  for (let lane = 0; lane < lanes; lane++) {
    for (let step = 0; step <= steps; step++) {
      const t = step / steps, [x, y, z, width] = path(kind, lane, t);
      const radius = Math.hypot(x, z) || 1;
      for (const side of [-1, 1]) {
        const radial = width * side;
        positions.push(x + radial * (axial ? 1 : kind === 'fissure' ? -z / radius : x / radius),
          y + radial * (axial ? .57 : kind === 'fissure' ? 0 : .34),
          z + radial * (axial ? 0 : kind === 'fissure' ? x / radius : z / radius));
        uvs.push(side === -1 ? 0 : 1, t);
      }
      if (step) {
        const next = (lane * (steps + 1) + step) * 2;
        indices.push(next - 2, next - 1, next, next, next - 1, next + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

// 枪尖轨迹光带：几何每帧按真实枪尖世界坐标重建，所以顶点直接是世界坐标
// （mesh 不位移、不旋转）。横向做 billboard，带宽方向始终正对相机。
function tipArcMaterial([edge, ink]) {
  return new THREE.ShaderMaterial({ uniforms: { edge: { value: new THREE.Color(edge) }, ink: { value: new THREE.Color(ink) }, strength: { value: 0 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    vertexShader: `attribute vec2 arcUv; attribute float arcFade;
      varying vec2 ribbonUv; varying float fade;
      void main() { ribbonUv = arcUv; fade = arcFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 edge, ink; uniform float strength;
      varying vec2 ribbonUv; varying float fade;
      void main() {
        float transverse = ribbonUv.x, along = ribbonUv.y;
        float band = sin(transverse * 3.14159265);
        float core = exp(-abs(transverse - 0.5) * 7.0);
        float ribs = pow(0.5 + 0.5 * cos(along * 190.0), 5.0);
        float tip = smoothstep(0.0, 0.10, along);          // 起点也柔化，避免硬切
        gl_FragColor = vec4(mix(ink, edge, band), strength * fade * tip * (band * (0.30 + 0.26 * ribs) + core * 0.34));
        #include <colorspace_fragment>
      }` });
}

function tipArcGeometry() {
  const count = TIP_ARC.maxPoints * 2, geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('arcUv', new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('arcFade', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array((TIP_ARC.maxPoints - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  return geometry;
}

function accentMaterial([edge, ink], kind = '') {
  return new THREE.ShaderMaterial({ uniforms: { edge: { value: new THREE.Color(edge) }, ink: { value: new THREE.Color(ink) }, strength: { value: 0 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    vertexShader: `varying vec2 ribbonUv;
      void main() { ribbonUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 edge, ink; uniform float strength; varying vec2 ribbonUv;
      void main() {
        float transverse = ribbonUv.x; float along = ribbonUv.y;
        float rim = exp(-abs(transverse - 0.78) * 24.0);
        float rib = pow(0.5 + 0.5 * cos(along * 39.0 - transverse * 14.0), 4.0);
        float body = sin(transverse * 3.14159265) * (0.22 + 0.26 * rib);
        float taper = smoothstep(0.0, 0.15, along) * (1.0 - smoothstep(0.82, 1.0, along));
        gl_FragColor = vec4(mix(ink, edge, rim), strength * taper * (rim * 0.80 + body));
        #include <colorspace_fragment>
      }` });
}

export class WeaponSkillAccents {
  constructor(scene, manifest = null) {
    this.scene = scene; this.manifest = manifest; this.time = 0; this.active = []; this.casts = new WeakMap(); this.geometries = new Map();
    this.cameraAt = new THREE.Vector3();
  }
  hasCue(state) { return !state.blend && !!CUES[state.pose?.id]; }
  sample(actor, state, offset = 0) {
    if (!this.hasCue(state) || !state.frameIntervals?.length || !actor.root?.getWorldPosition) return;
    const previous = this.casts.get(actor), pose = state.pose;
    const cast = previous?.serial === state.serial && previous.poseId === pose.id ? previous : { serial: state.serial, poseId: pose.id, fired: new Set() };
    this.casts.set(actor, cast);
    for (const [index, [frame, kind, lifetime]] of CUES[pose.id].entries()) {
      if (cast.fired.has(index)) continue;
      const at = pose.start + frame, interval = state.frameIntervals.find(range => range.from <= at && range.to >= at && range.to > range.from);
      if (!interval) continue;
      cast.fired.add(index);
      const time = THREE.MathUtils.lerp(interval.timeFrom, interval.timeTo, (at - interval.from) / (interval.to - interval.from));
      this._add(actor, kind, lifetime, this.time + offset + time, pose.id);
    }
  }
  _add(actor, kind, lifetime, start, poseId = 0) {
    while (this.active.length >= LIMIT) this._remove(this.active[0]);
    const palette = poseId === SPEAR_PILLAR_POSE_ID ? PALETTES.pillar // 立棍劈棍：金色棍势
      : PALETTES[actor.weapon] || PALETTES.sword;
    if (kind === 'tipArc') {
      // 枪尖轨迹：顶点存世界坐标，mesh 自身不位移不旋转。
      const geometry = tipArcGeometry(), mesh = new THREE.Mesh(geometry, tipArcMaterial(palette));
      mesh.name = '兵器招式点缀 · tipArc'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.active.push({ actor, mesh, kind, lifetime, start, yaw: 0, size: 1, points: [], ownGeometry: geometry });
      return;
    }
    if (!this.geometries.has(kind)) this.geometries.set(kind, geometryFor(kind));
    const mesh = new THREE.Mesh(this.geometries.get(kind), accentMaterial(palette, kind));
    mesh.name = `兵器招式点缀 · ${kind}`;
    mesh.rotation.y = actor.root.rotation.y; mesh.visible = false; mesh.renderOrder = 2;
    actor.root.getWorldPosition(mesh.position);
    if (poseId === SPEAR_PILLAR_POSE_ID) {
      const grip = actor.character?.getAttachment('d_wpnR');
      if (grip) {
        mesh.position.copy(grip.localToWorld(new THREE.Vector3(0, SPEAR_PILLAR_TIP, 0)));
        if (kind !== 'rise') mesh.position.y = Math.max(actor.root.position.y, mesh.position.y);
      }
    } else if (kind === 'fissure' || kind === 'sparks') {
      mesh.position.x += Math.sin(mesh.rotation.y) * .7;
      mesh.position.z += Math.cos(mesh.rotation.y) * .7;
    }
    this.scene.add(mesh);
    this.active.push({ actor, mesh, kind, lifetime, start, yaw: mesh.rotation.y, size: poseId === SPEAR_PILLAR_POSE_ID ? .64 : 1 });
  }
  update(dt, camera = null) {
    this.time += dt;
    if (camera?.getWorldPosition) camera.getWorldPosition(this.cameraAt);
    else this.cameraAt.set(0, 0, 0);
    for (let index = this.active.length - 1; index >= 0; index--) {
      const cue = this.active[index], { actor, mesh, kind } = cue;
      const age = (this.time - cue.start) / cue.lifetime;
      if (age >= 1 || actor.dead || actor.disposed || actor.scriptRemoved || actor.combat?.reacting || actor.networkReactionPhase) { this._remove(cue); continue; }
      if (age < 0) continue;
      mesh.visible = true;
      if (kind === 'tipArc') { this._updateTipArc(cue, age); continue; }
      const travel = 1 - (1 - age) ** 2, gather = kind === 'gather';
      const vertical = kind === 'rise' || kind === 'feathers' || kind === 'sparks';
      const expands = kind === 'shock' || kind === 'fissure';
      const horizontal = gather ? 1.18 - .64 * travel : expands ? .68 + .95 * travel : .82 + .38 * travel;
      const depth = kind === 'spiralJet' ? .76 + .48 * travel : kind === 'pierce' ? .80 + .34 * travel : horizontal;
      mesh.scale.set(horizontal, vertical ? .73 + .46 * travel : 1, depth).multiplyScalar(cue.size);
      mesh.rotation.y = cue.yaw + (gather ? .45 : kind === 'rise' ? .85 : kind === 'orbit' ? .65 : 0) * travel;
      mesh.material.uniforms.strength.value = Math.min(1, (age + .015) / .13) * (1 - age) ** 1.2 * (gather ? .70 : .97);
    }
  }
  // 枪尖世界坐标：DES 挂点表里的 d_wpnre（-y 端就是枪头/刀尖），
  // 与原生武器拖尾取点方式一致。
  _tipWorld(actor) {
    if (!this.manifest) return null;
    const model = actor.weaponModel || actor.weaponModels?.[0];
    if (!model) return null;
    const sockets = resolveWeaponSockets(this.manifest, model.name, actor);
    const end = sockets?.d_wpnre || sockets?.d_wpnle;
    if (!end?.position) return null;
    model.updateWorldMatrix(true, false);
    return new THREE.Vector3(...end.position).applyMatrix4(NATIVE_TO_MODEL).applyMatrix4(model.matrixWorld);
  }
  _updateTipArc(cue, age) {
    const tip = this._tipWorld(cue.actor);
    // 只有枪尖贴着地面扫过的那一段才留光；举枪、抬枪、收招都不留。
    const ground = tip ? 1 - THREE.MathUtils.smoothstep(tip.y, TIP_ARC.groundFull, TIP_ARC.groundNone) : 0;
    if (tip && ground > 0) {
      const last = cue.points.at(-1);
      if (!last) cue.points.push({ p: tip, t: this.time });
      else {
        const gap = tip.distanceTo(last.p);
        // 掉帧或换手造成的瞬移不连线，避免拉出一条横穿场地的光带。
        if (gap > 1e-4) cue.points.push({ p: tip, t: this.time, break: gap >= TIP_ARC.maxJump });
      }
      if (cue.points.length > TIP_ARC.maxPoints) cue.points.shift();
    }
    cue.points = cue.points.filter(point => this.time - point.t <= TIP_ARC.keep);
    const points = cue.points, { position, arcUv, arcFade } = cue.mesh.geometry.attributes, indices = cue.mesh.geometry.index;
    const fadeBase = Math.min(1, (age + .015) / .10) * (1 - age) ** .8 * ground;
    cue.mesh.material.uniforms.strength.value = fadeBase;
    if (points.length < 2 || fadeBase <= .002) {
      cue.mesh.visible = fadeBase > .002;
      cue.mesh.geometry.setDrawRange(0, 0);
      return;
    }
    const head = points.length - 1, tangent = new THREE.Vector3(), view = new THREE.Vector3(), side = new THREE.Vector3();
    let count = 0;
    for (let i = 0; i < points.length; i++) {
      const point = points[i], previous = points[Math.max(0, i - 1)], next = points[Math.min(head, i + 1)];
      tangent.subVectors(next.p, previous.p);
      if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
      view.subVectors(this.cameraAt, point.p);
      side.crossVectors(tangent, view);
      if (side.lengthSq() < 1e-8) side.crossVectors(tangent, new THREE.Vector3(0, 1, 0));
      side.normalize();
      // 头部最宽最亮，越往尾部越细越淡，读起来是枪尖刚划出来的那一下。
      const along = i / head, heat = Math.pow(along, 1.6);
      const half = TIP_ARC.width * (.30 + .70 * heat) * .5;
      position.setXYZ(i * 2, point.p.x - side.x * half, point.p.y - side.y * half, point.p.z - side.z * half);
      position.setXYZ(i * 2 + 1, point.p.x + side.x * half, point.p.y + side.y * half, point.p.z + side.z * half);
      arcUv.setXY(i * 2, 0, along); arcUv.setXY(i * 2 + 1, 1, along);
      const age01 = Math.max(0, 1 - (this.time - point.t) / TIP_ARC.keep);
      arcFade.setX(i * 2, age01 ** 1.2); arcFade.setX(i * 2 + 1, age01 ** 1.2);
      const before = points[i - 1];
      // point.break 标记「这个点和上一个点之间瞬移了」，只断这一处；
      // before 自己是不是 break 点不影响 before→i 的连线。
      if (!before || point.break) continue;
      const a = (i - 1) * 2, b = i * 2;
      for (const vertex of [a, a + 1, b, b, a + 1, b + 1]) indices.setX(count++, vertex);
    }
    position.needsUpdate = arcUv.needsUpdate = arcFade.needsUpdate = indices.needsUpdate = true;
    cue.mesh.geometry.setDrawRange(0, count);
  }
  _remove(cue) {
    this.active.splice(this.active.indexOf(cue), 1); cue.mesh.removeFromParent(); cue.mesh.material.dispose();
    if (cue.ownGeometry) cue.ownGeometry.dispose();
  }
  clearActor(actor) {
    for (const cue of [...this.active]) if (cue.actor === actor) this._remove(cue);
    this.casts.delete(actor);
  }
  clear() { for (const cue of [...this.active]) this._remove(cue); this.casts = new WeakMap(); }
  dispose() { this.clear(); for (const geometry of this.geometries.values()) geometry.dispose(); this.geometries.clear(); }
}
