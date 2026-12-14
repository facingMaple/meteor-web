import { MathUtils, Quaternion, Vector3 } from './vendor/three.module.js';
import { parseNativeAnimation } from './native-character.js';
import { AUTHORED_MOVES, NATIVE_MOVE_CATALOG } from './native-move-catalog.js';

export const SPEAR_PILLAR_POSE_ID = 690;
export const SPEAR_PILLAR_REVISION = '20261214-pillar-kick';
export const SPEAR_PILLAR_PLANT_FRAME = 10;
export const SPEAR_PILLAR_KICK_FRAME = 17;
export const SPEAR_PILLAR_RELEASE_FRAME = 25;
export const SPEAR_PILLAR_CHOP_SOURCE = Object.freeze({
  poseId: 563, start: 16587, contact: 16600, end: 16618, splice: 32,
});
export const SPEAR_PILLAR_IMPACT_FRAME = SPEAR_PILLAR_CHOP_SOURCE.splice + SPEAR_PILLAR_CHOP_SOURCE.contact - SPEAR_PILLAR_CHOP_SOURCE.start;
export const SPEAR_PILLAR_FRAMES = SPEAR_PILLAR_CHOP_SOURCE.splice + SPEAR_PILLAR_CHOP_SOURCE.end - SPEAR_PILLAR_CHOP_SOURCE.start + 1;
export const SPEAR_PILLAR_TIP = -35.7;
// Axial distance toward the butt, with positive distances pointing at the tip.
export const SPEAR_PILLAR_TAIL_GRIP = -21.5;
const ROOT = new URL('./assets/mods/spear-pillar/', import.meta.url);
const KICK = SPEAR_PILLAR_KICK_FRAME, IMPACT = SPEAR_PILLAR_IMPACT_FRAME;
const knockdown = {
  line: 0, checkfriend: 0, targetvalue: .3, defensevalue: .3,
  targetpose: 103, targetposefront: 103, targetposeback: 106, targetposeleft: 105, targetposeright: 104,
};

// 劈棍：可破防、击倒。反应姿态与数值沿用原版长枪怒招 291「虬龙扫暴阵」的落地判定。
export const SPEAR_PILLAR_POSE = Object.freeze({
  id: SPEAR_PILLAR_POSE_ID, label: '立棍劈棍', source: 1, valid: true, start: 0, end: SPEAR_PILLAR_FRAMES - 1,
  phases: [{ type: 'action', start: 0, end: SPEAR_PILLAR_FRAMES - 1, speed: 1 }],
  // 字段结构与原版 POS 解析结果一致（含派生的 bones/line），引擎按 attack.bones 判定。
  attacks: [
    // 脚尖、脚踝和膝盖共用一次命中。限制倒地位移，让后续下劈够得到近敌。
    { ...knockdown, bone: 'bad L Foot', bones: ['bbd L Toe0', 'bad L Foot', 'bad L Calf'],
      start: KICK-1, end: KICK+2, attacktype: 0, defensemove: .15, targetmove: .18, damageScale: .35 },
    { ...knockdown, bone: 'weapon', bones: ['weapon'], start: IMPACT, end: IMPACT+4,
      attacktype: 1, defensemove: 12, targetmove: 2, keepDown: true },
  ],
  drags: [{ start: IMPACT - 4, end: IMPACT + 4, time: .12, color: [255, 196, 116], bones: [], line: 0 }],
  cancels: [{ start: IMPACT + 18, end: SPEAR_PILLAR_FRAMES - 1, time: .12, bones: [], line: 0 }],
});
// 伤害修正：比 291 的 120 略高。格式同 Meteor.res type-3 记录。
export const SPEAR_PILLAR_MOVE_RECORD = Object.freeze({ type: 3, id: SPEAR_PILLAR_POSE_ID, name: '立棍劈棍', flag: 1, byteFlag: 0,
  parameters: [{ words: [1, 100, 0] }], effects: [{ words: [2, 0, 3, 0, -1, 1, 130, 1, 0, 0], statKey: 3, mode: 1, value: 130 }] });
// 特效点缀：[姿态内帧, 类型, 存活秒]。立棍升腾 → 劈落裂纹/火花 → 余波冲击。另有命中音在 IMPACT 帧触发。
export const SPEAR_PILLAR_CUES = Object.freeze([[SPEAR_PILLAR_PLANT_FRAME, 'rise', .56], [IMPACT, 'fissure', .50], [IMPACT, 'sparks', .31], [IMPACT, 'shock', .39]]);
export const SPEAR_PILLAR_SOUND = Object.freeze({ effectId: 'Pos284', frame: IMPACT });
export const SPEAR_PILLAR_MOVE = AUTHORED_MOVES.find(move => move.poseId === SPEAR_PILLAR_POSE_ID && move.weapon === 'spear');
if (!SPEAR_PILLAR_MOVE) throw new Error('立棍劈棍指令条目缺失');

let pending;
export function loadSpearPillar() {
  return pending ||= Promise.all(['pillar-smash.bin', 'pillar-smash.json'].map(async name => {
    const response = await fetch(new URL(`${name}?v=${SPEAR_PILLAR_REVISION}`, ROOT));
    if (!response.ok) throw new Error('立棍劈棍动作包读取失败：' + name);
    return name.endsWith('.bin') ? response.arrayBuffer() : response.json();
  })).then(([bytes, info]) => {
    const stride = 20 + info.bones * 16 + info.dummies * 33;
    if (info.version !== 2 || info.revision !== SPEAR_PILLAR_REVISION || info.id !== 'spear-pillar' || info.poseId !== SPEAR_PILLAR_POSE_ID || info.frames !== SPEAR_PILLAR_FRAMES ||
      info.stride !== stride || bytes.byteLength !== info.frames * stride) throw new Error('立棍劈棍动作包不完整');
    return { bytes: new Uint8Array(bytes), bones: info.bones, dummies: info.dummies, stride, frames: info.frames, info, animations: new WeakMap() };
  }).catch(error => { pending = null; throw error; });
}

// 追加到人物自己的 personal 动画后面：所有人物骨架相同(30 骨 6 挂点)但 personal 帧数不同，
// 所以帧头序号按 base.frameCount + i 改写，姿态帧号也按同一偏移平移。
export function spearPillarAnimation(base, pack) {
  if (pack.animations.has(base)) return pack.animations.get(base);
  if (base.boneCount !== pack.bones || base.dummyCount !== pack.dummies || base.stride !== pack.stride) throw new Error('立棍劈棍动作与当前骨架不匹配');
  const buffer = new ArrayBuffer(base.buffer.byteLength + pack.bytes.byteLength), bytes = new Uint8Array(buffer), view = new DataView(buffer);
  bytes.set(base.bytes); bytes.set(pack.bytes, base.bytes.length); view.setUint32(13, base.frameCount + pack.frames, true);
  for (let i = 0; i < pack.frames; i++) view.setUint32(base.bytes.length + i * base.stride + 4, base.frameCount + i, true);
  const animation = parseNativeAnimation(buffer); pack.animations.set(base, animation); return animation;
}
function shiftPose(pose, offset) {
  const p = structuredClone(pose);
  for (const item of [...p.phases, ...p.attacks, ...p.drags, ...p.cancels]) for (const field of ['start', 'end']) if (Number.isFinite(item[field]) && item[field] >= 0) item[field] += offset;
  p.start += offset; p.end += offset; p.entryFrame = p.start; p.blendTime = p.cancels.at(-1)?.time ?? .12;
  p.resource = SPEAR_PILLAR_MOVE_RECORD;
  p.raw = { type: 'pose', id: p.id, label: p.label, line: 0, fields: { source: p.source, start: p.start, end: p.end, effecttype: 0, effectid: 0 }, blocks: [], endLine: 0 };
  p.evidence = { file: 'assets/mods/spear-pillar/pillar-smash.json', line: 0, endLine: 0, authored: true };
  return p;
}
export function spearPillarCombat(base, pack, personalFrameCount) {
  const pose = shiftPose(SPEAR_PILLAR_POSE, personalFrameCount);
  const poses = new Map(base.poses), moveRecords = new Map(base.moveRecords);
  if (poses.has(pose.id)) return base;
  poses.set(pose.id, pose); moveRecords.set(pose.id, SPEAR_PILLAR_MOVE_RECORD);
  // 招式表只对装了动作包的角色生效；没装包时仍用原版招式表，这条指令不存在。
  const moveCatalog = [...(base.moveCatalog || NATIVE_MOVE_CATALOG), SPEAR_PILLAR_MOVE];
  return { ...base, poses, moveRecords, moveCatalog, getPose: id => poses.get(Number(id)), spearPillar: pack };
}
export function applySpearPillar(character, pack) {
  const [common, personal] = character.animations;
  if (!personal || character.setCombatAnimations == null) return false;
  character.setCombatAnimations(common, spearPillarAnimation(personal, pack));
  return true;
}
// 命中音：原版长枪重下压的音效定义，按新招式的落地帧触发（不沿用它的 EF 时间轴）。
// 每次施展（按 serial）只触发一次；pose.start 已含该人物 personal 动画的帧偏移。
export function spearPillarSoundCue(game, actor, segment) {
  if (segment.pose?.id !== SPEAR_PILLAR_POSE_ID) return;
  const fired = actor.spearPillarCue || (actor.spearPillarCue = {});
  if (segment.serial === fired.serial || segment.frame < segment.pose.start + SPEAR_PILLAR_SOUND.frame) return;
  fired.serial = segment.serial;
  game._soundDefinition?.(SPEAR_PILLAR_SOUND.effectId, { actor });
}
// Dummies and their parent bones interpolate independently. Pin the tip
// during the plant, then keep the mount on the tail during the quick chop.
export function syncSpearPillarMount(actor, segment) {
  const state = actor.spearPillarPlant;
  if (segment.pose?.id !== SPEAR_PILLAR_POSE_ID || segment.blend) { if (state) actor.spearPillarPlant = null; return; }
  const local = segment.frame - segment.pose.start, grip = actor.character?.getAttachment?.('d_wpnR');
  if (!grip) return;
  const exact = Math.abs(local - Math.round(local)) < 1e-3;
  if (local < SPEAR_PILLAR_PLANT_FRAME || local >= SPEAR_PILLAR_RELEASE_FRAME) {
    if (state) actor.spearPillarPlant = null;
    if (!exact && local>=SPEAR_PILLAR_CHOP_SOURCE.splice && local<SPEAR_PILLAR_FRAMES-1) syncSpearTail(actor,segment,grip);
    return;
  }
  const tip = grip.localToWorld(new Vector3(0, SPEAR_PILLAR_TIP, 0));
  if (!state || state.serial !== segment.serial) {
    actor.spearPillarPlant = { serial: segment.serial, world: tip.clone() };
    return;
  }
  // 入地点是世界坐标：枪钉在地上，身体怎么升降都不该把它带走。
  if (exact) state.world.copy(tip);
  const corrected = grip.getWorldPosition(new Vector3()).add(state.world.clone().sub(tip));
  grip.position.copy(grip.parent.worldToLocal(corrected));
  grip.updateMatrixWorld(true);
}

function syncSpearTail(actor, segment, grip) {
  const palm = grip.parent.getWorldPosition(new Vector3());
  const rotation = grip.getWorldQuaternion(new Quaternion());
  const direction = new Vector3(0,-1,0).applyQuaternion(rotation);
  const scale = grip.getWorldScale(new Vector3()).y;
  const height = actor.grounded ? 0 : actor.character.sampleSceneMotion(segment.source,segment.frame).z*scale;
  const floor = actor.root.position.y-height;
  const tipReach = (-SPEAR_PILLAR_TIP-SPEAR_PILLAR_TAIL_GRIP)*scale;
  const minRise = MathUtils.clamp((floor+.02-palm.y)/tipReach,-1,1);
  if (direction.y<minRise) {
    const adjusted = new Vector3(direction.x,0,direction.z);
    if (adjusted.lengthSq()<1e-7) adjusted.set(0,0,1).applyQuaternion(actor.root.quaternion);
    adjusted.normalize().multiplyScalar(Math.sqrt(1-minRise*minRise));
    adjusted.y = minRise;
    rotation.premultiply(new Quaternion().setFromUnitVectors(direction,adjusted));
    direction.copy(adjusted);
    grip.quaternion.copy(grip.parent.getWorldQuaternion(new Quaternion()).invert().multiply(rotation));
  }
  const held = palm.addScaledVector(direction,-SPEAR_PILLAR_TAIL_GRIP*scale);
  grip.position.copy(grip.parent.worldToLocal(held));
  grip.updateMatrixWorld(true);
}
