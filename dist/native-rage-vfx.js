import * as THREE from './vendor/three.module.js';
import { loadNativeEffectManifest, createEffectTransforms, setEffectTime, effectNodeMatrix, snapshotEffectAnchors } from './native-effect-transforms.js';
import { NativeWeaponTrails } from './native-weapon-trails.js';
import { SkillLight } from './skill-light.js';
import { WeaponSkillAccents } from './weapon-skill-accents.js';
export { sampleEffectKeys } from './native-effect-transforms.js';

// Original PonEF keys/textures drive presentation only. No visual shape becomes
// an attack collider. The independent contact system reads native attack-node
// bounds; particle-emitter physics remains pending.
const ROOT = new URL('./assets/original/rage-vfx/', import.meta.url);
const FORMATS = new Set(['PLANE', 'BILLBOARD', 'CYLINDER', 'SPHERE', 'BOX']);
export const RAGE_VFX_ADAPTER = Object.freeze({ brightness: 1, colorGain: 1.15, tail: .18, maxActive: 12, scale: .08 });
// 0058e6d0 maps original file indices to the factors named by 00475840.
const NATIVE_BLEND_FACTORS = Object.freeze([THREE.OneFactor, THREE.ZeroFactor, THREE.SrcColorFactor,
  THREE.OneMinusSrcColorFactor, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor,
  THREE.DstColorFactor, THREE.OneMinusDstColorFactor, THREE.DstAlphaFactor, THREE.OneMinusDstAlphaFactor]);

export function configureNativeEffectBlend(material, blend) {
  if (!blend) return true; // Legacy/adaptor-only fixtures retain additive alpha gating.
  const [mode, source, destination] = blend;
  let factors;
  switch (mode) {
    case 0: material.blending = THREE.NoBlending; return false;
    case 1: factors = [THREE.SrcColorFactor, THREE.OneFactor]; break;
    case 2: factors = [THREE.ZeroFactor, THREE.OneMinusSrcColorFactor]; break;
    case 3: factors = [THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor]; break;
    case 4:
      if (!Number.isInteger(source) || !Number.isInteger(destination) || !NATIVE_BLEND_FACTORS[source] || !NATIVE_BLEND_FACTORS[destination])
        throw new Error('Unverified original effect blend factor');
      factors = [NATIVE_BLEND_FACTORS[source], NATIVE_BLEND_FACTORS[destination]]; break;
    default: throw new Error('Unverified original effect blend mode');
  }
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  [material.blendSrc, material.blendDst] = factors;
  // Native uses the same factors for color and alpha, unlike Three's
  // NormalBlending shortcut. The destination is unchanged at source alpha0
  // only for the two source-alpha formulas below; darkening ignores alpha.
  material.blendEquationAlpha = material.blendSrcAlpha = material.blendDstAlpha = null;
  return factors[0] === THREE.SrcAlphaFactor && [THREE.OneFactor, THREE.OneMinusSrcAlphaFactor].includes(factors[1]);
}

function effectGeometry(node) {
  const d = node.dimensions;
  if (!d?.every(Number.isFinite)) return null;
  if (node.type === 'PLANE' || node.type === 'BILLBOARD') return new THREE.PlaneGeometry(Math.abs(d[0]), Math.abs(d[1]));
  if (node.type === 'BOX') return new THREE.BoxGeometry(...d.map(Math.abs)).translate(0, 0, node.flags[0] === 1 ? d[1] / 2 : 0);
  if (node.type === 'CYLINDER') {
    const start = THREE.MathUtils.degToRad(d[3]), arc = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(d[4] - d[3], 1, 360));
    // 0047cdb0 emits (cos(angle)*radius, sin(angle)*radius, +/-height/2).
    // Three's Y-axis cylinder needs the additional quarter turn to keep the
    // original sector and texture seam; 00588ed0 then applies the base offset.
    return new THREE.CylinderGeometry(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]), 24, 1, true, start, arc).rotateX(Math.PI / 2).rotateZ(Math.PI / 2)
      .translate(0, 0, node.flags[0] === 1 ? d[2] / 2 : 0);
  }
  if (node.type === 'SPHERE') {
    // 00584e50/00585130 draw a shared full unit sphere scaled by radius;
    // the authored angle limits belong to 00584f70 particle point sampling.
    // 0047d2c0/0047d000 map U to longitude90..450 and V to latitude-90..90.
    return new THREE.SphereGeometry(Math.abs(d[0]), 24, 12).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2);
  }
  return null;
}

export async function loadNativeRageVfx(scene, options = {}) {
  const base=await loadNativeEffectManifest();
  const itemEffects=await fetch(new URL('./assets/original/item-vfx.json?v=revive-1',import.meta.url)).then(r=>r.ok?r.json():{effects:{}}).catch(()=>({effects:{}}));
  const combatEffects=await fetch(new URL('./assets/original/combat-vfx.json?v=ranged-v1',import.meta.url)).then(r=>r.ok?r.json():{effects:{}}).catch(()=>({effects:{}}));
  const enhanced=await fetch(new URL('./assets/enhanced/skill-vfx/manifest.json?v=ranged-v1',import.meta.url)).then(r=>r.ok?r.json():{textures:{}}).catch(()=>({textures:{}}));
  const manifest={...base,textures:{...base.textures,...itemEffects.textures},effects:{...combatEffects.effects,...base.effects,...itemEffects.effects}}, textures = new Map(), loader = new THREE.TextureLoader();
  // A contact definition can share the exact EF with an ordinary visual.
  // Preserve its bounded particle presentation when promoting it to the
  // contact manifest; never transfer adapters between different source files.
  for (const [id, visual] of Object.entries(combatEffects.effects || {})) {
    if (visual.particleAdapter && manifest.effects[id]?.sha256 === visual.sha256)
      manifest.effects[id] = {...manifest.effects[id], particleAdapter:true};
  }
  try {
    await Promise.all(Object.entries(manifest.textures).filter(([, record]) => record.url).map(async ([name, record]) => {
      // Loading failures keep that visual hidden rather than drawing an opaque
      // untextured sphere over the actor. Other native shapes can still play.
      const alternate = enhanced.textures?.[name];
      const load = url => new Promise(resolve => loader.load(url, resolve, undefined, () => resolve(null)));
      const texture = (alternate?.url && await load(new URL(`./assets/enhanced/skill-vfx/${alternate.url}`, import.meta.url).href))
        || await load(new URL(record.url, ROOT).href);
      if (!texture) { console.warn('技能特效贴图未能载入：', name); return; }
      texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      textures.set(name, texture);
    }));
    return new NativeRageVfx({ scene, manifest, textures, ...options });
  } catch (error) { for (const texture of textures.values()) texture.dispose(); throw error; }
}

export class NativeRageVfx {
  constructor({ scene, manifest, textures = new Map(), weaponTrails = true, remaster = false, groundHeight = null }) {
    // Skin sockets resolve per model at query time (resolveWeaponSockets), so the
    // authored manifest is used as-is instead of copying blade grips up front.
    // Give moves without an EF graph a display clock. The contact manifest
    // has no synthetic nodes, and shared 空踢 is gated by weapon in _effectId.
    if (remaster) manifest = {...manifest, effects:{pos226:{nodes:[]}, pos227:{nodes:[]}, pos260:{nodes:[]}, pos261:{nodes:[]}, pos338:{nodes:[]}, pos458:{nodes:[]}, pos478:{nodes:[]}, pos479:{nodes:[]}, pos690:{nodes:[]}, 'taidao-draw':{nodes:[]}, ...manifest.effects}};
    this.manifest = manifest; this.textures = textures;
    this.modelTemplates=new Map();
    this.active = []; this.actors = new Map(); this.deathCasts=new WeakMap();this.disposed = false;
    this.lightFx = remaster ? new SkillLight(scene, groundHeight) : null;
    this.time = 0; this.trails = new NativeWeaponTrails(scene, manifest, weaponTrails); this.accents = new WeaponSkillAccents(scene, manifest);
    this.group = new THREE.Group(); this.group.name = '原版怒气技能特效'; scene.add(this.group);
  }
  setQuality(value) {
    this.lightFx?.setQuality(value);
  }
  async addResourcePack(pack,models=new Map()) {
    const loaded=await Promise.all(Object.entries(pack.textures).filter(([,t])=>t.url).map(async([id,t])=>{
      if(this.textures.has(id))return [id,null];
      const texture=await new THREE.TextureLoader().loadAsync(t.url);
      texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
      return [id,texture];
    }));
    if(this.disposed){for(const [,t]of loaded)t?.dispose();return;}
    for(const [id,t]of loaded)if(t)this.textures.set(id,t);
    Object.assign(this.manifest.effects,pack.effects);Object.assign(this.manifest.textures,pack.textures);
    this.manifest.weaponAttachments={...this.manifest.weaponAttachments,...pack.weaponAttachments};
    this.trails.manifest=this.manifest; this.accents.manifest=this.manifest;
    for(const [id,model]of models)this.modelTemplates.set(id,model);
  }
  sample(actor, state, fps = 30, {poseReady = false} = {}) {
    if (this.disposed || !actor || !state) return null;
    if(actor.disposed||actor.scriptRemoved){this.clearActor(actor);return null;}
    if(actor.dead){
      const context=state.context;
      if(state.pose?.id===469&&context?.poseId===468&&Number.isFinite(context.deathEffectTime)&&this.deathCasts.get(actor)!==state.serial){
        this.deathCasts.set(actor,state.serial);
        let effect=this.actors.get(actor);
        if(effect?.id!=='pos468'){
          if(effect)this._remove(effect);
          const pose=actor.combat?.data?.poses?.get(468)??{id:468,attacks:[]};
          effect=this.manifest.effects.pos468?this._create(actor,{...state,pose},'pos468'):null;
          if(effect?.brushTransform){actor.root.updateWorldMatrix(true,false);effect.brushTransform.copy(actor.root.matrixWorld);}
        }
        if(effect){effect.time=Math.max(0,context.deathEffectTime+(state.deathEffectAge||0));effect.persistAfterDeath=true;effect.anchorSnapshot=snapshotEffectAnchors(effect);this._retire(effect);}
      }
      for(const effect of [...this.active])if(effect.actor===actor&&!effect.persistAfterDeath)this._remove(effect);
      this.trails.clearActor(actor);this.accents.clearActor(actor);return null;
    }
    if (actor.combat?.reacting || actor.networkReactionPhase) {
      const live = this.actors.get(actor); if (live) this._remove(live);
      this.trails.clearActor(actor); this.accents.clearActor(actor); return null;
    }
    const segments = state.segments?.length ? state.segments : [state], character = actor.character;
    const hasEffect = this.actors.has(actor) || segments.some(s => this.manifest.effects[this._effectId(actor,s.pose)]);
    const hasDrag = segments.some(s => !s.blend && s.pose?.drags?.some(d => s.frameIntervals?.some(r => r.to >= d.start && r.from < d.end + 1)));
    if (!hasEffect && !hasDrag && !segments.some(segment => this.accents.hasCue(segment))) return null;
    // A replica can already be on the exact blended skeleton. Blends only
    // advance active effects; they have no weapon trail or accent samples.
    if (state.blendReady && state.blend && segments.length === 1 && segments[0] === state) {
      const effect = this._sampleSegment(actor, state, fps, this.time + (state.consumed || 0));
      this.lightFx?.sample(effect, state);
      return effect;
    }
    // The host has just applied the last combat pose. Only reuse a single
    // segment at that same facing. Linked stages and adjusted mounts still
    // need their authored transforms, and drag samples can move the skeleton.
    const first = segments[0];
    const reuse = poseReady && segments.length === 1 && first.blend === state.blend &&
      first.source === state.source && first.frame === state.frame &&
      (!Number.isFinite(first.facing) || first.facing === actor.root.rotation.y);
    const saved = { source: character.source, frame: character.frame, facing: actor.root.rotation.y }; let offset = 0, result = null;
    try {
      for (const segment of segments) {
        if (Number.isFinite(segment.facing)) actor.root.rotation.y = segment.facing;
        // A single update can traverse several automatic POS links. Capture
        // every stage on its own skeleton, including native dummy reparenting.
        if (!reuse) {
          if (segment.blend && character.setPoseBlend) character.setPoseBlend(segment.blend.from, segment.blend.to, segment.blend.weight);
          else character.setPoseFrame?.(segment.source ?? segment.pose?.source, segment.frame);
        }
        result = this._sampleSegment(actor, segment, fps, this.time + offset + (segment.consumed || 0));
        this.lightFx?.sample(result, segment);
        if (!result?.replaced) {
          this.accents.sample(actor, segment, offset);
          this.trails.sample(actor, segment, offset);
        }
        offset += Math.max(0, segment.consumed || 0);
      }
    } finally {
      actor.root.rotation.y = saved.facing;
      if (!reuse || hasDrag) {
        if (state.blend && character.setPoseBlend) character.setPoseBlend(state.blend.from, state.blend.to, state.blend.weight);
        else if (saved.source != null && saved.frame != null) character.setPoseFrame?.(saved.source, saved.frame);
        else character.setPoseFrame?.(state.source ?? state.pose?.source, state.frame);
      }
    }
    return result;
  }
  presentSwordFrame(actor,serial,frame){
    const e=this.actors.get(actor);
    if(!e?.live || !e.swordLight || e.serial!==serial || !Number.isFinite(frame) ||
       actor.networkReactionPhase || actor.dead || actor.disposed)return;
    const pose=e.brushPose;
    if((pose.id!==560 && pose.id!==561) || frame<pose.start || frame>pose.end)return;
    e.time=(frame-pose.start)/(actor.combat.fps||30);
    if(pose.id===560)e.waveFrame=frame;
  }
  playItem(actor,id='getitem'){
    const reviving = id === 'reborn';
    if(this.disposed||!actor||actor.dead&&!reviving||actor.disposed||!this.manifest.effects[id])return null;
    const live=this.actors.get(actor),effect=this._create(actor,{serial:-1},id);
    // Event 32 (004f1560) starts ReBorn on the downed team member.
    if (reviving) {
      effect.persistAfterDeath = true;
      effect.frozenAnchors = snapshotEffectAnchors(effect);
    }
    if(live&&this.active.includes(live))this.actors.set(actor,live);else this.actors.delete(actor);
    effect.live=false;effect.time=0;effect.tail=Math.max(RAGE_VFX_ADAPTER.tail,effect.visualEnd);effect.updatedAt=this.time;
    return effect;
  }
  detachOnDeath(actor,state,fps=30){
    this.sample(actor,state,fps);
    const effect=this.actors.get(actor);if(!effect)return;
    effect.persistAfterDeath=true;this._retire(effect);this.trails.clearActor(actor);
  }
  _effectId(actor, pose) {
    // 立棍劈棍 has no EF. 空踢 has no graph on takeoff and shares its landing.
    if (this.lightFx && pose?.id === 690) return 'pos690';
    if (this.lightFx && pose?.id===540 && (actor.weaponSelection??actor.combat?.data?.profile)==='taidao') return 'taidao-draw';
    const id = String(pose?.raw?.fields.effectid || '').toLowerCase();
    if ((id==='pos226'||id==='pos227') && !this.manifest.effects[id]?.nodes.length &&
        (actor.weaponSelection??actor.weapon??actor.combat?.weapon)!=='dual') return '';
    if (id==='pos458'&&!this.manifest.effects[id]?.nodes.length&&pose.id!==458)return '';
    if(id==='pos338'&&this.lightFx&&pose.id===214)return id;
    if (id === 'pos338' && !this.manifest.effects[id]?.nodes.length &&
        (pose.id !== 338 || !['spear','blade','hammer'].includes(actor.weapon ?? actor.combat?.weapon))) return '';
    return id;
  }
  _sampleSegment(actor, state, fps, at) {
    const current = this.actors.get(actor), context = state.context;
    if(state.blend){
      if(current){current.time+=Math.max(0,state.consumed||0);current.anchorSnapshot=snapshotEffectAnchors(current);}
      return current||null;
    }
    const id = this._effectId(actor,state.pose);
    if(state.pose?.id===487 && current?.brushPose?.id===456 &&
        (current.stanceLight==='qiankun'||current.suchouLight==='snow-cloud'))current.finishingCuts=true;
    if (!this.manifest.effects[id]) {
      if(current&&Number.isInteger(context?.poseId)&&current.castPoseId===context.poseId&&state.pose?.raw?.fields.effectid===0){
        current.time+=Math.max(0,state.consumed||0);current.anchorSnapshot=snapshotEffectAnchors(current);return current;
      }
      if (current) this._retire(current, at - (state.consumed || 0));
      return null;
    }
    let effect = current;
    if (!effect || effect.serial !== state.serial || effect.id !== id) {
      if (effect) {
        // The Character-bound flash in pos311 first lights up during pos312.
        const followsSpin = !effect.bladeLight && effect.id === 'pos311' && id === 'pos312' &&
          effect.serial + 1 === state.serial && effect.castPoseId === context?.poseId;
        this._retire(effect, at - (state.consumed || 0), followsSpin ? state.serial : null);
      }
      effect = this._create(actor, state, id);
      if(current?.id==='pos368' && id==='pos369') effect.phoenixHead=current.phoenixHead;
    }
    // 005663e0 advances the EF clock in seconds, independently of POS speed.
    effect.time = Math.max(0, state.effectTime ?? (state.frame - state.pose.start) / fps);
    effect.anchorSnapshot = snapshotEffectAnchors(effect);
    return effect;
  }
  _create(actor, state, id) {
    while (this.active.length >= RAGE_VFX_ADAPTER.maxActive) this._remove(this.active[0]);
    const definition = this.manifest.effects[id], group = new THREE.Group(); group.name = `${id} · 怒气技`;
    this.group.add(group);
    const effect = { ...createEffectTransforms(actor, definition, this.manifest), id, serial: state.serial, castPoseId:state.context?.poseId, group, live: true, tail: 0, visualEnd: 0 };
    this.lightFx?.setup(effect, state.pose);
    if(effect.rangedLight){
      // Only released discs, darts and the death burst need to outlive
      // their pose. Do not reserve slots for retired particle emitters.
      effect.visualEnd=({pos224:2.01,pos552:2,pos554:1.01,pos551:1.01,pos468:2.28})[id]??0;
    }
    for (const node of effect.nodes) {
      const { source } = node; node.mesh = null;
      if (effect.rangedLight) continue;
      if (effect.suchouLight) {
        // Only the snow-cloud finisher leaves released cuts in the world.
        // Its invisible attack helpers can live much longer than those cuts.
        if (id==='suchou-snow-cloud-pos456' && source.name.startsWith('SLASH'))
          effect.visualEnd=Math.max(effect.visualEnd,source.keys.at(-1)?.[0]||0);
        continue;
      }
      if (effect.replaced) {
        // Only 死斗's released cuts outlive the cast. Invisible helpers
        // run for longer and must not hold a slot in the light budget.
        if (effect.stanceLight ? id === 'pos456' && source.name.startsWith('SLASH') : source.type !== 'AUDIO')
          effect.visualEnd = Math.max(effect.visualEnd, source.keys.at(-1)?.[0] || 0);
        continue;
      }
      // The native +dc display gate must not remove the graph node: hidden
      // helper shapes still parent other effects and can provide attack bounds.
      if (source.hidden) continue;
      if(source.type==='MODEL'){
        const template=this.modelTemplates.get(source.model);if(!template)continue;
        const model=node.mesh=template.clone(true);
        // Templates are shared with equipped weapons; only materials are owned here.
        model.traverse(mesh=>{if(mesh.isMesh){const clone=m=>{const c=m.clone();c.transparent=true;c.depthWrite=false;c.toneMapped=false;return c;};mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);}});
        model.matrixAutoUpdate=false;model.frustumCulled=false;model.visible=false;group.add(model);
        effect.visualEnd=Math.max(effect.visualEnd,source.keys.at(-1)?.[0]||0);continue;
      }
      const particle=definition.particleAdapter && source.type==='PARTICLE';
      if ((!FORMATS.has(source.type) && !particle) || !source.texture) continue;
      const geometry = particle ? new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(24),3)) : effectGeometry(source); if (!geometry) continue;
      const material = particle ? new THREE.PointsMaterial({size:.10,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true,toneMapped:false}) : new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, depthTest: true, side: THREE.DoubleSide, toneMapped: false });
      const mesh = node.mesh = particle ? new THREE.Points(geometry,material) : new THREE.Mesh(geometry, material); mesh.name = source.name;
      node.alphaZeroInvisible = configureNativeEffectBlend(material, source.blend);
      if (!particle && source.uvSpeed?.some(value => value !== 0)) {
        node.uvOffset = new THREE.Vector2();
        // Per-material uniform: keep shared textures/IFL frames immutable and
        // avoid per-frame vertex-buffer uploads or duplicate GPU textures.
        material.customProgramCacheKey = () => 'native-effect-uv-scroll-v1';
        material.onBeforeCompile = shader => {
          shader.uniforms.nativeUvOffset = { value: node.uvOffset };
          shader.vertexShader = 'uniform vec2 nativeUvOffset;\n' + shader.vertexShader.replace('#include <uv_vertex>',
            '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv += nativeUvOffset;\n#endif');
        };
      }
      effect.visualEnd = Math.max(effect.visualEnd, source.keys.at(-1)?.[0] || 0);
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);
    }
    this.active.push(effect); this.actors.set(actor, effect); return effect;
  }
  _retire(effect, at = this.time, followSerial = null) {
    effect.retiredAt = effect.time;
    if(effect.suchouLight && !effect.finishingCuts)effect.visualEnd=0;
    if(effect.rangedLight&&effect.visualEnd){
      effect.releaseTail = effect.persistAfterDeath || (effect.id!=='pos468' && effect.time>=.57);
      if(!effect.releaseTail)effect.visualEnd=0;
    }
    effect.live = false;
    const remaining = effect.visualEnd - effect.time;
    effect.tail = effect.finishingCuts ? Math.max(0, remaining) : Math.max(RAGE_VFX_ADAPTER.tail, remaining);
    effect.updatedAt = at;
    if (followSerial == null) effect.frozenAnchors = effect.anchorSnapshot || snapshotEffectAnchors(effect);
    else effect.following = { serial: followSerial, timeAtLink: effect.time };
    if (this.actors.get(effect.actor) === effect) this.actors.delete(effect.actor);
  }
  _texture(reference, time) {
    const sequence = this.manifest.textures[reference];
    if (sequence?.frames?.length) reference = sequence.frames[Math.floor(Math.max(0, time) * sequence.fpsAdapter) % sequence.frames.length];
    return this.textures.get(reference) || null;
  }
  update(dt, camera = null, flights = null) {
    if (this.disposed) return;
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    this.time += step; this.trails.update(step); this.accents.update(step, camera);
    for (const effect of [...this.active]) {
      if (effect.actor.dead&&!effect.persistAfterDeath || effect.actor.disposed || effect.actor.scriptRemoved || effect.live && effect.actor.combat?.reacting) { this._remove(effect); continue; }
      if (effect.following) {
        const spin = this.actors.get(effect.actor);
        if (spin?.serial !== effect.following.serial || effect.actor.combat?.reacting || effect.actor.networkReactionPhase) {
          this._remove(effect); continue;
        }
        effect.time = effect.following.timeAtLink + spin.time;
        if (effect.time > effect.visualEnd) { this._remove(effect); continue; }
      } else if (!effect.live) {
        const elapsed = Math.max(0, this.time - effect.updatedAt); effect.updatedAt = this.time;
        effect.time += elapsed; effect.tail -= elapsed;
        if (effect.tail <= 0) { this._remove(effect); continue; }
      }
      setEffectTime(effect, effect.time);
      for (const node of effect.nodes) {
        if (!node.mesh) continue;
        const { source, mesh } = node, keys = source.keys;
        mesh.visible = false;
        if (effect.time < keys[0][0] || effect.time > keys.at(-1)[0]) continue;
        const matrix = effectNodeMatrix(effect, node); if (!matrix) continue;
        if(source.type==='MODEL'){
          // The model loader converts Z-up to Y-up; effect matrices are native.
          mesh.matrix.copy(matrix).multiply(new THREE.Matrix4().makeRotationX(Math.PI/2));
          const alpha=THREE.MathUtils.clamp(node.key[24],0,1)*RAGE_VFX_ADAPTER.brightness;
          mesh.traverse(child=>{if(child.isMesh)for(const material of [].concat(child.material)){material.color.setRGB(...node.key.slice(11,14).map(v=>THREE.MathUtils.clamp(v,0,1)*RAGE_VFX_ADAPTER.colorGain));material.opacity=alpha;}});
          mesh.visible=alpha>.001;continue;
        }
        const texture = this._texture(source.texture, effect.time); if (!texture) continue;
        mesh.matrix.copy(matrix);
        if(mesh.isPoints){
          // Presentation adapter only: original keys/anchors/texture, bounded deterministic spread.
          const positions=mesh.geometry.attributes.position,age=Math.max(0,effect.time-keys[0][0]);
          for(let i=0;i<8;i++){const phase=(age*2+i/8)%1,a=i*2.399963;positions.setXYZ(i,Math.cos(a)*phase*5,Math.sin(a)*phase*5,phase*2);}
          positions.needsUpdate=true;
        }
        if (source.type === 'BILLBOARD' && camera) {
          const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); matrix.decompose(p, q, s);
          mesh.matrix.compose(p, camera.quaternion, s);
        }
        mesh.material.map = texture;
        if (node.uvOffset) {
          // 00582460 accumulates UV only while the node is active. The Web
          // adapter integrates that interval continuously; 00585130 instead
          // applies sphere U at float32(.4)*effect age, V at effect age.
          const age = source.type === 'SPHERE' ? effect.time : Math.max(0, effect.time - keys[0][0]);
          const uGain = source.type === 'SPHERE' ? Math.fround(.4) : 1;
          node.uvOffset.set((source.uvSpeed[0] * age * uGain) % 1, (source.uvSpeed[1] * age) % 1);
        }
        mesh.material.color.setRGB(...node.key.slice(11, 14).map(v => THREE.MathUtils.clamp(v, 0, 1) * RAGE_VFX_ADAPTER.colorGain));
        mesh.material.opacity = THREE.MathUtils.clamp(node.key[24], 0, 1) * RAGE_VFX_ADAPTER.brightness;
        mesh.visible = !node.alphaZeroInvisible || mesh.material.opacity > .001;
      }
    }
    this.lightFx?.update(this.active, camera, flights);
  }
  _remove(effect) {
    if (this.actors.get(effect.actor) === effect) this.actors.delete(effect.actor);
    const index = this.active.indexOf(effect); if (index >= 0) this.active.splice(index, 1);
    effect.group.removeFromParent();
    for (const node of effect.nodes) if (node.mesh) {
      if(node.source.type==='MODEL')node.mesh.traverse(child=>{if(child.isMesh)for(const material of [].concat(child.material))material.dispose();});
      else {node.mesh.geometry.dispose();node.mesh.material.dispose();}
    }
  }
  clearActor(actor, { keepReborn = false } = {}) {
    for (const effect of [...this.active]) {
      if (effect.actor === actor && !(keepReborn && effect.id === 'reborn')) this._remove(effect);
    }
    this.trails.clearActor(actor); this.accents.clearActor(actor); this.deathCasts.delete(actor);
  }
  clear() { for (const effect of [...this.active]) this._remove(effect); this.trails.clear();this.accents.clear();this.lightFx?.clear();this.deathCasts=new WeakMap(); }
  dispose() {
    if (this.disposed) return; this.clear(); this.group.removeFromParent(); this.trails.dispose(); this.accents.dispose(); this.lightFx?.dispose();
    for (const texture of new Set(this.textures.values())) texture.dispose(); this.textures.clear(); this.disposed = true;
  }
}
