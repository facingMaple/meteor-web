import * as THREE from './vendor/three.module.js';
import { resolveWeaponSockets } from './native-effect-transforms.js';

// Visible-model adapter. POS supplies the draw/return phases; original DES
// trail endpoints supply the blade/sheath axes and seated tip. This is not a
// claim that the native renderer's complete binding compensation is recovered.
//
// 原版乾坤刀不是「一件武器两片网格」，而是三套模型（cmodel/W9_x{r,l,a,b}.gmb）：
//   W9_xr + W9_xl  持刀式：刃挂右手、鞘挂左手，两件各跟各的掌
//   W9_xa          持枪式：刃与鞘接成一根 49.7 长的杆，作为一整件挂右手
//   W9_xb          拔刀式：刃收在鞘内只露刀柄，作为一整件挂左手
// a/b 与 r/l 用的是同一批顶点（244 = 173 + 71、189 = 139 + 50），差别只是
// 各自沿轴平移：刃身 -10.245、鞘 -1.40（原版单位）。于是鞘口正好套过刀柄
// 末端 1.0，右手落在鞘口后方 4.53，左手 13 个单位外正好握住鞘身。
// 皮肤只有两片网格，所以这里按同一组偏移在运行时把两片拼成三态——否则
// 持枪式（←A）下两片仍各挂一只手，跑步摆臂就把「刀 + 鞘」拆成两截。
// 拼好之后还有一个坑：跑/走/跳/蹲/受击/格挡反应这些「通用动作」不是按持枪式
// 编的，左手会摆到杆轴外十几二十单位，长杆只剩右手在拿、杆尾又正好落在左手边，
// 画面就退回「一刀一鞘分在两只手上」。这些非出招的携带帧（见 update 里的
// carrying）把杆轴对到两掌连线上：右手仍停在鞘口，杆必然穿过两手，出招帧则
// 保留原版 W9_xa 的朝向与挥砍轨迹。
const CLOSING = [431, 441], DRAWING = [447, 448, 449, 450, 451, 522];
const CLOSED = [403, 486, 487, 520, 521];
const OPEN = [401, 402, 430, 432, 433, 434, 435, 436, 437, 438, 439, 440, 442, 443, 444, 445, 523, 452, 453, 454, 455, 456];
const progress = (frame, from, to) => to > from ? THREE.MathUtils.clamp((frame - from) / (to - from), 0, 1) : 1;

// 原版 W9_xa 里两片相对各自持刀/持鞘位的轴向平移（native +y 为握把端）。
export const QIANKUN_COMPOSITE = Object.freeze({ blade: -10.245, sheath: -1.4 });

export function qiankunSheathWeight(data, pose, { mode = 'blade', rootPoseId = null } = {}) {
  if (pose.blend) {
    const { from, to, weight } = pose.blend;
    return THREE.MathUtils.lerp(qiankunSheathWeight(data, from, { mode, rootPoseId }), qiankunSheathWeight(data, to, { mode, rootPoseId }), weight);
  }
  const at = id => { const p = data.poses.get(id); return p && p.source === pose.source && pose.frame >= p.start && pose.frame <= p.end + 1e-6 ? p : null; };
  for (const id of CLOSING) { const p = at(id); if (p) return progress(pose.frame, p.entryFrame, p.end); }
  const returning = at(485);
  if (returning) return CLOSING.includes(rootPoseId) ? 1 : progress(pose.frame, returning.start, returning.end);
  const finish = at(524);
  if (finish) return progress(pose.frame, finish.start, finish.end);
  if (CLOSED.some(at)) return 1;
  for (const id of DRAWING) {
    const p = at(id); if (!p) continue;
    // →A from the sheath starts cutting at +2. The first Action (+14)
    // describes recovery, by which time the hands have already separated.
    if (id === 447) return 1 - THREE.MathUtils.smoothstep(pose.frame, p.start, p.attacks[0].start);
    const end = id === 448 ? p.end : Math.min(p.end, ...p.attacks.map(a => a.start));
    return 1 - progress(pose.frame, p.entryFrame, end);
  }
  if (OPEN.some(at)) return 0;
  return mode === 'sheath' ? 1 : 0;
}

// 持枪式：两片接成一根杆。原版整件挂在右手，所以两片都用右掌坐标系表达。
export function qiankunCombinedWeight(mode, sheathWeight) {
  return mode === 'spear' && sheathWeight <= 1e-6 ? 1 : 0;
}

export function qiankunSeatedBlade(manifest, bladeId, sheathId, visualAttachments = {}) {
  const point = (id, name) => {
    const key = id.toLowerCase();
    const value = (visualAttachments[key] ?? resolveWeaponSockets(manifest, id))?.[name]?.position;
    if (!value || value.length !== 3 || !value.every(Number.isFinite)) throw new Error(`Missing original qiankun socket ${id}/${name}`);
    return new THREE.Vector3(...value);
  };
  const base = point(bladeId, 'd_wpnrs'), tip = point(bladeId, 'd_wpnre');
  const end = point(sheathId, 'd_wpnls'), nearEnd = point(sheathId, 'd_wpnle');
  const rotation = new THREE.Quaternion().setFromUnitVectors(tip.clone().sub(base).normalize(), end.clone().sub(nearEnd).normalize());
  const position = end.clone().sub(tip.clone().applyQuaternion(rotation));
  return new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1));
}

export function bindQiankunGrip(actor, data, manifest) {
  const blade = actor.weaponModels.find(model => /r$/i.test(model.name));
  const sheath = actor.weaponModels.find(model => /l$/i.test(model.name));
  const left = actor.character.getAttachment('d_wpnLP'), right = actor.character.getAttachment('d_wpnRP');
  const flyingLeft=actor.character.getAttachment('d_wpnL'),flyingRight=actor.character.getAttachment('d_wpnR');
  if (!blade || !sheath || !left || !right) throw new Error('Original qiankun grip is incomplete');
  const seated = qiankunSeatedBlade(manifest, blade.name, sheath.name, {
    [blade.name.toLowerCase()]: blade.userData.qiankunGripAttachments,
    [sheath.name.toLowerCase()]: sheath.userData.qiankunGripAttachments
  });
  const closedPosition = new THREE.Vector3(), closedRotation = new THREE.Quaternion(), unit = new THREE.Vector3();
  seated.decompose(closedPosition, closedRotation, unit);
  const local = new THREE.Matrix4(), loaderUndo = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const displayLeft = new THREE.Matrix4(), displayRight = new THREE.Matrix4();
  const position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
  const bladeJoin = new THREE.Vector3(), sheathJoin = new THREE.Vector3();
  const axis = new THREE.Vector3(), axisTarget = new THREE.Vector3(), axisAdjust = new THREE.Quaternion();
  const sheathPosition = new THREE.Vector3(), sheathRotation = new THREE.Quaternion();
  const identityPosition = new THREE.Vector3(), identityRotation = new THREE.Quaternion(), scaleOne = new THREE.Vector3(1, 1, 1);
  // Both parts stay under the sheath's palm; the pose binding writes both
  // matrices, so the blade can leave that palm in any of the three states.
  left.add(blade); left.add(sheath); blade.matrixAutoUpdate = false; sheath.matrixAutoUpdate = false;
  const update = pose => {
    const descriptor=pose.blend?.to||pose;
    const thrown=actor.combat.currentMove?.poseId===523&&[523,485].some(id=>{
      const p=data.poses.get(id);return p&&descriptor.source===p.source&&descriptor.frame>=p.start&&descriptor.frame<=p.end;
    });
    // 弧月 authors an independent flying trajectory on the original weapon
    // dummies. Palm compensation would pin the attack to the caster's hands.
    if(thrown&&flyingLeft&&flyingRight){
      if(blade.parent!==flyingRight)flyingRight.add(blade);
      if(sheath.parent!==flyingLeft)flyingLeft.add(sheath);
      blade.matrix.copy(loaderUndo);blade.matrixWorldNeedsUpdate=true;blade.updateMatrixWorld(true);
      sheath.matrix.copy(loaderUndo);sheath.matrixWorldNeedsUpdate=true;sheath.updateMatrixWorld(true);
      actor.qiankunSheathWeight=1;actor.qiankunCombinedWeight=0;return;
    }
    if(blade.parent!==left)left.add(blade);
    if(sheath.parent!==left)left.add(sheath);
    const mode = actor.combat.weaponMode;
    const weight = qiankunSheathWeight(data, pose, { mode, rootPoseId: actor.combat.currentMove?.poseId });
    // →A commits the destination mode immediately. Release the two
    // halves from their pole offsets before the right-hand cut begins.
    const split = data.poses.get(440);
    let combined = qiankunCombinedWeight(mode, weight);
    if (split && descriptor.source === split.source && descriptor.frame >= split.start && descriptor.frame <= split.end) {
      combined = 1 - THREE.MathUtils.smoothstep(descriptor.frame, split.start, split.attacks[0].start);
      if (pose.blend) combined = THREE.MathUtils.lerp(1, combined, pose.blend.weight);
    }
    actor.character.getVisualAttachmentMatrix?.('d_wpnLP',displayLeft) || displayLeft.copy(left.matrixWorld);
    actor.character.getVisualAttachmentMatrix?.('d_wpnRP',displayRight) || displayRight.copy(right.matrixWorld);
    local.copy(displayLeft).invert().multiply(displayRight).decompose(position, rotation, scale);
    // 通用动作（跑/走/跳/蹲/受击/格挡反应）不是按持枪式编的：左手会摆到杆轴外
    // 十几二十个单位，而 49 单位的长杆只剩右手在拿，杆尾又正好落在左手边，画面
    // 就又变回「一刀一鞘分在两只手上」。这些非出招帧把杆轴对到两掌连线上——右手
    // 仍停在鞘口（原生 0），左手不管摆到哪都在杆轴上，杆读起来就是双手持杆。
    // 出招帧要按原版朝向挥（打击判定也按模型包围盒算），只有非出招的携带帧才校正。
    const carrying = combined === 1 && !actor.combat.timeline?.pose?.attacks?.length && position.lengthSq() > 9;
    if (carrying) {
      axis.set(0, 1, 0).applyQuaternion(rotation);
      axisTarget.copy(position).normalize().negate();
      if (axis.dot(axisTarget) < .9995) rotation.premultiply(axisAdjust.setFromUnitVectors(axis, axisTarget));
    }
    bladeJoin.set(0, QIANKUN_COMPOSITE.blade, 0).applyQuaternion(rotation);
    sheathJoin.set(0, QIANKUN_COMPOSITE.sheath, 0).applyQuaternion(rotation);
    // 鞘：持刀/拔刀时留在左掌，持枪时随刀身接到右掌并沿轴后移
    // （右掌原点 + 轴向偏移，所以要先取 local 的平移再叠 joint）。
    sheathPosition.copy(position).add(sheathJoin).multiplyScalar(combined);
    sheathRotation.copy(identityRotation).slerp(rotation, combined);
    position.addScaledVector(bladeJoin, combined).lerp(closedPosition, weight);
    rotation.slerp(closedRotation, weight);
    blade.matrix.compose(position, rotation, scale).multiply(loaderUndo);
    blade.matrixWorldNeedsUpdate = true; blade.updateMatrixWorld(true);
    sheath.matrix.compose(combined ? sheathPosition : identityPosition, combined ? sheathRotation : identityRotation, scaleOne).multiply(loaderUndo);
    sheath.matrixWorldNeedsUpdate = true; sheath.updateMatrixWorld(true);
    actor.qiankunSheathWeight = weight;
    actor.qiankunCombinedWeight = combined;
  };
  update({ source: actor.character.source, frame: actor.character.frame });
  return actor.character.onPoseUpdate(update);
}
