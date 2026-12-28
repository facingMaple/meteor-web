import { readGameAsset } from './game-assets.js';
import { mobileGraphics, desktopLiteGraphics, pictureQuality, createLoadQueue, uploadDesktopTexture } from './mobile-resources.js';
import {DUAL_SWORD_SELECTION,DUAL_SWORD_ITEM_ID,DUAL_SWORD_ITEM,SUCHOU_STYLE_ITEMS,nativeWeaponFamily,selectedWeapon,styleItemId,isSuchouStyle,styleModelSelection} from './weapon-selections.js';
import {loadSuchouStyle,loadSuchouModel,suchouCombat,applySuchouAnimations,registerSuchouEffects} from './suchou-styles.js';
import {NativeStealthFeedback} from './native-stealth-feedback.js';
import { loadOriginalManifest } from './original-manifest.js';
import { NativeAudioPlayback, nativeSoundCues, nativeSoundMix } from './native-audio.js';
import { NativeGodRays } from './native-god-rays.js';
import {validCombatTarget,acquireCombatTarget} from './combat-targeting.js';
import {nativeSameTeam} from './native-teams.js';
import {nativeStrideSpeed} from './native-movement-profile.js';
import { traversalTap, NATIVE_AIR_PHYSICS, NATIVE_ACTION_MOTION, nativeActionMomentum, NATIVE_JUMP_HOLD_SECONDS, nativeAirPose, stepNativeAirMotion, NATIVE_ROLL_POSES, nativeDashPose, NATIVE_CROUCH_POSES, NATIVE_GROUND_MOVE_POSES, NATIVE_JUMP_POSES, nativeTraversalDirection } from './native-traversal.js';
import { FixedStepClock } from './fixed-step.js';
import { JumpMotion } from './jump-motion.js';
import { RunMotion } from './run-motion.js';
import { ActorRenderMotion } from './actor-render-motion.js?v=run-cf4f2f3d84ea';
import { meleeWindows, meleeContact, previousMeleePoints } from './melee-contacts.js?v=combat1';
import { visibleTread } from './terrain-treads.js?v=terrain-5816d5770da7';
import { NATIVE_WALL_POSES, NATIVE_WALL_PHYSICS, NATIVE_AIR_WALL_PHYSICS, nativeWallVerticalVelocity, nativeWallJumpVelocity, nativeAirWallJumpVelocity, WALL_TRAVERSAL_ADAPTER as WALL } from './native-wall-traversal.js';
import { FrameMeter, GpuQueueProbe, RenderScaleController, createFrameOverlay } from './frame-meter.js';
import { FramePacer, LOBBY_FPS, DEFAULT_BATTLE_FPS, battleFrameLimit } from './frame-pacing.js';
import { ColliderCoverageIndex, installColliderGrids } from './collider-grid.js';
import { terrainWalls, clearCliffs } from './terrain-motion.js';
import { bindLocalPlayerControl, clearPlayerCommands, applyPlayerLook, usesPlayerLook, updatePlayerTurn } from './player-control.js';
import { createMouseLook, turnMouseCamera } from './mouse-look.js';
import { mouseSensitivity } from './mouse-settings.js';
import { cameraOrbitOffset } from './native-camera.js';
import { BattleCamera } from './camera-rig.js';
import { createCameraOcclusion } from './camera-occlusion.js';
import { bindKeyboard, defaultBindings } from './keybindings.js';
import * as THREE from './vendor/three.module.js';
import { findNativeEnemy, NATIVE_AWARENESS } from './native-awareness.js';
import { forgetTrainingHero, observeTrainingEnemy, resetTrainingAwareness, safeTrainingStep } from './training-awareness.js';
import { prepareTrainingTactics } from './training-tactics.js';
import { NativeNpcCombat, nativeNpcMove, nativeNpcInRange, nativeNpcFacing } from './native-npc-combat.js';
import { loadGmb, loadGmc } from './gmc-loader.js';
import { DEFAULT_CHARACTER_APPEARANCE, loadNativeCharacter, NATIVE_APPEARANCES, clearCharacterGraphicsCache } from './native-character.js';
import { usesEnhancedLocomotion, resolveCharacterModel } from './character-catalog.js';
import { appearanceCharacterName } from './character-appearances.js';
import { DEFAULT_TRAINING_DIFFICULTY, DEFAULT_TRAINING_MAP, TRAINING_OPPONENTS, trainingEnemyCount, trainingOpponentSelection, trainingOpponentWeapons, trainingOpponentWeaponAppearances } from './training-settings.js';
import { loadNativeCombat, NativeCombatController, NATIVE_WEAPONS, NATIVE_LOCOMOTION, createNativeDamageResolver, createNativeSceneDamageResolver, nativeReactionParameters, nativeHitAngle, nativeHitSelection, nativeGuardPose, nativeAttackFrames } from './native-combat.js';
import { NATIVE_MOVE_CATALOG } from './native-move-catalog.js';
import { resolveWeaponSockets } from './native-effect-transforms.js';
import { SNOW_POSE, snowSwordCombat, snowEffect } from './sword-snow.js';
import { loadSpearPillar, spearPillarCombat, applySpearPillar, spearPillarSoundCue, syncSpearPillarMount, SPEAR_PILLAR_POSE_ID, SPEAR_PILLAR_IMPACT_FRAME, SPEAR_PILLAR_TIP, SPEAR_PILLAR_TAIL_GRIP } from './spear-pillar-smash.js';
import { recordNativeDirection, selectNativeMove, NATIVE_RECOVERY_INPUT_WINDOW } from './native-input.js';
import { loadOriginalSceneModels } from './native-scene-models.js';
import { TrainingBreakables, isBreakableJar } from './training-breakables.js';
import { NativeMissionHost, TrainingMachines } from './native-mission-host.js';
import { getNativeMission } from './native-missions.js';
import { createNativeEnvironment } from './native-environment.js';
import { applyBaguaPreset } from './bagua-preset.js';
import { NativeWeather } from './native-weather.js';
import { NativeBuffFeedback } from './native-buff-feedback.js';
import { NativeItemWearables } from './native-item-wearables.js';
import { NativeItemSystem, nativePickupCue, nativeItemStatusSnapshot, useNativeScriptItem, useNativeAttackItem, useNativeSelfItem, nativeMovementScale, nativeAirMovementScale, nativeRageMaximum, nativeIsInvisible, updateNativeScriptItems, clearNativeScriptItems } from './native-items.js';
import { QIANKUN_MODE_NAMES } from './native-weapon-menu.js';
import { DEFAULT_NATIVE_WEAPON_APPEARANCES, nativeWeaponAppearance } from './native-weapon-appearances.js';
import { COLLECTION_MODEL_PREFIX } from './weapon-collection-catalog.js';
import { ButterflySweep } from './butterfly-sweep.js';
import { hasLiuliEffect, LiuliSpearVfx } from './liuli-spear-vfx.js';
import { FrostVfx } from './frost-vfx.js';
import { applyFrost } from './frost-material.js';
import { WeaponCollectionAssets } from './weapon-collection-assets.js';
import { sweepActorCapsule, NativeProjectileSystem, aimNativeDart, NATIVE_DART_PROFILE, NativeMusketSystem, NATIVE_MUSKET_PROFILE, NativeWheelSystem, NATIVE_WHEEL_PROFILE } from './native-projectiles.js';
import { NativeImpactFeedback } from './native-impact-feedback.js';
import { SwordGuards, SwordImpacts, nativeSword } from './sword-impact.js';
import { swordSoundTrack, loadSwordBuffer } from './sword-impact-audio.js';
import { NativeBloodFeedback, bloodStyleForHit } from './native-blood-feedback.js';
import { RAGE_BURST, canRageBurst } from './rage-burst.js';
import { loadNativePoisonFeedback } from './native-poison-feedback.js';
import { loadNativeRageVfx } from './native-rage-vfx.js';
import { loadNativeEffectManifest } from './native-effect-transforms.js';
import { NativeEffectContacts, protectsTrainingCast, BLADE_THUNDER_POSE, BLADE_THUNDER_STRIKES, NATIVE_SPLIT_STRIKES } from './native-effect-contacts.js';
import { bindQiankunGrip } from './native-qiankun-grip.js';
import { createSwordEnvironment } from './sword-environment.js';
import { createPhoenixSpear, disposePhoenixSpear } from './phoenix-spear.js';
import { ButterflySwordVfx } from './butterfly-vfx.js';
import { MeteorSwordVfx, isMeteorSwordAppearance, seatFeixiGrip, weaponContactBounds } from './meteor-sword-vfx.js';
import { sideMission } from './side-stories.js';

const SCALE = .08;
// 2026-12-02 武器跟随的拖尾/残影光效暂时停用（作者要求，实现与数据全部保留）武器残影光效开关：
// 改回 true 即同时恢复「原POS Drag 柔边光带」及蝴蝶剑光效。
const WEAPON_TRAIL_VFX = false;
// 自由演武（本地训练）双方血量。剧情关卡仍读原版 PlayerHP，联机沿用各自数值。
const TRAINING_MAX_HP = 3000;
const MAP_IDS = { snowcity: 'sn04', sifang: 'sn06', cave: 'sn01', forge: 'sn10' };
// Manifest entries may opt into a material preset instead of a texture set:
// the geometry and collision still come from the retail map, the preset only
// re-materials it and hands back its own lighting/fog presentation.
const MATERIAL_PRESETS = { bagua: applyBaguaPreset };
const clamp = THREE.MathUtils.clamp;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// DES 挂点坐标是原生空间（+y 朝前），与武器拖尾取点用的是同一套换算。
const NATIVE_TO_MODEL = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const nativePosition = p => v3(p[0] * SCALE, p[2] * SCALE, -p[1] * SCALE);
const surfaceY = hit => hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y : 0;
const wallSurfaceNormal = hit => hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld));
const ceilingProbeOffsets = [[0,0],...Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])];
const footProbeOffsets = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const FLOOR_CLEARANCE = .015;
const rageCostFor = (actor,move) => move?.ragePercent
  ? Math.ceil(nativeRageMaximum(actor)*move.rage/100) : (move?.rage ?? 0);
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const advancingBladeSpin = move => move?.poseId === 310 || move?.poseId === 572;
// onStart aims each accepted command, including buffered follow-ups. An
// automatic POS link is still the same cast, even when its pose ID changes.
// Re-aiming every tick would rotate the next root delta around a victim.
function holdsAttackHeading(actor, target) {
  const combat = actor.combat, move = combat?.currentMove;
  if (!(actor.networkActionBusy ?? combat?.busy)) return false;
  const pose = combat.timeline?.pose.id;
  if (actor.bladeCast && advancingBladeSpin(move)) {
    // A dodge behind the committed axis must not reverse the whole spin.
    const dx = target.root.position.x - actor.root.position.x;
    const dz = target.root.position.z - actor.root.position.z;
    if (dx * Math.sin(actor.bladeCast.yaw) + dz * Math.cos(actor.bladeCast.yaw) <= 0) return true;
  }
  // 腥风 tracks on the ground, commits at takeoff and lands in a separate
  // clip. Do not resume turning during the impact or its follow-through.
  // 伏龙翔天破 crosses the victim in its wind-up, *before* it leaves
  // the floor. Use the same axis on the outward and returning strokes.
  return (!!move && !actor.grounded) || move?.stance === 'air' ||
    (actor.weapon === 'blade' && (pose === 314 || pose === 331)) ||
    (actor.weapon === 'spear' && move?.poseId === 562) ||
    move?.poseId === SPEAR_PILLAR_POSE_ID || move?.poseId === SNOW_POSE;
}
// The advancing blade spins can cover 30m. Respect a locked opponent's
// footprint along the committed path, including the leap into the chop.
// Never pull a fighter backwards or steer the attack after a sidestep.
function bladeAdvance(actor, target, yaw, advance, diameter) {
  if (Math.abs(target.root.position.y - actor.bladeCast.groundY) > 2) return advance;
  const dx = target.root.position.x - actor.root.position.x;
  const dz = target.root.position.z - actor.root.position.z;
  const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  if (along < 0 || along >= advance + diameter || Math.abs(across) >= diameter) return advance;
  return Math.min(advance, Math.max(0, along - Math.sqrt(diameter * diameter - across * across)));
}
const musketAimDirection = control => {
  const pitch = control.aimPitch || 0;
  return v3(-Math.sin(control.cameraAngle) * Math.cos(pitch), Math.sin(pitch), -Math.cos(control.cameraAngle) * Math.cos(pitch));
};
const originalRoot = new URL('./assets/original/', import.meta.url);
const TRAINING_WEAPONS = ['sword', 'blade', 'spear'];
// These spins use one continuous POS attack window. Leave a third of a
// second of source animation between repeat contacts on the same target.
const BLADE_SPIN_REHIT_FRAMES = 10;
// Limit spin recoil to the unscaled reaction motion so the next turn can connect.
const BLADE_SPIN_RECOIL_LIMIT = 1;
// 宿仇4 P6, in order: 虎探爪、擘虎须、断虎牙.
const KNUCKLE_RECOIL = new Map([
  [407, { targetmove:3, defensemove:3, defensevalue:0 }],
  [408, { targetmove:4, defensemove:4, defensevalue:.1 }],
  [409, { targetmove:5, defensemove:5, defensevalue:.2 }]
]);
// Poses whose one POS attack window spans the whole sweep rather than a single
// swing (blade spins 312/313/374/572, spear 293 枪怒无影旋风棍). The native
// victim contact timer only blocks a repeat inside the same step, so these
// windows must be re-evaluated on contact instead of one locked hit record.
const SUSTAINED_SWEEP_POSES = new Map([[312, 'blade'], [313, 'blade'], [374, 'blade'], [572, 'blade'], [293, 'spear']]);
const isSustainedSweep = (attacker, poseId) => SUSTAINED_SWEEP_POSES.get(poseId) === attacker.weapon;
// 头顶姓名牌：对手红、同伴青、剧情金。原版世界里的名字统一是米白，
// 但 Web 端一屏十几个角色时全靠文字前缀区分敌我太慢，这里用颜色抢一眼。
const NAMEPLATE_STYLE = Object.freeze({
  rival: { color: '#ff5c4a', label: '对手' },
  ally: { color: '#86d9ff', label: '同伴' },
  story: { color: '#ffd479', label: '剧情' },
});
export function nameplateRole(actor, hero) {
  if (!actor || actor === hero) return 'ally';
  if (nativeSameTeam(actor, hero)) return 'ally';
  const team = actor.team ?? actor.teamMask;
  // 联机与剧情先建人再写 team，这段空窗不能抢先标红，否则会闪一下敌对色。
  if (team === null || team === undefined) return 'ally';
  // team 0 是剧情/中立单位（村民、可对话 NPC），既不红也不算同伴。
  if (Number(team) === 0) return 'story';
  return 'rival';
}
export function nameplateSpec(actor, hero) {
  const role = nameplateRole(actor, hero), style = NAMEPLATE_STYLE[role];
  return { role, color: style.color, text: `${style.label} · ${actor?.name ?? ''}` };
}
// 兵器的本地包围盒按模型缓存一次：长枪 61 单位、剑 12 单位，逐个 mesh 求并集
// 每帧算太贵，而几何在加载后不再变。
const WEAPON_SHAFT_BOX = new WeakMap();
// 沿模型几何最长轴均匀采样，覆盖整条兵器。DES 的 d_wpnrs→d_wpnre 只标出枪身
// 中段约 1m（长枪全长 4.9m），枪尖最后半米和枪身中后段都没有判定点，横扫时
// 枪尖扫过 4~5m 的圆、判定点却停在离圆心 1m 处，圈里的目标会被漏掉。
export function weaponShaftPoints(model, character) {
  if (!model) return [];
  model.updateWorldMatrix(true, false);
  let shaft = WEAPON_SHAFT_BOX.get(model);
  if (!shaft) {
    const box = new THREE.Box3(), fallback = new THREE.Box3();
    const inverse = new THREE.Matrix4().copy(model.matrixWorld).invert(), local = new THREE.Matrix4();
    model.traverse(node => {
      if (!node.isMesh || !node.geometry) return;
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      if (!node.geometry.boundingBox) return;
      const bounds = node.geometry.boundingBox.clone().applyMatrix4(local.multiplyMatrices(inverse, node.matrixWorld));
      fallback.union(bounds);
      // 8 顶点的长方体是挂点代理盒：剑的 lsat 有 6.3×6.4×31.5 单位，比剑身
      // （23.9）还长，会把采样点推到剑尖外半米，近处的目标被误判成武器命中，
      // 同一条窗的剑气就没机会判定。
      if ((node.geometry.attributes.position?.count ?? 0) > 8) box.union(bounds);
    });
    if (box.isEmpty()) box.copy(fallback);
    if (box.isEmpty()) return [];
    const size = box.getSize(v3()), axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
    if (!(size[axis] > 0)) return [];
    shaft = { axis, from: box.min[axis], length: size[axis], count: clamp(Math.round(size[axis] / .35), 5, 14) };
    WEAPON_SHAFT_BOX.set(model, shaft);
  }
  const world = character?.getWeaponContactMatrix?.(model) ?? model.matrixWorld;
  const out = [];
  for (let i = 0; i <= shaft.count; i++) { const p = v3(); p[shaft.axis] = shaft.from + shaft.length * i / shaft.count; out.push(p.applyMatrix4(world)); }
  return out;
}

function sampleOpponents(pool, count) {
  const remaining = [...pool];
  return Array.from({ length: Math.min(count, pool.length) }, () =>
    remaining.splice(Math.floor(Math.random() * remaining.length), 1)[0]);
}

// Original POS names use spaces ("bad R Foot"), while the supplied BNC uses
// underscores ("bad_R_Foot"). Resolve that spelling difference at the attack
// boundary, retaining exact native names and all character/skin identities.
export function getNativeAttackAttachment(character, name) {
  return character.getAttachment(name) || character.getAttachment(name.trim().replace(/\s+/g, '_'));
}

// The browser host consumes original model, animation and PST data. Damage math
// follows the recovered PE functions; contact volumes, physics and perception
// are explicit browser adapters pending complete native reconstruction.
export class MeteorGame {
  constructor(canvas, { onUpdate = () => {}, onEvent = () => {}, onEnd = () => {}, damageResolver = null, sceneDamageResolver = null, combatRandom = Math.random, deferWorld = false } = {}) {
    this.canvas = canvas; this.onUpdate = onUpdate; this.onEvent = onEvent; this.onEnd = onEnd; this.damageResolver = damageResolver; this.sceneDamageResolver = sceneDamageResolver;
    this.combatRandom=combatRandom;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x101718);
    this.camera = new THREE.PerspectiveCamera(48, 1, .1, 2500);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobileGraphics && !desktopLiteGraphics, powerPreference: mobileGraphics ? 'default' : 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobileGraphics || desktopLiteGraphics ? 1 : 1.75)); this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.shadowMap.enabled = false;
    // ACES washes warm skin toward grey (measured: sRGB 241,209,193 → 228,217,209,
    // saturation 0.199 → 0.083). Keep it only for the native look; imported
    // characters use the PBR-neutral curve, which keeps 0.21 saturation on the
    // same sample, and the scene keeps a neutral/warm floor bounce.
    this.neutralToneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x596675, 2.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-20, 50, 30); this.scene.add(key); this.sceneKeyLight = key;
    this.godRays = new NativeGodRays(this.renderer);
    this.baseLights = this.scene.children.filter(object => object.isLight);
    this.frameMeter = new FrameMeter(); this.frameOverlay = createFrameOverlay(canvas.ownerDocument);
    this.menuPacer = new FramePacer(LOBBY_FPS);
    this.framePacer = new FramePacer(DEFAULT_BATTLE_FPS);
    this.renderScale = new RenderScaleController(this.renderer.getPixelRatio());
    if (window.meteorDesktop?.isDesktop && this.renderer.getContext().fenceSync) {
      this.gpuQueue = new GpuQueueProbe(this.renderer.getContext());
    }
    this.clock = new THREE.Clock(); this.simulationClock = new FixedStepClock(); this.elapsed = 0; this.updateAccum = 0; this.running = false; this.paused = false;
    this.map = 'sifang'; this.weapon = 'sword'; this.weaponAppearances = { ...DEFAULT_NATIVE_WEAPON_APPEARANCES }; this.swordStyle = this.weaponAppearances.sword; this.spearStyle = this.weaponAppearances.spear; this.infiniteRage = false; this.characterId = 0; this.characterAppearance = DEFAULT_CHARACTER_APPEARANCE; this.appearanceRequest = 0; this.actorSerial = 0; this.mode = 'training'; this.enemies = []; this.keys = new Set();
    this.cameraManualUntil = 0; this.cameraAngle = .4; this.cameraPitch = .45; this.cameraDistance = 8; this.cameraTarget = v3(); this.locked = null;
    this.mouseSensitivity=mouseSensitivity();
    this.raycaster = new THREE.Raycaster(); this.collisionMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.mapCache = new Map(); this.mapData = new Map(); this.pendingMaps = new Set(); this.weaponCache = new Map(); this.soundCache = new Map(); this.effects = []; this._listeners = []; this.mapRequest = 0; this.characterRequest = 0; this.sessionRequest = 0; this.directionBuffer = [];
    this.kills = 0; this.deaths = 0; this.totalDamage = 0; this.contactHits = 0; this.time = 0; this.matchElapsed = 0;
    bindLocalPlayerControl(this);
    // Adapter constants are explicit and provisional until recovered from Meteor.exe.
    this.hostPhysics = { speed: 100 * SCALE, gravity: NATIVE_AIR_PHYSICS.gravity, jumpVelocity: NATIVE_AIR_PHYSICS.jumpVelocity, radius: .4, step: .55, projectile: NATIVE_DART_PROFILE };
    this.impactFeedback = new NativeImpactFeedback(this.scene);
    this.swordImpacts = new SwordImpacts(this.scene, weaponShaftPoints);
    this.bloodFeedback = new NativeBloodFeedback(this.scene);
    this.stealthFeedback = new NativeStealthFeedback();
    this.buffFeedback = new NativeBuffFeedback(this.scene);
    this.itemWearables = new NativeItemWearables(this.scene);
    this._initializeProjectiles();
    this._bind(); this.resize(); this._frame = this._frame.bind(this); this.raf = requestAnimationFrame(this._frame);
    this.menuIdle = deferWorld;
    this.ready = this._initialize(deferWorld);
    window.__game = this;
  }
  _initializeProjectiles() {
    this.projectiles = new NativeProjectileSystem({ scene: this.scene, bodyRadius: this.hostPhysics.radius,
      canHit:(owner,target)=>!this.networkCombat||!nativeSameTeam(owner,target),
      getTargets: () => [this.hero, ...this.enemies].filter(Boolean),
      getColliders: (from, to, radius) => { const center = from.clone().add(to).multiplyScalar(.5); return this.currentMap ? this._collisionCandidates(center.x, center.z, from.distanceTo(to) / 2 + radius + 1) : []; },
      onActorHit: (shot, target, point) => this._applyNativeHit(shot.context.attacker, target, shot.context.state, shot.context.attack, point, { projectileId: shot.id }),
      onWorldHit: (shot, hit) => this._projectileWorldHit(shot, hit)
    });
    this.muskets = new NativeMusketSystem({ bodyRadius: this.hostPhysics.radius,
      canHit:(owner,target)=>!this.networkCombat||!nativeSameTeam(owner,target),
      getTargets: () => [this.hero, ...this.enemies].filter(Boolean),
      getColliders: (from, to) => {
        if (!this.currentMap) return [];
        const center = from.clone().add(to).multiplyScalar(.5), radius = from.distanceTo(to) / 2 + 1;
        const machines = (this.currentMap.props?.getInstancesNear?.(center.x, center.z, radius, { attack: true }) || [])
          .filter(object => this._acceptsSceneAttack(object));
        return [...new Set([...this._collisionCandidates(center.x, center.z, radius), ...machines.flatMap(object => object.colliders.map(c => c.collider))])];
      },
      onActorHit: (shot, target, point) => this._applyNativeHit(shot.context.attacker, target, shot.context.state, shot.context.attack, point, { musketId: shot.id }),
      onWorldHit: (shot, hit) => this._projectileWorldHit(shot, hit)
    });
    this.wheels = new NativeWheelSystem({ scene: this.scene, bodyRadius: this.hostPhysics.radius,
      canHit:(owner,target)=>!this.networkCombat||!nativeSameTeam(owner,target),
      getTargets: () => [this.hero, ...this.enemies].filter(Boolean),
      getColliders: (from, to, radius) => { const center = from.clone().add(to).multiplyScalar(.5); return this.currentMap ? this._collisionCandidates(center.x, center.z, from.distanceTo(to) / 2 + radius + 1) : []; },
      onActorHit: (shot, target, point) => this._applyNativeHit(shot.context.attacker, target, shot.context.state, shot.context.attack, point, { wheelId: shot.id }),
      onWorldHit: (shot, hit) => this._projectileWorldHit(shot, hit)
    });
  }
  _initializeEffectContacts(manifest) {
    this.effectContacts?.dispose();
    this.effectContacts = new NativeEffectContacts({ manifest: {...manifest,effects:{...manifest.effects,pos691:snowEffect}}, bodyRadius: this.hostPhysics.radius,
      groundHeight: (x,z,ceiling) => this._ground(x,z,ceiling)?.point.y });
  }
  _launchNativeProjectiles(f, state) {
    if (f.weapon === 'musket') { this._fireNativeMusket(f, state); return; }
    if (f.weapon === 'wheel') { this._launchNativeWheel(f, state); return; }
    if (f.weapon !== 'dart' || !NATIVE_DART_PROFILE.poseIds.includes(state.poseId) || !f.weaponModel) return;
    for (const attack of state.attacks) {
      const key = `release:${state.serial}:${attack.index}`; if (f.attackHits.has(key)) continue; f.attackHits.add(key);
      const origin = f.character.getAttachment('d_wpnR').getWorldPosition(v3());
      const control=this._controlFor(f);
      const target = control ? control.locked || this._nearest(8,f) : f.scriptControlled
        ? f.scriptControl?.attackTarget : f.trainingAwareness?.phase === 'chase' ? f.awarenessTarget : null;
      const aimPoint = target && !target.dead ? target.root.position.clone().add(v3(0, 1.35, 0))
        : origin.clone().add(v3(Math.sin(f.root.rotation.y), 0, Math.cos(f.root.rotation.y)).multiplyScalar(10));
      const direction = aimNativeDart(origin, aimPoint);
      const visual = f.weaponModel.clone(true); visual.rotation.set(0, 0, 0); visual.position.set(0, 0, 0); visual.scale.setScalar(SCALE);
      // A hand attachment is native Z-up and had an inverse-X rotation; a free
      // world projectile instead keeps the loader's converted Y-up geometry.
      const center = new THREE.Box3().setFromObject(visual).getCenter(v3()); visual.position.sub(center);
      const attacker = { id: f.id, hero: f.hero, scriptId: f.scriptId, root: f.root, name: f.name, weapon: f.weapon, weaponId: f.weaponId,
        weaponRecord: f.weaponRecord, nativeStats: { ...f.nativeStats }, activeItems: [...(f.activeItems || [])], team: f.team, teamMask: f.teamMask };
      this.projectiles.spawn({ owner: f, position: origin, direction, visual, sourcePosition: f.root.position.clone().add(v3(0, 1.35, 0)),
        context: { attacker, state: { poseId: state.poseId, pose: state.pose, source: state.source, serial: state.serial }, attack: { ...attack }, model: 'w3_0', weaponId: f.weaponId } });
    }
  }
  _fireNativeMusket(f, state) {
    if (!NATIVE_MUSKET_PROFILE.poseIds.includes(state.poseId) || !this.running) return;
    const origin = f.root.position.clone().add(v3(0, NATIVE_MUSKET_PROFILE.originHeight, 0));
    const control=this._controlFor(f),target=control?null:f.scriptControl?.attackTarget;
    let direction=target&&!target.dead?target.root.position.clone().add(v3(0,1.35,0)).sub(origin).normalize():v3(Math.sin(f.root.rotation.y),0,Math.cos(f.root.rotation.y));
    if (control && f.musketAim) direction = musketAimDirection(control);
    const attacker = { id: f.id, hero: f.hero, scriptId: f.scriptId, root: f.root, name: f.name, weapon: f.weapon, weaponId: f.weaponId,
      weaponRecord: f.weaponRecord, nativeStats: { ...f.nativeStats }, activeItems: [...(f.activeItems || [])], team: f.team, teamMask: f.teamMask };
    const shots=this.muskets?.firePose({ owner: f, state, position: origin, direction, context: { attacker } });
    // The hitscan has already resolved the wall and the aim pitch.
    if(shots?.length)f.musketTrace={serial:state.serial,end:shots[0].position.clone()};
  }
  _launchNativeWheel(f, state) {
    if (!NATIVE_WHEEL_PROFILE.poseIds.includes(state.poseId) || !f.weaponModel || !this.running) return;
    for (const attack of state.attacks) {
      const key = `wheel-release:${state.serial}`; if (f.attackHits.has(key) || this.wheels?.hasOwner(f)) continue;
      const origin = f.root.position.clone().add(v3(0, NATIVE_WHEEL_PROFILE.originHeight, 0));
      // Original release uses actor forward; target steering begins after .09s.
      const direction = v3(Math.sin(f.root.rotation.y),0,Math.cos(f.root.rotation.y));
      const visual = f.weaponModel.clone(true); visual.visible = true; visual.rotation.set(0,0,0); visual.position.set(0,0,0); visual.scale.setScalar(SCALE);
      visual.position.sub(new THREE.Box3().setFromObject(visual).getCenter(v3()));
      const attacker = { id:f.id, hero:f.hero, scriptId:f.scriptId, root:f.root, name:f.name, weapon:f.weapon, weaponId:f.weaponId,
        weaponRecord:f.weaponRecord, nativeStats:{...f.nativeStats}, activeItems:[...(f.activeItems||[])], team:f.team, teamMask:f.teamMask };
      const shot = this.wheels?.spawn({ owner:f, position:origin, direction, visual,
        context:{attacker,state:{poseId:state.poseId,pose:state.pose,source:state.source,serial:state.serial},attack:{...attack}} });
      if (shot) { f.attackHits.add(key); f.weaponModel.visible = false; }
    }
  }
  _projectileWorldHit(shot, hit) {
    const object = this._sceneAttackTarget(hit.object?.userData.nativeSceneInstance);
    if (!object || !this._acceptsSceneAttack(object)) return;
    this._applySceneAttack({ ...shot.context, object, point: hit.point.clone(), projectileId: shot.id });
  }
  _loadStatus(text, completedSteps) { this.onEvent({ text, type: 'load', completedSteps }); }
  setNativeScene(name, ...values) {
    this.weather ||= new NativeWeather(this.scene);
    const accepted = this.weather.set(name, ...values);
    // Keep the mission weather clock and commands, with one roof-aware snow pass.
    if (this.currentMap?.fallingSnow && this.weather.points) this.weather.points.visible = false;
    return accepted;
  }
  clearNativeScene() { this.weather?.clear(); }
  async _initialize(deferWorld = false) {
    const poisonReady = loadNativePoisonFeedback(this.scene).then(vfx => { if(this.disposed)vfx.dispose();else this.poisonFeedback=vfx; }).catch(error => console.warn('中毒持续特效暂未能载入：',error));
    const slowReady = loadNativePoisonFeedback(this.scene,'attrslow').then(vfx => { if(this.disposed)vfx.dispose();else this.slowFeedback=vfx; }).catch(error => console.warn('减速持续特效暂未能载入：',error));
    const effectContactsReady = loadNativeEffectManifest().then(manifest => {
      if (!this.disposed) this._initializeEffectContacts(manifest);
    }).catch(error => console.warn('原技能攻击范围暂未能载入：', error));
    const rageVfxReady = loadNativeRageVfx(this.scene, {
      weaponTrails: WEAPON_TRAIL_VFX, remaster: true,
      groundHeight: (x,z,ceiling) => this._ground(x,z,ceiling)?.point.y
    }).then(vfx => {
      if (this.disposed) vfx.dispose(); else { vfx.manifest.effects.pos691=snowEffect; this.rageVfx = vfx; vfx.setQuality(this.quality || 'high'); }
    }).catch(error => console.warn('怒气技能特效暂未能载入：', error));
    this._loadStatus('正在读取本地原版资源与动作表…');
    const [manifest, combat, weaponManifest] = await Promise.all([loadOriginalManifest(), loadNativeCombat(), readGameAsset(new URL('weapon-models/manifest.json', originalRoot))]);
    this.manifest = manifest; this.combatData = combat; this.weaponManifest = weaponManifest;
    this.weaponItems = new Map(weaponManifest.items.map(item => [Number(item.itemId), item])); this.weaponItems.set(DUAL_SWORD_ITEM_ID,DUAL_SWORD_ITEM); for(const item of SUCHOU_STYLE_ITEMS)this.weaponItems.set(item.itemId,item); this.weaponModels = new Map(weaponManifest.models.map(model => [model.modelId.toLowerCase(), model]));
    if (!this.damageResolver) this.damageResolver = createNativeDamageResolver(combat);
    if (!this.sceneDamageResolver) this.sceneDamageResolver = createNativeSceneDamageResolver(combat);
    this.droppedWeapons=new Map();this.lootSerial=0;
    this.items = new NativeItemSystem({ itemRecords: combat.itemRecords,weaponItems:this.weaponItems,
      onRefine: (actor, candidate, valid) => this._refineWeapon(actor, candidate, valid),
      getInstances: () => [...(this.currentMap?.props?.instances.values() || []),...(this.droppedWeapons?.values()||[])],
      canReach: (actor, item) => this._canReachItem(actor, item),
      onPickup: result => {
        if(result.kind==='weapon')this._prepareWeapon(result.actor.weapon2Id).catch(()=>{});
        result.actor.pickupSerial=(result.actor.pickupSerial||0)+1;
        result.actor.pickupCue = { ...nativePickupCue(result), time: this.matchElapsed };
        if(this.droppedWeapons.has(result.objectName)){result.instance.root.removeFromParent();this.droppedWeapons.delete(result.objectName);this.items.visuals.delete(result.instance);}
        const callback = `${result.objectName}_OnPickUp`;
        if (this.missionHost?.sceneVm?.hasFunction(callback)) this.missionHost.call(this.missionHost.sceneVm, callback, []);
        this._presentNativePickup(result.actor, result.actor.pickupCue);
      }
    });
    this.effectDefinitions = new Map((manifest.sounds?.effectDefinitions || []).map(e => [e.id.toLowerCase(), e]));
    this.waveFiles = new Map((manifest.sounds?.effects || []).map(e => [e.id.toLowerCase(), e]));
    if (deferWorld) {
      await effectContactsReady;
      return this;
    }
    const [hero] = await Promise.all([this._createFighter(0, null, true), this._loadMap('sifang')]);
    this.hero = hero; this.scene.add(hero.root); this._placeFighter(hero, this.currentMap.spawns[0]); await this._equip(hero, this.weapon);
    this.cameraTarget.copy(hero.root.position).add(v3(0, 1.6, 0)); this._tickCamera(1);
    await Promise.all([rageVfxReady, effectContactsReady, poisonReady, slowReady]);
    this._loadStatus('原版地图、人物、兵器与动作数据已就绪'); this._hud(); return this;
  }
  async _loadMap(name) {
    this.trainingBreakables = null;
    this.rageVfx?.clear(); this.stealthFeedback?.clear(); this.effectContacts?.clear(); this.projectiles?.clear('map-change'); this.muskets?.clear(); this.wheels?.clear();
    this.clearNativeScene();
    this.items?.reset(); this._clearDroppedWeapons();
    // Map ids are not always snNN: the retail aliases, the hand-built scene
    // and manifest-only variants (e.g. 四方阵-八卦 / sn06bg) all have to
    // survive the guard, otherwise picking them silently falls back to sifang.
    const known = value => MAP_IDS[value] || /^sn\d+$/.test(value) || sideMission(value) || this.manifest?.maps?.some(map => map.id === value);
    name = known(name) ? name : 'sifang'; const request = ++this.mapRequest, id = MAP_IDS[name] || name;
    const label = sideMission(id)?.name || this.manifest.maps.find(m => m.id === id)?.name || id; this._loadStatus(`正在读取${label}…`);
    if (!this.mapCache.has(id)) {
      this.pendingMaps.add(id);
      this.mapCache.set(id, this._readMap(id).then(result => { this.pendingMaps.delete(id); if (this.disposed) this._disposeMap(result); else this.mapData.set(id, result); return result; }).catch(error => { this.pendingMaps.delete(id); this.mapCache.delete(id); throw error; }));
    } else { const cached = this.mapCache.get(id); this.mapCache.delete(id); this.mapCache.set(id, cached); }
    const result = await this.mapCache.get(id);
    if (request !== this.mapRequest || this.disposed) { this._trimMapCache(); return result; }
    if (this.currentMap?.model) this.currentMap.model.visible = false;
    this.battleCamera?.reset();
    result.cameraOcclusion ??= createCameraOcclusion(result);
    this.currentMap = result; this.map = name; result.model.visible = true; if (!result.model.parent) this.scene.add(result.model);
    result.props?.reset?.();
    this._applyMapPresentation();
    this.camera.far = Math.max(1500, result.bounds.getSize(v3()).length() * 4); this.camera.updateProjectionMatrix();
    if (this.hero && !this.running) this._placeFighter(this.hero, result.spawns[0]);
    this._trimMapCache();
    return result;
  }
  _applyMapPresentation() {
    const data = this.currentMap; if (!data) return;
    // Variants inherit the background/fog cue of the scene they retexture unless
    // their preset supplies a presentation of its own (data.background/fog win).
    const baseId = data.entry?.variantOf || data.id;
    this.scene.fog = data.fog || null;
    this.scene.background.setHex(data.background ?? (baseId === 'sn01' ? 0x080c0e : ['sn10', 'sn14'].includes(baseId) ? 0x24120c : 0x263038));
    for (const light of this.baseLights || []) light.visible = !data.enhanced;
    this.renderer.toneMapping = data.enhanced ? this.neutralToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = data.exposure ?? 1;
    this.renderer.shadowMap.enabled = !!data.enhanced && this.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  _disposeMap(data) {
    data.cameraOcclusion?.dispose();
    data.onDispose?.();
    const geometries = new Set(), materials = new Set(), textures = new Set();
    data.model.traverse(object => {
      if (object.isInstancedMesh) object.dispose();
      if (object.geometry) geometries.add(object.geometry);
      for (const material of object.material ? Array.isArray(object.material) ? object.material : [object.material] : []) {
        if (material !== this.collisionMaterial) materials.add(material); for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
    });
    data.model.removeFromParent(); geometries.forEach(g => g.dispose()); textures.forEach(t => t.dispose()); materials.forEach(m => m.dispose());
  }
  _trimMapCache() {
    for (const id of this.mapCache.keys()) {
      if (this.mapCache.size <= (mobileGraphics || desktopLiteGraphics ? 1 : 2)) break;
      if (id === this.currentMap?.id || this.pendingMaps.has(id) || !this.mapData.has(id)) continue;
      this._disposeMap(this.mapData.get(id)); this.mapData.delete(id); this.mapCache.delete(id);
    }
  }
  async _readMap(id) {
    if (id === 'suchou-sn15') return import('./spring-valley.js').then(m => m.loadSpringValley({ collisionMaterial: this.collisionMaterial }));
    if (id === 'yunque') return import('./vermilion-court.js').then(m => m.loadVermilionCourt({ collisionMaterial: this.collisionMaterial }));
    if (id === 'qiyun') return import('./lantern-wharf.js').then(m => m.loadLanternWharf({ collisionMaterial: this.collisionMaterial }));
    if (id === 'zhaoxuan') return import('./tide-temple.js').then(m => m.loadTideTemple({ collisionMaterial: this.collisionMaterial }));
    if (id === 'suchou-sn04') return import('./red-gate.js').then(m => m.loadRedGate({ collisionMaterial: this.collisionMaterial }));
    const entry = this.manifest.maps.find(m => m.id === id); if (!entry || entry.available === false) throw new Error(entry?.unavailableReason || `Original map ${id} absent`);
    const [metadata, desText] = await Promise.all([
      readGameAsset(new URL(entry.metadata, originalRoot)),
      readGameAsset(new URL(entry.description, originalRoot),'text')
    ]);
    const textureMap = {}, textureAlphaMap = {};
    const preset = entry.materialPreset ? MATERIAL_PRESETS[entry.materialPreset] : null;
    if (entry.materialPreset && !preset) throw new Error(`Map ${id} asks for an unknown material preset "${entry.materialPreset}"`);
    // A preset paints the whole arena itself, so the retail diffuse set is not
    // fetched at all (that would download ~1.5 MB only to be replaced).
    if (!preset && !entry.terrainFormat && id !== 'sn14') for (const t of entry.textures) { const url = t.url || t.frames?.[0]?.url; if (url) textureMap[t.reference.toLowerCase()] = new URL(url, originalRoot).href; if (t.alphaMask) textureAlphaMap[t.reference.toLowerCase()] = new URL(t.alphaMask, originalRoot).href; }
    const modelURL = new URL(entry.model, originalRoot);
    const model = entry.terrainFormat === 'contact-v1'
      ? await import('./terrain-data.js').then(m => m.loadTerrainData(modelURL.href, { name: entry.name, source: `local:${entry.id}` }))
      : await loadGmb(modelURL.href, { scale: SCALE, groundZ: 0, texturePath: preset || id === 'sn14' || id === 'sn03' || id === 'sn01' ? '' : new URL('textures/', modelURL).href, textureMap, textureAlphaMap, textureCutouts: entry.textureCutouts, desText, unlit: !preset, anisotropy: entry.textureAnisotropy, name: entry.name || entry.id, source: `local:${entry.id}` });
    const presentation = preset ? await preset(model, { entry }) : null;
    model.updateMatrixWorld(true); model.visible = false;
    const colliders = [], bounds = new THREE.Box3();
    for (const mesh of model.children.filter(m => m.userData.collidable)) {
      const collider = new THREE.Mesh(mesh.geometry, this.collisionMaterial); collider.name = mesh.name; collider.matrixWorld.copy(mesh.matrixWorld); collider.matrixAutoUpdate = false; colliders.push(collider);
      mesh.geometry.computeBoundingBox(); bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    }
    // Map-wide colliders otherwise put every triangle behind every wall probe;
    // see collider-grid.js. Small meshes keep the stock raycast.
    installColliderGrids(colliders);
    const des = metadata.files.find(f => f.parsed?.format === 'DES')?.parsed;
    const environment = createNativeEnvironment(des?.objects || [], model);
    // Feipeng and the Imperial Citadel replace these props and fragments. Other
    // scenes still need their shared textures.
    const props = await loadOriginalSceneModels(des?.objects || [], {
      scale: SCALE, collisionMaterial: this.collisionMaterial,
      manifestURL: entry.sceneModels ? new URL(entry.sceneModels, originalRoot) : undefined,
      contactModels: id === 'sn10' ? new Set(['bbox02','jug01'])
        : id === 'sn15' || id === 'sn05' ? new Set(['bbbox01', 'bbox01', 'bbox02', 'chair02', 'desk02', 'jug01']) : undefined
    });
    model.add(props.group); model.updateMatrixWorld(true);
    // Install the visual layer after collecting collision geometry and script objects.
    const enhancement = id === 'sn01' ? await import('./karst.js').then(m => m.enhanceKarst(model, props))
      : id === 'sn14' ? await import('./sulfur-island.js').then(m => m.applySulfurIsland(model, props))
      : id === 'sn03' ? await import('./gorge.js').then(m => m.enhanceGorge(model, props))
      : id === 'sn05' ? await import('./imperial.js').then(m => m.enhanceImperial(model, props))
      : id === 'sn13' ? await import('./jinhua.js').then(m => m.enhanceJinhua(model, props))
      : id === 'sn10' ? await import('./iron-prison.js').then(m => m.enhanceIronPrison(model, props))
      : id === 'sn09' ? await import('./laststand.js').then(m => m.enhanceLastStand(model, props))
      : id === 'sn15' ? await import('./feipeng.js').then(m => m.enhanceFeipeng(model, props))
      : id === 'sn04' ? await import('./snow-city.js').then(m => m.enhanceSnowCity(model, props)) : null;
    const userSpawns = (des?.objects || []).filter(o => /^D_user\d+$/i.test(o.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(o => ({ name: o.name, position: nativePosition(o.position), rotation: o.quaternion }));
    const points = (metadata.waypoints?.points || []).map(p => ({ ...p, native: p.position, position: nativePosition(p.position) }));
    const spawnIndex = metadata.level?.integers.PlayerSpawn;
    const selectedPoint = points.find(p => p.id === spawnIndex) || points[0];
    const canStand = spawn => {
      this.raycaster.set(spawn.position.clone().add(v3(0, 3, 0)), v3(0, -1, 0));
      return this.raycaster.intersectObjects([...colliders, ...props.getCollidersNear(spawn.position.x, spawn.position.z)], false).some(hit => surfaceY(hit) > .38);
    };
    const spawns = userSpawns.filter(canStand), skippedSpawns = userSpawns.filter(s => !spawns.includes(s)).map(s => s.name);
    // Mod campaigns can teleport away from their generic D_user marker. An
    // imported arena may choose an authored WP in the actual training area.
    const arenaPoint = points.find(point => point.id === entry.trainingSpawnWaypoint);
    if (arenaPoint && canStand(arenaPoint)) spawns.unshift({ name: `WP${arenaPoint.id}`, position: arenaPoint.position.clone() });
    if (entry.trainingSpawnWaypoints?.length) {
      const authored = entry.trainingSpawnWaypoints.map(id => points.find(point => point.id === id)).filter(point => point && canStand(point));
      if (authored.length) spawns.splice(0, spawns.length, ...authored.map(point => ({ name: `WP${point.id}`, position: point.position.clone() })));
    }
    if (spawns.length < 4) for (const point of [selectedPoint, ...points.filter(p => p !== selectedPoint)].filter(Boolean)) {
      const candidate = { name: `WP${point.id}`, position: point.position.clone() };
      if (canStand(candidate) && spawns.every(s => flatDistance(s.position, candidate.position) > 2)) spawns.push(candidate);
      if (spawns.length >= 8) break;
    }
    if (!spawns.length || bounds.isEmpty()) throw new Error(`Map ${id} has no usable original spawn/collision data`);
    // Contact-only walkways participate in the terrain index, without
    // turning suspended scenery into additional spawn points.
    if (enhancement?.walkSurfaces) colliders.push(...enhancement.walkSurfaces);
    return { id, entry, metadata, model, colliders, props, environment, sceneObjects: props.instances, bounds, points, spawns, skippedSpawns, ...(entry.menuCamera ? { menuCamera: entry.menuCamera } : {}), ...(entry.background !== undefined ? { background: entry.background } : {}), ...(presentation || enhancement || {}) };
  }
  async _createFighter(characterId, name, hero = false, team = null, appearance = hero ? this.characterAppearance ?? 'original' : 'original') {
    // Story actors retain the model number used by the PST, even when their
    // displayed mesh uses another character's animation rig.
    const model = resolveCharacterModel(characterId, appearance);
    const character = await loadNativeCharacter(characterId, { scale: SCALE, inPlace: true, appearance });
    if (character.appearance !== model.characterAppearance) {
      const reason = character.appearanceStatus.reason;
      character.dispose();
      throw new Error(reason || '人物外观未能载入');
    }
    const f = { character, root: character.group, id: ++this.actorSerial, modelId: characterId, name: name || appearanceCharacterName(characterId, appearance), hero, team, teamMask: team, hp: 1000, maxHp: 1000, rage: 0, weapon: nativeWeaponFamily(this.weapon), velocity: v3(), vy: 0, grounded: true, guard: false, dead: false, respawn: 0, attackHits: new Set(), lastSerial: 0, contacts: 0, heldPose: null };
    const combatData = snowSwordCombat(character.combatPoses ? { ...this.combatData, poses: character.combatPoses } : this.combatData, character);
    // The physics track is d_base, not the pelvis' local sway. 004ce850
    // consumes that scene-motion delta independently of skin deformation.
    f.nativeCombatData = combatData;
    f.combat = new NativeCombatController(combatData, { weapon: nativeWeaponFamily(this.weapon), sampleRoot: character.sampleSceneMotion, scale: SCALE });
    f.combat.play(NATIVE_WEAPONS[nativeWeaponFamily(this.weapon)].stance, { loop: true, force: true });
    this.wheels?.noteActorContact?.(f);
    if (!hero) { if (this.combatData.npcAi) f.npcCombat = new NativeNpcCombat(this.combatData.npcAi,{random:this.combatRandom||Math.random}); this._nameplate(f); } return f;
  }
  _placeFighter(f, spawn, { reviving = false } = {}) {
    this._stopSounds(f);
    this.actorRenderMotion?.forget(f);
    this.swordGuards?.forget(f);
    this.swordImpacts?.forget(f);
    this.runMotion?.forget(f);
    this.jumpMotion?.forget(f);
    f.weapon2Id=f.scriptConfig?Number(f.scriptConfig.weapon2Id??f.weapon2Id)||0:0;
    this.rageVfx?.clearActor(f, { keepReborn: reviving });
    this.effectContacts?.clearActor(f);
    clearNativeScriptItems(f);
    f.musketAim=false; f.nativeJump = null; f.jumpSequence = null; f.wallRun = null; f.wallKick = null; f.wallEntries = 0;
    f.actionMomentum=null;f.motionVelocity?.set(0,0,0);
    f.rageBurstUntil = 0;
    f.rageBurstContacts = null;
    f.wallJumpReady=false;f.wallJumpAge=0;
    f.standingTurn=null;f.nativeAirGroundContact=false;
    if (this.mode === 'training' && this.currentMap.practiceReturn && !this.networkCombat) {
      spawn = this.currentMap.practiceReturn(this, f, f.hero ? this._trainingStart() : spawn);
    }
    const p = spawn?.position || this.currentMap.spawns[0].position; f.root.position.copy(p);
    // D_user DES quaternions use wxyz in the native Z-up coordinates.
    // Project their facing onto the walking plane instead of facing the player.
    const rotation = spawn?.rotation;
    if (rotation?.length === 4) {
      const forward = v3(0, -1, 0).applyQuaternion(new THREE.Quaternion(rotation[1], rotation[2], rotation[3], rotation[0]).normalize());
      f.root.rotation.set(0, Math.atan2(forward.x, -forward.y), 0);
    } else if (Number.isFinite(spawn?.yaw)) {
      f.root.rotation.set(0, spawn.yaw, 0);
    }
    const ground = this._ground(p.x, p.z, p.y + 3);
    if (ground) f.root.position.y = ground.point.y + .015;
    // 演武用固定血量，剧情/联机保持原版来源，互不影响。
    const fallbackHp = this.mode === 'story'
      ? (this.currentMap.metadata.level?.integers.PlayerHP ?? 1000)
      : (this.networkCombat ? 1000 : TRAINING_MAX_HP);
    f.maxHp = f.scriptConfig?.HP ?? f.scriptConfig?.PlayerHP ?? fallbackHp; f.hpSourceVerified = true;
    f.defeatedBy = null;
    this.stealthFeedback?.clearActor(f);
    f.velocity.set(0, 0, 0); f.vy = 0; f.grounded = true; f.guard = false; f.dead = false; f.environmentDeath = null; f.hitstop = 0; f.scriptCrouched = false; f.scriptItems = []; f.root.visible = true; f.hp = f.maxHp; f.rage = f.hero && this.infiniteRage ? 100 : 0; f.contacts = 0; f.previousPosition?.copy(f.root.position);
    clearPlayerCommands(this._controlFor(f));
    f.awarenessTarget = null; f.npcCombat?.reset();
    if (f.hero) this.trainingTactics = null;
    else this.trainingTactics?.members.delete(f);
    if (this.mode === 'training' && !this.networkCombat) {
      if (f.hero) forgetTrainingHero(this.enemies, this.matchElapsed);
      else if (!f.playerControl && !f.scriptControlled) resetTrainingAwareness(f, this.matchElapsed);
    }
    f.heldPose = null; f.attackHits.clear(); f.combat.play(f.combat.stance ?? NATIVE_WEAPONS[f.weapon].stance, { loop: true, force: true });
  }
  // 自研招式「立棍劈棍」的动作包：全站共享一份，读取失败时长枪只剩原版招式（指令不生效，不出替代招式）。
  async _loadSpearPillarPack() {
    if (this.spearPillarPack !== undefined) return this.spearPillarPack;
    return this.spearPillarPack = await loadSpearPillar().catch(error => {
      this.spearPillarPack = null; console.warn('立棍劈棍动作包未能载入：', error); return null;
    });
  }
  // 给持枪角色装上动作包：换一份带该姿态与指令的战斗数据，并把动作帧接在该人物自己的 personal 动画后面。
  _armSpearPillar(f, name) {
    const pack = this.spearPillarPack, base = f.nativeCombatData || f.combat.data;
    // 调用时 f.weapon 还是上一把兵器，所以按目标兵器名判断。
    if (!pack || f.disposed || name !== 'spear' || base.spearPillar || f.character?.setCombatAnimations == null) return false;
    const personal = f.character.animations[1];
    applySpearPillar(f.character, pack);
    f.combat = new NativeCombatController(spearPillarCombat(base, pack, personal.frameCount), { weapon: 'spear', sampleRoot: f.character.sampleSceneMotion, scale: SCALE });
    return true;
  }
  async _loadDualSwordResources() { return this._loadSuchouStyleResources(DUAL_SWORD_SELECTION); }
  async _loadSuchouStyleResources(id) {
    this.suchouStylesReady ||= new Map();
    if(!this.suchouStylesReady.has(id))this.suchouStylesReady.set(id,(async()=>{
      const profile=await loadSuchouStyle(id),prefix=profile.prefix||'suchou-';
      const models=await Promise.all(Object.keys(profile.manifest.models).map(async name=>{
        const key=prefix+name;
        if(!this.weaponCache.has(key))this.weaponCache.set(key,loadSuchouModel(key,profile).catch(error=>{this.weaponCache.delete(key);throw error;}));
        return [key,await this.weaponCache.get(key)];
      }));
      if(this.disposed)return profile;
      await this.rageVfx?.addResourcePack(profile.manifest,new Map(models));
      registerSuchouEffects(this.effectContacts?.manifest,profile);
      return profile;
    })().catch(error=>{this.suchouStylesReady.delete(id);throw error;}));
    return this.suchouStylesReady.get(id);
  }
  async _readWeapon(modelId) {
    if(modelId.startsWith('suchou-'))return loadSuchouModel(modelId,await loadSuchouStyle(styleModelSelection(modelId)||DUAL_SWORD_SELECTION));
    if (modelId.startsWith(COLLECTION_MODEL_PREFIX)) {
      if (modelId.startsWith('collection-butterfly-')) this.butterflyEnvironment ||= createSwordEnvironment(this.renderer);
      return (this.collectionWeapons ||= new WeaponCollectionAssets()).load(modelId, { environment: this.butterflyEnvironment });
    }
    const entry = this.weaponModels.get(modelId.toLowerCase()); if (!entry) throw new Error(`Original weapon ${modelId} not extracted`);
    const base = new URL('weapon-models/', originalRoot), textureMap = {}, textureAlphaMap = {};
    for (const t of entry.textures) { const url = t.url || t.frames?.[0]?.url; if (url) textureMap[t.reference.toLowerCase()] = new URL(url, base).href; if (t.alphaMask) textureAlphaMap[t.reference.toLowerCase()] = new URL(t.alphaMask, base).href; }
    const modelURL = new URL(entry.modelUrl, base), loader = entry.format === 'GMB' ? loadGmb : loadGmc;
    // Only the 12 base sets. Refined items, holiday skins and mod packs keep their own materials.
    const frozen = /^w(?:[0-9]|10|11)_0[rl]?$/i.test(modelId);
    const model = await loader(modelURL.href, { scale: 1, groundZ: 0, textureAlphaMap,
      textureMap: frozen ? {} : textureMap, texturePath: frozen ? '' : new URL('textures/', modelURL).href,
      unlit: true, name: modelId, source: `local:cmodel/${modelId}` });
    if (frozen) applyFrost(model, this.frostMaterials ||= new Map());
    return model;
  }
  async _equip(f, selection, { preserveCombat = false, refinement = false } = {}) {
    // NetworkGame equips both sides before enabling combat. Respawns retain that loadout.
    if (this.networkCombat) return false;
    if (!preserveCombat) this._stopSounds(f);
    this.rageVfx?.clearActor(f);
    this.effectContacts?.clearActor(f);
    const request = f.equipRequest = (f.equipRequest || 0) + 1;
    const item = this.weaponItems.get(typeof selection === 'number' ? selection : (styleItemId(selection) ?? NATIVE_WEAPONS[selection]?.weaponId));
    if (!item || !item.available) throw new Error(`Original weapon item ${selection} unavailable`);
    const prefix = item.modelId.toLowerCase().split('_')[0], name = Object.keys(NATIVE_WEAPONS).find(key => NATIVE_WEAPONS[key].model.split('_')[0] === prefix);
    if (!name) throw new Error(`Original weapon action family ${item.modelId} has not been ported`);
    const profile=isSuchouStyle(item.combatProfile)?await this._loadSuchouStyleResources(item.combatProfile):null;
    if(name==='spear')await this._loadSpearPillarPack();
    if(this.disposed||f.disposed||request!==f.equipRequest)return false;
    const appearanceSet = f.hero ? this.weaponAppearances : (f.weaponAppearances || f.networkWeaponAppearances);
    // 宿仇流派自带模型，但外观表同样按流派 id 存（dual-sword）：只换网格、
    // 动作与连段仍走 profile；没配 modelIds 的 'original' 条目保持流派原模型。
    const appearanceKey = profile ? item.combatProfile : name;
    // 剧情任务的出战皮肤由任务页自选；强化/精炼得到的兵器仍保持各阶段原模型。
    const appearance = !refinement && (this.mode !== 'story' || f.hero) && appearanceSet ? nativeWeaponAppearance(appearanceKey, appearanceSet[appearanceKey] || 'original') : null;
    const visualModelIds = appearance?.modelIds?.length ? appearance.modelIds : item.modelIds;
    const retained=preserveCombat?{weapon:f.weapon,weaponId:f.weaponId,weaponName:f.weaponName,weaponRecord:f.weaponRecord,weaponReach:f.weaponReach,
      mode:f.combat.weaponMode,refinement:f.weaponRefined,selection:f.weaponSelection,profile:f.weaponProfile,combat:f.combat,models:(f.weaponModels||[]).map(model=>({model,parent:model.parent}))}:null;
    if(profile||isSuchouStyle(f.weaponSelection)){
      const base=f.nativeCombatData || f.combat.data;
      applySuchouAnimations(f.character,profile);
      f.combat=new NativeCombatController(profile?suchouCombat(base,profile,f.character.animations[1].frameCount):base,{weapon:name,sampleRoot:f.character.sampleSceneMotion,scale:SCALE});
    }
    // 宿仇流派切回长枪时上面的分支会重建控制器，所以自研招式在它之后装。
    if (name === 'spear') this._armSpearPillar(f, name);
    this.swordGuards?.forget(f);
    this.swordImpacts?.forget(f);
    f.weaponSelection=profile?profile.combat.id:name;f.weaponProfile=profile;
    f.weaponRefined = refinement;
    this.stealthFeedback?.clearActor(f);
    f.weaponPoseUnsubscribe?.(); f.weaponPoseUnsubscribe = null;
    f.weapon = name; f.weaponId = Number(item.itemId); f.weaponName = item.name; f.weaponRecord = profile?.combat.weaponRecord || this.combatData.weaponRecords.get(item.modelId.toLowerCase()); f.weaponAppearance = appearance?.id || 'original';
    if(name==='knuckle'&&this.weaponItems.get(f.weapon2Id)?.available)this._prepareWeapon(f.weapon2Id).catch(()=>{});
    f.musketAim=false;
    if(preserveCombat){f.combat.weapon=name;f.combat.weaponMode='blade';}
    else{f.combat.setWeapon(name);f.combat.play(NATIVE_WEAPONS[name].stance,{loop:true,force:true});f.heldPose=NATIVE_WEAPONS[name].stance;}
    if (f.hero) { this.directionBuffer = []; this.recoveryAttack = null; }
    const previousButterfly = this._butterflyVfxFor(f);
    if (previousButterfly) {
      previousButterfly.setVisible(false);
      previousButterfly.bind(null);
    }
    this.meteorSwordVfx?.clearActor(f);
    disposePhoenixSpear(f.phoenixSpear); f.phoenixSpear = null;
    for (const model of f.weaponModels || (f.weaponModel ? [f.weaponModel] : [])) model.removeFromParent(); f.weaponModels = []; f.weaponModel = null;
    let ids = visualModelIds.map(id => id.toLowerCase()); const reachModelId = profile ? (item.modelIds?.[0] || ids[0]).toLowerCase() : NATIVE_WEAPONS[name].model.toLowerCase();
    // Non-native skins still borrow the original weapon's effect/trail sockets.
    f.nativeWeaponModel = reachModelId;
    for (const id of new Set([...ids, reachModelId])) if (!this.weaponCache.has(id)) this.weaponCache.set(id, this._readWeapon(id).catch(error => { this.weaponCache.delete(id); throw error; }));
    try {
      let templates,gripManifest;
      try{[templates,gripManifest]=await Promise.all([Promise.all(ids.map(id => this.weaponCache.get(id))),name==='qiankun'?loadNativeEffectManifest():null]);}
      catch(error){
        if(!appearance?.modelIds?.length)throw error;
        ids=item.modelIds.map(id=>id.toLowerCase());
        for(const id of ids)if(!this.weaponCache.has(id))this.weaponCache.set(id,this._readWeapon(id).catch(failure=>{this.weaponCache.delete(id);throw failure;}));
        [templates,gripManifest]=await Promise.all([Promise.all(ids.map(id=>this.weaponCache.get(id))),name==='qiankun'?loadNativeEffectManifest():null]);
        f.weaponAppearance='original';this._emit(`${appearance.name}载入失败，已恢复原版外观`,'info');
      }
      const models = templates.map(model => model.clone(true));
      if (this.disposed || f.disposed || request !== f.equipRequest) return;
      // GMC is converted Z-up→Y-up by the loader; attachments still use native
      // coordinates inside the character's scaled Z-up skeleton, so undo that.
      for (let i = 0; i < models.length; i++) {
        const model = models[i], hand = /l$/i.test(ids[i]) ? 'L' : 'R';
        model.rotation.x = Math.PI / 2;
        seatFeixiGrip(model);
        // Qiankun starts at the palm grips; its pose binding then seats the
        // blade in the sheath for closed/return phases.
        f.character.getAttachment(`d_wpn${hand}${name === 'qiankun' ? 'P' : ''}`).add(model);
        f.character.registerVisualAttachment?.(model,`d_wpn${hand}${name === 'qiankun' ? 'P' : ''}`,name,ids[i]);
      }
      f.weaponModels = models; f.weaponModel = models[0];
      if (name === 'qiankun') f.weaponPoseUnsubscribe = bindQiankunGrip(f, f.combat.data||this.combatData, profile?.manifest||gripManifest);
      const reachTemplate = await this.weaponCache.get(reachModelId);
      if (this.disposed || f.disposed || request !== f.equipRequest) return;
      f.weaponReach = clamp(new THREE.Box3().setFromObject(reachTemplate).getSize(v3()).length() * .65, 1.8, 4.8);
      if (name === 'wheel') f.weaponReach = 14;
      if (name === 'musket') f.weaponReach = 18; // Web NPC firing distance, not a recovered EXE constant.
      if (name === 'sword') this._syncSwordStyle(f);
      if (name === 'spear') {
        // 凤鸣枪本体只在英雄或对手确实选了「霜翎凤鸣枪」时创建，避免给每个长枪角色都造一份重模型。
        if (f.hero || f.weaponAppearance === 'phoenix') {
          if (!this.butterflyEnvironment) { try { this.butterflyEnvironment = createSwordEnvironment(this.renderer); } catch (error) { console.warn('兵器环境贴图不可用：', error); } }
          const variant = createPhoenixSpear({ environment: this.butterflyEnvironment });
          variant.rotation.x = Math.PI / 2;
          f.character.getAttachment('d_wpnR').add(variant); f.character.registerVisualAttachment?.(variant,'d_wpnR','spear'); f.phoenixSpear = variant;
        }
        this._syncSpearStyle(f);
      }
      if (name !== 'sword' && name !== 'spear') this._syncMountStyle(f);
    } catch (error) {
      if(retained&&!this.disposed&&!f.disposed&&request===f.equipRequest){
        Object.assign(f,{weapon:retained.weapon,weaponId:retained.weaponId,weaponName:retained.weaponName,weaponRecord:retained.weaponRecord,weaponReach:retained.weaponReach,weaponRefined:retained.refinement,weaponSelection:retained.selection,weaponProfile:retained.profile});
        if(f.combat!==retained.combat){f.combat=retained.combat;applySuchouAnimations(f.character,retained.profile);}
        // 上面把动作还原成了人物默认动画；恢复的是带自研招式的控制器时，要把动作帧接回去。
        if(f.combat.data.spearPillar)applySpearPillar(f.character,f.combat.data.spearPillar);
        f.weaponModels=retained.models.map(entry=>entry.model);f.weaponModel=f.weaponModels[0];
        for(const {model,parent} of retained.models)parent?.add(model);
        if(f.combat.currentMove?.weapon!==retained.weapon&&!f.combat.currentMove?.switchesWeapon){f.combat.setWeapon(retained.weapon);f.combat.play(f.combat.stance,{force:true,loop:true});}
        else{f.combat.weapon=retained.weapon;f.combat.weaponMode=retained.mode;}
      }
      this._emit(`原版兵器读取失败：${name}`, 'info'); console.error(error);return false;
    }
    return true;
  }
  _ground(x, z, ceiling) {
    if (!this.currentMap) return null;
    this.raycaster.set(v3(x, ceiling, z), v3(0, -1, 0));
    return this.raycaster.intersectObjects(this._collisionCandidates(x, z, 1, true), false).find(hit => surfaceY(hit) > .38) || null;
  }
  // Feet may land on different treads. Keep their visual support independent
  // of _footSupport, which deliberately bridges seams for the whole capsule.
  _shoeGround(actor) {
    if (!this.running || !actor.character.terrainFooting || !actor.grounded || actor.dead ||
        actor.wallRun || actor.wallKick || !this.currentMap?.colliders || !this.raycaster) return;
    // Only the visual shoe correction is expendable. Capsule support below
    // and all attack sampling run for every actor at the same fixed step.
    if (this.pictureQuality === 'ultra-low' && actor !== this.hero &&
        actor.root.position.distanceToSquared(this.camera.position) > 12 * 12) return;
    const p = actor.root.position, step = this._stepHeight(p);
    const center = this._ground(p.x, p.z, p.y + step);
    if (!center) return;
    const y = center.point.y;
    // Ignore an unrelated floor below an unsupported ledge.
    if (Math.abs(p.y - y - FLOOR_CLEARANCE) > step + .02) return;
    const slope = wallSurfaceNormal(center);
    return (x, z, normal) => {
      // A wide lunge can span more than one step along a continuous ramp.
      const rise = -((x-p.x)*slope.x + (z-p.z)*slope.z) / slope.y;
      const hit = this._ground(x, z, y + Math.max(step, rise + .16) + .015);
      if (!hit) return;
      const dy = hit.point.y - y;
      if ((dy > step + .016 || dy < -.8) && Math.abs(dy-rise) > .16) return;
      const tread = visibleTread(this.currentMap, hit, x, z);
      if (tread != null) {
        normal.set(0,1,0);
        return tread + FLOOR_CLEARANCE;
      }
      normal.copy(wallSurfaceNormal(hit));
      return hit.point.y + FLOOR_CLEARANCE;
    };
  }
  _footSupport(position, rise, drop, descendingActor) {
    const center = this._ground(position.x, position.z, position.y + rise);
    // Reuse this ray for landing anticipation even when support is still
    // outside the collision tolerance. A miss means open space below.
    if (descendingActor) this.jumpMotion?.observe(descendingActor, this.elapsed, descendingActor.vy,
      center ? Math.max(0,position.y-center.point.y-FLOOR_CLEARANCE) : Infinity);
    if (center && center.point.y >= position.y - drop) return center;
    // A small footprint bridges triangle seams without filling holes or
    // inventing a flat floor over a lower level.
    const radius = this.hostPhysics.radius * .5;
    let support = null;
    for (const [x, z] of footProbeOffsets) {
      const hit = this._ground(position.x + x * radius, position.z + z * radius, position.y + rise);
      if (hit && hit.point.y >= position.y - drop && (!support || hit.point.y > support.point.y)) support = hit;
    }
    return support;
  }
  _sweepLanding(from, to, terrain = false) {
    if ((!terrain && to.y >= from.y) || !this.raycaster || !this.currentMap?.colliders) return null;
    const origin = from.clone().add(v3(0, .035, 0));
    const direction = to.clone().sub(origin);
    const length = direction.length();
    if (!length) return null;
    this.raycaster.set(origin, direction.divideScalar(length));
    const radius = Math.hypot(to.x - from.x, to.z - from.z) + 1;
    this.raycaster.far = length + .035;
    try {
      return this.raycaster.intersectObjects(this._collisionCandidates(from.x, from.z, radius, true), false)
        .find(hit => {
          if (!terrain) return hit.point.y <= from.y + .04 && hit.point.y >= to.y - .04 && surfaceY(hit) > .38;
          // An uphill jump can cross the ground from above while still rising.
          // Compare actual motion to the slope, excluding the probe clearance.
          const normal = wallSurfaceNormal(hit);
          return normal.y > .38 && normal.dot(to.clone().sub(from)) < 0;
        }) || null;
    } finally {
      this.raycaster.far = Infinity;
    }
  }
  _collisionCandidates(x, z, radius = 1, feet = false) {
    const map = this.currentMap;
    if (!map.collisionIndex || map.collisionIndex.objects !== map.colliders || map.collisionIndex.length !== map.colliders.length) map.collisionIndex = new ColliderCoverageIndex(map.colliders);
    const nearby = [...map.collisionIndex.near(x, z, radius), ...(map.props?.getCollidersNear(x, z, radius) || [])];
    map.streetSolids?.addNearby(nearby,x,z,radius);
    // A narrow chain supports feet, but shouldn't pull the camera inward
    // or act like a wall when a character or projectile passes underneath.
    return !feet && map.walkSurfaces ? nearby.filter(o => !map.walkSurfaces.includes(o)) : nearby;
  }
  get sceneHost() { return this.missionHost ?? this.trainingBreakables?.sceneHost; }
  get sceneObjects() { return this.currentMap?.sceneObjects || new Map(); }
  getSceneObject(name) { return typeof name === 'number' ? [...this.sceneObjects.values()].find(o => o.id === name || o.runtimeId === name) : this.sceneObjects.get(String(name).toLowerCase()); }
  playScenePose(name, pose, loop = false) { return this.getSceneObject(name)?.playPose(pose, { loop: !!loop }) || false; }
  setSceneActive(name, active) { const object = this.getSceneObject(name); if (object) object.setActive(!!active); return !!object; }
  setSceneCollision(name, active) { const object = this.getSceneObject(name); if (object) object.setCollision(!!active); return !!object; }
  _stepHeight(position) {
    // The south edge of the raised dial is 0.612 m above the upper deck.
    // Limit the extra clearance to the ring itself, never the cave ledges.
    const step=this.hostPhysics.step ?? .6;
    if(this.currentMap?.id!=='sn01' || Math.abs(position.y-11.8)>.17)return step;
    const r=Math.max(Math.abs(position.x+.89),Math.abs(position.z+1.27));
    return r>4.1 && r<5.6 ? Math.max(step,.62) : step;
  }
  _horizontalBlocked(position, dx, dz) {
    if (this.currentMap?.streetSolids?.blocks(position,dx,dz,this.hostPhysics.radius)) return true;
    const distance = Math.hypot(dx, dz); if (!distance) return false;
    const direction = v3(dx / distance, 0, dz / distance);
    const step = this._stepHeight(position);
    for (const height of [terrainWalls(this.currentMap) ? step : step + .02, 1.4, 2.2]) {
      this.raycaster.set(position.clone().add(v3(0, height, 0)), direction);
      this.raycaster.far = distance + this.hostPhysics.radius;
      const hit = this.raycaster.intersectObjects(this._collisionCandidates(position.x, position.z, distance + 1), false).find(h => Math.abs(surfaceY(h)) < .65);
      this.raycaster.far = Infinity; if (hit) return true;
    }
    return false;
  }
  _wallContact(actor,side,facing=actor.root.rotation.y,probe=null) {
    const forward=v3(Math.sin(facing),0,Math.cos(facing)),right=v3(-Math.cos(facing),0,Math.sin(facing));
    const toward=probe?.direction??(side==='front'?forward:side==='right'?right:right.negate());
    const reach=probe?.reach??this.hostPhysics.radius+WALL.reach,hits=[];
    for(const height of WALL.heights){
      this.raycaster.set(actor.root.position.clone().add(v3(0,height,0)),toward);this.raycaster.far=reach;
      const hit=this.raycaster.intersectObjects(this._collisionCandidates(actor.root.position.x,actor.root.position.z,reach+1),false).find(hit=>hit.face&&hit.distance>=.001);
      this.raycaster.far=Infinity;if(!hit)return null;
      const normal=wallSurfaceNormal(hit);if(Math.abs(normal.y)>WALL.maxNormalY)return null;
      if(normal.dot(toward)>0)normal.negate();const planeNormal=normal.clone();normal.y=0;normal.normalize();
      hits.push({normal,planeNormal,point:hit.point.clone()});
    }
    if(hits[0].planeNormal.dot(hits[1].planeNormal)<.95||Math.abs(hits[0].planeNormal.dot(hits[1].point.clone().sub(hits[0].point)))>.1)return null;
    return {...hits[0],side,forward};
  }
  _endWallTraversal(actor) {
    const wall=actor.wallRun,air=NATIVE_JUMP_POSES.forward.air;
    actor.wallRun=null;actor.nativeJump=null;
    // 004cc120 state2→0 keeps velocity;004cf7c0 maps a wall pose to152
    // once ordinary descent reaches the native<-40 speed threshold.
    // Reactions retain their own pose and must not be overwritten here.
    actor.jumpSequence=wall&&!actor.dead&&!actor.combat.busy?{start:air,air,direction:'forward',facing:wall.facing,ballistic:true}:null;
  }
  _updateWallTraversal(actor,direction,dt) {
    if(this.paused)return;
    if(actor.wallJumpReady&&!actor.grounded)actor.wallJumpAge=(actor.wallJumpAge||0)+dt;
    const control=this._controlFor(actor),forwardHeld=control?.keys.has('forward')&&!control.keys.has('back');
    const allowed=this.running&&forwardHeld&&!actor.grounded&&!actor.dead&&!actor.scriptInputBlocked&&!actor.guard&&!actor.combat.busy;
    if(actor.wallRun){
      const wall=actor.wallRun,hit=allowed&&direction.lengthSq()>0?this._wallContact(actor,wall.side,wall.facing):null;
      if(!hit||wall.elapsed+dt>NATIVE_WALL_PHYSICS.duration||hit.planeNormal.dot(wall.planeNormal)<.95||Math.abs(wall.planeNormal.dot(hit.point.clone().sub(wall.point)))>.15||direction.dot(wall.forward)<.25){this._endWallTraversal(actor);return;}
      wall.elapsed+=dt;return;
    }
    // 004ccca0: forward>0, jump permission+e4=1, vy>=0, jump age>=.1.
    if(!allowed||!actor.wallJumpReady||actor.vy<0||(actor.wallJumpAge||0)+1e-9<NATIVE_WALL_PHYSICS.entryDelay||direction.lengthSq()===0)return;
    for(const side of ['front','right','left']){
      const hit=this._wallContact(actor,side);if(!hit||direction.dot(hit.forward)<.25)continue;
      if(side==='front'?direction.dot(hit.normal)>-.25:Math.abs(direction.dot(hit.normal))>.75)continue;
      const pose=NATIVE_WALL_POSES[side].pose;if(!actor.combat.data.poses.get(pose)?.valid)continue;
      const tangent=hit.forward.clone().addScaledVector(hit.normal,-hit.forward.dot(hit.normal)).normalize();
      actor.wallRun={...hit,pose,facing:actor.root.rotation.y,elapsed:dt,velocity:side==='front'?v3():tangent.multiplyScalar(WALL.sideSpeed)};
      actor.wallEntries=(actor.wallEntries||0)+1;actor.nativeJump=null;actor.jumpSequence=null;actor.wallKick=null;actor.velocity.set(0,0,0);
      actor.wallJumpReady=false;
      return;
    }
  }
  _beginWallJump(actor,{large=false}={}) {
    const wall=actor.wallRun;if(!wall||!this.running||this.paused||actor.dead||actor.scriptInputBlocked||actor.guard||actor.combat.busy)return false;
    const hit=this._wallContact(actor,wall.side,wall.facing);
    if(!hit||hit.planeNormal.dot(wall.planeNormal)<.95||Math.abs(wall.planeNormal.dot(hit.point.clone().sub(wall.point)))>.15){this._endWallTraversal(actor);return false;}
    return this._startWallKick(actor,wall,{large});
  }
  _beginAirWallJump(actor,{large=false}={}){
    if(!this.running||this.paused||!this.currentMap||!this.raycaster||actor.grounded||actor.wallRun||actor.dead||actor.scriptInputBlocked||actor.guard||actor.combat.busy)return false;
    const facing=actor.root.rotation.y,forward=v3(Math.sin(facing),0,Math.cos(facing)),right=v3(-Math.cos(facing),0,Math.sin(facing));
    // Body-height coverage and facing-based probe basis remain Web geometry
    // adapters; the native contact range, result poses and impulse are kept.
    for(const [side,direction] of [['front',forward],['right',forward.clone().add(right).normalize()],['left',forward.clone().sub(right).normalize()]]){
      const hit=this._wallContact(actor,side,facing,{direction,reach:NATIVE_AIR_WALL_PHYSICS.reach});
      if(hit&&this._startWallKick(actor,{...hit,facing},{large,air:true}))return true;
    }
    return false;
  }
  _startWallKick(actor,wall,{large=false,air=false}={}){
    const id=NATIVE_WALL_POSES[wall.side].exit,pose=actor.combat.data.poses.get(id);
    if(!pose?.valid||!Number.isFinite(pose.link))return false;
    const incoming=actor.motionVelocity||actor.velocity;
    const velocity=air?nativeAirWallJumpVelocity({x:incoming.x,y:actor.vy,z:incoming.z},wall.planeNormal,{large}):nativeWallJumpVelocity(wall.planeNormal,{large});if(!velocity)return false;
    actor.wallRun=null;actor.grounded=false;actor.vy=velocity.y;
    actor.jumpSequence={start:id,air:pose.link,direction:wall.side,facing:wall.facing,ballistic:true};
    actor.nativeJump=null;
    // The native impulse enters ordinary state0 physics immediately; no
    // Web timer freezes horizontal input after kicking away from a wall.
    actor.wallKick=null;actor.nativeAirGroundContact=false;actor.velocity.set(velocity.x,0,velocity.z);
    actor.motionVelocity??=v3();actor.motionVelocity.copy(actor.velocity);
    actor.wallJumpReady=true;actor.wallJumpAge=0;
    actor.combat.play(id,{force:true});actor.heldPose='jump';return true;
  }
  _ceilingBlocked(position,rise) {
    if(!(rise>0)||!this.raycaster||!this.currentMap)return false;
    // Sample the collision body's perimeter too: a central ray misses eaves
    // over a shoulder. Distance zero is a valid flush ceiling contact.
    const radius=this.hostPhysics.radius,candidates=this._collisionCandidates(position.x,position.z,radius+1);
    for(const [x,z] of ceilingProbeOffsets){
      this.raycaster.set(v3(position.x+x*radius,position.y+WALL.bodyHeight,position.z+z*radius),v3(0,1,0));this.raycaster.far=rise+.05;
      const blocked=this.raycaster.intersectObjects(candidates,false).some(hit=>hit.face&&Math.abs(wallSurfaceNormal(hit).y)>.4);
      if(blocked){this.raycaster.far=Infinity;return true;}
    }
    this.raycaster.far=Infinity;return false;
  }
  _slideAgainstWorld(position,dx,dz,walk=true){
    const {radius}=this.hostPhysics, walls=terrainWalls(this.currentMap);
    this.currentMap?.streetSolids?.release(position,radius);
    // Bound the climb per sample even at the steepest accepted floor normal.
    // A dash must follow the slope, without increasing the allowed step height.
    const followSlope=walls || (walk && this.currentMap?.walkSurfaces);
    const steps=followSlope ? Math.max(1,Math.ceil(Math.hypot(dx,dz)/(radius*.5))) : 1;
    const start=walls && position.clone();
    let blockedX=false,blockedZ=false;
    dx/=steps; dz/=steps;
    for(let i=0;i<steps;i++){
      if(walls)start.copy(position);
      if(this._horizontalBlocked(position,dx,0))blockedX=true;
      else position.x+=dx;
      if(this._horizontalBlocked(position,0,dz))blockedZ=true;
      else position.z+=dz;
      if(!followSlope)break;
      // Airborne feet cannot step up a ledge. Keep the ankle in the test
      // until the body's footprint has cleared the lip of a platform.
      const step=this._stepHeight(position);
      if(walls)clearCliffs(walls,start,position,radius,walk ? step : 0,WALL.bodyHeight);
      if(walk && i+1<steps){
        const floor=this._footSupport(position,step,.8);
        if(floor)position.y=floor.point.y+FLOOR_CLEARANCE;
        else walk=false;
      }
    }
    return {blockedX,blockedZ};
  }
  _predictGroundMovement(position,control,pose,scale,dt){
    const direction=this._moveDirection(control);
    if(!direction.lengthSq())return;
    const speed=(nativeStrideSpeed(0,pose)||this.hostPhysics.speed)*scale;
    const next=position.clone();
    this._slideAgainstWorld(next,direction.x*speed*dt,direction.z*speed*dt,true);
    const support=this._footSupport(next,this._stepHeight(next),.8);
    if(support){next.y=support.point.y+FLOOR_CLEARANCE;position.copy(next);}
  }
  _stepAirControl(velocity,vertical,control,angle,dt,scale,groundContact,blocked=false){
    const forward=blocked?0:Number(control.keys.has('forward'))-Number(control.keys.has('back'));
    const right=blocked?0:Number(control.keys.has('right'))-Number(control.keys.has('left'));
    const forwardRunning=forward>0&&!control.keys.has('crouch');
    const side=forwardRunning?Math.fround(.2):1;
    const x=Math.sin(angle)*forward-Math.cos(angle)*right*side;
    const z=Math.cos(angle)*forward+Math.sin(angle)*right*side;
    return stepNativeAirMotion(velocity,vertical,x,z,forwardRunning,dt,scale,this.hostPhysics.gravity,groundContact);
  }
  _predictAirMovement(position,velocity,control,scale,dt){
    velocity.y=this._stepAirControl(velocity,velocity.y,control,control.facing??control.cameraAngle+Math.PI,dt,scale,false);
    const {blockedX,blockedZ}=this._slideAgainstWorld(position,velocity.x*dt,velocity.z*dt,false);
    if(blockedX)velocity.x=0;
    if(blockedZ)velocity.z=0;
  }
  _move(f, direction, speed, dt, motion = null, actionMotion=f.combat.busy, holdAuthoredHeight=false) {
    if(f.combat.reacting)f.wallKick=null;
    const drifting=!f.grounded&&!actionMotion&&!f.wallRun;
    // 004ce840 writes current velocity from d_base plus copied momentum;
    // old locomotion must not remain as a second NPC velocity channel.
    if(actionMotion)f.velocity.set(0,0,0);
    else if(drifting){
      const control=this._controlFor(f),a=f.root.rotation.y;
      const scale=nativeAirMovementScale(f),groundContact=f.nativeAirGroundContact===true;
      f.vy=control?this._stepAirControl(f.velocity,f.vy,control,a,dt,scale,groundContact,f.scriptInputBlocked)
        :stepNativeAirMotion(f.velocity,f.vy,direction.x,direction.z,direction.x*Math.sin(a)+direction.z*Math.cos(a)>0,dt,scale,this.hostPhysics.gravity,groundContact);
      f.nativeAirGroundContact=false;
    }
    else{const desired=f.wallRun?f.wallRun.velocity:direction.clone().multiplyScalar(speed);if(this._controlFor(f))f.velocity.copy(desired);else f.velocity.lerp(desired,1-Math.exp(-dt*14));}
    let dx = f.velocity.x * dt + (motion?.x || 0), dz = f.velocity.z * dt + (motion?.z || 0), p = f.root.position;
    const momentum=actionMotion&&f.actionMomentum;
    if(momentum){
      momentum.x=nativeActionMomentum(momentum.x,dt,f.grounded);momentum.z=nativeActionMomentum(momentum.z,dt,f.grounded);
      dx+=momentum.x*dt;dz+=momentum.z*dt;
    }else f.actionMomentum=null;
    this.currentMap?.streetSolids?.lift(p,FLOOR_CLEARANCE);
    const from = p.clone();
    // Native 004ce850 overrides vertical velocity when the authored d_base
    // velocity has |trunc(native units/sec)|>=float0.1; otherwise gravity
    // continues. Retain that threshold to reject animation float noise.
    const authoredVertical = dt > 0 && (holdAuthoredHeight || Math.abs(Math.trunc((motion?.y || 0) / (SCALE * dt))) >= .1);
    const {blockedX,blockedZ}=this._slideAgainstWorld(p,dx,dz,f.grounded && !authoredVertical);
    if(blockedX){if(momentum)momentum.x=0;if(drifting)f.velocity.x=0;}
    if(blockedZ){if(momentum)momentum.z=0;if(drifting)f.velocity.z=0;}
    const ground = f.grounded && this._footSupport(p, this._stepHeight(p), .8);
    if (f.grounded && ground && !authoredVertical) p.y = ground.point.y + FLOOR_CLEARANCE;
    else {
      if (f.grounded && !ground && !authoredVertical && !actionMotion && !f.jumpSequence && !f.wallRun) {
        this.jumpMotion ??= new JumpMotion();
        this.jumpMotion.fall(f,this.elapsed,this.hostPhysics.gravity);
      }
      f.grounded = false;
      const beforeY=p.y;
      if(f.wallRun){f.nativeJump=null;f.vy=nativeWallVerticalVelocity(f.vy,dt,this.hostPhysics.gravity);p.y+=f.vy*dt;}
      else if (authoredVertical) {
        const lift = motion?.y || 0;
        f.nativeJump = null; f.vy = lift / dt; p.y += lift;
      } else {
        f.nativeJump = null;
        if(!drifting)f.vy-=this.hostPhysics.gravity*dt;
        p.y += f.vy * dt;
      }
      if(p.y>beforeY&&this._ceilingBlocked(v3(p.x,beforeY,p.z),p.y-beforeY)){p.y=beforeY;f.vy=0;f.nativeJump=null;f.jumpSequence=null;if(f.wallRun)this._endWallTraversal(f);}
      const walls=terrainWalls(this.currentMap);
      if(walls && p.y!==beforeY){
        const height=p.y-beforeY, count=Math.ceil(Math.abs(height)/.32);
        const start=p.clone();
        for(let i=1;i<=count;i++){
          start.copy(p);
          p.y=beforeY+height*i/count;
          clearCliffs(walls,start,p,this.hostPhysics.radius,0,WALL.bodyHeight);
        }
      }
      const crossing=this._sweepLanding(from,p,!!walls);
      if (f.vy>0 || crossing) this.jumpMotion?.observe(f,this.elapsed,f.vy);
      if(crossing && f.vy>0){
        // Retain takeoff velocity, but stop at the face instead of tunnelling
        // into it while a jump or an attack carries the feet uphill.
        p.x=crossing.point.x; p.z=crossing.point.z;
        p.y=Math.max(p.y,crossing.point.y+FLOOR_CLEARANCE);
      } else if (f.vy <= 0) {
        const landing = crossing || this._footSupport(p, Math.max(.04, beforeY - p.y + .04), .04, f);
        if (landing && p.y <= landing.point.y + .04) {
          if (crossing) { p.x = crossing.point.x; p.z = crossing.point.z; }
          p.y = landing.point.y + FLOOR_CLEARANCE;
          f.vy = 0; f.grounded = true; f.musketAim=false; f.nativeJump = null; f.jumpSequence = null;
          f.wallRun=null;f.wallKick=null;f.wallEntries=0;f.wallJumpReady=false;f.wallJumpAge=0;
        }
      }
    }
    this.currentMap.streetSolids?.release(p,this.hostPhysics.radius);
    this.currentMap.streetSolids?.lift(p,FLOOR_CLEARANCE);
    const hazard = this.currentMap.environment?.sweep(from, p);
    if (hazard && !f.dead) {
      // Original hell contact takes the direct death-state path (004ebc10),
      // not periodic damage. HP=0 is the Web/PST state mapping; the foot-point
      // sweep is a browser adapter for the original actor-bounds overlap.
      f.hp = 0; f.environmentDeath = { type: hazard.type, object: hazard.name };
      // A training opponent walking into lava is not a kill. Keep credit for
      // a recent player hit or burst that sent the opponent over the edge.
      this._kill(f, { awardKill: !f.trainingAwareness || this.matchElapsed - f.trainingAwareness.lastHitAt < 2 });
      this.onEvent({ type: 'environment-death', text: f.hero ? '坠入险地' : `${f.name}坠入险地`, actorId: f.scriptId ?? f.id, objectName: hazard.name, provenance: hazard.provenance });
      return;
    }
    f.motionVelocity??=v3();if(dt>0)f.motionVelocity.set((p.x-from.x)/dt,0,(p.z-from.z)/dt);
    // A pose may finish during combat.update before this motion step.
    // Its final authored segment still uses action physics; state0/1 keeps
    // the resulting current velocity rather than restoring old locomotion.
    if(actionMotion&&!f.combat.busy){f.velocity.copy(f.motionVelocity);f.actionMomentum=null;f.nativeAirGroundContact=false;}
    if (p.y < this.currentMap.bounds.min.y - 20 || Math.abs(p.x) > 3000 || Math.abs(p.z) > 3000) { if (this.mode === 'story'||this.networkCombat) { f.hp = 0; this._kill(f,{awardKill:false}); } else this._placeFighter(f, f.trainingSpawn ?? this.currentMap.spawns[f.hero ? 0 : (f.spawnIndex || 1) % this.currentMap.spawns.length]); }
  }
  _captureActionMomentum(actor,{ninja=false}={}){
    actor.standingTurn=null;
    const velocity=actor.motionVelocity||actor.velocity,scale=ninja?NATIVE_ACTION_MOTION.ninjaScale:1;
    actor.actionMomentum??=v3();actor.actionMomentum.set(Math.fround((velocity?.x||0)/SCALE*scale)*SCALE,0,Math.fround((velocity?.z||0)/SCALE*scale)*SCALE);
    actor.wallKick=null;
  }
  _moveDirection(control = this) {
    const x = Number(control.keys.has('right')) - Number(control.keys.has('left')), z = Number(control.keys.has('forward')) - Number(control.keys.has('back')), a = control.cameraAngle;
    return v3(Math.cos(a) * x - Math.sin(a) * z, 0, -Math.sin(a) * x - Math.cos(a) * z).normalize();
  }
  _groundPose(f,control,moving){
    const facingMove=control&&(control.lookLocked||control.mouseLook?.locked||control.locked&&!control.locked.dead&&!control.locked.disposed);
    const requested=nativeTraversalDirection(control?.keys);
    const groundMove=facingMove?(NATIVE_GROUND_MOVE_POSES[requested]??(f.heldPose>=141&&f.heldPose<=143?f.heldPose:NATIVE_LOCOMOTION.run)):NATIVE_LOCOMOTION.run;
    let pose=f.musketAim?212:f.guard?NATIVE_WEAPONS[f.weapon].guard:moving?groundMove:f.combat.stance??NATIVE_WEAPONS[f.weapon].stance;
    if((f.scriptCrouched||f.npcCombat?.crouch||control?.keys.has('crouch'))&&f.grounded&&!f.musketAim&&!f.guard){
      const movingPose=NATIVE_CROUCH_POSES[requested]??(f.heldPose>=145&&f.heldPose<=148?f.heldPose:NATIVE_CROUCH_POSES.forward);
      pose=moving?movingPose:NATIVE_CROUCH_POSES.idle;
    }
    if(!moving&&!f.guard&&!f.musketAim&&f.standingTurn)pose=f.standingTurn.poseId;
    return pose;
  }
  _face(f, target, dt = 1) {
    const desired = Math.atan2(target.x - f.root.position.x, target.z - f.root.position.z), current = f.root.rotation.y;
    f.root.rotation.y += Math.atan2(Math.sin(desired - current), Math.cos(desired - current)) * Math.min(1, dt * 12);
  }
  async createScriptActor(config) {
    const actor = await this._createFighter(Number(config.modelId), config.name, false, Number(config.team));
    if (this.disposed || this.mode !== 'story') { actor.disposed = true; this._disposeNameplate(actor); actor.character.dispose(); throw new Error('Story actor load cancelled'); }
    Object.assign(actor, { scriptId: config.scriptId, scriptConfig: config.nativeGlobals || config, scriptControlled: true,
      team: Number(config.team), teamMask: Number(config.team), spawnIndex: config.spawnIndex, weapon2Id: config.weapon2Id });
    this._placeFighter(actor, config.spawn); actor.maxHp = actor.hp = config.hp ?? 1000;
    if (Number.isFinite(config.facing)) actor.root.rotation.y = config.facing * Math.PI / 180;
    this.scene.add(actor.root); this.enemies.push(actor);
    await this._equip(actor, Number(config.weaponId)); return actor;
  }
  async placeScriptPlayer(config) {
    const actor = this.hero; actor.scriptConfig = config; actor.scriptId = 0;
    actor.team = actor.teamMask = Number(config.PlayerTeam ?? config.team ?? 1);
    actor.weapon2Id = Number(config.weapon2Id); actor.scriptInputBlocked = false;
    this._placeFighter(actor, config.spawn); actor.maxHp = actor.hp = config.hp ?? config.PlayerHP ?? 1000;
    actor.root.rotation.y = Number(config.PlayerSpawnDir ?? config.facing ?? 0) * Math.PI / 180;
    await this._equip(actor, Number(config.weaponId)); this.weapon = selectedWeapon(actor);
  }
  removeScriptActor(actor) {
    this._stopSounds(actor);
    actor.scriptRemoved = true; actor.disposed = true; this._disposeNameplate(actor); this._disposeActorWeaponVisuals(actor); actor.character.dispose(); actor.root.removeFromParent();
    this.enemies = this.enemies.filter(f => f !== actor); if (this.locked === actor) this.locked = null;
  }
  hasScriptLineOfSight(actor, target) {
    return this._lineOfSightPositions(actor.root.position,target.root.position);
  }
  _lineOfSightPositions(origin,destination){
    const from = origin.clone().add(v3(0, 1.35, 0)), ray = destination.clone().add(v3(0, 1.35, 0)).sub(from), distance = ray.length();
    if (distance < .5) return true;
    this.raycaster.set(from, ray.normalize()); this.raycaster.far = Math.max(0, distance - .35);
    const blocked = this.raycaster.intersectObjects(this._collisionCandidates(from.x, from.z, distance), false).some(hit => hit.distance > .25);
    this.raycaster.far = Infinity; return !blocked;
  }
  finishStory(result) {
    this.storyResult = result;
    // The results dialog stops HUD updates. Flush the final clock and HP first.
    if (this.running) this._hud();
    this._finish(!!result.win);
  }
  beginScriptRevive(ally) {
    const player = this.hero, combat = player.combat;
    if (!player.grounded || player.scriptInputBlocked || player.guard || player.switchingWeapon ||
        player.wallRun || player.musketAim || combat.busy) return null;
    // 004cbeb0 starts pose 22. Its POS link to 34 uses the selected
    // character's personal AMB and the normal animation transition clock.
    const start = combat.data.poses.get(22), end = combat.data.poses.get(start?.link);
    if (!start?.valid || !end?.valid || end.end <= start.start) return null;
    const move = { kind: 'revive', poseId: start.id, endPose: end.id, firstFrame: start.start, lastFrame: end.end };
    if (!combat.play(start.id, { motion: true, context: move })) return null;
    clearPlayerCommands(this._controlFor(player));
    player.heldPose = null;
    this._face(player, ally.root.position);
    this._showCurrentCombatPose(player);
    this._unlockAudio();
    this.rageVfx?.playItem(ally, 'reborn');
    this._soundDefinition('reborn', { actor: ally, position: ally.root.position });
    return move;
  }
  finishScriptRevive(ally, move, spawn) {
    const player = this.hero;
    if (!spawn) {
      this.rageVfx?.clearActor(ally);
      this._stopSounds(ally);
      // Keep the incoming hit reaction if it replaced the cast.
      if (player.combat.currentMove === move) {
        this._stopSounds(player);
        player.combat.play(player.combat.stance, { force: true, loop: true });
      }
      return;
    }
    // Reset the existing script actor, keeping its VM, identity and loadout.
    // Single sets 100% (00488d44). 004d4a70 resets combat HP to 1000
    // before 004af256 halves it. The original NPC's PST max HP stays 2000.
    this._placeFighter(ally, spawn, { reviving: true });
    ally.maxHp = 1000;
    ally.hp = ally.maxHp / 2;
    ally.respawn = Infinity;
    this._showCurrentCombatPose(ally);
  }
  useScriptItem(actor, itemId) {
    const result = useNativeScriptItem(actor, this.combatData.itemRecords.get(Number(itemId)));
    if (!result) return false;
    this.onEvent?.({ type: 'script-item', actorId: actor.scriptId, itemId: result.id, name: result.name,
      duration: result.duration, value: result.value, refreshed: result.refreshed });
    return true;
  }
  async _prepareWorld(map, character, appearance, request, onRemaining) {
    ({ character, characterAppearance: appearance } = resolveCharacterModel(character, appearance));
    const loadMap = !this.currentMap || map !== this.map;
    const characterStatus = '正在完成出战人物与动作…';
    if (this.hero) {
      if (loadMap) await this._loadMap(map);
      if (request === this.sessionRequest && !this.disposed) {
        onRemaining?.(characterStatus);
        await this.setCharacter(character, appearance);
      }
      return;
    }
    let reportedRemaining = false;
    const track = (task, remainingStatus) => {
      if (!onRemaining) return task;
      return Promise.resolve(task).then(result => {
        if (!reportedRemaining && request === this.sessionRequest && !this.disposed) {
          reportedRemaining = true;
          onRemaining(remainingStatus);
        }
        return result;
      });
    };
    const [scene, fighter] = await Promise.allSettled([
      track(loadMap ? this._loadMap(map) : this.currentMap, characterStatus),
      track(this._createFighter(character, null, true, null, appearance), '正在完成战场地形与场景…')
    ]);
    if (scene.status === 'rejected' || request !== this.sessionRequest || this.disposed) {
      if (fighter.status === 'fulfilled') fighter.value.character.dispose();
      if (scene.status === 'rejected' && request === this.sessionRequest && !this.disposed) throw scene.reason;
      return;
    }
    if (fighter.status === 'rejected') throw fighter.reason;
    this.hero = fighter.value;
    this.characterId = character;
    this.characterAppearance = appearance;
    this.scene.add(this.hero.root);
    this._placeFighter(this.hero, this.currentMap.spawns[0]);
  }
  async start({ map, weapon, difficulty, mode = 'training', character = 0,
    characterAppearance = mode !== 'story' && Number(character) === 0 ? DEFAULT_CHARACTER_APPEARANCE : 'original',
    lowBandwidth = false, enemyCount, enemyOpponents, enemyWeapons, enemyWeaponAppearances } = {}) {
    map ??= DEFAULT_TRAINING_MAP;
    if (mode === 'story') {
      const mission = sideMission(map) || getNativeMission(map);
      if (!mission) throw new Error(`Original story mission ${map} is not available yet`);
      map = mission.mapId;
    }
    const request = ++this.sessionRequest;
    this.mapRequest++;
    await this.ready; if (request !== this.sessionRequest || this.disposed) return;
    this.debugTools?.reset();
    this.projectiles?.clear('restart'); this.projectiles?.pause(false); this.muskets?.clear(); this.wheels?.clear(); this.muskets?.pause(false); this.wheels?.pause(false); this.impactFeedback?.clear(); this.swordImpacts?.clear(); this.swordGuards = null; this.rageVfx?.clear(); this.stealthFeedback?.clear(); this.effectContacts?.clear(); this.items?.reset(); this._clearDroppedWeapons(); this.missionHost?.dispose(); this.missionHost = null; this.missionState = null; this.storyResult = null;
    this.keyboard?.reset(); this.pointer = null; this.keys.clear(); this.traversalTap=null; this.directionBuffer = []; this.recoveryAttack = null; this.running = false; this.paused = false; this.mode = mode === 'story' ? 'story' : 'training';
    if (mode === 'training' && lowBandwidth) {
      // Lite practice never downloads enhanced meshes. Avoid the retired
      // player models and leave explicitly selected opponents available.
      const originals = TRAINING_OPPONENTS.original;
      if (!originals.some(option => option.character === character)) {
        const selected = new Set(trainingOpponentSelection(enemyOpponents, enemyCount).map(option => option.key));
        character = originals.find(option => !selected.has(option.key)).character;
      }
      characterAppearance = 'original';
    }
    await this._prepareWorld(map, character, characterAppearance, request, status => this._loadStatus(status, 3));
    if (request !== this.sessionRequest || this.disposed) return;
    this.currentMap.props?.reset?.();
    this.trainingBreakables = null;
    if (mode === 'training') {
      const machines = ['sn03', 'sn04', 'sn09'].includes(this.currentMap.id) ? await new TrainingMachines(this).initialize() : null;
      if (request !== this.sessionRequest || this.disposed) return;
      machines?.startScene();
      this.trainingBreakables = new TrainingBreakables(this.currentMap.props?.instances);
      this.trainingBreakables.sceneHost = machines;
    }
    this.difficulty = difficulty ?? (mode === 'training' ? DEFAULT_TRAINING_DIFFICULTY : 'normal');
    for (const f of this.enemies) { f.disposed = true; this._disposeNameplate(f); this._disposeActorWeaponVisuals(f); f.character.dispose(); f.root.removeFromParent(); } this.enemies = [];
    // Match time and host serials start over, even when reusing the same hero.
    delete this.hero.pickupCue;
    delete this.hero.pickupSerial;
    this.hero.scriptConfig = null; this.hero.scriptControl = null; this.hero.scriptInputBlocked = false; this.hero.team = this.hero.teamMask = 1;
    this.kills = 0; this.deaths = 0; this.totalDamage = 0; this.contactHits = 0; this.matchElapsed = 0; this.time = 0; this.locked = null;if(this.localControl)this.localControl.autoLockEnabled=true;
    if (this.mode === 'story') {
      this._loadStatus('正在读取关卡剧本…', 4);
      // 任务页自选兵器：将玩家主兵器替换为所选流派，未选时沿用关卡脚本 PlayerWeapon。
      const requested = typeof weapon === 'string' && weapon ? weapon : null;
      const selectedItemId = requested ? (styleItemId(requested) ?? NATIVE_WEAPONS[nativeWeaponFamily(requested)]?.weaponId) : null;
      const options = { mapId: this.currentMap.id, playerWeaponId: selectedItemId };
      const host = sideMission(options.mapId)
        ? new (await import('./ferry-story.js')).FerryStory(this, options)
        : await NativeMissionHost.create(this, options);
      if (request !== this.sessionRequest || this.disposed) { host.dispose(); return; }
      this._loadStatus('正在布置剧情人物和道具…', 5);
      this.missionHost = host; await host.start();
      if (request !== this.sessionRequest || this.disposed) { host.dispose(); return; }
    } else {
      this._loadStatus(mode === 'network' ? '正在准备联机装备…' : '正在载入所选兵器…', 4);
      const requested = typeof weapon === 'string' && weapon ? weapon : 'sword';
      this.weapon = NATIVE_WEAPONS[nativeWeaponFamily(requested)] ? requested : 'sword';
      await this._equip(this.hero, this.weapon);
      if (request !== this.sessionRequest || this.disposed) return;
      this._loadStatus(mode === 'network' ? '正在安排联机出战位置…' : '正在准备演武对手…', 5);
      this._placeFighter(this.hero, mode === 'network' ? this.currentMap.spawns[0] : this._trainingStart());
      if (mode !== 'network') {
        await this._spawnTrainingOpponents(request, lowBandwidth, trainingEnemyCount(enemyCount), enemyOpponents, enemyWeapons, enemyWeaponAppearances);
      }
    }
    if (request !== this.sessionRequest || this.disposed) return;
    // The first visible strike otherwise waits synchronously for the large
    // light shader on both peers, stalling the host clock and every input.
    if (mode === 'network' && this.renderer?.compileAsync) {
      this._loadStatus('正在准备联机招式特效…', 6);
      // A remote sword can hit us regardless of our own weapon selection.
      const effects = [this.rageVfx?.lightFx?.mesh, this.bloodFeedback?.mesh, ...this.swordImpacts.prepare()].filter(Boolean);
      await Promise.all(effects.map(mesh => this.renderer.compileAsync(mesh, this.camera, this.scene)));
      if (request !== this.sessionRequest || this.disposed) return;
      // Three r170 still defers link checks and uniform discovery to first use.
      // Resolve that work here without drawing, posing, or spawning an effect.
      for (const mesh of effects) {
        if (mesh.material.map) this.renderer.initTexture?.(mesh.material.map);
        this.renderer.properties?.get(mesh.material)?.currentProgram?.getUniforms?.();
      }
    }
    this._loadStatus('正在初始化战场镜头…', 6);
    this._resetWorldClock(); this.running = true; this.cameraManualUntil = 0; this.cameraAngle = this.currentMap.openingYaw?.(this.hero.root.position) ?? (this.currentMap.id === 'sn01' ? Math.PI / 2 : 0); this.cameraPitch = this.currentMap.cameraPitch ?? .4; this.cameraDistance = this.currentMap.cameraDistance ?? 8;
    this.cameraTarget.copy(this.hero.root.position).add(v3(0, 1.5, 0)); this._tickCamera(1); this._unlockAudio();
    const chapter = sideMission(this.currentMap.id);
    const title = chapter ? chapter.campaign + ' · ' + chapter.name : '原版' + (this.currentMap.entry.name || this.currentMap.id);
    this._emit(this.mode === 'story' ? title : '原版动作演练开始', 'info'); this._hud();
  }
  _trainingStart() {
    const {spawns, trainingSpawnName} = this.currentMap;
    return (trainingSpawnName && spawns.find(s => s.name === trainingSpawnName)) || spawns[0];
  }
  _trainingSpawnPoints(count) {
    const hero = this.hero.root.position, map = this.currentMap;
    const start = this._trainingStart();
    const candidates = map.spawns.flatMap((spawn, index) => spawn === start ? [] : [{ ...spawn, index }]);
    const chosen = [];
    const clearance = spawn => Math.min(flatDistance(spawn.position, hero),
      ...chosen.map(point => flatDistance(spawn.position, point.position)));
    const select = (minimum, maxFromPlayer = Infinity) => {
      while (chosen.length < count) {
        let best = -1, largestGap = minimum;
        for (const [i, spawn] of candidates.entries()) {
          if (flatDistance(spawn.position, hero) > maxFromPlayer) continue;
          const gap = clearance(spawn);
          if (gap > largestGap) { best = i; largestGap = gap; }
        }
        if (best < 0) break;
        chosen.push(candidates.splice(best, 1)[0]);
      }
    };
    const addGroundPoint = ({ x, y, z }) => {
      const floor = this._ground(x, z, y + this.hostPhysics.step);
      if (!floor || y - floor.point.y > 1.25) return;
      const position = floor.point.clone();
      // Probes around the footprint rule out ledges and holes below the actor.
      const radius = this.hostPhysics.radius;
      for (const [dx, dz] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
        const edge = this._ground(x + dx, z + dz, position.y + this.hostPhysics.step);
        if (!edge || Math.abs(edge.point.y - position.y) > this.hostPhysics.step ||
            this._horizontalBlocked(position, dx, dz)) return;
      }
      candidates.push({ position });
    };

    const addRing = radius => {
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        addGroundPoint(v3(hero.x + Math.cos(angle) * radius, hero.y, hero.z + Math.sin(angle) * radius));
      }
    };
    // Stay within ordinary sight range when the terrain gives us room.
    // The farthest authored starts on large maps can be several rooms away.
    const preferredGap = NATIVE_AWARENESS.nearby;
    const viewRange = NATIVE_AWARENESS.defaultView * SCALE;
    // A large arena can stage opponents along the approach instead of
    // filling a small starting room with nearby fallback positions.
    for(const id of map.trainingOpponentWaypoints || []){
      if(chosen.length===count)break;
      const point=map.points.find(p=>p.id===id);
      if(!point || clearance(point)<=preferredGap)continue;
      const {x,y,z}=point.position;
      const floor=this._ground(x,z,y+3);
      if(!floor || Math.abs(floor.point.y-y)>3)continue;
      chosen.push({name:'WP'+id,index:map.spawns.length+id,position:floor.point.clone(),
        yaw:map.trainingOpponentYaws?.[id] ?? Math.atan2(hero.x-x,hero.z-z)});
    }
    select(preferredGap, viewRange);
    if (chosen.length < count) {
      for (const point of map.points || []) addGroundPoint(point.position);
      for (const radius of [8, 12, 16, 24]) {
        addRing(radius);
        select(preferredGap, viewRange);
        if (chosen.length === count) break;
      }
    }
    for (const radius of [viewRange * 1.5, viewRange * 2, viewRange * 3, Infinity]) {
      if (chosen.length === count) break;
      select(preferredGap, radius);
    }
    if (chosen.length < count) {
      select(2);
      for (const radius of [6, 4, 2.5]) {
        if (chosen.length === count) break;
        addRing(radius);
        select(2);
      }
    }
    if (chosen.length !== count) throw new Error('当前战场没有足够的安全出生点，请减少演武敌人数。');

    // Keep DES facing. On maps without it, the remaining opponents look
    // outward and use the normal discovery rules when the player approaches.
    return chosen.map((spawn, i) => spawn.rotation ? spawn : {
      ...spawn, yaw: i === 0 ? 0 : Math.atan2(spawn.position.x - hero.x, spawn.position.z - hero.z)
    });
  }
  async _spawnTrainingOpponents(request, lowBandwidth, count, enemyOpponents, enemyWeapons, enemyWeaponAppearances) {
    if (count === 0) return;
    const spawns = this._trainingSpawnPoints(count);
    const selected = trainingOpponentSelection(enemyOpponents, count).filter(option => !lowBandwidth || option.characterAppearance === 'original');
    const selectedKeys = new Set(selected.map(option => option.key));
    const chosenWeapons = trainingOpponentWeapons(enemyWeapons, [...selectedKeys]);
    const chosenAppearances = trainingOpponentWeaponAppearances(enemyWeaponAppearances, [...selectedKeys], chosenWeapons);
    const originals = sampleOpponents(TRAINING_OPPONENTS.original.filter(option =>
      option.character !== this.hero.modelId && !selectedKeys.has(option.key)), count - selected.length);
    const featured = lowBandwidth ? [] : sampleOpponents(TRAINING_OPPONENTS.featured.filter(option =>
      option.characterAppearance !== this.hero.character.appearance && !selectedKeys.has(option.key)), count - selected.length);
    const actors = [];
    const isCurrent = () => request === this.sessionRequest && !this.disposed;
    const results = await Promise.allSettled(spawns.map(async (spawn, i) => {
      const randomIndex = i - selected.length;
      const fixed = selected[i];
      const opponent = fixed ?? featured[randomIndex] ?? originals[randomIndex];
      let actor;
      try {
        actor = await this._createFighter(opponent.character, null, false, 2, opponent.characterAppearance);
      } catch (error) {
        if (!isCurrent()) return;
        if (fixed) {
          const name = appearanceCharacterName(fixed.character, fixed.characterAppearance);
          throw Object.assign(new Error(`指定对手「${name}」未能载入，请重试或取消选择`, { cause: error }), { code: 'TRAINING_OPPONENT_LOAD' });
        }
        if (opponent.characterAppearance === 'original') throw error;
        console.warn('演武对手外观载入失败，改用原版人物：', error);
        actor = await this._createFighter(originals[randomIndex].character, null, false, 2, 'original');
      }
      actors.push(actor);
      if (!isCurrent()) return;
      actor.trainingSpawn = spawn;
      actor.spawnIndex = spawn.index;
      actor.slot = i;
      this._placeFighter(actor, spawn);
      const weapon = (fixed && chosenWeapons[fixed.key]) || TRAINING_WEAPONS[i % TRAINING_WEAPONS.length];
      const appearance = fixed ? chosenAppearances[fixed.key] : null;
      // 指定对手的皮肤随兵器一起挂在人物自己的外观表上，_equip 按外观 id 取模型与特效。
      if (appearance) actor.weaponAppearances = { [weapon]: appearance };
      if (await this._equip(actor, weapon) === false && isCurrent()) {
        throw new Error('演武对手兵器未能载入');
      }
      return actor;
    }));
    const failure = results.find(result => result.status === 'rejected');
    if (failure || !isCurrent()) {
      for (const actor of actors) { actor.disposed = true; this._disposeNameplate(actor); this._disposeActorWeaponVisuals(actor); actor.character.dispose(); }
      if (failure && isCurrent()) throw failure.reason;
      return;
    }
    this.enemies = results.map(result => result.value);
    for (const actor of this.enemies) this.scene.add(actor.root);
  }
  exitToMenu() {
    this.gpuQueue?.reset();
    this.trainingTactics = null;
    this.butterflySweep?.clear();
    this.liuliSpearVfx?.clear();
    this.frostVfx?.clear();
    this.meteorSwordVfx?.clear();
    this.trainingBreakables = null;
    this.mouseLook?.release();
    this.keyboard?.reset();
    const request = ++this.sessionRequest;
    this.mapRequest++;
    this.debugTools?.reset();
    this.projectiles?.clear('menu'); this.projectiles?.pause(false); this.muskets?.clear(); this.wheels?.clear(); this.muskets?.pause(false); this.wheels?.pause(false); this.impactFeedback?.clear(); this.swordImpacts?.clear(); this.swordGuards = null; this.rageVfx?.clear(); this.stealthFeedback?.clear(); this.effectContacts?.clear(); this.items?.reset(); this._clearDroppedWeapons(); this.missionHost?.dispose(); this.missionHost = null; this.missionState = null; this.mode = 'training';

    this.running = false; this.paused = false; this.keys.clear(); this.traversalTap=null; this.pointer = null; this.locked = null; this.directionBuffer = [];
    for (const f of this.enemies) { f.disposed = true; this._disposeNameplate(f); this._disposeActorWeaponVisuals(f); f.character.dispose(); } this.enemies = [];
    if (this.hero) { this.hero.guard = false; this.hero.scriptConfig = null; this.hero.scriptInputBlocked = false; }
    return request;
  }
  async menu(map = this.map, selection) {
    const request = this.exitToMenu();
    await this.ready; if (this.disposed || request !== this.sessionRequest) return;
    await this._prepareWorld(map, selection?.character ?? this.characterId, selection?.characterAppearance ?? this.characterAppearance, request);
    if (this.disposed || request !== this.sessionRequest) return;
    this.currentMap.props?.reset?.();
    this.hero.guard = false; this.hero.scriptConfig = null; this.hero.scriptInputBlocked = false; this._placeFighter(this.hero, this.currentMap.spawns[0]); this.hero.root.rotation.y = -.3; this._resetWorldClock(); this._hud();
  }
  requestMouseLock() { return this.mouseLook?.request(); }
  setKeyBindings(bindings) { this.keyboard?.setBindings(bindings);this.mouseLook?.setBindings(bindings); }
  setMouseSensitivity(value) { this.mouseSensitivity=mouseSensitivity(value); }
  setFrameLimit(value) {
    const limit = battleFrameLimit(value);
    if (this.framePacer?.limit === limit) return;
    this.framePacer = new FramePacer(limit);
    this.frameMeter?.reset();
    this.gpuQueue?.reset();
    this.renderScale?.resetHistory();
  }
  releaseInput({releaseMouse=true}={}) { clearPlayerCommands(this.localControl||this); this.keyboard?.reset(); if(releaseMouse)this.mouseLook?.release(); this.keys.clear(); this.pointer=null; if(this.hero)this.hero.guard=false; }
  pause(value = true, {keepMouse=false}={}) {
    const wasPaused = !!this.paused, resuming = wasPaused && !value;
    this.releaseInput({releaseMouse:!!value&&!keepMouse}); if(this.paused !== !!value)this._resetWorldClock(); this.paused = !!value; this.projectiles?.pause(this.paused); this.muskets?.pause(this.paused); this.wheels?.pause(this.paused); if (this.master) this.master.gain.value = this.paused || this.muted ? 0 : .25; if(this.paused)this.audio?.suspend?.();else if(!this.muted)this.audio?.resume?.();
    // 单机任务进入台词时原脚本用 PlayerPerform("block",0)/("crouch",0) 定住玩家，直到整段台词播完。
    // 玩家暂停后再继续，视为主动结束这段等待：解除本轮移动与出招封锁，台词与后续触发仍照常进行。
    const released = resuming && this.mode === 'story' ? this.releaseStoryInputBlock() : false;
    this._hud(); return released;
  }
  releaseStoryInputBlock() {
    const hero = this.hero;
    if (!hero?.scriptInputBlocked) return false;
    hero.scriptInputBlocked = false; hero.scriptCrouched = false;
    return true;
  }
  async setCharacter(id = 0, appearance = Number(id) === 0 ? DEFAULT_CHARACTER_APPEARANCE : 'original') {
    ({ character: id, characterAppearance: appearance } = resolveCharacterModel(Number(id), appearance));
    const request = ++this.characterRequest, session = this.sessionRequest;
    await this.ready;
    if (this.disposed || request !== this.characterRequest || session !== this.sessionRequest) return;
    if (this.hero && id === this.characterId) {
      if (this.hero.character.appearance !== appearance || this.characterAppearance !== undefined && this.characterAppearance !== appearance) {
        const status = await this.setCharacterAppearance(appearance);
        if (request === this.characterRequest && (!status?.available || status.appearance !== appearance)) {
          throw new Error(status?.reason || '人物外观未能载入');
        }
      }
      if (request === this.characterRequest) this.hero.name = appearanceCharacterName(id, appearance);
      return;
    }
    const actor = await this._createFighter(id, null, true, null, appearance);
    if (this.disposed || request !== this.characterRequest || session !== this.sessionRequest) { actor.disposed = true; actor.character.dispose(); return; }
    this.characterAppearance = appearance;
    if (this.hero) { this._disposeActorWeaponVisuals(this.hero); this._stopSounds(this.hero); this.stealthFeedback?.clearActor(this.hero); this.rageVfx?.clearActor(this.hero); this.effectContacts?.clearActor(this.hero); this.hero.disposed = true; this.hero.character.dispose(); } this.hero = actor; this.characterId = id; this.scene.add(actor.root); if (this.currentMap) this._placeFighter(actor, this.currentMap.spawns[0]); await this._equip(actor, this.weapon); this._hud();

  }
  async setCharacterAppearance(mode = 'original') {
    mode = resolveCharacterModel(this.characterId, mode).characterAppearance;
    if (!Object.hasOwn(NATIVE_APPEARANCES, mode)) throw new Error('Unknown character appearance');
    const request = this.appearanceRequest = (this.appearanceRequest || 0) + 1; this.characterAppearance = mode;
    await this.ready; if (this.disposed || request !== this.appearanceRequest) return this.hero?.character.appearanceStatus;
    const actor = this.hero; this.stealthFeedback?.clearActor(actor);
    const status = await actor.character.setAppearance(mode);
    if (this.disposed || actor !== this.hero || request !== this.appearanceRequest) return status;
    if (!status.available || status.complete === false) this.characterAppearance = status.appearance || 'original';
    this.onEvent?.({ type: 'appearance', text: status.available ? `${status.label} · 已切换` : `外观保持不变：${status.reason}`, ...status }); this._hud();
    return status;
  }
  _butterflyVfxFor(actor) {
    return actor?.hero ? this.butterflyVfx : actor?.butterflyVfx;
  }
  _disposeActorWeaponVisuals(actor) {
    if (!actor) return;
    this.meteorSwordVfx?.clearActor(actor);
    disposePhoenixSpear(actor.phoenixSpear); actor.phoenixSpear = null;
    const vfx = this._butterflyVfxFor(actor);
    if (!vfx) return;
    vfx.dispose();
    if (vfx === this.butterflyVfx) this.butterflyVfx = null;
    if (actor.butterflyVfx === vfx) actor.butterflyVfx = null;
  }
  _syncSwordStyle(actor) {
    if (!actor?.weaponModel || (actor.weapon && actor.weapon !== 'sword')) return;
    const style = actor.weaponRefined ? 'original' : (actor.weaponAppearance || 'original');
    actor.weaponModel.visible = true;
    const mounted = style === 'butterfly-fbx-sword' && actor.weaponModel.userData.butterflyBlade ? actor.weaponModel : null;
    this._syncButterflyVfx(actor, mounted);
  }
  setSwordStyle(style) {
    if (this.networkCombat) return;
    if (!nativeWeaponAppearance('sword', style)) throw new Error('Unknown sword style');
    if (this.hero?.weapon === 'sword') { this.hero.weaponRefined = false; this.hero.weaponAppearance = style; }
    this.swordStyle=style; this.weaponAppearances.sword=style; this._syncSwordStyle(this.hero);
  }
  _syncSpearStyle(actor) {
    if (!actor?.weaponModel) return;
    const style = actor.weaponRefined ? 'original' : (actor.weaponAppearance || 'original');
    const enhanced = style === 'phoenix' && !!actor.phoenixSpear;
    actor.weaponModel.visible = !enhanced;
    if (actor.phoenixSpear) actor.phoenixSpear.visible = enhanced;
    // 蝴蝶枪／蝴蝶棍都走这条：外观 id 以 butterfly-fbx- 开头且模型带蝶刃标记才挂特效。
    const mounted = /^butterfly-fbx-/.test(style) && actor.weaponModel.userData.butterflyBlade ? actor.weaponModel : null;
    this._syncButterflyVfx(actor, mounted);
  }
  _syncMountStyle(actor) {
    if (!actor?.weaponModel) return;
    const models = actor.weaponModels?.length ? actor.weaponModels : [actor.weaponModel];
    // 大刀/匕首/大锤只有一片刃；双刺是双手各持一片，两片都要挂特效。
    const mounted = /^butterfly-fbx-/.test(actor.weaponAppearance || '')
      ? models.filter(model => model.userData.butterflyBlade) : [];
    this._syncButterflyVfx(actor, mounted);
  }
  _syncButterflyVfx(actor, mounted) {
    if (!actor) return;
    const list = (Array.isArray(mounted) ? mounted : [mounted]).filter(Boolean);
    // 英雄沿用引擎级实例（旧代码与调试面板都读 this.butterflyVfx）；对手按人物各持一套。
    let vfx = this._butterflyVfxFor(actor);
    if (!vfx && list.length) {
      vfx = new ButterflySwordVfx(this.scene, { quality: this.quality || 'high', glowTrail: WEAPON_TRAIL_VFX });
      if (actor.hero) this.butterflyVfx = vfx; else actor.butterflyVfx = vfx;
    }
    if (!vfx) return;
    // 比较整组模型而不是第一个：双刺左右手互换或重装外观时都要重新绑定。
    // 签名挂在特效实例上，重建实例后天然失效，不会漏绑。
    const signature = list.map(model => model.uuid).join('|');
    if (vfx.bindSignature !== signature) {
      // 按模型逐个给参数：乾坤刀的刀身与刀鞘几何完全不同，不能共用一份。
      vfx.bind(list.length ? list : null, list.map(model => model.userData.butterflyBlade));
      vfx.bindSignature = signature;
    }
    vfx.setVisible(list.length > 0);
  }
  setSpearStyle(style) {
    if (this.networkCombat) return;
    if (!nativeWeaponAppearance('spear', style)) throw new Error('Unknown spear style');
    if (this.hero?.weapon === 'spear') { this.hero.weaponRefined = false; this.hero.weaponAppearance = style; }
    this.spearStyle = style; this.weaponAppearances.spear=style; this._syncSpearStyle(this.hero);
  }
  setWeaponAppearance(weapon, appearance) {
    if (this.networkCombat) return;
    if (!nativeWeaponAppearance(weapon, appearance)) throw new Error('Unknown weapon appearance');
    if (weapon === 'sword') { this.setSwordStyle(appearance); return; }
    if (weapon === 'spear') { this.setSpearStyle(appearance); return; }
    this.weaponAppearances[weapon] = appearance;
  }
  async setWeapon(name) { if (this.networkCombat || !NATIVE_WEAPONS[nativeWeaponFamily(name)] || this.mode === 'story' || this.running && this.hero?.combat.reacting) return; this.weapon = name; if (this.hero) await this._equip(this.hero, name); this._hud(); }
  async switchWeapon() {
    if (this.mode === 'training' && !this.networkCombat) {
      if (!this.running || this.paused || !this.hero || this.hero.dead || this.hero.scriptInputBlocked || this.hero.switchingWeapon) return false;
      this.onEvent?.({ type: 'training-weapon-picker' });
      return true;
    }
    return this._switchInventoryWeapon(this.hero);
  }
  async selectTrainingWeapon(selection) {
    const actor = this.hero;
    const equipped = actor?.weaponId;
    const secondary = actor?.weapon2Id;
    const id = typeof selection === 'number' && selection === secondary ? secondary : styleItemId(selection) ?? NATIVE_WEAPONS[selection]?.weaponId;
    if (this.mode !== 'training' || this.networkCombat || !this.running || !actor || actor.dead ||
        actor.scriptInputBlocked || actor.switchingWeapon || !this.weaponItems?.get(id)?.available) return false;
    if (equipped === id) return true;
    const session = this.sessionRequest;
    actor.switchingWeapon = true;
    try {
      await this._prepareWeapon(id);
      if (this.disposed || session !== this.sessionRequest || this.hero !== actor || actor.dead || !this.running) return false;
      const applied = await this._equip(actor, id);
      if (session !== this.sessionRequest || this.disposed || actor.disposed) return false;
      if (!applied) {
        if (this.weaponItems.get(equipped)?.available) await this._equip(actor, equipped);
        return false;
      }
      if (id === secondary) actor.weapon2Id = equipped;
      this.weapon = selectedWeapon(actor);
      this._hud();
      return true;
    } catch (error) {
      console.warn('演武兵器载入失败', error);
      return false;
    } finally {
      actor.switchingWeapon = false;
    }
  }
  async _prepareWeapon(id){
    const item=this.weaponItems.get(id);if(!item?.available)throw Error('兵器资源不可用');
    for(const name of item.modelIds.map(id=>id.toLowerCase()))if(!this.weaponCache.has(name))this.weaponCache.set(name,this._readWeapon(name).catch(error=>{this.weaponCache.delete(name);throw error;}));
    return Promise.all(item.modelIds.map(name=>this.weaponCache.get(name.toLowerCase())));
  }
  async _switchInventoryWeapon(actor){
    if(this.networkCombat||!actor||!this.running||this.paused||actor.dead||actor.scriptInputBlocked||actor.combat.busy||actor.switchingWeapon)return;
    const next=actor.weapon2Id;if(!this.weaponItems.has(next))return;
    const session=this.sessionRequest,previous=actor.weaponId;actor.switchingWeapon=true;
    try{await this._prepareWeapon(next);if(this.disposed||session!==this.sessionRequest||actor.disposed||actor.dead||actor.weapon2Id!==next||!this.running||this.paused||actor.scriptInputBlocked||actor.combat.busy)return;
      await this._equip(actor,next);actor.weapon2Id=previous;if(actor===this.hero)this.weapon=selectedWeapon(actor);this._hud();
    }catch(error){this._emit('兵器载入失败，保留原装备','info');console.warn(error);}finally{actor.switchingWeapon=false;}
  }
  async _refineWeapon(actor, candidate, valid) {
    if (this.networkCombat || actor.switchingWeapon || actor.combat.busy || actor.guard || !actor.grounded) return false;
    const session = this.sessionRequest, mode = actor.combat.weaponMode;
    actor.switchingWeapon = true;
    try {
      await this._prepareWeapon(candidate.weapon.itemId);
      if (!valid() || session !== this.sessionRequest || this.disposed || !this.running || this.paused ||
          actor.combat.busy || actor.guard || !actor.grounded) return false;
      const applied = await this._equip(actor, candidate.weapon.itemId, { preserveCombat: true, refinement: true });
      if (applied !== true || session !== this.sessionRequest || actor.disposed || actor.dead) return false;
      actor.combat.weaponMode = mode;
      actor.heldPose = null;
      this._hud();
      return true;
    } finally {
      actor.switchingWeapon = false;
    }
  }
  _switchWeaponForMove(actor){
    if(this.networkCombat)return;
    const item=this.weaponItems.get(actor.weapon2Id);
    if(actor.weapon!=='knuckle'||!item?.available)return;
    // 004e3d20 emits actor command0x2c for groups110/111 (412/413).
    // Keep the authored side-step/cancel graph while changing the inventory.
    const previous=actor.weaponId,next=actor.weapon2Id;
    actor.weapon2Id=previous;
    const loading=this._equip(actor,next,{preserveCombat:true}).then(ok=>{
      if(ok===false&&actor.weaponId===previous){actor.weapon2Id=next;if(actor===this.hero)this.weapon=selectedWeapon(actor);}
    }).catch(error=>{console.warn('换兵招式的兵器未能载入',error);});
    if(actor===this.hero)this.weapon=selectedWeapon(actor);
    return loading;
  }
  _clearDroppedWeapons(){this._stopSounds();for(const drop of this.droppedWeapons?.values()||[])drop.root.removeFromParent();this.droppedWeapons?.clear();this.replicaLootDesired=new Map();this.replicaConsumedNames=new Set();this.combatFeedbackEvents=[];this.bloodFeedback?.clear();this.poisonFeedback?.clear();this.slowFeedback?.clear();this.buffFeedback?.clear();this.itemWearables?.clear();this._clearBurstEffects();}
  _clearBurstEffects() {
    if (this.effects) this.effects.length = 0;
  }
  _recordCombatFeedback(event) {
    this.combatFeedbackSerial = (this.combatFeedbackSerial || 0) + 1;
    const entry = { ...event, id: this.combatFeedbackSerial, time: this.matchElapsed || 0 };
    (this.combatFeedbackEvents ||= []).push(entry);
    if (this.combatFeedbackEvents.length > 32) this.combatFeedbackEvents.shift();
    return entry;
  }
  _lootSnapshot(){return {consumed:[...(this.items?.consumedNames||[])],drops:[...(this.droppedWeapons?.values()||[])].filter(drop=>drop.attributes.active).map(drop=>({name:drop.name,weaponId:drop.weaponId,position:drop.root.position.toArray()}))};}
  _combatFeedbackSnapshot(){return (this.combatFeedbackEvents||[]).filter(event=>(this.matchElapsed||0)-event.time<=(event.kind==='rage-burst'?RAGE_BURST.effectTime:.6));}
  _playCombatFeedback(event,local=false,caster=null,age=0){
    const point=v3(...event.point),direction=v3(...event.direction);
    if (event.kind === 'rage-burst') {
      const actor = caster ?? (event.attackerId
        ? [this.hero, ...this.enemies].find(fighter => fighter?.networkId === event.attackerId)
        : null);
      (this.effects ||= []).push({ actor, local, time: event.time, life: RAGE_BURST.effectTime - age });
      this._soundDefinition('Pos367', { all: true, age, position: point });
      if (local) this._emit('爆气', 'info');
      return;
    }
    const impact = {point,direction,guarded:event.guarded,knockdown:event.knockdown,finisher:event.finisher,local};
    let swordHit;
    if (Number.isInteger(event.swordPose) && event.sound?.startsWith('W00')) {
      const actors = [this.hero,...this.enemies];
      const attacker = actors.find(f=>f.networkId===event.attackerId);
      const target = actors.find(f=>f.networkId===event.targetId);
      if (nativeSword(attacker) && target) {
        swordHit = this.swordImpacts?.emit({...impact,attacker,target,poseId:event.swordPose,
          broken:event.swordBreak===true,reacted:event.reacted===true});
      }
    }
    if (!swordHit) this.impactFeedback?.emit(impact);
    this.bloodFeedback?.emit({point,direction,guarded:event.guarded,damage:event.blood?1:0,style:event.bloodStyle});
    if(event.sound)this._soundDefinition(event.sound, { position: point, swordImpact:swordHit?.kind });
  }
  _applyLootState(state){
    if(!state)return;this.droppedWeapons ||= new Map();const consumed=new Set(state.consumed);for(const instance of this.currentMap.props?.instances.values()||[])if(consumed.has(instance.name)){instance.setActive(false);instance.setCollision(false);}
    for (const name of this.replicaConsumedNames || []) {
      if (consumed.has(name)) continue;
      const instance = this.currentMap.props?.instances.get(String(name).toLowerCase());
      if (instance) { instance.setActive(true); instance.attributes.interactive = 1; instance.setCollision(false); }
    }
    this.replicaConsumedNames = consumed;
    this.replicaLootDesired=new Map(state.drops.map(drop=>[drop.name,drop]));
    for(const [name,drop] of this.droppedWeapons)if(!this.replicaLootDesired.has(name)){drop.root.removeFromParent();this.droppedWeapons.delete(name);this.items?.visuals.delete(drop);}
    this.pendingLootLoads ||= new Set();
    for(const drop of state.drops){if(this.droppedWeapons.has(drop.name)||this.pendingLootLoads.has(drop.name))continue;this.pendingLootLoads.add(drop.name);const session=this.sessionRequest;
      this._prepareWeapon(drop.weaponId).then(models=>{const latest=this.replicaLootDesired.get(drop.name);if(this.lootReplica&&!this.disposed&&session===this.sessionRequest&&latest?.weaponId===drop.weaponId)this._spawnDroppedWeapon(drop.weaponId,v3(...latest.position),drop.name,models);}).catch(()=>{}).finally(()=>this.pendingLootLoads.delete(drop.name));
    }
  }
  _spawnDroppedWeapon(id,position,name,templates,owner=null){
    const item=this.weaponItems.get(id);if(!item)return null;
    const root=new THREE.Group(),model=new THREE.Group();root.name=name;root.position.copy(position);root.scale.setScalar(SCALE);root.add(model);
    for(const template of templates)model.add(template.clone(true));this.scene.add(root);
    const drop={name,root,model,source:{properties:{model:item.modelId}},attributes:{active:1,interactive:1,collision:0},dropOwner:owner,weaponId:id,
      setActive(value){this.attributes.active=Number(value);root.visible=!!value;},setCollision(){}};
    this.droppedWeapons.set(name,drop);return drop;
  }
  async dropWeapon(actor=this.hero){
    if(this.networkCombat||!actor||!this.running||this.paused||actor.dead||actor.scriptInputBlocked||actor.combat.busy||actor.switchingWeapon||!this.weaponItems.has(actor.weapon2Id)||this.droppedWeapons.size>=64)return;
    const id=actor.weapon2Id,session=this.sessionRequest;actor.switchingWeapon=true;
    try{const templates=await this._prepareWeapon(id);if(this.disposed||session!==this.sessionRequest||actor.dead||actor.disposed||actor.weapon2Id!==id||!this.running||this.paused||actor.scriptInputBlocked||actor.combat.busy)return;
      const position=actor.root.position.clone();const floor=this._ground(position.x,position.z,position.y+1);if(floor)position.y=floor.point.y+.12;
      this._spawnDroppedWeapon(id,position,`web-drop-${++this.lootSerial}`,templates,actor);actor.weapon2Id=null;this._emit(`丢下${this.weaponItems.get(id).name}`,'info');this._hud();
    }catch(error){this._emit('兵器载入失败，未丢弃装备','info');console.warn(error);}finally{actor.switchingWeapon=false;}
  }
  setInfiniteRage(enabled) {
    this.infiniteRage = enabled === true;
    if (this.infiniteRage && this.hero) this.hero.rage = 100;
    this._hud();
  }
  setMuted(value) {
    this.muted = !!value;
    if (this.muted) this._stopSounds();
    if (!this.muted && this.running) this._unlockAudio();
    if (this.master) this.master.gain.value = this.muted || this.paused ? 0 : .25;
  }
  setQuality(value) {
    this.gpuQueue?.reset();
    this.pictureQuality = pictureQuality(value);
    // Existing VFX, cloth, shadows and light shafts use a two-level switch.
    const lite = this.pictureQuality === 'ultra-low';
    this.quality = lite ? 'low' : this.pictureQuality;
    this.rageVfx?.setQuality(this.quality);
    this.meteorSwordVfx?.setQuality(this.quality);
    for (const actor of [this.hero, ...(this.enemies || [])]) this._butterflyVfxFor(actor)?.setQuality(this.quality);
    this._applyMapPresentation();
    this.renderScale.reset(lite ? 1 : Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1 : 2));
    this.pendingRenderRatio = this.renderScale.ratio;
    this.resize();
  }
  setDamageResolver(resolver) { if (resolver !== null && typeof resolver !== 'function') throw new Error('Damage resolver must be a function or null'); this.damageResolver = resolver; }
  _beginJump(actor,{large=false}={}) {
    if (!actor.grounded || actor.combat.busy) return false;
    const control=this._controlFor(actor),direction=nativeTraversalDirection(control?.keys)||'forward';
    const sequence=NATIVE_JUMP_POSES[direction];
    const pose = actor.combat.data.poses.get(sequence.start);
    if(!pose?.valid)return false;
    // 004cf760 chooses a directional pose;004cf5a0 changes vertical speed
    // and state without reorienting the model. Consume actual look input,
    // but do not snap a keyboard-only jump toward an unrelated camera.
    if(usesPlayerLook(control))applyPlayerLook(actor,control);
    actor.jumpSequence={...sequence,direction,facing:actor.root.rotation.y,ballistic:true};actor.wallEntries=0;actor.wallRun=null;actor.wallKick=null;
    actor.wallJumpReady=true;actor.wallJumpAge=0;
    // 004cf5a0 changes state0 without clearing the previous floor-contact
    // flag+35c; the first free-flight step can retain ground acceleration.
    actor.nativeAirGroundContact=actor.grounded;
    actor.musketAim=false; actor.grounded = false; actor.vy = large?NATIVE_AIR_PHYSICS.largeJumpVelocity:this.hostPhysics.jumpVelocity;
    // 004cf5a0 enters state0 with physical vertical speed; ordinary jump
    // animation must not add its d_base elevation on top of that flight.
    actor.nativeJump=null;
    this.jumpMotion ??= new JumpMotion();
    this.jumpMotion.begin(actor,this.elapsed,this.hostPhysics.gravity);
    actor.combat.play(sequence.start, { force: true }); actor.heldPose = 'jump'; return true;
  }
  _finishJumpCharge(actor,control){
    const charge=control?.jumpCharge;if(!charge)return false;control.jumpCharge=null;
    if(charge.actor!==actor||!this.running||this.paused||actor.dead||actor.disposed||actor.scriptInputBlocked||actor.combat.busy||actor.guard)return false;
    if(usesPlayerLook(control))applyPlayerLook(actor,control);
    const duration=actor.playerControl?Math.max(0,(control.inputTime??charge.time)-charge.time):Math.max(charge.elapsed,(this.elapsed??charge.time)-charge.time);
    control.directionBuffer=[];
    const options={large:duration+1e-9>=NATIVE_JUMP_HOLD_SECONDS};
    return actor.grounded?this._beginJump(actor,options):actor.wallRun?this._beginWallJump(actor,options):this._beginAirWallJump(actor,options);
  }
  _updateJumpCharge(actor,control,dt){
    const charge=control?.jumpCharge;if(!charge)return;
    if(actor.dead||actor.disposed||actor.scriptInputBlocked||actor.guard){control.jumpCharge=null;return;}
    charge.elapsed+=dt;
    // Remote hold duration follows the client's ordered event clock. Host
    // polling delay alone must not turn a short tap into a large jump.
    const elapsed=actor.playerControl?Math.max(0,(control.inputTime??charge.time)-charge.time):charge.elapsed;
    if(elapsed>NATIVE_JUMP_HOLD_SECONDS+1e-9&&!actor.combat.busy)this._finishJumpCharge(actor,control);
  }
  _controlFor(actor) { return actor?.playerControl || (actor?.hero ? this.localControl || this : null); }
  _beginRecoveryRoll(actor,control=this._controlFor(actor)) {
    // 004cdf90 samples held directions in prone state0xb; lateral input has
    // priority. 004cf870 recognizes prone112/113, and 004cbf10 chooses176..179.
    if(!control?.keys||actor?.combat?.reactionPhase!=='down')return false;
    const lateral=Number(control.keys.has('right'))-Number(control.keys.has('left'));
    const forward=Number(control.keys.has('forward'))-Number(control.keys.has('back'));
    const direction=lateral?(lateral>0?'right':'left'):forward?(forward>0?'forward':'back'):null;
    return !!direction&&this._beginRoll(direction,NATIVE_ROLL_POSES[direction],actor,control,{recover:true});
  }
  _beginRoll(direction, poseId, actor = this.hero, control = this._controlFor(actor), {recover=false}={}) {
    if(!this.running||this.paused||!actor||actor.dead||actor.disposed||actor.scriptRemoved||!actor.grounded||actor.wallRun||actor.scriptInputBlocked||actor.scriptCrouched||!control||poseId!==NATIVE_ROLL_POSES[direction])return false;
    if(recover){
      if(actor.combat.actionLocked||actor.combat.reactionPhase!=='down'||![112,113].includes(actor.combat.timeline?.pose.id))return false;
    }else if(actor.combat.busy||!control.keys.has('crouch'))return false;
    if(!actor.combat.data.poses.get(poseId)?.valid)return false;
    if(!actor.combat.play(poseId,{force:recover,motion:true,context:{kind:'roll',direction,poseId,recovery:recover,name:({forward:'向前翻滚',back:'向后翻滚',left:'向左翻滚',right:'向右翻滚'})[direction]}}))return false;
    this._captureActionMomentum(actor);
    if(!recover)actor.root.rotation.y=control.cameraAngle+Math.PI;
    actor.velocity.set(0,0,0);actor.guard=false;actor.heldPose=null;clearPlayerCommands(control,{preserveJump:!recover});
    return true;
  }
  _beginDash(direction,poseId,actor=this.hero,control=this._controlFor(actor)) {
    if(!this.running||this.paused||!actor||actor.dead||!actor.grounded||actor.scriptInputBlocked||actor.guard||actor.combat.busy||!control||control.keys.has('crouch')||poseId!==nativeDashPose(actor.weapon,direction))return false;
    if(!actor.combat.play(poseId,{motion:true,context:{kind:'dash',direction,poseId,name:'闪避'}}))return false;
    this._captureActionMomentum(actor);
    actor.root.rotation.y=control.cameraAngle+Math.PI;actor.velocity.set(0,0,0);actor.guard=false;actor.heldPose=null;control.recoveryAttack=null;
    return true;
  }
  _showCurrentCombatPose(actor) {
    const blend = actor.combat.poseBlend;
    if (blend && actor.character?.setPoseBlend) {
      actor.character.setPoseBlend(blend.from, blend.to, blend.weight);
    } else {
      const { pose, frame } = actor.combat.timeline;
      actor.character?.setPoseFrame?.(pose.source, frame);
    }
  }
  _beginRageBurst(actor, control) {
    if (actor.disposed || actor.scriptRemoved || actor.wallRun || this.elapsed < actor.rageBurstUntil ||
        !canRageBurst({ grounded: actor.grounded, busy: actor.combat.busy, reaction: actor.combat.reactionPhase })) return false;
    const free = actor === this.hero && this.infiniteRage;
    if (!free && (actor.rage || 0) < RAGE_BURST.cost) {
      if (actor === this.hero) this._emit(`爆气需要 ${RAGE_BURST.cost} 点怒气`, 'info');
      return false;
    }
    const poseId = 367;
    const attack = actor.combat.data.poses.get(poseId)?.attacks[0];
    if (!attack) return false;
    if (!actor.combat.play(poseId, {
      force: true, motion: true,
      context: { kind: 'rage-burst', name: '爆气', poseId }
    })) return false;
    this._showCurrentCombatPose(actor);
    if (!free) actor.rage -= RAGE_BURST.cost;
    this._stopSounds(actor);
    actor.rageBurstUntil = this.elapsed + RAGE_BURST.protection;
    actor.hitstop = 0;
    actor.guard = false;
    actor.musketAim = false;
    actor.standingTurn = null;
    actor.heldPose = null;
    actor.actionMomentum = null;
    actor.velocity.set(0, 0, 0);
    clearPlayerCommands(control);

    this.effectContacts?.clearActor(actor);
    this.rageVfx?.clearActor(actor);
    actor.rageBurstContacts = { serial: actor.combat.serial, targets: new WeakSet() };
    this._resolveRageBurstContacts(actor, attack);
    const origin = actor.root.position;
    const event = this._recordCombatFeedback({
      kind: 'rage-burst', point: origin.clone().add(v3(0, .65, 0)).toArray(), direction: [0, 0, 0],
      guarded: false, knockdown: false, blood: false, attackerId: actor.networkId
    });
    this._playCombatFeedback(event, actor === this.hero, actor);
    this._hud();
    return true;
  }
  _resolveRageBurstContacts(actor, attack) {
    const cast = actor.rageBurstContacts;
    if (!cast || !this.running || actor.dead || actor.disposed || actor.scriptRemoved) return;
    const origin = actor.root.position;
    for (const target of [this.hero, ...this.enemies]) {
      if (!target || target === actor || target.dead || target.disposed || target.scriptRemoved ||
          target.team === 0 || nativeSameTeam(actor, target) || this.elapsed < target.rageBurstUntil || cast.targets.has(target)) continue;
      const offset = target.root.position.clone().sub(origin);
      if (Math.abs(offset.y) > RAGE_BURST.height) continue;
      offset.y = 0;
      if (offset.lengthSq() > RAGE_BURST.radius ** 2 || !this.hasScriptLineOfSight(actor, target)) continue;
      const hit = nativeHitSelection(attack, nativeHitAngle(origin, target.root.position, target.root.rotation.y));
      const guarded = !!target.guard;
      const reaction = guarded ? nativeGuardPose(target.weapon, hit.direction, this.combatRandom || Math.random) : hit.poseId;
      if (this.debugTools?.armor?.(target) || !target.combat.react(reaction, { guarded, ...nativeReactionParameters(attack, { guarded }), fromPose: target.character?.capturePose?.() })) continue;
      cast.targets.add(target);
      if (actor.hero && target.trainingAwareness) target.trainingAwareness.lastHitAt = this.matchElapsed;
      this._stopSounds(target);
      target.hitstop = 0;
      target.musketAim = false;
      target.wallRun = null;
      target.wallKick = null;
      target.actionMomentum = null;
      target.velocity.set(0, 0, 0);
      target.heldPose = 'reaction';
      this.effectContacts?.clearActor(target);
      this.rageVfx?.clearActor(target);
      this._showCurrentCombatPose(target);
      clearPlayerCommands(this._controlFor(target));
    }
  }
  _actionFighter(actor, control, name, active = true) {
    if(!actor || !control)return;
    if(['switch','drop','pickup'].includes(name)){if(active){if(name==='switch')return this._switchInventoryWeapon(actor);if(name==='drop')return this.dropWeapon(actor);return this._tryPickupActor(actor);}return;}
    const inputTime=control.inputTime??this.elapsed;
    if(name==='clear'){control.keys.clear();clearPlayerCommands(control);actor.guard=false;actor.musketAim=false;return;}
    if(name==='jump'){
      if(!active){this._finishJumpCharge(actor,control);return;}
      if(!this.running||this.paused||actor.dead||actor.disposed||actor.scriptInputBlocked||actor.combat.busy||actor.guard)return;
      if(!control.jumpCharge){
        if(actor===this.hero)this._unlockAudio();
        control.jumpCharge={actor,time:inputTime,elapsed:0};
        this.jumpMotion ??= new JumpMotion();
        this.jumpMotion.prepare(actor,this.elapsed,control);
      }
      return;
    }
    if (name === 'guard') {
      const held = active && this.running && !this.paused && !actor.dead;
      if(held&&usesPlayerLook(control))applyPlayerLook(actor,control);
      if (held) control.keys.add('guard'); else control.keys.delete('guard');
      if(held)actor.musketAim=false;
      actor.guard = held && !actor.scriptInputBlocked && !actor.wallRun && (actor.grounded||actor.combat.reactionPhase==='guard') && (!actor.combat.busy || actor.combat.reactionPhase === 'guard');
      return;
    }
    if (active && actor.scriptInputBlocked) return;
    if (name === 'crouch') { if(!active)control.traversalTap=null; if (active && this.running && !this.paused) control.keys.add('crouch'); else control.keys.delete('crouch'); return; }
    if (['forward','back','left','right'].includes(name)) {
      if(active&&this.running&&!this.paused&&!actor.dead){
        if(!control.keys.has(name)){
          const crouched=control.keys.has('crouch'),tap=traversalTap(control.traversalTap,{direction:name,time:inputTime,crouched,weapon:actor.weapon,allowed:actor.grounded&&!actor.combat.busy&&!actor.guard&&!actor.musketAim});control.traversalTap=tap.tap;
          const moved=tap.poseId&&(crouched?this._beginRoll(name,tap.poseId,actor,control):this._beginDash(name,tap.poseId,actor,control));
          if(!moved||!crouched)control.directionBuffer=recordNativeDirection(control.directionBuffer||[],{forward:'up',back:'down',left:'left',right:'right'}[name],inputTime,!actor.grounded);
        }
        control.keys.add(name);
      }else control.keys.delete(name);
      return;
    }
    if (!active || !this.running || this.paused || actor.dead) return;
    if(actor===this.hero)this._unlockAudio();
    if (name === 'burst') return this._beginRageBurst(actor, control);
    if (name === 'attack') {
      if (actor.combat.reacting) control.recoveryAttack = { actor, weaponId: actor.weaponId,
        expires: this.elapsed + NATIVE_RECOVERY_INPUT_WINDOW, time: inputTime, air: !actor.grounded,
        buffer: [...control.directionBuffer], held: [...control.keys] };
      else {
        control.recoveryAttack = null;
        if (!this._bufferChainAttack(actor, control)) this._beginAttack(actor);
      }
    }
    else if (name === 'lock' && !actor.musketAim) { this._toggleCombatLock(actor,control); if(actor===this.hero){this.cameraManualUntil = 0;this._hud();} }
  }
  action(name, active = true) {
    if (name === 'revive') return !!(active && this.mode === 'story' && this.missionHost?.beginRevive());
    if (active && name !== 'clear' && this.missionHost?.revive) return;
    if(['switch','drop','pickup'].includes(name)){if(active){if(name==='switch')return this.switchWeapon();if(name==='drop')return this.dropWeapon();this._tryPickupActor(this.hero);this._hud();}return;}
    if (name === 'fury') name = 'burst';
    if(['clear','guard','crouch','forward','back','left','right','attack','jump','lock','burst'].includes(name))return this._actionFighter(this.hero,this._controlFor(this.hero),name,active);
    if (!active || !this.running || this.paused || !this.hero || this.hero.dead || this.hero.scriptInputBlocked) return;
    this._unlockAudio();
    if (name === 'dodge') this._emit('该动作的原版指令与条件正在逆向，当前不使用替代招式', 'info');
    else if (/^pose:\d+$/.test(name)) this.hero.combat.play(Number(name.slice(5)));

  }
  _selectPlayerAttack(f,control,savedInput,stage = null){
    const combat = f.combat, catalog = combat.data?.moveCatalog || NATIVE_MOVE_CATALOG;
    const poseId = stage?.poseId ?? combat.timeline?.pose.id, current = stage?.move ?? combat.currentMove;
    const input = { weapon: f.weapon, weaponMode: stage?.weaponMode ?? combat.weaponMode, includeOtherModes: true,
      air: !f.grounded, buffer: savedInput?.buffer ?? control.directionBuffer,
      held: (savedInput?.held ?? [...control.keys]).map(key => ({ forward: 'up', back: 'down', left: 'left', right: 'right' }[key])).filter(Boolean),
      time: savedInput?.time ?? control.inputTime ?? this.elapsed, poseId, movePoseId: current?.poseId, busy: combat.busy };
    // Some ground attacks (notably spear 562→563) lift the actor before
    // landing. Preserve their ground commands when ACT only offers ground
    // exits. The actual start still requires floor contact.
    const actions = combat.data?.actions;
    if (input.air && input.busy && current?.stance === 'ground' && actions?.links?.get(poseId)?.size &&
        !catalog.some(m => m.weapon === f.weapon && m.stance === 'air' && actions.resolveTransition(poseId, m.poseId) != null)) {
      input.air = false;
      input.buffer = input.buffer.map(event => ({ ...event, air: false }));
    }
    const move = selectNativeMove(catalog, input);
    if (!move || !combat.busy) return move;
    // A command group can enter a named later strike, e.g. 563 + A is
    // 进 (280). Use that name and predecessor for the following input.
    const id = actions?.resolveTransition?.(poseId, move.poseId);
    if (id == null || id === move.poseId) return move;
    return catalog.find(m => m.weapon === move.weapon && m.poseId === id && m.stance === move.stance &&
      m.weaponMode === move.weaponMode && m.rage === move.rage && m.continuationOf?.length) ?? move;
  }
  _bufferChainAttack(f, control) {
    const combat = f.combat, stage = combat.nextComboStage;
    if (!stage || f.disposed || f.scriptRemoved || f.scriptCrouched || f.wallRun) return false;
    const actions = combat.data.actions, prior = control.chainAttack;
    const move = this._selectPlayerAttack(f, control, null, stage);
    // Even an A that is illegal from the next pose can acknowledge the old
    // locked request. Do not let that acknowledgement erase a direction.
    if (prior && prior.serial === combat.serial && prior.expires >= this.elapsed &&
        prior.move.input.length > 1 && move?.input.length === 1) return true;
    if (stage.automatic) {
      // Direct transitions and explicitly authored wind-ups retain priority.
      const direct = this._selectPlayerAttack(f, control);
      if (direct && (actions.resolveTransition(combat.timeline.pose.id, direct.poseId) != null ||
          direct.continuationOf?.includes(combat.currentMove?.poseId))) return false;
    }
    if (!move || move.pending || move.weaponMode && move.weaponMode !== stage.weaponMode ||
        (stage.viaPoseId != null && !move.continuationOf?.includes(stage.poseId)) ||
        actions.resolveTransition(stage.viaPoseId ?? stage.poseId, move.poseId) == null) return false;
    // Keep a single uncommitted press per player, using the native token
    // lifetime on the simulation clock. It cannot reserve rage or an item.
    control.chainAttack = { actor: f, weaponId: f.weaponId, serial: combat.serial, stage, move,
      expires: this.elapsed + NATIVE_RECOVERY_INPUT_WINDOW, viewDelay: control.attackViewDelay };
    control.directionBuffer = [];
    return true;
  }
  _resumeChainAttack(f, control) {
    const input = control.chainAttack, { stage, serial } = input, combat = f.combat;
    if (input.actor !== f || input.weaponId !== f.weaponId || this.elapsed > input.expires ||
        f.scriptInputBlocked || combat.reacting || !combat.busy) {
      control.chainAttack = null;
      return;
    }
    if (combat.serial === serial) return;
    control.chainAttack = null;
    if (combat.serial !== serial + 1 || combat.timeline.pose.id !== stage.poseId ||
        combat.currentMove !== stage.move || combat.weaponMode !== stage.weaponMode || combat.queued != null) return;
    this._beginAttack(f, input, input.move);
  }
  _beginAttack(f, savedInput = null, selectedMove = null) {
    const control=this._controlFor(f);
    // 004cff30 accepts actor states0/1/3/6, excluding wall state2.
    if (f.dead || f.disposed || f.scriptRemoved || f.scriptCrouched || f.wallRun || f.combat.reacting || f.combat.actionLocked || control && f.scriptInputBlocked) return false;
    if(usesPlayerLook(control))applyPlayerLook(f,control);
    const move = selectedMove ?? (control ? this._selectPlayerAttack(f,control,savedInput) : savedInput?.npcMove ?? null);
    // Ordinary shots use the raise/aim state. Rage commands can start from
    // the normal battle camera and show the complete skill animation.
    if (control && f.weapon === 'musket' && !(move?.rage >= 60)) {
      if (!f.musketAim) {
        if (!f.grounded || f.guard || control.keys.has('crouch') || f.combat.busy) return false;
        f.musketAim = true; control.aimPitch = 0; control.cameraAngle = f.root.rotation.y - Math.PI;
        control.locked = null; f.velocity.set(0,0,0);
        f.combat.play(212,{force:true}); f.heldPose = 212; control.directionBuffer = [];
        return true;
      }
      if (f.combat.timeline?.pose.id === 212 && !f.combat.timeline.finished) return false;
    }
    // Free attacks retain the player's chosen facing.
    const target = control ? this._attackTarget(f,control) : f.scriptControl?.attackTarget || this.hero;
    if (f.hero && this.infiniteRage) f.rage = 100;
    if (move?.weaponMode && move.weaponMode !== f.combat.weaponMode) {
      if (f.hero) this._emit(`${move.name}需要${QIANKUN_MODE_NAMES[move.weaponMode]} · 先用${move.weaponMode === 'sheath' ? '↓↓A' : move.weaponMode === 'spear' ? '←A' : '→A'}切换形态并完成收招`, 'info');
      return false;
    }
    if (move?.pending) { if (f.hero) this._emit(move.pending, 'info'); return false; }
    const requiredRage=rageCostFor(f,move);
    if (!(f.hero && this.infiniteRage) && (f.rage || 0) < requiredRage) { if (f.hero) this._emit(`怒气不足 · 需要 ${requiredRage} 点`, 'info'); return false; }
    if (target && (!f.combat.busy || f.combat.currentMove?.kind==='dash') && !savedInput?.npcMove) this._face(f, target.root.position);
    const outgoingSelfCast=f.combat.busy&&f.combat.timeline?.canCancel&&!f.combat.poseBlend
      ?{pose:f.combat.timeline.pose,source:f.combat.timeline.pose.source,frame:f.combat.timeline.frame,serial:f.combat.serial,context:f.combat.currentMove,effectTime:f.combat._effectElapsed}:null;
    const viewDelay=savedInput?.viewDelay ?? control?.attackViewDelay;
    const previousTimeline = f.combat.timeline;
    const accepted = f.combat.attack({ air: !f.grounded, poseId: move?.poseId ?? null, context: move,
      // Input posture is checked when the command is accepted. An ACT-legal
      // queued continuation stays attached to that active predecessor if it
      // lands before the compiled transition frame (e.g. spear282 ->283).
      // Rage and actor lifetime are still checked again at the actual start.
      canStart: command => !f.dead && !f.disposed && !f.scriptRemoved && (!command || (f.hero && this.infiniteRage || (f.rage || 0) >= rageCostFor(f,command)) &&
        ((command.stance === 'air') === !f.grounded || f.combat.busy && command.continuationOf?.includes(f.combat.currentMove?.poseId))),
      onAccept:()=>this._captureActionMomentum(f,{ninja:f.weapon==='ninja'}),
      onStart: command => {
        // Queued ACT transitions start later than the click: use the target's
        // current position at the actual start, rather than a captured position.
        if(control&&!f.musketAim){const current=this._attackTarget(f,control);if(current)this._face(f,current.root.position);}
        if(f.weapon==='sword'&&f.grounded&&!command?.rage&&viewDelay>0)this.networkMeleeHistory?.begin(f,f.combat.serial+1,viewDelay);
        if (!command) return;
        if (f.weapon === 'blade' && advancingBladeSpin(command)) {
          f.bladeCast = !this.networkCombat && f.hero && control?.locked
            ? { groundY:f.root.position.y, yaw:f.root.rotation.y } : null;
        }
        if (command.poseId === SPEAR_PILLAR_POSE_ID || command.poseId === SNOW_POSE) f.actionMomentum = null;
        if (command.poseId === SNOW_POSE) f.snowOrigin=f.root.position.clone();
        if (f.weapon === 'musket' && command.rage >= 60) f.musketAim = false;
        if(command.switchesWeapon)this._switchWeaponForMove(f);
        const rageCost=rageCostFor(f,command);
        f.rage = f.hero && this.infiniteRage ? 100 : Math.max(0, (f.rage || 0) - rageCost);
        if (f.hero) this.onEvent?.({ type: 'move', text: command.name, moveId: command.id, poseId: command.poseId, command: command.command, rageCost });
      }
    });
    if (accepted) {
      if (f.grounded && f.combat.timeline !== previousTimeline) this.actorRenderMotion?.transition(f, .10, this.runMotion?.last(f,previousTimeline));
      // 004cff30 flushes pending parameter18 when an ACT request is accepted
      // into native state2. Early Web buffering alone must not grant the item.
      if(outgoingSelfCast)this._commitNativeSelfItem(f,outgoingSelfCast);
      f.guard = false; f.heldPose = 'attack';
      if (control) {
        if (!savedInput?.stage) control.directionBuffer = [];
        control.recoveryAttack = null;
        control.chainAttack = null;
      }
    }
    return accepted;
  }
  _toggleCombatLock(actor,control){
    if(control.locked){control.locked=null;control.autoLockEnabled=false;}
    else{control.autoLockEnabled=true;control.locked=acquireCombatTarget(actor,[this.hero,...this.enemies],{angle:control.cameraAngle+Math.PI,range:24,minDot:-1,lineOfSight:(a,b)=>this.hasScriptLineOfSight(a,b)});}
    if(actor===this.hero)this._emit(control.locked?'锁定 · '+control.locked.name:control.autoLockEnabled?'自动锁定已开启 · 攻击前方对手':'自由攻击 · Q 重新锁定','lock');
  }
  _attackTarget(actor,control){
    if(control.locked&&!validCombatTarget(actor,control.locked))control.locked=null;
    if(!control.locked&&control.autoLockEnabled!==false&&!actor.musketAim&&!['musket','dart','wheel'].includes(actor.weapon))control.locked=acquireCombatTarget(actor,[this.hero,...this.enemies],{angle:control.cameraAngle+Math.PI,lineOfSight:(a,b)=>this.hasScriptLineOfSight(a,b)});
    return control.locked;
  }
  _nearest(range = Infinity, actor = this.hero) { let best = null; for (const f of [this.hero,...this.enemies]) { if(!f||f===actor)continue; const d = flatDistance(f.root.position, actor.root.position); if (!f.dead && !f.disposed && !f.scriptRemoved && !nativeIsInvisible(f) && !nativeSameTeam(f,actor) && d < range) { range = d; best = f; } } return best; }
  _npcCombatAction(f, target, due, { requested = false, allowed = true, reach = 0, tactics } = {}) {
    if (!target || !allowed || target.dead || target.disposed || target.scriptRemoved || !(tactics?.visible ?? this.hasScriptLineOfSight(f, target))) return;
    if (requested) {
      if (flatDistance(f.root.position, target.root.position) <= reach && !f.combat.busy && this._beginAttack(f)) f.scriptAttackRequested = false;
      return;
    }
    if (!due || !f.npcCombat) return;
    const profile = f.npcCombat.data.profiles[f.weapon];
    if (!nativeNpcInRange(f, target, profile)) { f.npcCombat.guard = false; f.npcCombat.crouch = false; f.guard = false; return; }
    const choice = f.npcCombat.choose(f, { canAttack: () => nativeNpcFacing(f, target, profile), weights: tactics?.weights });
    if (choice.kind === 'attack' && choice.program != null) {
      const move = nativeNpcMove(f, choice.program, this.elapsed);
      const accepted = !!move && this._beginAttack(f, { npcMove: move });
      this.onEvent?.({ type: 'npc-decision', actorId: f.scriptId ?? f.id, kind: 'attack', category: choice.category,
        program: choice.program, poseId: move?.poseId, accepted });
    } else this.onEvent?.({ type: 'npc-decision', actorId: f.scriptId ?? f.id, kind: choice.kind, defense: choice.defense });
    f.guard = f.npcCombat.guard && f.grounded && !f.wallRun && !f.combat.busy;
  }
  _updateFighter(f, dt, tactics) {
    if (f.disposed || f.scriptRemoved) return;
    const control=this._controlFor(f);
    if (f.hero && this.infiniteRage) f.rage = 100;
    if (f.weapon === 'wheel' && f.weaponModel) f.weaponModel.visible = !this.wheels?.hasOwner(f);
    (f.previousPosition ||= v3()).copy(f.root.position);
    const hazards = this.sceneHost?.hazards;
    if (hazards && !f.dead && f.hp > 0) {
      const hit = hazards.contact(f, this.matchElapsed, this.hostPhysics.radius, WALL.bodyHeight);
      if (hit) this._applySceneHazard(f, hit);
      if (f.dead) return;
    }
    updateNativeScriptItems(f, dt, result => this._onFighterItemTick(f, result), { time: this.elapsed });
    // 004affd0 handles periodic-stat death without an attacker/kill award.
    if (!f.dead && f.hp <= 0) this._kill(f, { awardKill: false });
    if (f.dead) { const state = f.combat.update(dt); if (state) f.character.setPoseFrame(state.source, state.frame); f.respawn -= dt; if (f.respawn <= 0) this._placeFighter(f, f.trainingSpawn ?? this.currentMap.spawns[(f.spawnIndex||0)%this.currentMap.spawns.length]); return; }
    if (!tactics && !control && !f.scriptControlled && this.mode === 'training' &&
        !this.networkCombat && !this.missionHost && this.running && !this.hero.dead) {
      tactics = observeTrainingEnemy(this, f);
    }
    const npcDue = !control && f.npcCombat?.advance(dt, f.scriptConfig, {
      hasTarget: tactics?.wasAware ?? !!(f.scriptControl?.attackTarget || f.awarenessTarget), paused: !!f.scriptControl?.paused });
    // Only the two contacting actors pause; mission time, projectiles and
    // other fighters keep running. These short durations are Web feedback.
    if (f.hitstop > 0) { const pause = Math.min(dt, f.hitstop); f.hitstop -= pause; dt -= pause; if (dt <= 1e-7) return; }
    updatePlayerTurn(f,control,dt);
    this._updateJumpCharge(f,control,dt);
    if(control)this._beginRecoveryRoll(f,control);
    let direction = v3(), speed = this.hostPhysics.speed * nativeMovementScale(f);
    if (control && control.recoveryAttack) {
      const input = control.recoveryAttack;
      if (input.actor !== f || input.weaponId !== f.weaponId || this.elapsed > input.expires || input.air !== !f.grounded || f.scriptInputBlocked) control.recoveryAttack = null;
      else if (!f.combat.reacting) { control.recoveryAttack = null; this._beginAttack(f, input); }
    }
    if (control) f.guard = control.keys.has('guard') && !f.scriptInputBlocked && !f.wallRun && (f.grounded||f.combat.reactionPhase==='guard') && (!f.combat.busy || f.combat.reactionPhase === 'guard');
    if (f.combat.reacting || f.combat.actionLocked || f.scriptCrouched || f.combat.busy && ['roll','dash','revive'].includes(f.combat.currentMove?.kind)) {
      if (f.combat.reactionPhase !== 'guard') f.guard = false;
    } else if (control) {
      if (f.scriptInputBlocked) f.guard = false;
      direction = f.scriptInputBlocked ? v3() : this._moveDirection(control);
      if(f.wallRun&&!f.combat.busy)f.root.rotation.y=f.wallRun.facing;
      else if (!f.guard && !f.scriptInputBlocked && validCombatTarget(f,control.locked)) {
        // Dampen the correction during the two advancing sweeps. The
        // victim's alternating hit reactions otherwise whip the blade around.
        const sweeping = f.bladeCast && advancingBladeSpin(f.combat.currentMove);
        if (!holdsAttackHeading(f,control.locked)) this._face(f,control.locked.root.position,sweeping ? dt*.5 : dt);
      }
      else if(!f.grounded&&f.jumpSequence&&!f.combat.busy&&!f.guard){if(usesPlayerLook(control))applyPlayerLook(f,control);}
      else if (!f.combat.busy && !f.guard && (control.keys.has('crouch') || usesPlayerLook(control))) {
        if(usesPlayerLook(control))applyPlayerLook(f,control);
        else this._face(f, f.root.position.clone().add(v3(-Math.sin(control.cameraAngle),0,-Math.cos(control.cameraAngle))),dt);
      }
      else if (direction.lengthSq() > 0 && !f.combat.busy && !f.guard) this._face(f, f.root.position.clone().add(direction), dt);
    } else if (f.scriptControlled) {
      const control = f.scriptControl;
      f.guard = !!(control?.guard || !control?.paused && f.npcCombat?.guard) && f.grounded && !f.wallRun && !f.combat.busy; speed *= Number(control?.speedScale ?? 1) * .68;
      if (control && !control.paused) {
        const target = control.attackTarget, targetAlive = target && !target.dead && !target.disposed;
        const moveTarget = control.moveTarget, reach = f.weaponReach || (f.weapon === 'spear' ? 3.8 : 2.3);
        // Dijkstra/waypoint navigation is a Web adapter. Elevated source links
        // (e.g. sn09 WP7→0) need the same original takeoff as the player; a
        // walking-only follower would fall when the source floors disappear.
        if (moveTarget && Number(f.scriptConfig?.Jump) > 0 && moveTarget.y - f.root.position.y > this.hostPhysics.step + .3 && flatDistance(moveTarget, f.root.position) < 8) this._beginJump(f,{large:moveTarget.y-f.root.position.y>3.3});
        const distance = targetAlive ? flatDistance(target.root.position, f.root.position) : Infinity;
        if (moveTarget && (moveTarget !== target?.root.position || distance > reach + .2)) { direction.copy(moveTarget).sub(f.root.position); direction.y = 0; if (direction.length() > .45) direction.normalize(); else direction.set(0, 0, 0); }
        if (targetAlive && control.canAttack) {
          this._face(f, target.root.position, dt);
          if (distance < reach - .5) { direction.copy(f.root.position).sub(target.root.position); direction.y = 0; direction.normalize(); speed *= .35; }
          this._npcCombatAction(f, target, npcDue, { requested: control.attackRequested, reach: reach + .6 });
        } else if (direction.lengthSq() > 0) this._face(f, f.root.position.clone().add(direction), dt);
      }
    } else if (this.running && !this.hero.dead) {
      const target = tactics ? (tactics.visible && tactics.target) : findNativeEnemy(f, [this.hero], (observer, enemy) => this.hasScriptLineOfSight(observer, enemy));
      if (target) {
        f.guard = (tactics?.support ? tactics.brace : !!f.npcCombat?.guard) && f.grounded && !f.wallRun && !f.combat.busy;
        const delta = target.root.position.clone().sub(f.root.position); delta.y = 0; const distance = delta.length();
        this._face(f, target.root.position, dt); speed *= this.difficulty === 'hard' ? .9 : .68;
        const weaponReach = f.weaponReach || (f.weapon === 'spear' ? 3.8 : 2.3);
        // The visible mesh can be longer than the command table permits.
        // Leave room for braking and circling inside the strict attack range.
        const profile = f.npcCombat?.data?.profiles?.[f.weapon];
        const strike = tactics && profile && !profile.ranged
          ? Math.min(weaponReach, profile.maximumDistance * SCALE - .9) : weaponReach;
        const reach = tactics?.support ? Math.max(4.2, weaponReach + 1.2) : strike;
        if (distance > reach + .2) direction.copy(delta).normalize();
        else if (distance < reach - .45) { direction.copy(delta).normalize().negate(); speed *= .4; }
        if (distance < reach + 3 && !f.combat.busy) {
          const angle = (f.slot || 0) * Math.PI * 2 / this.enemies.length + this.elapsed * .035;
          const slot = target.root.position.clone().add(v3(Math.sin(angle) * reach, 0, Math.cos(angle) * reach)).sub(f.root.position); slot.y = 0;
          if (slot.length() > .7) direction.lerp(slot.normalize(), .55).normalize();
        }
        this._npcCombatAction(f, target, npcDue, { reach: reach + .7, allowed: !tactics?.hold, tactics });
      } else if (tactics) {
        f.guard = false;
        if (f.npcCombat) f.npcCombat.guard = f.npcCombat.crouch = false;
        if (tactics.moveTarget) {
          direction.copy(tactics.moveTarget).sub(f.root.position);
          direction.y = 0;
          direction.normalize();
          this._face(f, tactics.moveTarget, dt);
          speed *= .55;
        } else if (tactics.lookYaw != null && !f.combat.busy) {
          const angle = tactics.lookYaw - f.root.rotation.y;
          f.root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 6);
        }
      }
      if (tactics && !safeTrainingStep(this, f, direction)) direction.set(0, 0, 0);
    }
    if(f.musketAim&&(f.weapon!=='musket'||f.combat.reacting||!f.grounded||f.scriptInputBlocked))f.musketAim=false;
    if(f.musketAim){direction.set(0,0,0);f.root.rotation.y=(control?.cameraAngle??f.root.rotation.y-Math.PI)+Math.PI;}
    if(f.guard)speed*=control?0:.3;
    if(f.musketAim)speed=0;
    if (f.combat.busy) speed = 0;
    this._updateWallTraversal(f,direction,dt);
    if (!f.combat.busy) {
      const current=f.combat.timeline?.pose.id,sequence=f.jumpSequence;
      const startingJump=!f.grounded&&!!sequence&&sequence.start===current&&!f.combat.timeline.finished;
      if(f.wallRun){
        if(current!==f.wallRun.pose)f.combat.play(f.wallRun.pose,{loop:true,force:true});
        f.heldPose=f.wallRun.pose;
      }else if(!f.grounded&&(!f.guard||startingJump)){
        // Native free-flight keeps the current clip until descent<-40
        // native units/s, then initializes directional air. Existing air
        // clips keep their POS clock/link; a ledge is not immediately180.
        const pose=nativeAirPose(current,f.vy);
        if(current!==pose)f.combat.play(pose,{loop:false,force:true});
        else if([152,154,156,158,180].includes(pose))f.combat.timeline.loop=pose===NATIVE_LOCOMOTION.fall;
        f.heldPose=pose;
      }else{
        const pose=this._groundPose(f,control,direction.lengthSq()>0);
        if(f.heldPose!==pose){
          const leavingAttack = f.heldPose === 'attack';
          const movingFromStance = current === f.combat.stance && direction.lengthSq() > 0;
          const fromRun = this.runMotion?.last(f,f.combat.timeline);
          f.combat.play(pose,{loop:true,force:true});
          if (!f.musketAim && !f.guard && (leavingAttack || movingFromStance || fromRun)) {
            const enteringRun = pose === NATIVE_LOCOMOTION.run &&
              usesEnhancedLocomotion(f.character.nativeCharacterId, f.character.appearance);
            const duration = enteringRun ? .195 : fromRun && pose === f.combat.stance ? .165 : .14;
            this.actorRenderMotion?.transition(f, duration, fromRun);
          }
          if(f.musketAim&&pose===212){f.combat.timeline.frame=f.combat.timeline.pose.end;f.combat.timeline.finished=true;}
          f.heldPose=pose;
        }
      }
    }
    const locomotion=f.combat.timeline?.pose.id;
    if(f.grounded&&!f.combat.busy&&!f.guard&&!f.musketAim){
      const stride=nativeStrideSpeed(f.character.nativeCharacterId??0,locomotion);
      if(stride>0){const rate=speed/this.hostPhysics.speed;if(control||locomotion>=145&&locomotion<=148)speed=nativeStrideSpeed(0,locomotion)*rate;f.combat.timeline.playbackRate=speed/stride;}
    }
    const queuedRequest=f.combat._queuedRequest;
    const queuedCastSerial=queuedRequest&&queuedRequest.canStart?.(queuedRequest.context)!==false?f.combat.serial:null;
    const state = f.combat.update(dt, { grounded: f.grounded, projectileReady: !this.wheels?.hasOwner(f), getFacing:()=>f.root.rotation.y }); if (!state) return;
    const training = this.mode === 'training' && !this.networkCombat;
    if(f.hero)this.debugTools?.sampleMove?.(state);
    this.effectContacts?.beginStep(f,state,{training});
    // A held defense is sampled continuously, including the exact frame a
    // hit/attack recovery ends. It must not depend on OS key-repeat or a new
    // touch press while several opponents are attacking.
    if (control && f.grounded && !f.wallRun && !f.combat.busy && !f.scriptInputBlocked && control.keys.has('guard')) f.guard = true;
    const motion = v3();let actionMotion=false;
    for (const segment of state.segments || [state]) {
      if(f.jumpSequence&&!f.jumpSequence.ballistic&&[f.jumpSequence.start,f.jumpSequence.air].includes(segment.poseId)&&f.character.sampleSceneMotion){
        // Consume BOTH takeoff and linked air d_base tracks, at actual POS time.
        // The former host stopped at takeoff, then injected an extra ballistic arc.
        f.nativeJump=null;
        for(const range of segment.frameIntervals||[]){const a=f.character.sampleSceneMotion(segment.source,range.from),b=f.character.sampleSceneMotion(segment.source,range.to);motion.y+=(b.z-a.z)*SCALE;}
      }
      if(segment.authoredMotionScale==null)continue;
      if(segment.consumed>0)actionMotion=true;
      const a = Number.isFinite(segment.facing)?segment.facing:f.root.rotation.y, scale = segment.authoredMotionScale;
      const localX = segment.rootDelta.x * scale;
      let localZ = -segment.rootDelta.y * scale;
      if (localZ > 0 && f.bladeCast && advancingBladeSpin(segment.context) &&
          validCombatTarget(f,control?.locked)) {
        localZ = bladeAdvance(f, control.locked, a, localZ, this.hostPhysics.radius * 2 + .25);
      }
      if(segment.poseId===SNOW_POSE && localZ<0 && f.snowOrigin){
        // Return only as far as the outward step actually travelled before a wall.
        const travelled=(f.root.position.x-f.snowOrigin.x)*Math.sin(a)+(f.root.position.z-f.snowOrigin.z)*Math.cos(a);
        localZ=Math.max(localZ,-Math.max(0,travelled));
      }
      motion.x += Math.cos(a) * localX + Math.sin(a) * localZ;
      motion.z += -Math.sin(a) * localX + Math.cos(a) * localZ;
      motion.y += segment.rootDelta.z * scale;
    }
    // Native animation advances before the actor's motion update (004cc130).
    // All authored recoil/lunges now share floor, wall and hazard checks.
    // The spear vault and kick share one airborne arc. Gravity resumes once
    // the move is interrupted or the authored descent has completed.
    const vault = (state.segments || [state]).some(segment => !segment.blend &&
      segment.poseId === SPEAR_PILLAR_POSE_ID && segment.previousFrame < segment.pose.start + SPEAR_PILLAR_IMPACT_FRAME);
    this._move(f, direction, speed, dt, motion, actionMotion||f.combat.busy, vault && !f.grounded);
    if (f.dead) return;
    // A queued move may turn toward its target during combat.update(). Old
    // attack windows in that same tick still belong to their earlier facing.
    const finalFacing=f.root.rotation.y;
    try{for (const segment of state.segments || [state]) {
      if(Number.isFinite(segment.facing))f.root.rotation.y=segment.facing;
      if (!segment.blend && segment.serial !== f.lastSerial) {
        f.attackHits.clear(); f.lastSerial = segment.serial;
        // Audio belongs to the original EF clock, including projectile windup
        // and reload. Projectile release must not start a second sound track.
        if (segment.context?.kind !== 'rage-burst')
          this._soundDefinition(segment.pose.raw.fields.effectid, { actor: f, age: segment.effectTime || 0,
            swordImpact:this.swordImpacts?.falling(f,segment) ? 'fall' : null });
      }
      // 自研招式的命中音按它自己的落地帧触发，不沿用别的招式的 EF 时间轴。
      if (!segment.blend && segment.pose.id === SPEAR_PILLAR_POSE_ID) spearPillarSoundCue(this, f, segment);
      // A rendered frame can cross several narrow original attack windows.
      // Sample each window's authored frame, keeping its original index and
      // serial so multi-thrusts hit once per window, never once per render.
      if (segment.context?.kind !== 'rage-burst') {
        for (const attack of meleeWindows(segment))this._resolveAttackWindow(f,segment,attack);
      } else if (!segment.blend && f.rageBurstContacts?.serial === segment.serial) {
        // Original367 has one continuous attack window,12293..12300.
        // Keep the Web radial/zero-damage adapter and one hit per target;
        // opponents entering later in that window must still be repelled.
        for (const attack of segment.attacks)this._resolveRageBurstContacts(f,attack);
      }
      // 004ce410 pushes2 to004dc8c0: End-floor(frame)<2. Parameter18
      // applies near the final two source frames, independently of contact.
      // Resolve this host step's attack before committing lethal self damage.
      const armedQueue=segment.serial===queuedCastSerial&&segment.pose.cancels.some(window=>segment.frameIntervals?.some(range=>range.from<=window.end&&range.to>=window.start));
      if(!segment.blend&&(segment.frame>=segment.pose.end-1||armedQueue))this._commitNativeSelfItem(f,segment);
      if(f.dead)break;
    }
    }finally{f.root.rotation.y=finalFacing;}
    if(f.dead){const pose=f.combat.timeline.pose;f.character.setPoseFrame(pose.source,f.combat.timeline.frame);return;}
    if (state.blend && f.character.setPoseBlend) f.character.setPoseBlend(state.blend.from, state.blend.to, state.blend.weight);
    else f.character.setPoseFrame(state.source, state.frame);
    syncSpearPillarMount(f, state);
    if (training) this.effectContacts?.captureTrainingField(f, state.serial);
    this.rageVfx?.sample(f, state, f.combat.fps, { poseReady: state.pose.id !== SPEAR_PILLAR_POSE_ID });
    if (f.nameplate) {
      f.nameplate.quaternion.copy(f.root.quaternion).invert().multiply(this.camera.quaternion);
      // 联机/剧情在建人之后才写 team，角色归属可能这一帧才确定，这里按需重绘。
      this._refreshNameplate(f);
    }
    if (control?.chainAttack) this._resumeChainAttack(f,control);
  }
  _commitNativeSelfItem(actor,state){
    if(['roll','dash'].includes(state.context?.kind)||state.context?.poseId!==state.pose.id||actor.selfItemSerial===state.serial)return null;
    actor.selfItemSerial=state.serial;
    const item=useNativeSelfItem(actor,(actor.combat?.data || this.combatData)?.moveRecords?.get(state.pose.id),(actor.combat?.data || this.combatData)?.itemRecords);
    if(item)this.onEvent?.({type:'self-item',actorId:actor.scriptId??actor.id,poseId:state.pose.id,itemId:item.id,name:item.name,duration:item.duration,refreshed:item.refreshed});
    if(item&&actor.hp<=0){this.rageVfx?.detachOnDeath(actor,state,actor.combat.fps);this._kill(actor,{awardKill:false,deathPose:state.pose.link,deathContext:{...state.context,deathEffectTime:state.effectTime,deathEffectAt:this.matchElapsed}});}
    return item;
  }
  _resolveAttackWindow(actor,segment,window){
    // Projectile release and independent EF clocks retain their existing path.
    const melee=!['dart','musket','wheel'].includes(actor.weapon)&&window.bones.some(bone=>bone!=='effect');
    const frames=melee?nativeAttackFrames(segment,window,2):[clamp(segment.frame,window.start,window.end)];
    // Mixed bone/effect windows need crossed bone frames too. Their separate
    // EF clock is queried once, rather than once per bone sample.
    const effectVolumes=melee&&window.bones.includes('effect')&&frames.length
      ?this.effectContacts?.sample(actor,segment,window,actor.combat?.fps)||[]:undefined;
    // 一个渲染步可能跨过多个源帧；同一目标的重复判定要跨这些帧一起去重。
    const stepStruck = frames.length > 1 ? new Set() : null;
    for(const frame of frames){actor.character.setPoseFrame(segment.source,frame);const state={...segment,frame,attacks:[window]};this._launchNativeProjectiles(actor,state);this._resolveContacts(actor,state,effectVolumes,stepStruck);}
  }
  _resolveContacts(attacker, state, sampledEffectVolumes, carriedStepHits = null) {
    if (!this.running) return;
    const targets = attacker.playerControl ? [this.hero,...this.enemies].filter(f=>f!==attacker&&!nativeSameTeam(f,attacker)) : attacker.hero ? this.enemies.filter(f=>!this.networkCombat||!nativeSameTeam(f,attacker)) : this.mode === 'story' ? [this.hero, ...this.enemies].filter(f => f !== attacker && !nativeSameTeam(f,attacker)) : [this.hero];
    let spinHitFrames = null;
    if (isSustainedSweep(attacker, state.poseId)) {
      if (!attacker.bladeSpinContacts || attacker.bladeSpinContacts.serial !== state.serial) {
        attacker.bladeSpinContacts = { serial: state.serial, frames: new WeakMap() };
      }
      spinHitFrames = attacker.bladeSpinContacts.frames;
    }
    for (const attack of state.attacks) this._resolveSceneContacts(attacker, state, attack);
    for (const attack of state.attacks) {
      const points = [];
      for (const name of attack.bones) {
        if (name === 'weapon' && state.poseId === SPEAR_PILLAR_POSE_ID) {
          const grip = attacker.character.getAttachment('d_wpnR');
          if (grip) for (let i=0; i<=8; i++) {
            const along = THREE.MathUtils.lerp(-SPEAR_PILLAR_TAIL_GRIP,SPEAR_PILLAR_TIP,i/8);
            points.push(grip.localToWorld(v3(0,along,0)));
          }
        }
        else if (name === 'weapon' && attacker.weaponModel) { for (const model of attacker.weaponModels?.length ? attacker.weaponModels : [attacker.weaponModel]) {
          // 沿模型几何长轴采样，覆盖枪尾到枪尖整条兵器；几何缺失时才退回挂点段。
          const shaft = weaponShaftPoints(model, attacker.character);
          if (shaft.length) { points.push(...shaft); continue; }
          const sockets = resolveWeaponSockets(this.rageVfx?.manifest, model.name, attacker);
          const start = sockets?.d_wpnrs || sockets?.d_wpnls, end = sockets?.d_wpnre || sockets?.d_wpnle;
          if (start?.position && end?.position) {
            model.updateWorldMatrix(true, false);
            const world = attacker.character.getWeaponContactMatrix?.(model) ?? model.matrixWorld;
            const from = v3(...start.position).applyMatrix4(NATIVE_TO_MODEL).applyMatrix4(world);
            const to = v3(...end.position).applyMatrix4(NATIVE_TO_MODEL).applyMatrix4(world);
            if ([...from, ...to].every(Number.isFinite)) { for (let i = 0; i <= 8; i++) points.push(from.clone().lerp(to, i / 8)); continue; }
          }
          const box = weaponContactBounds(model); points.push(box.getCenter(v3()), box.min.clone(), box.max.clone());
        } }
        else { const bone = getNativeAttackAttachment(attacker.character, name); if (bone) points.push(bone.getWorldPosition(v3())); }
      }
      const effectVolumes = sampledEffectVolumes ?? (this.effectContacts?.sample(attacker, state, attack, attacker.combat.fps) || []);
      const previous=previousMeleePoints(attacker,state,attack,points);
      const contactGroups = [{ index: attack.index, points, previous, volumes: effectVolumes }];
      const splitStrikes = NATIVE_SPLIT_STRIKES.get(state.poseId);
      if (splitStrikes && effectVolumes.length) {
        // 雷斩的落雷与凤凰羽的剑波都是同一 POS 窗口里的多个原版攻击节点：
        // 每个节点自己建立接触记录，同一目标可以被不同节点先后命中。
        contactGroups[0].volumes = effectVolumes.filter(volume => !volume.strike);
        for (const strike of splitStrikes) {
          const volumes = effectVolumes.filter(volume => volume.strike === strike);
          if (volumes.length) contactGroups.push({ index: `${attack.index}:${strike}`, points: [], volumes });
        }
      }
      // 同一宿主步内，一个目标只能结算一次：刀光面与推进盒会在同一帧
      // 同时罩住目标，原版受击计时器不允许一帧里连扣两次血。
      const stepStruck = carriedStepHits ?? (contactGroups.length > 1 ? new Set() : null);
      for (const group of contactGroups) for (const target of targets) {
        if (!this.running || target.dead || target.disposed || target.scriptRemoved) continue;
        if (stepStruck?.has(target.id)) continue;
        const key = `${group.index}:${target.id}`;
        if (spinHitFrames
          ? state.frame - (spinHitFrames.get(target) ?? -Infinity) < BLADE_SPIN_REHIT_FRAMES - 1e-6
          : attacker.attackHits.has(key)) continue;
        const historic=group.points.length&&this.networkMeleeHistory?.positionAtStrike(attacker,target,state.serial,this.matchElapsed);
        const center = (historic||target.root.position).clone().add(v3(0, 1.35, 0));
        let contact = null, extra = {};
        // 原版 EF 是独立于骨骼的 A/a 节点查询（0056f1d0）：PLANE 刀光/剑气这类
        // 远程波面不该被同一条窗里的武器扫掠抢占，否则剑气挥出去了却只算武器命中。
        // BOX 攻击盒（雷斩 AttackBox）仍与武器共用记录，保持先到先得。
        if (group.volumes.some(volume => volume.shape === 'PLANE')) {
          const effect = this.effectContacts?.contact(group.volumes, target);
          if (effect) { const { point, ...info } = effect; contact = point; extra = info; }
        }
        if (!contact) contact = meleeContact(group.points,group.previous,center);
        if(contact&&historic){
          const origin=attacker.root.position;
          if(this._lineOfSightPositions(origin,historic)&&this.hasScriptLineOfSight(attacker,target))contact=contact.clone().add(target.root.position).sub(historic);
          else contact=null;
        }
        if (!contact) {
          const effect = this.effectContacts?.contact(group.volumes, target);
          if (effect) { const { point, ...info } = effect; contact = point; extra = info; }
        }
        if (!contact || (state.poseId === 554 || state.poseId === SPEAR_PILLAR_POSE_ID || state.poseId === SNOW_POSE) && !this.hasScriptLineOfSight(attacker,target)) continue;
        // A swing already repelled by a burst must not come back as a new
        // hit when protection ends halfway through the same attack window.
        if (!spinHitFrames) attacker.attackHits.add(key);
        if (this._applyNativeHit(attacker, target, state, attack, contact, extra)) {
          stepStruck?.add(target.id);
          if (spinHitFrames) spinHitFrames.set(target, state.frame);
        }
      }
    }
  }
  _applyNativeHit(attacker, target, state, attack, contact, extra = {}) {
    if (!this.running || target.dead || target.disposed || target.scriptRemoved || this.elapsed < target.rageBurstUntil ||
        this.networkCombat&&nativeSameTeam(target,attacker)) return false;
    // Native004f3360 and004f0ee0 share the victim's +858 contact timer.
    if (!extra.musketId && !extra.projectileId) this.wheels?.noteActorContact?.(target);
    target.contacts = (target.contacts || 0) + 1; if (attacker.hero) this.contactHits++;
    if (attacker.hero && target.trainingAwareness) target.trainingAwareness.lastHitAt = this.matchElapsed;
    const raw = { targetValue: attack.targetvalue, targetMove: attack.targetmove, defenseValue: attack.defensevalue, defenseMove: attack.defensemove, attackType: attack.attacktype, targetPose: attack.targetpose, moveRecord: (attacker.combat?.data || this.combatData).moveRecords.get(state.poseId), weaponRecord: attacker.weaponRecord || this.combatData.weaponRecords.get(NATIVE_WEAPONS[attacker.weapon]?.model) };
    // Original POS parser rule 0x30 stores AttackType at record+0x30;
    // 004f3380 packs its six bits, and 004af630 applies the guard branch only
    // when that field is zero. A native nonzero type must bypass guard HP
    // protection. The native branch also protects a held guard from behind;
    // direction chooses its source reaction, not an invented guard cone.
    const raised = !!target.guard && ((attack.attacktype ?? 0) & 0x3f) === 0;
    const sword = nativeSword(attacker) && (state.poseId >= 260 && state.poseId <= 278 ||
      [342,368,369,560,561,SNOW_POSE].includes(state.poseId));
    const basicSword = sword && state.poseId >= 262 && state.poseId <= 264;
    const opening = basicSword && (this.swordGuards ??= new SwordGuards()).contact(attacker,target,state,raised,this.elapsed);
    const swordBreak = opening === 'break';
    const guarded = raised && opening !== 'finish';
    const guardBypassed = !!target.guard && !guarded;
    // 宿仇 P6: keep the first two punches in reach. P0: a successful
    // guard against the bomb recovers quickly. Same-numbered style attacks
    // (especially 太刀 473) retain their own reactions and damage records.
    const punch = attacker.weapon === 'knuckle' && !attacker.weaponProfile && KNUCKLE_RECOIL.get(state.poseId);
    const shortBlock = guarded && attacker.weapon === 'ninja' && state.poseId === 473 && !attacker.weaponProfile;
    const response = punch ? { ...attack, ...punch }
      : shortBlock ? { ...attack, defensevalue:.2 } : attack;
    const reaction = nativeReactionParameters(response, { guarded });
    const capSpinRecoil = !guarded && isSustainedSweep(attacker, state.poseId);
    if (capSpinRecoil) reaction.motionScale = Math.min(reaction.motionScale, BLADE_SPIN_RECOIL_LIMIT);
    const selection = nativeHitSelection(attack, nativeHitAngle(attacker.root.position, target.root.position, target.root.rotation.y));
    const reactionPose = selection.poseId;
    Object.assign(raw, { selectedTargetPose: reactionPose, hitDirection: selection.direction, hitAngle: selection.angle });
    const training = this.mode === 'training' && !this.networkCombat;
    const armored = this.debugTools?.armor?.(target) ?? (training && protectsTrainingCast(target));
    const knockdown = !guarded && !armored && [112, 113].includes(this.combatData.poses?.get(reactionPose)?.link);
    const damageContext = { attack, raw, attacker, target, weapon: attacker.weapon, guarded, poseId: state.poseId };
    const damage = extra.trainingRepelOnly ? 0 : this.damageResolver?.(damageContext);let confirmedDamage=0;
    if (Number.isFinite(damage) && damage >= 0) {
      const hpBefore = target.hp; target.hp = Math.max(0, target.hp - damage);confirmedDamage=hpBefore-target.hp; if (attacker.hero) this.totalDamage += hpBefore - target.hp;
      const nativeResult = damageContext.nativeResult;
      if (nativeResult) target.rage = clamp((target.rage || 0) + (nativeResult.guarded ? nativeResult.victimRage : Math.floor(14 * (hpBefore - target.hp) / 100)), 0, nativeRageMaximum(target));
      // 004af630: guard returns before parameter16; a lethal hit takes the
      // death path. Surviving ordinary hits gain rage before their item effect.
      const attackItem = !guarded && target.hp > 0 && !extra.trainingRepelOnly ? useNativeAttackItem(target, raw.moveRecord, (attacker.combat?.data || this.combatData).itemRecords) : null;
      if (attackItem) {
        raw.attackItem = { id: attackItem.id, name: attackItem.name, refreshed: attackItem.refreshed,
          duration: attackItem.duration, period: attackItem.period, rageBefore: attackItem.rageBefore, rageAfter: attackItem.rageAfter };
        this.onEvent?.({ type: 'attack-item', actorId: target.scriptId ?? target.id, attackerId: attacker.scriptId ?? attacker.id,
          poseId: state.poseId, itemId: attackItem.id, name: attackItem.name, refreshed: attackItem.refreshed });
      }
      if (target.hp <= 0) this._kill(target,{attacker});
      this._emit(swordBreak ? '破防' : guarded ? '格挡' : String(Math.round(damage)), 'hit', damage, contact, { poseId: state.poseId, raw, guarded, guardBypassed, ...(swordBreak && {swordBreak}), knockdown: knockdown && !target.dead, attackerHero: !!attacker.hero, targetHero: !!target.hero, targetName: target.name, ...extra });
    } else { const name = raw.moveRecord?.name || state.pose.label || '兵刃交锋'; this._emit(attacker.hero ? `${name} · 命中` : `${name} · 对手命中`, 'hit', undefined, contact, { poseId: state.poseId, raw, guarded, guardBypassed, damagePending: true, ...extra }); }
    const displayedReaction = guarded ? nativeGuardPose(target.weapon, selection.direction,this.combatRandom||Math.random) : reactionPose;
    let reacted = false;
    if (!armored) {
      target.musketAim = false;
      reacted = this._reactFighter(target, displayedReaction, {
        ...reaction, guarded, knockdown, keepDown: attack.keepDown, keepTrainingField: training
      });
      // 293 的领域判定本身带原版击倒（TargetPose 103）。它不该再叠一脚
      // 人造的击飞冲量，否则目标被推到球体之外，下一次接触要等它走回来。
      if (reacted && extra.trainingField && !guarded && !extra.holdGround) {
        const away = target.root.position.clone().sub(extra.fieldCenter || attacker.root.position).setY(0);
        if (away.lengthSq() < 1e-8) away.set(Math.sin(attacker.root.rotation.y), 0, Math.cos(attacker.root.rotation.y));
        target.actionMomentum?.addScaledVector(away.normalize(), 4.5);
        target.grounded = false;
        target.vy = Math.max(target.vy || 0, 4.5);
      }
    }
    if (training) this.effectContacts?.noteTrainingFieldHit(attacker, target, state);
    const basic = NATIVE_WEAPONS[attacker.weapon]?.basic;
    const finisher = !guarded && !armored && (basic?.length >= 3 && state.poseId === basic.at(-1) ||
      attacker.weapon === 'sword' && state.poseId === 560 && attack.index === 1);
    const direction=target.root.position.clone().sub(attacker.root.position);
    const impact = { point: contact, direction, guarded, knockdown, finisher, local: !!(attacker.hero || target.hero) };
    const swordHit = sword && this.swordImpacts?.emit({ ...impact, attacker, target, poseId:state.poseId, broken:swordBreak, reacted });
    const feedback = swordHit || this.impactFeedback?.emit(impact);
    const prefix = { sword: 'W00', blade: 'W05', spear: 'W07', dagger: 'W01', dart: 'W03', musket: 'W02', wheel: 'W06', qiankun: 'W09', ninja: 'W11', dual: 'W08', hammer: 'W04', knuckle: 'W10' }[attacker.weapon];
    let lift=0;
    const reactionAnimation=this.combatData.poses?.get(reactionPose),sample=target.character?.sampleSceneMotion;
    const force = capSpinRecoil || punch ? reaction.motionScale : attack.targetmove;
    if(reactionAnimation?.valid&&sample){
      const key=`${target.character.nativeCharacterId??0}:${reactionPose}`,cache=this.bloodLiftCache||=new Map();
      if(!cache.has(key)){const origin=sample(reactionAnimation.source,reactionAnimation.start).z;let peak=0;for(let i=1;i<=8;i++){const z=sample(reactionAnimation.source,reactionAnimation.start+(reactionAnimation.end-reactionAnimation.start)*i/8).z-origin;if(Number.isFinite(z))peak=Math.max(peak,z);}cache.set(key,peak*.08);}
      lift=cache.get(key)*Math.max(0,Number(force)||0);
    }
    const bloodStyle=bloodStyleForHit({damage,force,weapon:attacker.weapon,knockdown,lift,reactionPose});
    this.bloodFeedback?.emit({point:contact,direction,guarded,damage:confirmedDamage,style:bloodStyle});
    const actors=[this.hero,...(this.enemies||[])];
    this._recordCombatFeedback({point:contact.toArray(),direction:direction.normalize().toArray(),guarded,knockdown,finisher,
      ...(swordHit && {swordPose:state.poseId,swordBreak,reacted}),blood:!guarded&&confirmedDamage>0,bloodStyle:!guarded&&confirmedDamage>0?bloodStyle:undefined,
      attackerId:actors.find(actor=>actor?.root===attacker.root)?.networkId,targetId:target.networkId,projectile:Number.isInteger(extra.projectileId)?{kind:'dart',id:extra.projectileId}:Number.isInteger(extra.wheelId)?{kind:'wheel',id:extra.wheelId}:undefined,sound:prefix&&Number.isInteger(reactionPose)?`${prefix}${guarded?'GD':'BL'}${String(reactionPose).padStart(3,'0')}`:null});
    if (['sword', 'spear', 'blade', 'dagger', 'dual', 'hammer', 'ninja', 'wheel'].includes(attacker.weapon) && !nativeIsInvisible(attacker)) {
      this._butterflyVfxFor(attacker)?.burst(contact, { guarded, knockdown, camera: this.camera });
    }
    if (feedback) {
      if (attacker.combat && !attacker.dead && !extra.trainingField) attacker.hitstop = Math.max(attacker.hitstop || 0, feedback.hitstop);
      if (!target.dead && !armored) target.hitstop = Math.max(target.hitstop || 0, feedback.hitstop);
    }
    this._soundDefinition(`${prefix}${guarded ? 'GD' : 'BL'}${String(reactionPose).padStart(3, '0')}`, { position: contact, swordImpact:swordHit?.kind });
    this._hud(); return true;
  }
  _reactFighter(actor, pose, { guarded = false, keepTrainingField = false, ...params } = {}) {
    if (actor.dead || pose == null || this.debugTools?.armor?.(actor) || !actor.combat?.react(pose, {
      ...params, guarded, fromPose: actor.character?.capturePose?.()
    })) return false;
    this._stopSounds(actor);
    if (!guarded) actor.guard = false;
    this._captureActionMomentum(actor);
    this.effectContacts?.clearActor(actor, { keepTrainingField });
    actor.heldPose = 'reaction';
    actor.velocity?.set(0, 0, 0);
    this._showCurrentCombatPose(actor);
    const control = this._controlFor(actor);
    if (control) { control.directionBuffer = []; control.chainAttack = null; }
    return true;
  }
  _applySceneHazard(actor, { objectName, amount }) {
    actor.hp = Math.max(0, actor.hp - amount);
    const label = /^D_sn03t/i.test(objectName) ? '地刺' : /^D_ston/i.test(objectName) ? '落石' : '石门';
    this.onEvent?.({ type: 'scene-damage', objectName, actorId: actor.scriptId ?? actor.id, amount,
      ...(actor.hero ? { text: `${label} · 气血 -${amount}` } : {}) });
    if (!actor.hp) {
      actor.environmentDeath = { type: 'machine', object: objectName };
      this._kill(actor, { awardKill: false });
    } else if (!['down', 'recover'].includes(actor.combat.reactionPhase)) {
      actor.musketAim = false;
      this._reactFighter(actor, NATIVE_LOCOMOTION.hit, { motionScale: 0, duration: .2 });
    }
  }
  _onFighterItemTick(actor, result) {
    const poisonBun = result.itemId === 18 && result.amount > 0;
    this.onEvent?.({ type: 'item-tick', actorId: actor.scriptId ?? actor.id, ...result,
      ...(poisonBun && actor.hero ? { text: `毒发 · 气血 -${result.amount}` } : {}) });
    if (poisonBun && result.hpAfter > 0 && !['down', 'recover'].includes(actor.combat.reactionPhase)) {
      actor.musketAim = false;
      this._reactFighter(actor, NATIVE_LOCOMOTION.hit, { motionScale: 0, duration: .2 });
    }
  }
  _updateTrainingFields() {
    if (!this.effectContacts || this.mode !== 'training' || this.networkCombat) return;
    const actors = [this.hero, ...this.enemies];
    for (const actor of actors) {
      const targets = actor.hero ? this.enemies : [this.hero];
      for (const { target, hit, state, attack, repelOnly, holdGround } of this.effectContacts.trainingContacts(actor, targets)) {
        const { point, fieldCenter, ...contact } = hit;
        this._applyNativeHit(actor, target, state, attack, point,
          { ...contact, fieldCenter, trainingField: true, trainingRepelOnly: repelOnly, holdGround });
      }
    }
  }
  _resolveSceneContacts(attacker, state, attack) {
    if ((!this.missionHost && !this.trainingBreakables) || !this.running || !this.currentMap.props) return;
    const objects = (this.currentMap.props.getInstancesNear?.(attacker.root.position.x, attacker.root.position.z, 7, { attack: true }) || [])
      .filter(object => this._acceptsSceneAttack(object));
    if (!objects.length) return;
    const colliders = objects.flatMap(o => o.colliders.map(c => c.collider));
    const nearGate = objects.some(o => this._sceneAttackTarget(o) !== o);
    // Cast through actual original collision triangles toward source attack
    // bones. Contact generation is a host adapter; the scene damage argument
    // follows the independently recovered 004af570 -> OnAttack numeric path.
    const origin = attacker.root.position.clone().add(v3(0, 1.3, 0)), points = [];
    for (const name of attack.bones) {
      if (name === 'weapon' && attacker.weaponModel) {
        for (const model of attacker.weaponModels?.length ? attacker.weaponModels : [attacker.weaponModel]) {
          const box = weaponContactBounds(model);
          points.push(box.min.clone(), box.max.clone(), box.getCenter(v3()));
          if (nearGate) points.push(...weaponShaftPoints(model, attacker.character));
        }
      } else { const bone = getNativeAttackAttachment(attacker.character, name); if (bone) points.push(bone.getWorldPosition(v3())); }
    }
    const contact = hit => {
      const object = this._sceneAttackTarget(hit?.object.userData.nativeSceneInstance);
      if (!object) return;
      const key = `${attack.index}:scene:${object.name}`;
      if (attacker.attackHits.has(key) || !this._acceptsSceneAttack(object)) return;
      attacker.attackHits.add(key);
      this._applySceneAttack({ attacker, object, state, attack, point: hit.point.clone() });
    };
    for (const point of points) contact(this._traceSceneSwing(origin, point, colliders));

    // Re-test only low jars at their own height, keeping the horizontal
    // weapon reach, actual collision mesh and intervening scene geometry.
    if (!points.length) return;
    let blockers;
    for (const jar of colliders) {
      const object = jar.userData.nativeSceneInstance;
      if (!isBreakableJar(object?.name) || attacker.attackHits.has(`${attack.index}:scene:${object.name}`)) continue;
      if (!jar.geometry.boundingBox) jar.geometry.computeBoundingBox();
      const bounds = jar.geometry.boundingBox.clone().applyMatrix4(jar.matrixWorld);
      if (bounds.max.y >= origin.y || bounds.min.y > origin.y - 1 || bounds.max.y < origin.y - 1.5) continue;
      const height = (bounds.min.y + bounds.max.y) / 2;
      const low = origin.clone().setY(height);
      for (const point of points) {
        if (point.y > bounds.max.y + 1.45 || point.y < bounds.min.y - .12) continue;
        const hit = this._traceSceneSwing(low, point.clone().setY(height), [jar]);
        if (!hit) continue;
        blockers ??= this._collisionCandidates(origin.x, origin.z, 7);
        const first = this._traceSceneSwing(low, hit.point, blockers);
        if (first && first.object.userData.nativeSceneInstance !== object && first.distance < hit.distance - .01) continue;
        contact(hit);
        break;
      }
    }
  }
  _traceSceneSwing(origin, point, colliders) {
    const direction = point.clone().sub(origin), length = direction.length();
    if (length < .01) return null;
    const previousFar = this.raycaster.far;
    this.raycaster.set(origin, direction.normalize());
    this.raycaster.far = length + .12;
    try { return this.raycaster.intersectObjects(colliders, false)[0]; }
    finally { this.raycaster.far = previousFar; }
  }
  _sceneAttackTarget(object) {
    return this.sceneHost?.gateTargets?.get(object) ?? object;
  }
  _acceptsSceneAttack(object) {
    const target = this._sceneAttackTarget(object);
    if (Number(target.attributes?.active) === 0 || Number(target.attributes?.interactive) === 0) return false;
    return this.missionHost?.sceneVm?.hasFunction(`${target.name}_OnAttack`) || this.trainingBreakables?.canHit(target)
      || this.trainingBreakables?.sceneHost?.canHit(target);
  }
  _applySceneAttack(context) {
    const { attacker, object, state, projectileId } = context;
    const damage = this.sceneDamageResolver?.(context);
    if (!Number.isFinite(damage) || damage < 0) {
      this.onEvent?.({ type: 'scene-contact', objectName: object.name, attackerId: attacker.scriptId, poseId: state.poseId, projectileId, damagePending: true });
      return;
    }
    const host = this.sceneHost;
    if (host && (this.missionHost || host.canHit(object))) {
      host.sceneItemAttack(object.name, attacker.scriptId ?? 0, damage);
      const side = /^D_([AB])Pdoor(?:01)?$/i.exec(object.name)?.[1];
      if (side && attacker.hero) {
        const remaining = host.sceneVm.getGlobal(`g_i${side}PdoorHP`);
        const friendly = this.missionHost && attacker.team === (side === 'A' ? 1 : 2);
        if (friendly && !host.friendlyGateHint) {
          host.friendlyGateHint = true;
          this._emit('这是己方栅栏，请攻击对面的敌方栅栏', 'info');
        } else if (!friendly) {
          this.onEvent?.({ type: 'hit', attackerHero: true, amount: damage, objectName: object.name, remaining });
        }
      }
      return;
    }
    const outcome = this.trainingBreakables?.hit(object, damage);
    if (!outcome) return;
    this._soundDefinition(outcome.sound, { position: object.root?.position ?? object.position });
    if (outcome.broken) this.onEvent?.({ type: 'scene-break', objectName: object.name, drops: outcome.drops });
  }
  _kill(target, { attacker = null, awardKill = true, deathPose = NATIVE_LOCOMOTION.dead, deathContext = null } = {}) {
    this.swordGuards?.forget(target);
    this.swordImpacts?.forget(target);
    const revivable = this.missionHost?.isReviveAlly?.(target);
    if (revivable) {
      target.hp = 0;
      awardKill = false;
    }
    // The original self-destruct effect survives its caster's death.
    if (!target.dead && deathContext?.poseId !== 468) this._stopSounds(target);
    if(!revivable&&!target.dead&&this.droppedWeapons?.size<64){const id=target.weaponId,item=this.weaponItems?.get(id),templates=item?.modelIds.map(id=>this.weaponCache.get(id.toLowerCase()));
      if(templates?.every(Boolean)){const session=this.sessionRequest,position=target.root.position.clone();Promise.all(templates).then(models=>{if(!this.disposed&&session===this.sessionRequest&&this.droppedWeapons.size<64)this._spawnDroppedWeapon(id,position,`web-drop-${++this.lootSerial}`,models);}).catch(()=>{});}}
    target.wallRun=null;target.wallKick=null;
    target.rageBurstUntil = 0;
    if (target.dead) return; this.stealthFeedback?.clearActor(target); target.dead = true; target.guard = false; target.musketAim=false; target.hitstop = 0; target.respawn = this.mode === 'story' ? Infinity : 3; target.combat.play(this.combatData?.poses?.has(deathPose)?deathPose:NATIVE_LOCOMOTION.dead, { force: true,context:deathContext });
    clearPlayerCommands(this._controlFor(target));
    if (target.hero) {
      this.deaths++;
      if (this.mode === 'story') target.defeatedBy = attacker?.name ?? null;
    } else if (awardKill) this.kills++;
    for(const actor of [this.hero,...this.enemies]){const control=this._controlFor(actor);if(control?.locked===target)control.locked=null;}
  }
  _separateCharacters(dt) {
    const fighters = [this.hero, ...this.enemies].filter(f => !f.dead && !f.disposed && !f.scriptRemoved), diameter = this.hostPhysics.radius * 2 + .25;
    for (let i = 0; i < fighters.length; i++) for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i], b = fighters[j]; if (Math.abs(a.root.position.y - b.root.position.y) > 2) continue;
      let dx = b.root.position.x - a.root.position.x, dz = b.root.position.z - a.root.position.z, distance = Math.hypot(dx, dz);
      if (distance >= diameter) continue;
      if (distance < .001) { const angle = j * 2.4; dx = Math.sin(angle); dz = Math.cos(angle); distance = 1; } else { dx /= distance; dz /= distance; }
      const bothPlayers=!!this._controlFor(a)&&!!this._controlFor(b);
      const correction = Math.min(diameter - Math.min(distance, diameter), dt * 5), aWeight = bothPlayers ? .5 : a.hero ? .08 : b.hero ? .92 : .5, bWeight = 1 - aWeight;
      for (const [f, amount] of [[a, -correction * aWeight], [b, correction * bWeight]]) {
        const p=f.root.position;
        if(terrainWalls(this.currentMap)){
          const before=p.clone();
          this._slideAgainstWorld(p,dx*amount,dz*amount,f.grounded);
          const floor=f.grounded && this._footSupport(p,this._stepHeight(p),.8);
          if(floor)p.y=floor.point.y+FLOOR_CLEARANCE;
          else if(this._sweepLanding(before,p,true))p.copy(before);
        }else{
          if (!this._horizontalBlocked(p, dx * amount, 0)) p.x += dx * amount;
          if (!this._horizontalBlocked(p, 0, dz * amount)) p.z += dz * amount;
        }
      }
    }
  }
  _finish(win) { if (!this.running) return; this.debugTools?.reset(); this._stopSounds(); this.running = false; this.projectiles?.clear('match-end'); this.muskets?.clear(); this.wheels?.clear(); this.keys.clear(); this.traversalTap=null; this.onEnd({ win, kills: this.kills, deaths: this.deaths, damage: this.totalDamage, time: Math.round(this.matchElapsed), nativeData: true, damageVerified: !!this.damageResolver, mode: this.mode, mission: this.missionState, reason: this.storyResult?.reason }); }
  _nameplate(f) {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
    const texture = new THREE.CanvasTexture(canvas);
    const g = new THREE.Group();
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .425), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    g.add(label); g.position.y = 3.1; f.root.add(g); f.nameplate = g;
    f.nameplateCanvas = canvas; f.nameplateTexture = texture;
    this._paintNameplate(f);
  }
  // 联机与剧情脚本都是先建人物、再写 team，所以姓名牌必须能在队伍变化后重新着色，
  // 否则对手会一直顶着创建那一刻的颜色。
  _paintNameplate(f) {
    const canvas = f?.nameplateCanvas, texture = f?.nameplateTexture;
    if (!canvas || !texture) return;
    const { role, color, text: source } = nameplateSpec(f, this.hero);
    const text = this.translate
      ? this.translate(NAMEPLATE_STYLE[role].label)+' · '+(f.networkId ? f.name : this.translate(f.name || ''))
      : source;
    f.nameplateRole = role;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '28px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // 先描深色边再填字：红色名字落在草地或土墙上都还读得清。
    ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,12,10,.82)';
    ctx.strokeText(text, 128, 43, 240);
    ctx.fillStyle = color; ctx.fillText(text, 128, 43, 240);
    texture.needsUpdate = true;
  }
  _refreshNameplate(f) {
    if (!f?.nameplateCanvas || nameplateRole(f, this.hero) === f.nameplateRole) return;
    this._paintNameplate(f);
  }
  _disposeNameplate(f) {
    if (!f?.nameplate) return;
    f.nameplate.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    f.nameplate.removeFromParent();
    f.nameplate = null;
    delete f.nameplateCanvas; delete f.nameplateTexture; delete f.nameplateRole;
  }
  _safeCameraPosition(target, desired) {
    const ray = desired.clone().sub(target), distance = ray.length(); if (distance < 1e-6) return desired.clone();
    ray.multiplyScalar(1 / distance); this.raycaster.set(target, ray); this.raycaster.far = distance;
    const hit = this.raycaster.intersectObjects(this._collisionCandidates(target.x, target.z, distance), false).find(h => h.distance > .001); this.raycaster.far = Infinity;
    // A hard 1.8m floor pushed the camera through walls closer than 1.8m.
    // Keep the ray on this side of the actual surface, including tight corners.
    if (!hit) return desired.clone();
    const safe = Math.max(Math.min(.3, hit.distance * .5), hit.distance - .35);
    return target.clone().addScaledVector(ray, safe);
  }
  _canReachItem(actor, item) {
    const from = actor.root.position.clone().add(v3(0, 1, 0)), to = item.root.position.clone().add(v3(0, .4, 0));
    const direction = to.sub(from), distance = direction.length(); if (distance < .05) return true;
    this.raycaster.set(from, direction.multiplyScalar(1 / distance)); this.raycaster.far = distance;
    const blocked = this.raycaster.intersectObjects(this._collisionCandidates(from.x, from.z, distance + .2), false)
      .some(hit => hit.distance > .05 && hit.distance < distance - .1 && hit.object.userData.nativeSceneInstance !== item);
    this.raycaster.far = Infinity; return !blocked;
  }
  _tickCamera(dt, { directLook: directLookRequested = false } = {}) {
    if (!this.hero || !this.currentMap) return;
    const rig = this.battleCamera ??= new BattleCamera();
    if (this.hero.musketAim && !this.hero.dead && (this.running || this.paused)) {
      rig.reset();
      const control = this._controlFor(this.hero);
      const eye = this.hero.root.position.clone().add(v3(0, NATIVE_MUSKET_PROFILE.originHeight, 0));
      const direction = musketAimDirection(control);
      const yaw = control.cameraAngle;
      const rear = eye.clone().add(v3(Math.sin(yaw) * 4.8, .45, Math.cos(yaw) * 4.8));
      const shoulder = v3(Math.cos(yaw) * 1.65, 0, -Math.sin(yaw) * 1.65);
      rig.previousEye.copy(eye);
      let safe = rig.sweep(this, eye, rear.clone().add(shoulder));
      if (safe.distanceToSquared(eye) < 2.3 ** 2) {
        const opposite = rig.sweep(this, eye, rear.sub(shoulder));
        if (opposite.distanceToSquared(eye) > safe.distanceToSquared(eye)) safe = opposite;
      }
      this.camera.position.copy(safe);
      this.cameraTarget.copy(this.muskets?.aimPoint?.(this.hero, eye, direction) || eye.clone().addScaledVector(direction, 16));
      this.camera.lookAt(this.cameraTarget);
      this.hero.root.visible = true;
      this.cameraFollowY = this.hero.root.position.y;
      return;
    }
    const p = this.hero.root.position, eye = p.clone().add(v3(0, 1.65, 0)), target = eye.clone(); let desired;
    let followArm, frameEnemy;
    // Carry the camera rig with physical ascent/descent before smoothing its
    // framing. Two independent lerps otherwise lag a fast jump by several
    // body lengths, especially with a short camera distance.
    const verticalStep = Number.isFinite(this.cameraFollowY) ? p.y - this.cameraFollowY : 0;
    this.cameraFollowY = p.y;
    if (this.running || this.paused) { this.camera.position.y += verticalStep; this.cameraTarget.y += verticalStep; }
    if (!this.running && !this.paused) {
      if (this.currentMap.menuCamera) {
        target.fromArray(this.currentMap.menuCamera.target); desired = v3().fromArray(this.currentMap.menuCamera.position);
        desired.x += Math.sin(this.elapsed * .04) * .5;
      } else { target.add(v3(-2.8, .1, 0)); desired = p.clone().add(v3(5.2 + Math.sin(this.elapsed * .04) * .25, 3.5, 8.5)); }
    } else {
      const opponent = this.locked;
      if (!opponent) rig.tracking = null;
      // Lock-on and near-wall rendering are browser interaction adapters. They
      // do not alter the original actor pose, hit resolution or scene geometry.
      // Retain attack targeting while holding the Web orbit through guard.
      // The native free-body turn gate is 004cb6c0; freezing this Web orbit
      // during guard is a host framing rule, not the full 004f5fa0 solver.
      // Keep the outbound and return slashes in the same shot. Crossing a
      // locked opponent must not spin the camera twice in half a second.
      const rush=this.hero.combat?.timeline;
      if(rush?.pose.id===SNOW_POSE && rush.frame<=43 && this.hero.snowOrigin){
        const anchor=this.hero.snowOrigin.clone().setY(eye.y);
        target.copy(this._safeCameraPosition(eye,anchor.lerp(eye,.15)));
      } else if (validCombatTarget(this.hero, opponent) && !this.hero.scriptInputBlocked) {
        // Freeze framing relative to the player through a guard. Do not
        // follow a target behind a wall or reveal an invisible opponent.
        if (this.hero.guard || this.paused || holdsAttackHeading(this.hero, opponent)) {
          if (rig.tracking === opponent) frameEnemy = p.clone().add(rig.lockOffset);
        } else if (!nativeIsInvisible(opponent) && this.hasScriptLineOfSight(this.hero, opponent)) {
          frameEnemy = opponent.root.position;
          const delta = frameEnemy.clone().sub(p);
          this.cameraAngle = rig.track(this.cameraAngle, opponent, delta, dt);
        } else rig.tracking = null;
        if (frameEnemy) {
          const focus = rig.lockOffset.clone().add(v3(0, -.3, 0)).multiplyScalar(.25);
          target.add(focus.clampLength(0, Math.min(2.4, this.cameraDistance * .28)));
        }
      } else if (this.running && !this.paused && !opponent) {
        followArm = this.currentMap.followArm;
      }
      desired = target.clone().add(cameraOrbitOffset(this.cameraAngle, this.cameraPitch, this.cameraDistance));
    }
    this.cameraTarget.lerp(target, 1 - Math.exp(-dt * 8));
    const hasLiveLock = this.locked && !this.locked.dead && !this.locked.disposed;
    const directLook = this.running && !this.paused && !hasLiveLock && (directLookRequested || this.mouseLook?.locked || this.pointer?.moved);
    if (directLook || followArm) {
      // Follow translation smoothly, but apply the sampled mouse orbit in this
      // render frame. Position lerp here added ~100ms of angular chase/drag.
      desired = this.cameraTarget.clone().add(cameraOrbitOffset(this.cameraAngle, this.cameraPitch, this.cameraDistance));
    }
    const paddedGeometry = followArm?.(this.cameraTarget, desired, dt);
    if (this.running || this.paused) {
      rig.update(this, eye, desired, directLook || followArm, frameEnemy, dt, paddedGeometry);
      return;
    }
    rig.reset();
    const safe = this._safeCameraPosition(this.cameraTarget, desired);
    this.camera.position.lerp(safe, 1 - Math.exp(-dt * 10));
    this.camera.position.copy(this._safeCameraPosition(this.cameraTarget, this.camera.position));
    this.camera.lookAt(this.cameraTarget);
    this.hero.root.visible = true;
  }
  _hud() {
    if (!this.hero) return; const f = this.hero, target = this.locked&&!nativeIsInvisible(this.locked) ? this.locked : (this.running ? this._nearest(18) : null), b = this.currentMap?.bounds;
    let enemy = null;
    if (target) {
      const delta = target.root.position.clone().sub(f.root.position), view = this.camera.getWorldDirection(v3()); view.y = 0; view.normalize();
      const right = v3(-view.z, 0, view.x);
      enemy = { name: target.name, hp: target.hp, maxHp: target.maxHp, reaction: target.combat?.reactionPhase ?? null, distance: delta.length(), bearing: Math.atan2(delta.dot(right), delta.dot(view)) };
    }
    const item = this.running ? this.items?.peek(f, this.networkCombat ? 'network' : this.mode) : null;
    const pickup = item ? { name: item.name, heal: item.heal, description:item.description, fullReason:item.fullReason, full: item.full, distance: item.distance, objectName: item.objectName } : null;
    const statuses = (f.networkItemStatuses || f.scriptItems || []).map(nativeItemStatusSnapshot);
    this.onUpdate({ grounded: !!f.grounded, musketAim:!!f.musketAim, infiniteRage: !!this.infiniteRage, characterAppearance: f.character.appearanceStatus, pickup, statuses, inputBlocked: !!f.scriptInputBlocked, hp: f.hp, maxHp: f.maxHp, playerReaction: f.networkReactionPhase??f.combat.reactionPhase, rage: f.rage, hits: this.contactHits, kills: this.kills, deaths: this.deaths, time: this.matchElapsed, enemy, combo: f.combat.attacking ? f.combat.combo : 0, moveName: f.combat.busy ? f.combat.currentMove?.name : null, moveCommand: f.combat.busy ? f.combat.currentMove?.command : null, queuedMoveName: this.networkCombat&&this.lootReplica?f.networkQueuedMoveName??null:f.combat.queuedMove?.name||null, locked: !!this.locked, position: { x: f.root.position.x, z: f.root.position.z }, enemies: this.enemies.filter(e => !e.dead && !e.scriptRemoved && !nativeSameTeam(e,f) && e.team !== 0 && !nativeIsInvisible(e)).map(e => ({ x: e.root.position.x, z: e.root.position.z })), allies: this.enemies.filter(e => !e.dead && !e.scriptRemoved && nativeSameTeam(e,f)).map(e => ({ x: e.root.position.x, z: e.root.position.z })), weapon: selectedWeapon(f), weaponId: f.weaponId, weaponName: f.weaponName, weaponAppearance:f.weaponAppearance||'original', weapon2Name:this.weaponItems?.get(f.weapon2Id)?.name||null, weaponMode: f.combat.weaponMode, mission: this.missionState, paused: this.paused, mapBounds: b ? { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z } : null, native: { pose: f.combat.timeline?.pose.id, source: f.character.source, frame: f.character.frame, contacts: this.contactHits, damagePending: !this.damageResolver, hpSourcePending: !f.hpSourceVerified, physicsPending: true, sceneDamagePending: this.mode === 'story' && !this.sceneDamageResolver, projectilePending: false, projectileSpecialsPending: true, projectilePhysics: NATIVE_DART_PROFILE.provenance.flight, projectiles: this.projectiles?.size || 0, missionVmPending: this.mode === 'story' ? !this.missionHost?.started : false } });
  }
  _emit(text, type = 'info', amount, point, extra = {}) { const p = point?.clone().project(this.camera); this.onEvent({ text, type, amount, x: p ? (p.x + 1) / 2 : undefined, y: p ? (1 - p.y) / 2 : undefined, ...extra }); }
  _resetWorldClock() {
    this.framePacer?.reset();
    this.menuPacer?.reset();
    this.pendingFrameSeconds = this.pendingWorldMs = 0;
    this.gpuQueue?.reset();
    this.simulationClock?.reset();
    this.actorRenderMotion?.reset();
    this.clock?.getDelta();
    this.frameMeter?.reset();
  }
  _advanceWorld(seconds) {
    this.simulationClock ||= new FixedStepClock();
    if (!this.hero || this.paused || this.disposed) { this.simulationClock.reset(); return; }
    this.simulationClock.advance(seconds, dt => {
      if (!this.hero || this.paused || this.disposed) return false;
      // Guests already interpolate the host's snapshots in NetworkReplicaMotion.
      if (this.running && !this.lootReplica) {
        this.actorRenderMotion ??= new ActorRenderMotion();
        this.actorRenderMotion.capture(this.hero);
        for (const actor of this.enemies || []) this.actorRenderMotion.capture(actor);
      }
      this._stepWorld(dt);
      return !this.paused && !this.disposed;
    });
  }
  _stepWorld(dt) {
    this.debugTools?.step(dt);
    this.elapsed += dt;
    this.items?.prepareWorld?.(dt);
    if (this.running) this.missionHost?.update(dt); this.currentMap.props?.update(dt); this.currentMap.update?.(dt, this.camera);
    this.trainingBreakables?.update();
    if (this.running) this.trainingBreakables?.sceneHost?.update(dt);
    if (this.running) {
      this.matchElapsed += dt;
      this._updateFighter(this.hero, dt);
      const tactics = prepareTrainingTactics(this);
      for (const f of this.enemies) {
        if (!this.running) break;
        this._updateFighter(f, dt, tactics?.get(f));
      }
      this._separateCharacters(dt);
      if (this.running) { this._updateTrainingFields(); this.projectiles?.update(dt); this.wheels?.update(dt); }
    }
    else { const state = this.hero.combat.update(dt); if (state) this.hero.character.setPoseFrame(state.source, state.frame); }
    this._updateLoot();
    this.updateAccum += dt; if (this.updateAccum > .08) { this.updateAccum = 0; this._hud(); }
  }
  _updatePresentation(dt,airPreview,clothReset=false) {
      const actors = [this.hero, ...this.enemies];
      this.stealthFeedback?.update(actors,this.hero);
      this.items?.updateVisuals(this.elapsed);
      this.weather?.update(dt, this.hero?.root.position);
      if (this.running) {
        this.runMotion ??= new RunMotion();
        const time = this.elapsed + (this.simulationClock?.accumulator ?? 0);
        for (const actor of actors) {
          if (actor!==airPreview) this.runMotion.apply(actor,false,dt);
          this.jumpMotion?.apply(actor,time);
        }
      }
      // Run cosmetic springs once, after final body motion and separation.
      for (const actor of actors) if(actor?.root.visible&&!actor.disposed)actor.character.updateSecondaryMotion?.(dt,{
        groundY:actor.grounded?actor.root.position.y:undefined,freezeEyes:actor.dead,
        clothCamera:actor===this.hero?null:this.camera,clothLow:this.quality==='low'||mobileGraphics,clothReset,
        shoeGround:actor===airPreview?undefined:this._shoeGround(actor)
      });
      const feedbackStep=this.paused?0:dt;
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const effect = this.effects[i];
        // The fixed world clock can advance farther than the render step after a hitch.
        const remaining = RAGE_BURST.effectTime - (this.matchElapsed - effect.time);
        effect.life = Math.max(0, Math.min(effect.life - feedbackStep, remaining));
        if (!effect.life) this.effects.splice(i, 1);
      }
      this.impactFeedback?.update(feedbackStep,this.camera);
      this.swordImpacts?.update(feedbackStep, position => this._soundDefinition('Pos098',{position,swordImpact:'land'}));
      this.bloodFeedback?.update(feedbackStep,this.camera,this.renderer?.domElement?.height||900);
      this.poisonFeedback?.update(feedbackStep,actors);
      this.slowFeedback?.update(feedbackStep,actors);
      this.buffFeedback?.update(feedbackStep, actors, this.hero);
      this.itemWearables?.update(actors, this.hero);
      this.rageVfx?.update(feedbackStep, this.camera, this);
      this._updateWeaponVisuals(feedbackStep, this.elapsed + (this.debugTools?.visualOffset || 0));
  }
  _updateWeaponVisuals(dt, time, allowPaused = false) {
      if (this.paused && !allowPaused) return;
      this.collectionWeapons?.update(time);
      if (!this.frostVfx && this.frostMaterials?.size) {
        this.frostVfx = new FrostVfx();
        this.scene.add(this.frostVfx.mesh);
      }
      const actors = [this.hero,...this.enemies];
      const darts = this.projectiles?.active || [];
      const wheels = this.replicaProjectiles?.butterflyWheels() ?? this.wheels?.active ?? [];
      // 飞轮离手时手模隐藏，电弧与环绕蝶群跟随飞行副本，回收后再挂回手模。
      // 指定对手也可能带蝴蝶飞轮皮肤，所以每个角色各自检查。
      for (const actor of actors) {
        const held = actor?.weaponModel;
        // The changing phantom weapon takes the dagger's place. On a link,
        // interrupt or finish only the live graph controls the held mesh.
        if (actor?.weaponSelection === 'feng-an' && held)
          held.visible = !this.rageVfx?.actors?.get(actor)?.fengForm;
        if (actor?.weapon !== 'wheel' || !held?.userData?.butterflyBlade) continue;
        const flight = wheels.find(shot => shot.owner === actor && shot.visual?.userData?.butterflyBlade);
        const target = flight?.visual ?? (held.visible ? held : null);
        if (target !== this._butterflyVfxFor(actor)?.sword) this._syncButterflyVfx(actor, target);
      }
      if (!this.butterflySweep && (actors.some(a=>a?.weaponModel?.userData?.butterflyBlade) ||
          darts.some(shot=>shot.visual?.userData?.butterflyBlade) ||
          wheels.some(shot=>shot.visual?.userData?.butterflyBlade))) this.butterflySweep = new ButterflySweep(this.scene);
      const ice = this.frostVfx, butterflies = this.butterflySweep;
      const liuliModels = [];
      if (ice || butterflies) {
        ice?.begin(time, this.quality === 'low');
        butterflies?.begin(time, this.quality === 'low');
        for (const actor of actors) {
          const visual = actor?.weaponModel?.userData;
          if (!(visual?.frozen || visual?.butterflyBlade) || !actor.root.visible || actor.dead ||
              actor.disposed || actor.scriptRemoved || nativeIsInvisible(actor)) continue;
          const {timeline, attacking, reacting} = actor.combat;
          const sweeping = visual.butterflyBlade && timeline?.pose?.drags?.some(
            drag => timeline.frame >= drag.start && timeline.frame < drag.end + 1);
          const swinging = !!(attacking || actor.musketAim || sweeping) && !reacting;
          for (const model of actor.weaponModels || []) {
            if (actor.weapon==='qiankun' && model===actor.weaponModel && actor.qiankunSheathWeight>.82) continue;
            if (hasLiuliEffect(model)) liuliModels.push(model);
            if (visual.frozen) ice?.emit(model, model.id, swinging);
            else butterflies?.emit(model, swinging);
          }
        }
        for (const shots of [darts, wheels]) for (const shot of shots) {
          if (!shot.visual || nativeIsInvisible(shot.owner)) continue;
          if (shot.visual.userData?.frozen) ice?.emit(shot.visual,shot.id,true,true);
          else butterflies?.emit(shot.visual,true,true);
        }
        ice?.end();
        butterflies?.end();
      }
      if (liuliModels.length) this.liuliSpearVfx ??= new LiuliSpearVfx();
      this.liuliSpearVfx?.update(this.scene, liuliModels, time, this.quality==='low');
      // Cosmetic only: scene siblings follow the rendered hand matrices without
      // touching mesh bounds, original sockets, reach or damage/hitbox records.
      const meteorActors = actors.filter(actor => actor && !actor.disposed && !nativeIsInvisible(actor));
      if (meteorActors.some(actor => actor.weaponModel?.userData.meteorBlade)) this.meteorSwordVfx ||= new MeteorSwordVfx(this.scene,{quality:this.quality});
      this.meteorSwordVfx?.update(dt,{actors:meteorActors,camera:this.camera});
      for (const actor of actors) {
        const vfx = this._butterflyVfxFor(actor);
        if (!vfx) continue;
        vfx.update(dt, {
          attacking: !!actor.combat?.attacking,
          visible: !!actor.root?.visible && !actor.dead && !nativeIsInvisible(actor),
          camera: this.camera,
          // 主手实例驱动的是刀身：乾坤刀入鞘后刀身整根在鞘里，特效要收掉，
          // 副手实例（刀鞘）不受影响，继续通电。
          sheathed: actor.weapon === 'qiankun' ? actor.qiankunSheathWeight || 0 : 0
        });
      }
      for (const actor of actors) if (actor?.phoenixSpear?.visible) actor.phoenixSpear.userData.update(time);
  }
  _presentNativePickup(actor, cue) {
    const local = actor === this.hero;
    if (!local && nativeIsInvisible(actor)) return;
    this._soundDefinition('getitem', { position: actor.root.position });
    this.rageVfx?.playItem(actor,'getitem');
    this.buffFeedback?.playPickup(actor,cue?.effect);
    if (local && cue?.text) this._emit(cue.text,'pickup');
  }
  _tryPickupActor(actor){if(this.running&&!this.paused&&!this.lootReplica&&actor&&actor.grounded!==false&&!actor.dead&&!actor.combat.busy&&!actor.guard)return this.items?.tryPickup(actor, this.networkCombat?'network':this.mode);}
  _updateLoot(){if(this.running&&!this.paused&&!this.lootReplica)for(const actor of [this.hero,...this.enemies])if(actor&&this._controlFor(actor)&&actor.grounded)this._tryPickupActor(actor);}
  // Keep the loading screen responsive while the desktop GPU receives large
  // images. Traverse the active scene only, including props outside the first
  // camera frustum that will otherwise upload on the player's first turn.
  async prepareDesktopFrame(isCurrent) {
    const nextFrame = () => new Promise(requestAnimationFrame);
    const current = () => isCurrent() && !this.disposed && this.running;
    const textures = new Set();
    const collect = t => {
      if (t?.isTexture && t.version && (t.image?.decode || t.image?.getContext)) textures.add(t);
    };
    this.scene.traverseVisible(({material}) => {
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) {
        if (!m?.visible) continue;
        for (const value of Object.values(m)) collect(value);
        if (m.uniforms) for (const uniform of Object.values(m.uniforms)) collect(uniform?.value);
      }
    });
    await nextFrame();
    // Allow two decodes to overlap, without expanding the entire map to RGBA.
    const pixels = t => t.image.width * t.image.height;
    const pending = [...textures].sort((a,b) => pixels(b) - pixels(a)).values();
    const upload = async () => {
      let started = performance.now();
      for (const texture of pending) {
        if (!current()) return;
        await uploadDesktopTexture(this.renderer, texture, current);
        if (performance.now() - started >= 8) {
          await nextFrame();
          started = performance.now();
        }
      }
    };
    await Promise.all([upload(), upload()]);
    if (!current()) return;
    this.pendingRenderRatio = this.renderScale.startDesktop(this.canvas.clientWidth, this.canvas.clientHeight);
    this.resize();
    // Prime the actual material variants and opening effects with no gameplay
    // ticks. Restore temporary joints exactly as in a regular frame.
    for (let pass = 0; pass < 2; pass++) {
      try {
        this._updatePresentation(0);
        this._renderScene();
      } finally {
        this.jumpMotion?.restore();
        this.runMotion?.restore();
      }
      await nextFrame();
      if (!current()) return;
    }
    this._resetWorldClock();
  }
  _renderScene() {
    if (this.renderSizePending) this._applyRenderSize();
    this.currentMap?.prepareRender?.(this.camera, this.quality, this.hero);
    const render = () => this.godRays && this.quality !== 'low' && this.currentMap && !this.currentMap.enhanced
      ? this.godRays.render(this.scene,this.camera,this.sceneKeyLight) : this.renderer.render(this.scene,this.camera);
    if (this.debugTools?.flying || !this.effects?.length) return render();
    const cameraY = this.camera.position.y;
    try {
      // One short local kick, independent of how many opponents are hit.
      const kick = this.effects.reduce((largest, effect) => {
        const age = RAGE_BURST.effectTime - effect.life;
        return effect.local && age < .14
          ? Math.max(largest, Math.sin(age * 85 + .8) * .035 * Math.exp(-age * 22))
          : largest;
      }, 0);
      this.camera.position.y += kick;
      return render();
    } finally {
      this.camera.position.y = cameraY;
    }
  }
  _frame(timestamp) {
    if (this.disposed) return; this.raf = requestAnimationFrame(this._frame);
    // Static menu shell needs no world updates or WebGL submissions. Reset the
    // clocks so returning to combat never accumulates menu time as catch-up work.
    if (this.menuIdle) { this.clock.getDelta(); this.simulationClock.reset(); return; }
    // Keep input, simulation and network state current even on skipped draws.
    // Camera, effects and the frame meter advance only on a presented frame.
    const started = performance.now();
    const delta = this.clock.getDelta();
    this._advanceWorld(delta);
    const seconds = (this.pendingFrameSeconds || 0) + delta;
    const pacer = this.running ? this.framePacer : this.menuPacer;
    if (pacer && !pacer.shouldRender(timestamp)) {
      this.pendingFrameSeconds = seconds;
      this.pendingWorldMs = (this.pendingWorldMs || 0) + performance.now() - started;
      return;
    }
    const workStart = started - (this.pendingWorldMs || 0);
    this.pendingFrameSeconds = this.pendingWorldMs = 0;
    const dt = Number.isFinite(seconds) ? Math.max(0, Math.min(.05, seconds)) : 0;
    const motion = this.running && !this.paused && !this.lootReplica ? this.actorRenderMotion : null;
    let worldEnd, cameraEnd;
    try {
      if (motion) {
        const clock = this.simulationClock;
        motion.apply([this.hero, ...(this.enemies || [])], clamp(clock.accumulator / clock.step, 0, 1));
      }
      // A final snapshot can pause the match before the last presentation pass.
      if (this.hero && this.paused && (this.buffFeedback?.visible || this.itemWearables?.visible)) {
        const actors = [this.hero, ...this.enemies];
        this.buffFeedback?.update(0, actors, this.hero);
        this.itemWearables?.update(actors, this.hero);
      }
      // The network clock follows wall time even when cosmetic physics is capped.
      if (this.hero && !this.paused) this._updatePresentation(dt,undefined,seconds>.12,seconds);
      else if (this.running && this.hero) {
        for (const actor of [this.hero,...this.enemies]) if(actor.root.visible&&!actor.disposed) {
          this.runMotion?.apply(actor,true);
          this.jumpMotion?.apply(actor,this.elapsed,true);
          const ground=this._shoeGround(actor);
          if(ground)actor.character.updateSecondaryMotion(0,{shoeGround:ground,groundY:actor.root.position.y,freezeEyes:true});
        }
      }
      worldEnd = performance.now();
      if (!this.debugTools?.frame(dt)) this._tickCamera(dt);
      this.currentMap?.cameraOcclusion?.update(this.camera, this.hero?.root.position, dt,
        this.running && !this.hero?.dead && !this.debugTools?.flying && this.hero?.root.visible);
      if (!this.paused && this.soundPlayback?.groups.size) {
        this.camera.updateMatrixWorld();
        this.soundPlayback.updateSpatial();
      }
      cameraEnd = performance.now();
      const offset = !this.debugTools?.flying && this.impactFeedback?.cameraOffset;
      if (offset) this.camera.position.add(offset);
      try {
        if (this.swordImpacts) this.swordImpacts.render(this, () => this._renderScene());
        else this._renderScene();
      } finally {
        if (offset) this.camera.position.sub(offset);
      }
    } finally {
      this.jumpMotion?.restore();
      this.runMotion?.restore();
      motion?.restore();
    }
    const ended = performance.now();
    const foreground = this.running && !this.paused && !globalThis.document?.hidden;
    if (this.gpuQueue && foreground) this.gpuQueue.sample(ended);
    const stats = this.frameMeter?.sample(Number.isFinite(timestamp) ? timestamp : started, { foreground, cpu: ended - workStart, world: worldEnd - workStart, camera: cameraEnd - worldEnd, render: ended - cameraEnd });
    if (stats) {
      this.frameOverlay?.update(stats, this.renderer);
      const previous = this.pictureQuality === 'ultra-low' ? this.renderScale.ratio : this.renderer.getPixelRatio();
      const ratio = this.renderScale?.update(stats, foreground, this.gpuQueue?.takePressure(), pacer?.limit);
      if (ratio && Math.abs(ratio - previous) > .001) { this.pendingRenderRatio = ratio; this.resize(); }
    }
  }
  _bind() {
    const bind = (el, name, fn, options) => { el.addEventListener(name, fn, options); this._listeners.push(() => el.removeEventListener(name, fn, options)); };
    bind(document, 'visibilitychange', () => this._resetWorldClock());
    if (this.gpuQueue) bind(this.canvas, 'webglcontextlost', () => this.gpuQueue.reset());
    const acceptsInput = () => this.running && !this.menuIdle && !this.paused && !document.querySelector('dialog[open]');
    this.keyboard = bindKeyboard(window, { bindings: defaultBindings(), enabled: () => acceptsInput() && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName), action: (name, down) => this.action(name, down),onReset:()=>this.action('clear',false) });
    this._listeners.push(() => this.keyboard.dispose());
    this.mouseLook = createMouseLook(this.canvas, { active: acceptsInput, move: (dx, dy) => turnMouseCamera(this, dx, dy), action: (name, down) => this.action(name, down),onReset:()=>this.action('clear',false), onUnlock: () => this.onEvent({ type: 'pointer-unlock' }), onError: () => this.onEvent({ type: 'pointer-error', text: '鼠标锁定未成功，请点击游戏画面重试；也可继续使用键盘操作。' }) });
    this._listeners.push(() => this.mouseLook.dispose());
    bind(window, 'blur', () => this.releaseInput());
    bind(this.canvas, 'contextmenu', e => e.preventDefault());
    bind(this.canvas, 'pointerdown', e => { this._unlockAudio(); if(this.mouseLook.pointerDown(e))return; this.pointer = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, button: e.button, moved: false }; this.canvas.setPointerCapture?.(e.pointerId); if (e.button === 2) this.action('jump'); });
    bind(this.canvas, 'pointermove', e => { if(this.mouseLook.locked)return; const p = this.pointer; if (!p || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return; if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 5) p.moved = true; if (p.moved && this.running && !this.paused) turnMouseCamera(this,e.clientX-p.x,e.clientY-p.y); p.x = e.clientX; p.y = e.clientY; });
    bind(this.canvas, 'pointerup', e => { this.mouseLook.pointerUp(e); if (this.pointer && !this.pointer.moved && this.pointer.button === 0) this.action('attack'); if(this.pointer?.button===2)this.action('jump',false); this.pointer = null; });
    for (const event of ['pointercancel', 'lostpointercapture']) bind(this.canvas, event, () => { if(this.pointer?.button===2)this.action('clear',false);this.pointer = null; this.action('guard', false); });
    // Wheel zoom is captured at the window: when the cursor sits over a HUD
    // panel (status bar, minimap, hint bar) the event never reaches the canvas,
    // and the browser would zoom the whole page instead of the camera. The
    // battle also spans the map-load window, before running flips to true.
    const inBattle = () => this.running || document.body.classList.contains('playing');
    const wheelZoom = e => {
      if (!inBattle() || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const map = this.currentMap;
      this.cameraDistance = clamp(this.cameraDistance + e.deltaY * unit * .008,
        map?.cameraDistanceMin ?? 3.5, map?.cameraDistanceMax ?? 18);
    };
    bind(window, 'wheel', wheelZoom, { passive: false, capture: true });
    // Safari sends pinch as gesture events; block the page zoom there too.
    bind(window, 'gesturestart', e => { if (inBattle()) e.preventDefault(); });
    bind(window, 'resize', () => this.resize());
  }
  // Canvas dimension writes clear its drawing buffer, even at the same size.
  // Queue changes until just before rendering, never after a completed frame.
  resize() { this.renderSizePending = true; }
  _applyRenderSize() {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    // In ultra-low the adaptive 75–100% range applies to the capped viewport,
    // even on 4K monitors. CSS pixels still drive the HUD, pointer and camera.
    const ratio = this.pictureQuality === 'ultra-low'
      ? this.renderScale.ratio * Math.min(window.devicePixelRatio || 1, 1, 1280 / Math.max(w, h), 720 / Math.min(w, h))
      : this.pendingRenderRatio ?? this.renderer.getPixelRatio();
    this.renderSizePending = false;
    this.pendingRenderRatio = null;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x === w && size.y === h && this.renderer.getPixelRatio() === ratio) return false;
    // Set dimensions and ratio together to avoid two drawing-buffer resets.
    this.renderer.setDrawingBufferSize(w, h, ratio);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    return true;
  }
  _unlockAudio() { if (this.muted || this.paused) return; try { if (!this.audio) { this.audio = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.audio.createGain(); this.master.gain.value = .25; this.master.connect(this.audio.destination); this._prewarmCombatAudio(); } if (this.audio.state === 'suspended') this.audio.resume(); } catch (_) {} }
  _loadSoundBuffer(file) {
    if (!this.soundCache.has(file.id)) this.soundCache.set(file.id, fetch(new URL(file.url, originalRoot)).then(r => { if (!r.ok) throw new Error('Original WAV missing'); return r.arrayBuffer(); }).then(b => this.audio.decodeAudioData(b)).catch(error => { this.soundCache.delete(file.id); throw error; }));
    return this.soundCache.get(file.id);
  }
  _prewarmCombatAudio() {
    if (!this.audio || !this.effectDefinitions || !this.waveFiles) return;
    // Include shared charge/explosion WAVs as well as weapon-prefixed sounds.
    // The native WAV pack is small; prepare it before the first skill cast.
    const schedule = mobileGraphics ? createLoadQueue(2) : task => task();
    for (const file of this.waveFiles.values()) schedule(() => {
      if (!this.disposed) return this._loadSoundBuffer(file);
    }).catch(() => {});
  }
  _stopSounds(actor) { this.soundPlayback?.stop(actor); }
  async _soundDefinition(id, { all = true, age = 0, actor = null, position = null, swordImpact = null } = {}) {
    if (!id || this.muted || this.paused || !this.audio) return;
    const definition = this.effectDefinitions?.get(String(id).toLowerCase());
    const graph = this.rageVfx?.manifest?.effects?.[String(id).toLowerCase()];
    this.soundPlayback ||= new NativeAudioPlayback({ audio: this.audio, destination: this.master,
      mixAt: origin => this.camera && nativeSoundMix(this.camera.position, origin, this.camera.matrixWorld.elements),
      loadBuffer: file => loadSwordBuffer(this.audio, file, original => this._loadSoundBuffer(original)), canPlay: () => !this.muted && !this.disposed });
    const track = swordSoundTrack(id,nativeSoundCues(definition,graph,all),this.waveFiles,{actor,swordImpact});
    await this.soundPlayback.play(track.cues,track.files,{age,actor,position});
  }
  dispose({ discardGraphics = false } = {}) {
    this.gpuQueue?.reset();
    this.godRays?.dispose();
    this._stopSounds();
    this.debugTools?.reset();
    this.frameOverlay?.dispose();
    this.weather?.dispose();
    this.buffFeedback?.dispose();
    this.itemWearables?.dispose();
    this.rageVfx?.dispose(); this.effectContacts?.dispose(); this.projectiles?.dispose(); this.muskets?.dispose(); this.wheels?.dispose(); this.stealthFeedback?.dispose(); this.impactFeedback?.dispose(); this.swordImpacts?.dispose(); this.swordGuards = null; this.bloodFeedback?.dispose(); this.poisonFeedback?.dispose(); this.slowFeedback?.dispose(); this.items?.dispose(); this._clearDroppedWeapons(); this.missionHost?.dispose(); this.disposed = true; cancelAnimationFrame(this.raf); this._listeners.forEach(fn => fn()); this.hero?.character.dispose(); this.enemies.forEach(f => { this._disposeNameplate(f); f.character.dispose(); });
    for (const data of this.mapData.values()) this._disposeMap(data); this.mapData.clear(); this.mapCache.clear();
    this.liuliSpearVfx?.dispose();
    const geometries = new Set(), materials = new Set(), textures = new Set(); this.scene.traverse(o => { if (o.geometry) geometries.add(o.geometry); for (const m of o.material ? Array.isArray(o.material) ? o.material : [o.material] : []) { materials.add(m); if (m.map) textures.add(m.map); } });
    this.butterflySweep?.dispose();
    this.frostVfx?.dispose();
    this.meteorSwordVfx?.dispose(); this.meteorSwordVfx = null;
    this._disposeActorWeaponVisuals(this.hero);
    for (const f of this.enemies || []) this._disposeActorWeaponVisuals(f);
    this.collectionWeapons?.dispose();
    for (const material of this.frostMaterials?.values() || []) {
      materials.add(material);
      if (material.alphaMap) textures.add(material.alphaMap);
    }
    this.butterflyEnvironment?.dispose(); this.butterflyEnvironment = null;
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); this.collisionMaterial.dispose(); this.renderer.dispose(); this.audio?.close();
    if (discardGraphics) {
      clearCharacterGraphicsCache();
      this.renderer.forceContextLoss();
    }
  }
}



