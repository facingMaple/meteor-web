import { loadGameTexture } from './mobile-resources.js';
import * as THREE from './vendor/three.module.js';
import { loadGmb } from './gmc-loader.js';
import { FEIXI_BLADE, JINYAO_BLADE, addFeixiRadiance } from './meteor-sword-vfx.js';
import { addButterflyBladeGlow } from './butterfly-vfx.js';

const root = new URL('./assets/weapon-skins/collection/', import.meta.url);
const framesPerSecond = 30;
// 鲲游碎月的握把在两刃之间，蝶群从下刃起飞，沿整把刺分散。
const liuliDual = {
  base: -6.57, tip: 5.14, flightStart: -5.6,
  grip: [-2.12, .68, .2], wings: [-3.62, -2.62, 1.68, 2.58],
  spread: 1.45, radius: 1.05, size: .6, trail: .42
};
const liuliTwinSword = {
  base: 1.6, tip: 11.685, grip: [-1.34, .67, .2], wings: [.58, .83, 1.39, 1.67],
  spread: .85, radius: .93, size: .65, trail: .45
};
// 指虎以握杆为掌心，三爪分别向右手 -X、左手 +X 伸出。特效轴穿过中央长爪。
function liuliKnuckle(side) {
  return {
    frame: new THREE.Matrix4().makeRotationY(side * Math.PI / 2).setPosition(side * 2.76, .04, -.556),
    base: -3.6, tip: 4.391, grip: [-3.6, -1.8, .25], wings: [-3.7, -2.8, 1.5, 3.8],
    spread: 1.7, radius: 1.12, size: .52, trail: .4, flightStart: -3.1, flightEnd: 3.7
  };
}
// Positions measured on the imported meshes in equipment-local coordinates.
const butterflyLightning = {
  // 同一把妖刀，按各自原版的刃长载入。tipX 对齐向外弯曲的刀尖。
  'collection-butterfly-taidao': {
    base: 3.1, tipX: 2.7, grip: [-4.5, 1.4, .35], wings: [1.3, 1.65, 2.85, 3.2],
    spread: 1.15, radius: 1.15, size: 1.1, trail: .5
  },
  'collection-butterfly-ninja': {
    base: 2.1, tipX: 1.83, grip: [-3.05, .95, .24], wings: [.88, 1.12, 1.93, 2.17],
    spread: .95, radius: 1, size: 1, trail: .5
  },
  'collection-butterfly-wheel-r': {
    base: -5.1, tip: 5.1, fourWings: true, grip: [-5.1, -4.6, .15], wings: [-5.3, -4, 4, 5.3],
    spread: 2.3, radius: 2, size: 1.3, trail: .45,
    halo: 6, haloZ: 0, haloOpacity: .26
  },
  'collection-butterfly-sword': { base: 4.5 },
  'collection-butterfly-spear': {
    base: 24.2,
    grip: [-2.2, 2.6, .36],
    shaft: [-20, 22.4, .36, 1.34],
    wings: [19.2, 20.7, 23.5, 24.4]
  },
  'collection-butterfly-liuli-spear': {
    base: 24.8, tip: 31.978, grip: [-2.4, 2.4, .5], shaft: [-22, 23, .52, .85],
    wings: [11.6, 14.2, 24.6, 26.8], spread: 1.1, radius: 1.25, size: .88, trail: .5
  },
  // 蝴蝶棍整根都是杆、没有刃面：刃光与杆身螺旋一起铺满全长（和蝴蝶枪一样两套叠着走），
  // 只在底端留一段不发光；wings 推到模型之外（棍没有蝶翼），把翼膜呼吸光关掉。
  'collection-butterfly-staff': {
    base: -21,
    grip: [-3.2, 3.2, .5],
    shaft: [-21.6, 30.6, .55, .8],
    wings: [40, 40.6, 42, 43],
    spread: .9,
    radius: .85,
    size: .95,
    trail: .5
  },
  // 巨剑的刃面比蝴蝶剑宽得多：`spread` 放大电弧横向摆幅，
  // `radius`/`size` 让蝶群绕宽刃飞、体型也大一圈。
  'collection-butterfly-blade': {
    base: 10.1,
    grip: [-3, 3, .12],
    wings: [3.6, 5.6, 8.8, 10.1],
    spread: 3.6,
    radius: 3.2,
    size: 2.6,
    trail: .55
  },
  'collection-butterfly-liuli-blade': {
    base: 8.4, grip: [-3.5, 2.5, .48], wings: [3.1, 4.5, 7.1, 10.4],
    spread: 2.6, radius: 2.4, size: 1.65, trail: .55
  },
  // 蝴蝶匕首按原版 w1_0 的朝向来装：刃尖在 -Z，光效参数跟着取负。
  'collection-butterfly-dagger': {
    base: -5.3,
    grip: [-2, 2, .12],
    wings: [-2.4, -3.2, -4.7, -5.4],
    spread: 1.8,
    radius: 1.7,
    size: 1.5,
    trail: .5
  },
  // 孤舟映月为反握，刃光从护手朝 -Z 运行。
  'collection-butterfly-liuli-dagger': {
    frame: new THREE.Matrix4().makeRotationY(Math.PI),
    base: 3.6, tip: 18.647, tipY: .064, grip: [-1.45, 1.53, .4],
    wings: [1.53, 2.22, 3.32, 3.72], spread: 1.25, radius: 1.23, size: .85, trail: .5
  },
  // 双刺是一片握在掌心的蝶翼，刃身以握把为中心上下对称（±4.2），
  // 所以 base 取负、刃尖由自动判定落在 +Z 那半边。
  'collection-butterfly-dual-r': {
    base: -4.2,
    grip: [-1.3, 1.3, .1],
    wings: [1.1, 2.0, 3.2, 4.2],
    spread: 2.1,
    radius: 1.6,
    size: 1.3,
    trail: .42
  },
  'collection-butterfly-dual-l': {
    base: -4.2,
    grip: [-1.3, 1.3, .1],
    wings: [1.1, 2.0, 3.2, 4.2],
    spread: 2.1,
    radius: 1.6,
    size: 1.3,
    trail: .42
  },
  // 鲲游碎月两端都是刃。左右尖端向相反方向弯曲，拖尾从实际刃尖采样。
  'collection-butterfly-liuli-dual-r': {
    ...liuliDual, baseX: .15, tipX: 1.25, tipY: -.78
  },
  'collection-butterfly-liuli-dual-l': {
    ...liuliDual, baseX: -.16, tipX: -1.25, tipY: .78
  },
  // 双剑是正常长剑（握把在底、刃朝 +Z），和双刺那种「掌心一片对称蝶翼」不同：
  // 握把 -0.45..0.63、蝶翼护手 0.63..2.16、刃身到 10.15，刃光从护手起。
  'collection-butterfly-dual-sword-r': {
    base: 2.2,
    grip: [-0.45, 0.65, .16],
    wings: [0.5, 0.9, 1.9, 2.3],
    spread: 1,
    radius: 1,
    size: 1.1,
    trail: .45
  },
  'collection-butterfly-dual-sword-l': {
    base: 2.2,
    grip: [-0.45, 0.65, .16],
    wings: [0.5, 0.9, 1.9, 2.3],
    spread: 1,
    radius: 1,
    size: 1.1,
    trail: .45
  },
  'collection-butterfly-liuli-dual-sword-r': { ...liuliTwinSword, tipX: .054, tipY: .021 },
  'collection-butterfly-liuli-dual-sword-l': { ...liuliTwinSword, tipX: -.092, tipY: .016 },
  // 大锤：锤头占 z 6.5..17，柄从 -20 一路下来，手柄给一道螺旋电流。
  'collection-butterfly-hammer': {
    base: 6.4,
    tip: 17.0,
    grip: [-2, 2, .12],
    wings: [8.2, 10.4, 14.2, 16.8],
    shaft: [-19.4, 6.4, .5, .68],
    spread: 2.4,
    radius: 2.4,
    size: 2,
    trail: .5
  },
  // 天青听雨的柄尾比锤顶离握点更远。拖尾只扫过锤头，飞蝶沿长柄绕行。
  'collection-butterfly-liuli-hammer': {
    base: 6.4, tip: 16.99, grip: [-2, 2, .54], shaft: [-19.6, 6.4, .58, .65],
    wings: [6.5, 8.1, 14.4, 16.7], spread: 2.25, radius: 1.58, size: 1.05, trail: .5, flightEnd: 5
  },
  // 乾坤刀是刀＋鞘两件。刀身沿用细长刃的参数：缠绳握把 -6.7..0.55、
  // 蝶翼护手 0.55..2.3、刃身到刃尖 22.25，所以刃光从护手上方起算。
  'collection-butterfly-qiankun-r': {
    base: 2.3,
    grip: [-6.6, .55, .22],
    wings: [.5, .9, 2.1, 2.45],
    spread: 1.15,
    radius: 1.1,
    size: 1.05,
    trail: .5
  },
  // 刀鞘没有刃面：和蝴蝶棍同一套做法，base 压到鞘底让刃光段铺满全长
  // （-18.185..3.129），翼膜呼吸光推到模型之外，杆身再叠一道螺旋电流。
  'collection-butterfly-qiankun-l': {
    base: -17.6,
    tip: 3.1,
    grip: [-1.5, 1.5, .3],
    wings: [40, 40.6, 42, 43],
    shaft: [-18, 2.8, .72, .5],
    spread: 1,
    radius: 1.05,
    size: 1.15,
    trail: .45
  },
  // 入鞘挂点沿刀身中轴，护手留在鞘口外。挥动的拖尾单独跟随弯刃尖端。
  'collection-butterfly-liuli-qiankun-r': {
    base: 4.4, tipX: .75, grip: [-6.55, .4, .47], wings: [.2, .75, 3.6, 4.5],
    spread: 1.25, radius: 1.1, size: .94, trail: .5
  },
  'collection-butterfly-liuli-qiankun-l': {
    base: -18.25, tip: 3.1, grip: [-1.5, 1.5, .83], wings: [40, 40.6, 42, 43],
    shaft: [-18.25, 2.9, .87, .45], spread: 1, radius: 1.05, size: .88, trail: .45
  },
  // 指虎是贴在拳背上的蝶翼铁爪：三根爪尖朝前、翼面横跨整个拳宽，
  // 没有可以「铺满」的刃身，所以刃光就从后缘扫到前缘（z -3.2..2.1），
  // 翼膜呼吸光按整片翼面打开，蝶群贴着拳头绕。
  'collection-butterfly-knuckle-r': {
    base: -3.2,
    tip: 2.1,
    grip: [-1.1, 1.1, .16],
    wings: [-3.3, -2.6, 1.5, 2.1],
    spread: 1.5,
    radius: 1.5,
    size: 1.1,
    trail: .4
  },
  'collection-butterfly-knuckle-l': {
    base: -3.2,
    tip: 2.1,
    grip: [-1.1, 1.1, .16],
    wings: [-3.3, -2.6, 1.5, 2.1],
    spread: 1.5,
    radius: 1.5,
    size: 1.1,
    trail: .4
  },
  'collection-butterfly-liuli-knuckle-r': liuliKnuckle(-1),
  'collection-butterfly-liuli-knuckle-l': liuliKnuckle(1),
  // 蝴蝶镖是整只蝶形的投掷刃：尾端在握把（z -1.0）、蝶头与上翼尖朝飞行方向
  // （z 3.11），翼面横跨 ±2.78，所以刃光从尾扫到头、翼膜呼吸光按整片翼面打开。
  'collection-butterfly-dart': {
    base: -1,
    grip: [-.95, -.5, .1],
    wings: [-.6, 0, 2.4, 2.8],
    spread: 2,
    radius: 1.8,
    size: 1.25,
    trail: .45,
    // 投掷物本体带一团柔光（halo 是局部单位直径，haloZ 落在蝶身中段）。
    halo: 3.4,
    haloZ: 1.05,
    haloOpacity: .32
  }
};

// Copy just the current frame. The resulting regular texture retains the
// source's repeating UVs, including coordinates outside the 0-to-1 range.
async function atlasTexture(url, { width, height, columns, frames }) {
  const image = await new THREE.ImageLoader().loadAsync(url);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Animated weapon textures require a canvas');
  const texture = new THREE.CanvasTexture(canvas);
  let lastFrame = -1;
  const update = time => {
    const frame = frames[Math.floor(time * framesPerSecond) % frames.length];
    if (frame === lastFrame) return;
    context.clearRect(0, 0, width, height);
    context.drawImage(image, frame % columns * width, Math.floor(frame / columns) * height,
      width, height, 0, 0, width, height);
    texture.needsUpdate = true;
    lastFrame = frame;
  };
  update(0);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return { texture, update };
}

// 镖是投掷物：飞出去的那一枚只会在玩家背后一闪而过，手上那套蝶光跟不过去。
// 给模型本体挂一团柔光（clone 会连着子节点一起复制，飞行份因此自带），
// 远处也能看清它一边自转一边翻面。
let haloTextureCache = null;
function haloTexture() {
  if (haloTextureCache) return haloTextureCache;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(226,244,255,1)');
  gradient.addColorStop(.32, 'rgba(130,196,255,.5)');
  gradient.addColorStop(1, 'rgba(70,110,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  haloTextureCache = new THREE.CanvasTexture(canvas);
  haloTextureCache.colorSpace = THREE.SRGBColorSpace;
  return haloTextureCache;
}

export class WeaponCollectionAssets {  constructor() {
    this.manifests = new Map();
    this.textures = new Map();
    this.loadedTextures = new Set();
    this.animations = new Set();
  }

  _manifest(file) {
    if (!this.manifests.has(file)) this.manifests.set(file, fetch(new URL(file, root), { cache: 'no-cache' }).then(response => {
      if (!response.ok) throw new Error(`Weapon collection manifest unavailable: ${file}`);
      return response.json();
    }).catch(error => {
      this.manifests.delete(file);
      throw error;
    }));
    return this.manifests.get(file);
  }

  async _loadTexture(descriptor) {
    const url = new URL(descriptor.url, root).href;
    const { texture, update } = descriptor.atlas ? await atlasTexture(url, descriptor.atlas) : {
      texture: await loadGameTexture(new THREE.TextureLoader(), url)
    };
    if (this.disposed) {
      texture.dispose();
      throw new Error('Weapon collection assets disposed');
    }
    texture.colorSpace = descriptor.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    this.loadedTextures.add(texture);
    if (update) this.animations.add(update);
    if (descriptor.scrollV) this.animations.add(time => { texture.offset.y = time * descriptor.scrollV % 1; });
    return texture;
  }

  _texture(id, descriptor) {
    if (!this.textures.has(id)) this.textures.set(id, this._loadTexture(descriptor).catch(error => {
      this.textures.delete(id);
      throw error;
    }));
    return this.textures.get(id);
  }

  async load(id, { environment = null } = {}) {
    // `collection-<集合>-<模型>`：每个集合一份清单（butterfly/、meteor/…）。
    // 没有集合段的老 id 仍回落到 collection/manifest.json。
    const set = /^collection-([a-z0-9]+)-/.exec(id)?.[1];
    const file = set ? `${set}/manifest.json` : 'manifest.json';
    const { models, textures } = await this._manifest(file);
    const entry = models[id];
    if (!entry) throw new Error(`Missing weapon collection model: ${id}`);
    const url = new URL(entry.url, root).href;
    const textureOverrides = Object.fromEntries(await Promise.all(entry.textures.map(async name =>
      [name, await this._texture(name, textures[name])]
    )));
    const model = await loadGmb(url, {
      name: id, source: entry.source, desUrl: url, scale: entry.scale ?? 1, groundZ: 0,
      unlit: !entry.pbr, skipEffects: false, vertexColors: false,
      textureOverrides, additiveTextures: entry.additive
    });
    if (id === 'collection-meteor-feixi-sword') model.userData.meteorBlade = { ...FEIXI_BLADE };
    if (id === 'collection-meteor-jinyao-sword') model.userData.meteorBlade = { ...JINYAO_BLADE };
    if (entry.pbr) {
      const materials = new Set(model.children.flatMap(mesh => mesh.material));
      for (const material of materials) {
        material.normalMap = textureOverrides[entry.pbr.normal];
        material.roughnessMap = textureOverrides[entry.pbr.surface];
        // 原版 FBX 的金属度有单独一张贴图。以前拿粗糙度贴图顶替，
        // 整把刀会被当成金属，颜色被环境光洗白，所以这里分开取。
        material.metalnessMap = entry.pbr.metal ? textureOverrides[entry.pbr.metal] : material.roughnessMap;
        // 因子留 1 由贴图决定；没有法线/粗糙度贴图的老皮肤仍走哑光金属兜底。
        material.roughness = entry.pbr.roughness ?? 1;
        material.metalness = entry.pbr.metalness ?? .65;
        material.envMap = environment;
        material.envMapIntensity = entry.pbr.envIntensity ?? 1;
        material.emissive.set(0xffffff);
        material.emissiveMap = material.map;
        material.emissiveIntensity = entry.pbr.emissive ?? .22;
        material.needsUpdate = true;
      }
      if (model.userData.meteorBlade?.palette === 'feixi') {
        const clock = { value: 0 };
        for (const material of materials) addFeixiRadiance(material, clock);
        this.animations.add(time => { clock.value = time; });
      }
      const lightning = butterflyLightning[id];
      if (lightning) {
        const { base, grip, shaft, spread, radius, size, trail } = lightning;
        // 刃尖可能朝 +Z（剑/大刀）也可能朝 -Z（匕首），默认取离握把更远的那一端。
        // 大锤这类「柄比锤头还长」的兵器要靠 `tip` 直接指定，自动判定会落到底部。
        let tip = lightning.tip;
        if (tip === undefined) {
          const box = new THREE.Box3().setFromObject(model);
          tip = Math.abs(box.max.z - base) > Math.abs(box.min.z - base) ? box.max.z : box.min.z;
        }
        const clock = { value: 0 };
        for (const material of materials) addButterflyBladeGlow(material, { ...lightning, tip }, clock);
        this.animations.add(time => { clock.value = time % 300; });
        // 扫尾直接读取模型局部端点，刃光、蝶群和水纹则沿同一局部坐标系的 +Z 绘制。
        const { frame } = lightning;
        const endpoint = (x, y, z) => frame ? new THREE.Vector3(x, y, z).applyMatrix4(frame).toArray() : [x, y, z];
        model.userData.butterflyBlade = {
          baseLocal: endpoint(lightning.baseX ?? 0, 0, base),
          tipLocal: endpoint(lightning.tipX ?? 0, lightning.tipY ?? 0, tip),
          frame: frame?.toArray(), polishedFbx: true,
          grip, shaft, spread, radius, size, trail,
          flightStart: lightning.flightStart, flightEnd: lightning.flightEnd
        };
        if (lightning.halo) {
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: 0xbfe4ff,
            blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
            opacity: lightning.haloOpacity ?? .38 }));
          halo.name = 'butterfly-halo';
          halo.scale.setScalar(lightning.halo);
          halo.position.set(0, 0, lightning.haloZ ?? base);
          halo.renderOrder = 5;
          model.add(halo);
        }
      }
    }
    if (entry.gripAttachments) model.userData.qiankunGripAttachments = entry.gripAttachments;
    return model;
  }

  update(time) {
    for (const update of this.animations) update(time);
  }

  dispose() {
    this.disposed = true;
    for (const texture of this.loadedTextures) texture.dispose();
    this.loadedTextures.clear();
    this.textures.clear();
    this.animations.clear();
  }
}
