import * as THREE from './vendor/three.module.js';
import { createButterflyLightGeometry, createLightButterfly, flapLightButterfly } from './butterfly-light.js';
import { ButterflyFlightTrails, sampleButterflyFlight } from './butterfly-flight.js';

// 蝶系兵器的实时光效，与武器碰撞及伤害判定分开。
const TRAIL_LIFE = .26;
const TRAIL_MAX = 26;
const HOT = new THREE.Color(0xd8fbff);
const COOL = new THREE.Color(0x2fa8dc);
const BUTTERFLY_TINT = 0xbdf0ff;
const FBX_COOL = new THREE.Color(0x8954ef);
const FBX_HOT = new THREE.Color(0xd0e7ff);
const FBX_BUTTERFLY_SCALE = .75;
const FBX_GRIP = [-.68, 1.08, .22]; // Wrapped grip bounds and radius in local space.
const NO_SHAFT = [0, 0, 0, 0]; // Bounds, radius and outward spread, in weapon-local units.
// 收刀入鞘的权重超过这个值，刀身就算整根进了鞘里（native-qiankun-grip 的 0..1）。
const SEATED_WEIGHT = .82;

const lightningFunctions = `
  float butterflyHash(float seed) {
    return fract(sin(seed * 127.1) * 43758.5453);
  }
  // Blend between successive jagged paths without a hard flash every tick.
  float butterflyArc(float z, float seed) {
    float segment = floor(z);
    float tick = floor(butterflyClock * 12.0);
    float blend = smoothstep(0.0, 1.0, fract(butterflyClock * 12.0));
    float nextZ = segment + 1.0;
    float a = mix(butterflyHash(segment + seed + tick * 37.0),
      butterflyHash(segment + seed + (tick + 1.0) * 37.0), blend);
    float b = mix(butterflyHash(nextZ + seed + tick * 37.0),
      butterflyHash(nextZ + seed + (tick + 1.0) * 37.0), blend);
    return mix(a, b, fract(z)) - 0.5;
  }
  float butterflyFilament(float delta, float width, float aa) {
    return (1.0 - smoothstep(width, width + aa, abs(delta))) * min(1.0, width / aa)
      + 0.24 * exp(-abs(delta) / (width * 3.4));
  }
  float lightningWindow(float phase, float hold, float end) {
    return smoothstep(0.0, 0.055, phase) * (1.0 - smoothstep(hold, end, phase));
  }
  float shaftPulse(float z, float offset) {
    return lightningWindow(fract(z * 0.083 - butterflyClock * 0.94 + offset), 0.36, 0.63);
  }
`;

// Work in the imported mesh's local space so the sweep stays on the blade
// when the model is cloned, rotated into a hand socket, or previewed.
export function addButterflyBladeGlow(material, {
  base, tip, tipX = 0, fourWings = false, grip = FBX_GRIP, wings = [.75, 1.65, 4, 5], shaft = NO_SHAFT, spread = 1, frame
}, clock) {
  material.onBeforeCompile = shader => {
    shader.uniforms.butterflyClock = clock;
    shader.uniforms.butterflyBlade = { value: new THREE.Vector2(base, tip) };
    shader.uniforms.butterflyTipX = { value: tipX };
    shader.uniforms.butterflyGrip = { value: new THREE.Vector3(...grip) };
    shader.uniforms.butterflyWings = { value: new THREE.Vector4(...wings) };
    shader.uniforms.butterflyShaft = { value: new THREE.Vector4(...shaft) };
    // 宽刃兵器（巨剑）需要把电弧横向拉开，窄刃保持 1 倍不变。
    shader.uniforms.butterflySpread = { value: spread };
    if (frame) shader.uniforms.toButterflyBlade = { value: frame.clone().invert() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${frame ? 'uniform mat4 toButterflyBlade;' : ''}
        varying vec3 vButterflyPosition;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vButterflyPosition = ${frame ? '(toButterflyBlade * vec4(position, 1.0)).xyz' : 'position'};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float butterflyClock;
        uniform vec2 butterflyBlade;
        uniform float butterflyTipX;
        uniform vec3 butterflyGrip;
        uniform vec4 butterflyWings;
        uniform vec4 butterflyShaft;
        uniform float butterflySpread;
        varying vec3 vButterflyPosition;
        ${lightningFunctions}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 p = vButterflyPosition;
        // Fold the second pair of wheel blades onto the first pair's axis.
        ${fourWings ? 'if (abs(p.x) > abs(p.z)) p.xz = vec2(-p.z, p.x);' : ''}
        float spread = butterflySpread;
        float filament = sqrt(spread);
        float along = clamp((p.z - butterflyBlade.x) / (butterflyBlade.y - butterflyBlade.x), 0.0, 1.0);
        p.x -= butterflyTipX * along * along * along;
        float blade = smoothstep(butterflyBlade.x - 0.3, butterflyBlade.x + 0.6, p.z)
          * (1.0 - smoothstep(0.9, 1.0, along));
        float run = fract(along - butterflyClock * 0.74);
        float secondRun = fract(along - butterflyClock * 1.06 + 0.47);
        float firstWindow = lightningWindow(run, 0.26, 0.55);
        float secondWindow = lightningWindow(secondRun, 0.18, 0.42);
        float side = p.y >= 0.0 ? 0.0 : 24.0;
        float taper = 1.0 - 0.64 * smoothstep(0.81, 1.0, along);
        float mainArc = (0.03 + butterflyArc(p.z * 2.8, 9.0 + side) * 0.33) * taper * spread;
        float smallArc = (-0.13 + butterflyArc(p.z * 4.7, 83.0 + side) * 0.22) * taper * spread;
        // Branches meet the main line at their root and thin toward the ends.
        float branchPhase = fract(p.z * 0.67 + 0.23);
        float branchDirection = butterflyHash(floor(p.z * 0.67 + 0.23) + side) < 0.5 ? -1.0 : 1.0;
        float branchArc = mainArc + branchPhase * (branchDirection * 0.49 + butterflyArc(p.z * 5.3, 42.0 + side) * 0.18) * spread;
        float forkWindow = smoothstep(0.0, 0.16, branchPhase) * (1.0 - smoothstep(0.48, 0.87, branchPhase));
        float offshoot = clamp((branchPhase - 0.29) * 2.0, 0.0, 1.0);
        float sideFork = branchArc - branchDirection * offshoot * 0.18 * spread + butterflyArc(p.z * 8.0, 63.0) * offshoot * 0.12 * spread;
        float aa = max(fwidth(p.x), 0.003);
        float current = butterflyFilament(p.x - mainArc, 0.017 * filament, aa) * firstWindow;
        float forks = (butterflyFilament(p.x - branchArc, 0.012 * filament, aa)
          + butterflyFilament(p.x - sideFork, 0.007 * filament, aa) * smoothstep(0.04, 0.25, offshoot) * 0.58)
          * forkWindow * firstWindow;
        float smallerCurrent = butterflyFilament(p.x - smallArc, 0.011 * filament, aa) * secondWindow;
        vec3 lavender = vec3(0.29, 0.11, 0.68);
        vec3 ice = vec3(0.24, 0.68, 1.0);
        float wing = smoothstep(0.43, 1.1, abs(p.x))
          * smoothstep(butterflyWings.x, butterflyWings.y, p.z)
          * (1.0 - smoothstep(butterflyWings.z, butterflyWings.w, p.z));
        float breath = 0.09 + 0.09 * sin(butterflyClock * 2.8 - abs(p.x) * 2.1);
        // Use the painted surface to retain dark veins and ornament detail.
        float painted = 0.24 + 0.76 * clamp(dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07)), 0.0, 1.0);
        vec3 electricWhite = vec3(0.65, 0.91, 1.0);
        float grip = smoothstep(butterflyGrip.x, butterflyGrip.x + 0.15, p.z)
          * (1.0 - smoothstep(butterflyGrip.y - 0.15, butterflyGrip.y, p.z));
        float gripAlong = (p.z - butterflyGrip.x) / (butterflyGrip.y - butterflyGrip.x);
        float gripTwist = atan(p.y, p.x + 0.00001) - p.z * 5.2 + butterflyClock * 3.1;
        float gripLine = gripTwist + butterflyArc(p.z * 9.4, 151.0) * 2.2;
        // Periodic angular distance keeps the filament continuous across the seam.
        float gripWrap = abs(fract(gripLine / 6.283185 + 0.5) - 0.5) * 6.283185;
        float gripPhase = fract(gripAlong - butterflyClock * 1.17);
        float gripSpark = butterflyFilament(gripWrap * butterflyGrip.z, 0.011, aa)
          * lightningWindow(gripPhase, 0.29, 0.62);
        totalEmissiveRadiance += blade * (electricWhite * current * 1.53 + ice * forks * 1.16
          + (lavender + ice * 0.55) * smallerCurrent * 1.33);
        totalEmissiveRadiance += painted * (blade * lavender * 0.055
          + wing * lavender * breath);
        totalEmissiveRadiance += grip * gripSpark * (ice * 0.51 + lavender * 0.45);
        if (butterflyShaft.w > 0.0) {
          float shaftFade = smoothstep(butterflyShaft.x, butterflyShaft.x + 1.5, p.z)
            * (1.0 - smoothstep(butterflyShaft.y - 1.2, butterflyShaft.y, p.z));
          float angle = atan(p.y, p.x + 0.00001);
          float spiral = angle - p.z * 0.84 + butterflyClock * 4.3 + butterflyArc(p.z * 3.7, 37.0) * 2.0;
          float edge = abs(fract(spiral / 6.283185 + 0.5) - 0.5) * 6.283185;
          float oppositeEdge = abs(fract(spiral / 6.283185) - 0.5) * 6.283185;
          float bolt = butterflyFilament(edge * butterflyShaft.z, 0.032, aa) * shaftPulse(p.z, 0.13);
          float wake = butterflyFilament(oppositeEdge * butterflyShaft.z, 0.021, aa) * shaftPulse(p.z, 0.47);
          totalEmissiveRadiance += shaftFade * (electricWhite * bolt * 1.5 + (lavender + ice * 0.55) * wake);
        }`);
  };
  material.customProgramCacheKey = () => frame ? 'butterfly-oriented-current' :
    fourWings ? 'butterfly-wheel-current' : 'butterfly-blade-current';
  material.needsUpdate = true;
}

function createSwordLightning(scene) {
  // Two crossing planes give the forks depth from both sides of the sword.
  // The mesh lives beside the actor, leaving equipment bounds untouched.
  const geometry = new THREE.BufferGeometry();
  // Subdivide along the blade so the lightning follows the same curved
  // centerline as the surface shader. Straight blades have zero tip offset.
  const positions = [], indices = [], segments = 12;
  for (const plane of [0, 1]) for (let i = 0; i <= segments; i++) {
    const k = positions.length / 3;
    positions.push(-1, i / segments, plane, 1, i / segments, plane);
    if (i < segments) indices.push(k, k+1, k+2, k+2, k+1, k+3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      butterflyClock: { value: 0 },
      butterflyBlade: { value: new THREE.Vector2() },
      butterflyTipX: { value: 0 },
      butterflyGrip: { value: new THREE.Vector3(...FBX_GRIP) },
      butterflyShaft: { value: new THREE.Vector4(...NO_SHAFT) },
      butterflySpread: { value: 1 },
      intensity: { value: 0 }
    },
    transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    depthWrite: false, forceSinglePass: true, toneMapped: false,
    vertexShader: `
      uniform float butterflyClock;
      uniform vec2 butterflyBlade;
      uniform float butterflyTipX;
      uniform vec3 butterflyGrip;
      uniform vec4 butterflyShaft;
      uniform float butterflySpread;
      varying vec3 arcPosition;
      void main() {
        float phase = position.z * 1.5708 + 0.31 + 0.25 * sin(butterflyClock * 2.0);
        float radius = position.x * max(1.2, butterflyShaft.w + 0.78) * sqrt(butterflySpread);
        float start = butterflyShaft.w > 0.0 ? butterflyShaft.x : butterflyGrip.x;
        float z = mix(start, butterflyBlade.y, position.y);
        arcPosition = vec3(radius, z, position.z);
        vec3 p = vec3(radius * cos(phase), radius * sin(phase), z);
        float along = clamp((z - butterflyBlade.x) / (butterflyBlade.y - butterflyBlade.x), 0.0, 1.0);
        p.x += butterflyTipX * along * along * along;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float butterflyClock;
      uniform vec2 butterflyBlade;
      uniform vec3 butterflyGrip;
      uniform vec4 butterflyShaft;
      uniform float butterflySpread;
      uniform float intensity;
      varying vec3 arcPosition;
      ${lightningFunctions}
      void main() {
        float x = arcPosition.x;
        float z = arcPosition.y;
        float seed = arcPosition.z * 43.0;
        float aa = max(fwidth(x), 0.003);
        float alpha;
        vec3 tint;
        if (z > butterflyBlade.x) {
          float length = butterflyBlade.y - butterflyBlade.x;
          float along = (z - butterflyBlade.x) / length;
          float run = fract(along - butterflyClock * 0.74 + arcPosition.z * 0.29);
          float flare = lightningWindow(run, 0.22, 0.55);
          float cell = z * 0.47 + seed * 0.17;
          float branch = fract(cell);
          float spread = (0.78 + 0.32 * intensity + butterflyShaft.w * 0.35) * sqrt(butterflySpread)
            * (1.0 - 0.53 * smoothstep(0.7, 1.0, along));
          float signX = butterflyHash(floor(cell) + seed) < 0.5 ? -1.0 : 1.0;
          float root = (0.13 + butterflyArc(z * 3.1, 21.0 + seed) * 0.18) * signX;
          float fork = root + signX * branch * spread + branch * butterflyArc(z * 5.8, 92.0 + seed) * 0.40;
          float forkLife = lightningWindow(branch, 0.48, 0.94);
          float split = max(0.0, branch - 0.31);
          float twig = fork - signX * split * 1.06 + split * butterflyArc(z * 8.1, seed) * 0.52;
          float twigs = butterflyFilament(x - twig, 0.012, aa) * smoothstep(0.0, 0.13, split) * 0.52;
          float opposite = root - signX * branch * spread * 0.81 + branch * butterflyArc(z * 6.8, 13.0 + seed) * 0.31;
          alpha = (butterflyFilament(x - fork, 0.022, aa) + twigs
            + butterflyFilament(x - opposite, 0.014, aa) * 0.61)
            * flare * forkLife * smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.91, 1.0, along));
          tint = mix(vec3(0.64, 0.80, 1.0), vec3(0.55, 0.44, 1.0), branch);
        } else if (butterflyShaft.w > 0.0 && z < butterflyShaft.y) {
          float cell = z * 0.27 + 0.15 + arcPosition.z * 0.53;
          float forkProgress = fract(cell);
          float side = butterflyHash(floor(cell) + seed + 118.0) < 0.5 ? -1.0 : 1.0;
          float root = side * (butterflyShaft.z + 0.12 + butterflyArc(z * 2.4, 30.0 + seed) * 0.51);
          float fork = root + side * forkProgress * (butterflyShaft.w + 0.40 * intensity)
            + forkProgress * butterflyArc(z * 5.2, 76.0 + seed) * 0.66;
          float split = max(0.0, forkProgress - 0.32);
          float twig = fork - side * split * 1.32 + split * butterflyArc(z * 7.1, 99.0 + seed) * 0.47;
          float pulse = shaftPulse(z, arcPosition.z * 0.38);
          float fade = smoothstep(butterflyShaft.x, butterflyShaft.x + 1.5, z)
            * (1.0 - smoothstep(butterflyShaft.y - 1.0, butterflyShaft.y, z));
          float main = butterflyFilament(x - root, 0.049, aa);
          float branches = butterflyFilament(x - fork, 0.035, aa)
            + butterflyFilament(x - twig, 0.017, aa) * smoothstep(0.0, 0.15, split) * 0.76;
          alpha = (main * 0.95 + branches * lightningWindow(forkProgress, 0.53, 0.96))
            * pulse * fade * (1.22 + 0.22 * intensity);
          tint = mix(vec3(0.71, 0.91, 1.0), vec3(0.51, 0.52, 1.0), abs(x - root) * 0.51);
        } else if (z < butterflyGrip.y) {
          float along = (z - butterflyGrip.x) / (butterflyGrip.y - butterflyGrip.x);
          float run = fract(along - butterflyClock * 1.17 + arcPosition.z * 0.35);
          float mask = smoothstep(0.0, 0.16, along) * (1.0 - smoothstep(0.82, 1.0, along));
          float side = arcPosition.z > 0.5 ? -1.0 : 1.0;
          float root = side * (butterflyGrip.z + 0.06 + butterflyArc(z * 11.0, 75.0 + seed) * 0.21);
          float shortFork = root + side * max(0.0, run - 0.16) * 0.49;
          alpha = (butterflyFilament(x - root, 0.021, aa)
            + butterflyFilament(x - shortFork, 0.012, aa) * smoothstep(0.16, 0.27, run) * 0.55)
            * lightningWindow(run, 0.31, 0.67) * mask * 0.65;
          tint = vec3(0.54, 0.68, 1.0);
        } else {
          discard;
        }
        gl_FragColor = vec4(tint, alpha * (0.76 + 0.24 * intensity));
      }
    `
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'butterfly-weapon-lightning';
  mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
  mesh.visible = false; mesh.renderOrder = 5;
  scene.add(mesh);
  return mesh;
}

export class ButterflySwordVfx {
  constructor(scene, { quality = 'high', density = 1, glowTrail = true } = {}) {
    this.scene = scene; this.quality = quality; this.density = density;
    // 剑光残影（挥动/快速移动时从刃尖拉出的渐隐光带）可独立关闭：
    // 关掉后不采样也不建条带，蝶群、电弧与刃上呼吸光不受影响。
    this.glowTrail = glowTrail !== false;
    // 双手兵器（双刺）由孪生实例跑第二把刃，避免两把刃抢同一套采样与蝶群。
    this.twin = null;
    // 副手现在是「有刃可挂」还是「只剩实例」：换回单刃后由 setVisible 一并关掉。
    this.twinActive = false;
    this.sword = null; this.enabled = true; this.time = 0;
    this.samples = []; this.bursts = [];
    this.butterflies = []; this.lastTip = new THREE.Vector3(); this.hasLastTip = false;
    this._v = new THREE.Vector3();
    this.lightGeometry = createButterflyLightGeometry();

    // 剑光：一条随采样生成的条带，宽度就是刃长（从握把到剑尖扫过的面积）。
    this.trailGeometry = new THREE.BufferGeometry();
    this.trailPositions = new Float32Array(TRAIL_MAX * 2 * 3);
    this.trailColors = new Float32Array(TRAIL_MAX * 2 * 3);
    this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeometry.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));
    const index = [];
    for (let i = 0; i < TRAIL_MAX - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; index.push(a, c, b, b, c, d); }
    this.trailGeometry.setIndex(index);
    this.trailMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .6,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.trailMesh = new THREE.Mesh(this.trailGeometry, this.trailMaterial);
    this.trailMesh.frustumCulled = false; this.trailMesh.renderOrder = 6; this.trailMesh.visible = false;
    this.scene.add(this.trailMesh);
    this.trailGeometry.setDrawRange(0, 0);

    // 双手各一把时每只手分到一半蝶群，整体数量与原单刃持平。
    const count = Math.max(2, Math.round((this.quality === 'low' ? 4 : 9) * this.density));
    for (let i = 0; i < count; i++) {
      const b = createLightButterfly(this.lightGeometry, BUTTERFLY_TINT, .065 + (i % 3) * .012);
      const angle = i / count * Math.PI * 2;
      b.orbit = { radius: .5 + (i % 4) * .16, speed: .5 + (i % 5) * .12, phase: angle, z: -2.2 + (i % 6) * 1.15, lift: .12 + (i % 3) * .1 };
      b.material.opacity = 0;
      b.group.visible = false;
      this.scene.add(b.group);
      this.butterflies.push(b);
    }
  }

  // 双手兵器每只手各挂一片独立的刃，所以这里按数组接收：
  // 第一把由本实例驱动，第二把交给孪生实例，两边各跑一套电弧、蝶群与剑光。
  // 乾坤刀的刀与鞘是两个不同模型：`config` 可以按模型逐个给（数组），
  // 刀身是刃光、刀鞘是整根螺旋，套同一份参数会把握把/鞘口算错。
  bind(swords, config = {}) {
    const list = (Array.isArray(swords) ? swords : [swords]).filter(Boolean);
    const configs = Array.isArray(config) ? config : null;
    // 双手时两只手各放三只，总数与单刃五只的观感接近，蝶群也不会挤在短刃上。
    this.density = list.length > 1 ? .62 : 1;
    this._bindSword(list[0] || null, (configs ? configs[0] : config) || {});
    // 只有当前装备真的是双手兵器时，副手那套才允许亮起来。
    this.twinActive = list.length > 1;
    if (this.twinActive) {
      this.twin ||= new ButterflySwordVfx(this.scene, { quality: this.quality, density: .62, glowTrail: this.glowTrail });
      this.twin.quality = this.quality; this.twin.glowTrail = this.glowTrail;
      // 主刃换了模型时孪生实例也要重建采样，否则剑光会从旧位置拉一条横线。
      this.twin._bindSword(list[1], (configs ? configs[1] : config) || {});
      // 错开一个固定相位，副手蝶群不会和主手完全相同地镜像复读。
      this.twin.time = this.time + 1.1;
      this.twin.setVisible(this.enabled);
    } else if (this.twin) {
      // 双刺/双剑换成单刃后必须把副手整套解绑，只 setVisible(false) 不够：
      // 调用方紧接着还会再 setVisible(true)（主手仍在用），setVisible 会把副手
      // 连带打开，而那把刃已经不在了，电弧就冻在旧模型/世界原点，变成一根
      // 悬在地图中心的「幽灵雷柱」。
      this.twin._bindSword(null);
      this.twin.setVisible(false);
    }
  }

  _bindSword(sword, {
    tipLocal = [0, 0, 20.05], baseLocal = [0, 0, 1.4], polishedFbx = false,
    grip = FBX_GRIP, shaft = NO_SHAFT, spread = 1, radius = 1, size = 1, trail = 1, flightStart, flightEnd, frame
  } = {}) {
    this.sword = sword || null;
    this.tipLocal = new THREE.Vector3(...tipLocal);
    this.baseLocal = new THREE.Vector3(...baseLocal);
    this.bladeFrame = frame ? new THREE.Matrix4().fromArray(frame) : null;
    if (this.bladeFrame) {
      const toBlade = this.bladeFrame.clone().invert();
      this.tipLocal.applyMatrix4(toBlade);
      this.baseLocal.applyMatrix4(toBlade);
    }
    this.polishedFbx = polishedFbx;
    // 巨剑等宽刃兵器放大蝶群的绕飞半径与体型，窄刃默认 1 倍。
    this.radiusScale = radius || 1;
    this.sizeScale = size || 1;
    // 刃长越长，扫过的扇形越大；按兵器削弱一点亮度避免糊成一整片。
    this.trailMaterial.opacity = .6 * (trail ?? 1);
    this.flightStart = flightStart ?? (shaft[3] > 0 ? shaft[0] + 1.2 : grip[0] + .4);
    this.flightEnd = flightEnd ?? (this.tipLocal.z - 1.0);
    if (this.lightning) this.lightning.visible = false;
    this.flightTrails?.hide();
    if (sword && polishedFbx) {
      this.lightning ||= createSwordLightning(this.scene);
      this.flightTrails ||= new ButterflyFlightTrails(this.scene);
      const uniforms = this.lightning.material.uniforms;
      uniforms.butterflyBlade.value.set(this.baseLocal.z, this.tipLocal.z);
      uniforms.butterflyTipX.value = this.tipLocal.x;
      uniforms.butterflyGrip.value.set(...grip);
      uniforms.butterflyShaft.value.set(...shaft);
      uniforms.butterflySpread.value = spread || 1;
    }
    for (const [i, b] of this.butterflies.entries()) {
      b.material.color.set(polishedFbx && i % 2 ? 0xc9a7ff : BUTTERFLY_TINT);
      b.group.scale.setScalar((polishedFbx ? (.18 + (i % 3) * .026) * FBX_BUTTERFLY_SCALE : .065 + (i % 3) * .012) * this.sizeScale);
    }
    this.clearBursts();
    this.samples.length = 0; this.hasLastTip = false;
    this.trailMesh.visible = false; this.trailGeometry.setDrawRange(0, 0);
  }

  setVisible(visible) {
    this.enabled = !!visible;
    // 单刃兵器下 twinActive 为 false：副手哪怕还留着实例也不许跟着亮，
    // 否则它的电弧会画在一把已经不存在的刃上。
    this.twin?.setVisible(this.enabled && this.twinActive);
    if (!this.enabled) {
      if (this.lightning) this.lightning.visible = false;
      this.flightTrails?.hide();
      this.samples.length = 0; this.trailMesh.visible = false; this.trailGeometry.setDrawRange(0, 0);
      for (const b of this.butterflies) { b.group.visible = false; b.material.opacity = 0; }
      this.clearBursts();
    }
  }

  setQuality(quality) { this.quality = quality; this.twin?.setQuality(quality); }

  _world(local, out) {
    out.copy(local);
    if (this.bladeFrame) out.applyMatrix4(this.bladeFrame);
    return this.sword ? this.sword.localToWorld(out) : out;
  }

  update(dt, { attacking = false, visible = true, camera = null, sheathed = 0 } = {}) {
    // 副手的刃独立采样自己的挥舞轨迹，命中炸开的蝶群仍只由主实例放一次。
    this.twin?.update(dt, { attacking, visible, camera });
    const step = Number.isFinite(dt) ? Math.max(0, Math.min(.05, dt)) : 0;
    this.time += step;
    // 乾坤刀入鞘后刀身整根在鞘里：刀身那套电弧与蝶群必须收掉，
    // 否则鞘口会同时叠着两套特效。默认 0 对其它兵器没有影响。
    const active = this.enabled && visible && !!this.sword && sheathed < SEATED_WEIGHT;
    // 飘带与呼吸光挂在模型自身，与特效应互相独立，所以无条件更新。
    this.sword?.userData?.update?.(this.time);
    if (!active) {
      if (this.lightning) this.lightning.visible = false;
      this.flightTrails?.hide();
      this.samples.length = 0; this.hasLastTip = false;
      this.trailMesh.visible = false; this.trailGeometry.setDrawRange(0, 0);
      for (const b of this.butterflies) { b.group.visible = false; b.material.opacity = 0; }
      this.clearBursts();
      return;
    }

    const tip = this._world(this.tipLocal, new THREE.Vector3());
    const base = this._world(this.baseLocal, new THREE.Vector3());
    let tipSpeed = 0;
    if (this.hasLastTip && step > 0) tipSpeed = tip.distanceTo(this.lastTip) / step;
    this.lastTip.copy(tip); this.hasLastTip = true;

    // —— 剑光 ——
    const emit = attacking || tipSpeed > 16;
    if (this.lightning && this.polishedFbx) {
      this.lightning.matrix.copy(this.sword.matrixWorld);
      if (this.bladeFrame) this.lightning.matrix.multiply(this.bladeFrame);
      this.lightning.matrixWorldNeedsUpdate = true;
      this.lightning.material.uniforms.butterflyClock.value = this.time % 300;
      this.lightning.material.uniforms.intensity.value = emit ? 1 : 0;
      this.lightning.visible = true;
    }
    // 剑光残影可单独关掉（this.glowTrail=false）：刀尖位置照常采样，电弧亮度
    // 与蝶群不受影响，只是不再向残影条带推点，旧采样自然衰减到消失。
    if (this.glowTrail && emit) {
      this.samples.push({ tip: tip.clone(), base: base.clone(), age: 0 });
      if (this.samples.length > TRAIL_MAX - 2) this.samples.shift();
    }
    for (let i = this.samples.length - 1; i >= 0; i--) {
      const sample = this.samples[i]; sample.age += step;
      if (sample.age >= TRAIL_LIFE) this.samples.splice(i, 1);
    }
    this._writeTrail();

    // —— 蝶群 ——
    // 双手兵器两只手各分一半，密度与构造时的蝶群数量保持一致。
    const flightCount = this.polishedFbx
      ? Math.min(this.butterflies.length, Math.max(2, Math.round((this.quality === 'low' ? 2 : 5) * this.density)))
      : this.butterflies.length;
    for (let i = 0; i < this.butterflies.length; i++) {
      const b = this.butterflies[i], o = b.orbit;
      if (i >= flightCount) { b.group.visible = false; continue; }
      const angle = o.phase + this.time * o.speed + Math.sin(this.time * (1.08 + i * .1) + o.phase) * .35;
      const lift = Math.sin(angle * .8) * .55 + Math.sin(this.time * .7 + o.phase) * o.lift;
      const local = this.polishedFbx
        ? sampleButterflyFlight(this._v, i, this.time, this.flightStart, this.flightEnd, this.radiusScale)
        : this._v.set(Math.cos(angle) * o.radius * this.radiusScale, Math.sin(angle * 1.3) * o.radius * .5 * this.radiusScale, o.z + lift);
      if (this.tipLocal.x) {
        const along = THREE.MathUtils.clamp((local.z - this.baseLocal.z) / (this.tipLocal.z - this.baseLocal.z), 0, 1);
        local.x += this.tipLocal.x * along ** 3;
      }
      this._world(local, b.group.position);
      if (camera) {
        b.group.quaternion.copy(camera.quaternion);
        b.group.rotateZ(.48 * Math.sin(angle + .8) + .19 * Math.cos(angle * 2.1));
        b.group.rotateY(.41 * Math.sin(angle + o.phase));
      }
      flapLightButterfly(b, this.time * (19 + i * 2.2) + o.phase * 5.4, .15 * Math.sin(angle));
      const glint = .80 + .20 * Math.sin(this.time * 3.3 + o.phase);
      b.material.opacity = (attacking ? .98 : this.polishedFbx ? .76 : .47) * glint;
      b.group.visible = true;
    }
    if (this.polishedFbx && this.glowTrail) {
      if (this.bladeFrame) this.lightning.updateMatrixWorld(true);
      this.flightTrails?.update(this.bladeFrame ? this.lightning : this.sword, this.time, this.flightStart, this.flightEnd, flightCount, camera, this.radiusScale);
    } else this.flightTrails?.hide();

    this.updateBursts(step);
  }

  _writeTrail() {
    const count = this.samples.length;
    if (count < 2) { this.trailMesh.visible = false; this.trailGeometry.setDrawRange(0, 0); return; }
    const positions = this.trailPositions, colors = this.trailColors;
    for (let i = 0; i < count; i++) {
      const sample = this.samples[i], fade = Math.pow(1 - sample.age / TRAIL_LIFE, 1.5);
      const k = i * 6;
      positions[k] = sample.base.x; positions[k + 1] = sample.base.y; positions[k + 2] = sample.base.z;
      positions[k + 3] = sample.tip.x; positions[k + 4] = sample.tip.y; positions[k + 5] = sample.tip.z;
      // 加法混合下颜色趋零即隐去，所以尾端直接把 RGB 收到黑色，不需要 alpha 贴图。
      const c = this._trailColor ||= new THREE.Color();
      c.copy(this.polishedFbx ? FBX_COOL : COOL).lerp(this.polishedFbx ? FBX_HOT : HOT, fade * .85);
      colors[k] = c.r * fade * .35; colors[k + 1] = c.g * fade * .35; colors[k + 2] = c.b * fade * .35;
      colors[k + 3] = c.r * fade; colors[k + 4] = c.g * fade; colors[k + 5] = c.b * fade;
    }
    this.trailGeometry.attributes.position.needsUpdate = true;
    this.trailGeometry.attributes.color.needsUpdate = true;
    this.trailGeometry.setDrawRange(0, (count - 1) * 6);
    this.trailMesh.visible = true;
  }

  burst(point, { guarded = false, knockdown = false, camera = null } = {}) {
    if (!this.enabled || !this.sword || !point) return;
    if (!this.polishedFbx) {
      const scale = knockdown ? 1.5 : guarded ? .8 : 1.15;
      const ringGeometry = new THREE.RingGeometry(.14, .2, 26);
      const ringMaterial = new THREE.MeshBasicMaterial({ color: guarded ? 0xffe6a8 : 0x9fe8ff, transparent: true, opacity: .7,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.position.copy(point); ring.scale.setScalar(scale); ring.renderOrder = 7;
      if (camera) ring.quaternion.copy(camera.quaternion);
      this.scene.add(ring);
      this.bursts.push({ mesh: ring, age: 0, life: .3, kind: 'ring', scale });
    }

    // 3~5 只蝶从命中点散开，给"冰蝶炸开"的读感。
    const count = this.quality === 'low' ? 2 : (knockdown ? 5 : 3);
    for (let i = 0; i < count; i++) {
      const tint = guarded ? 0xffefcb : this.polishedFbx && i % 2 ? 0xc9a7ff : BUTTERFLY_TINT;
      const scale = (this.polishedFbx ? (.17 + i * .014) * FBX_BUTTERFLY_SCALE : .085) * this.sizeScale;
      const b = createLightButterfly(this.lightGeometry, tint, scale);
      b.group.position.copy(point); b.material.opacity = .9;
      const angle = (i / count) * Math.PI * 2 + Math.random() * .4;
      const velocity = new THREE.Vector3(Math.cos(angle) * (1.1 + Math.random() * .8), .5 + Math.random() * 1.1, Math.sin(angle) * (1.1 + Math.random() * .8));
      if (camera) b.group.quaternion.copy(camera.quaternion);
      b.group.rotateZ(.85 * Math.sin(angle));
      this.scene.add(b.group);
      this.bursts.push({ kind: 'butterfly', butterfly: b, age: 0, life: .5 + Math.random() * .25, velocity, phase: angle });
    }
  }

  updateBursts(dt) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]; burst.age += dt;
      const progress = Math.min(1, burst.age / burst.life);
      if (burst.kind === 'ring') {
        const mesh = burst.mesh;
        mesh.scale.setScalar(burst.scale * (.35 + progress * 2.5));
        mesh.material.opacity = .7 * (1 - progress) ** 1.6;
      } else {
        const b = burst.butterfly, velocity = burst.velocity;
        b.group.position.addScaledVector(velocity, dt);
        velocity.multiplyScalar(1 - 2.2 * dt); velocity.y -= 1.4 * dt;
        flapLightButterfly(b, burst.age * 26 + burst.phase, .14 * Math.sin(progress * 6 + burst.phase));
        b.material.opacity = .9 * (1 - progress) ** 1.3;
      }
      if (progress >= 1) { this._removeBurst(burst); this.bursts.splice(i, 1); }
    }
  }

  _removeBurst(burst) {
    if (burst.kind === 'ring') {
      burst.mesh.removeFromParent(); burst.mesh.geometry.dispose(); burst.mesh.material.dispose();
    } else {
      const b = burst.butterfly;
      b.group.removeFromParent(); b.material.dispose();
    }
  }

  clearBursts() { while (this.bursts.length) this._removeBurst(this.bursts.pop()); }

  dispose() {
    this.twin?.dispose(); this.twin = null;
    this.clearBursts();
    this.flightTrails?.dispose();
    this.flightTrails = null;
    if (this.lightning) {
      this.lightning.removeFromParent();
      this.lightning.geometry.dispose();
      this.lightning.material.dispose();
      this.lightning = null;
    }
    this.trailMesh.removeFromParent(); this.trailGeometry.dispose(); this.trailMaterial.dispose();
    for (const b of this.butterflies) { b.group.removeFromParent(); b.material.dispose(); }
    this.lightGeometry?.wing.dispose();
    this.lightGeometry?.body.dispose();
    this.lightGeometry = null;
    this.butterflies.length = 0; this.samples.length = 0; this.sword = null;
  }
}
