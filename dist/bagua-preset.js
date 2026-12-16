import { loadGameTexture } from './mobile-resources.js';
import * as THREE from './vendor/three.module.js';

// 「四方阵-八卦」材质预设。
//
// 几何、碰撞、出生点、场景脚本全部复用 maps/sn06/，这里只换皮：
//   1. 全场改用栖云古庭那套青灰石灰岩平铺 + 顶点色（原版的花纹贴图一张都不读）；
//   2. 中央石台的纹样盘换成程序生成的太极八卦盘（原版把盘面拆成 4 块 512 绕角拼贴，
//      换整幅图必须先按世界坐标重展 UV，否则会变成四个盘）；
//   3. 补一套天光、雾与远景剪影，并交给引擎的 enhanced 呈现路径（换成 Neutral 色调映射、
//      关掉原版的环境光、开阴影）。
//
// 石材与栖云古庭共用同一份 limestone.webp，不在变体目录里复制第二份。

const STONE_URL = new URL('./assets/enhanced/maps/qiyun/limestone.webp', import.meta.url);
// 原版盘面贴图：盘心在贴图角上，四个面各占 1/4
const MEDALLION_TEXTURE = 'sn06mian5.jpg';
const MEDALLION_MESH = 'Box02';
const RIDGE_MESHES = /^Line0[23]$/;      // 远景山脊：无贴图剪影
const RIDGE_CASTING = /^(Line01|Plane01)$/;
const SKY_MESH = /^Plane02$/;            // 天穹交给程序化天空
const SKY_RADIUS = 2200;
const STONE_REPEAT = 2;

const noiseGLSL = `
float hash21(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise21(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
float cloudNoise(vec2 p) { return noise21(p)*.57+noise21(p*2.03)*.28+noise21(p*4.07)*.15; }
`;

function createSky(clock) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 40, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: clock },
    vertexShader: 'varying vec3 skyDirection; void main(){skyDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `${noiseGLSL}
      uniform float time; varying vec3 skyDirection;
      void main(){
        vec3 d=normalize(skyDirection);
        vec3 horizon=vec3(.70,.78,.73), zenith=vec3(.24,.48,.57);
        vec3 c=mix(horizon,zenith,pow(max(0.,d.y),.65));
        vec3 sunDir=normalize(vec3(-.50,.72,.35));
        float sun=max(0.,dot(d,sunDir));
        c+=vec3(1.,.76,.43)*(pow(sun,28.)*.16+smoothstep(.9992,.99965,sun)*2.3);
        vec2 uv=d.xz/(max(.13,d.y)+.16)*2.3+vec2(time*.004,0.);
        float clouds=smoothstep(.48,.76,cloudNoise(uv));
        clouds*=smoothstep(.03,.25,d.y)*(1.-smoothstep(.7,1.,d.y));
        c=mix(c,vec3(.91,.90,.80),clouds*.64);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.name = '四方阵-八卦 · 天光与云层'; sky.renderOrder = -100;
  return sky;
}

// 把石台顶面那组顶点按世界 XZ 重展成 0–1，让一整张太极盘正好铺满台面。
function projectMedallionUv(mesh, materialIndex) {
  const geometry = mesh.geometry;
  const group = geometry.groups.find(item => item.materialIndex === materialIndex);
  if (!group) throw new Error('四方阵-八卦：石台顶面缺少盘面材质分组');
  const index = geometry.index.array, position = geometry.attributes.position, uv = geometry.attributes.uv;
  const ids = new Set();
  for (let i = group.start; i < group.start + group.count; i++) ids.add(index[i]);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const id of ids) {
    minX = Math.min(minX, position.getX(id)); maxX = Math.max(maxX, position.getX(id));
    minZ = Math.min(minZ, position.getZ(id)); maxZ = Math.max(maxZ, position.getZ(id));
  }
  const width = maxX - minX, depth = maxZ - minZ;
  if (!(width > 0 && depth > 0)) throw new Error('四方阵-八卦：石台顶面范围异常，无法展 UV');
  for (const id of ids) uv.setXY(id, (position.getX(id) - minX) / width, 1 - (position.getZ(id) - minZ) / depth);
  uv.needsUpdate = true;
  return ids.size;
}

/**
 * Re-material a retail GMB mesh group in place.
 * @param {THREE.Group} model group returned by loadGmb(..., { unlit: false })
 * @param {{entry?: object}} options manifest entry carrying `materialTextures`
 */
export async function applyBaguaPreset(model, { entry } = {}) {
  const disc = entry?.materialTextures?.find(texture => texture.role === 'disc');
  if (!disc?.url) throw new Error('四方阵-八卦：清单里没有太极盘贴图');
  const shaderTextures = model.userData.shaderTextures || [];
  const medallionIndex = shaderTextures.indexOf(MEDALLION_TEXTURE);
  if (medallionIndex < 0) throw new Error(`四方阵-八卦：模型里找不到盘面贴图 ${MEDALLION_TEXTURE}`);

  const loader = new THREE.TextureLoader();
  const [stone, discTexture] = await Promise.all([
    loadGameTexture(loader, STONE_URL.href, 1024),
    loadGameTexture(loader, new URL(disc.url, new URL('./assets/original/', import.meta.url)).href, 1024),
  ]);
  stone.colorSpace = THREE.SRGBColorSpace;
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.repeat.set(STONE_REPEAT, STONE_REPEAT);
  stone.anisotropy = 16;
  const stoneBump = stone.clone();
  stoneBump.colorSpace = THREE.NoColorSpace;
  stoneBump.repeat.set(STONE_REPEAT, STONE_REPEAT);
  stoneBump.needsUpdate = true;
  discTexture.colorSpace = THREE.SRGBColorSpace;
  discTexture.wrapS = discTexture.wrapT = THREE.ClampToEdgeWrapping;
  discTexture.anisotropy = 16;

  const rock = new THREE.MeshStandardMaterial({
    name: '四方阵-八卦 · 青灰石灰岩',
    map: stone, bumpMap: stoneBump, bumpScale: .09,
    // The limestone is warm; a cool tint matches the shaded courtyard palette.
    color: 0xb9bfb2, roughness: .92, metalness: .02, vertexColors: true,
  });
  const medallion = new THREE.MeshStandardMaterial({
    name: '四方阵-八卦 · 太极阵盘',
    map: discTexture, bumpMap: discTexture, bumpScale: .09,
    // The disc art already carries the same limestone as the floor; a barely
    // lighter tint reads as a polished slab without looking like a pasted plate.
    color: 0xc7cbbf, roughness: .9, metalness: .02, vertexColors: true,
  });
  const ridge = new THREE.MeshBasicMaterial({ name: '四方阵-八卦 · 远山剪影', color: 0x93a596, fog: true });

  const platform = model.getObjectByName(MEDALLION_MESH);
  if (!platform) throw new Error(`四方阵-八卦：模型里找不到中央石台 ${MEDALLION_MESH}`);
  const remapped = projectMedallionUv(platform, medallionIndex);

  for (const mesh of model.children) {
    if (RIDGE_MESHES.test(mesh.name)) { mesh.material = ridge; continue; }
    if (SKY_MESH.test(mesh.name)) { mesh.visible = false; continue; }
    const palette = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const swapped = palette.map((_, index) => index === medallionIndex ? medallion : rock);
    mesh.material = Array.isArray(mesh.material) ? swapped : swapped[0];
    mesh.castShadow = !RIDGE_CASTING.test(mesh.name);
    mesh.receiveShadow = true;
  }

  const clock = { value: 0 };
  const sky = createSky(clock);
  model.add(sky);

  const sun = new THREE.DirectionalLight(0xffe4bc, 3.0);
  sun.name = '四方阵-八卦 · 夕照'; sun.position.set(-70, 110, 46); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // The arena is ~84 m across; pad a little so the pillars keep their shadows.
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 420 });
  sun.shadow.bias = -.0002; sun.shadow.normalBias = .05; sun.shadow.radius = 2;
  const fill = new THREE.DirectionalLight(0xb4d9e3, .4); fill.position.set(60, 40, -70);
  const hemisphere = new THREE.HemisphereLight(0xc8e4e5, 0x68725a, 1.55);
  model.add(sun, sun.target, hemisphere, fill);

  return {
    preset: 'bagua',
    enhanced: true,
    fog: new THREE.FogExp2(0xa2b4ac, .0026),
    background: 0xa2b4ac,
    exposure: 1,
    sun,
    // Diagnostics for the map test and the status line.
    materialReport: { meshes: model.children.length, remappedVertices: remapped, disc: disc.url },
    update(dt) { clock.value += dt; },
    onDispose() {
      sun.shadow.dispose();
      sky.geometry.dispose(); sky.material.dispose();
      rock.dispose(); medallion.dispose(); ridge.dispose();
      stone.dispose(); stoneBump.dispose(); discTexture.dispose();
    },
  };
}
