import { MathUtils, Quaternion, Vector3 } from './vendor/three.module.js';

const up = new Vector3(0, 1, 0);
const { clamp, smoothstep } = MathUtils;
const position = node => new Vector3().setFromMatrixPosition(node.matrixWorld);
const vec = (right, front, x, y, z) => new Vector3(0, y, 0).addScaledVector(right, x).addScaledVector(front, z);

// Use the live skin's joints. A fitted character has a display wrist separate
// from the AMB socket, whereas a native character shares the two hierarchies.
// The same rigid transform must carry the wrist, hilt and luminous blade.
function swordRig(actor, shaftPoints, meteor) {
  const model = actor.weaponModel, skeleton = actor.character?.mesh?.skeleton;
  const bones = skeleton?.bones, socket = model?.parent;
  if (!socket || !model.visible || !bones?.[25] || !bones[11]?.parent ||
      bones[25].parent !== bones[24] || bones[24].parent !== bones[23]) return null;
  bones[11].updateWorldMatrix(true, true);
  model.updateWorldMatrix(true, true);
  const at = index => position(bones[index]);
  const grip = position(socket), points = shaftPoints(model, null);
  if (!points?.length) return null;
  const tip = points.reduce((a, b) => a.distanceToSquared(grip) > b.distanceToSquared(grip) ? a : b);
  const length = tip.distanceTo(grip);
  if (!(length > .2)) return null;

  const saved = new Map();
  const inverseWrist = bones[25].matrixWorld.clone().invert();
  const gripLocal = grip.applyMatrix4(inverseWrist), tipLocal = tip.clone().applyMatrix4(inverseWrist);
  const fitted = !socket.matrixAutoUpdate && socket.name.startsWith('source-display_');
  const socketMatrix = fitted && socket.matrix.clone(), socketWorld = fitted && socket.matrixWorld.clone();
  const fx = meteor?.entries?.get(actor), ribbon = fx?.accents?.trail;
  const fxMatrix = fx?.root.matrix.clone(), showRibbon = ribbon?.visible;
  function turn(index, rotation, weight = 1) {
    const joint = bones[index], parent = joint.parent.getWorldQuaternion(new Quaternion());
    if (!saved.has(joint)) saved.set(joint, joint.quaternion.clone());
    if (weight < 1) rotation.slerp(new Quaternion(), 1 - weight);
    joint.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent));
    joint.updateMatrixWorld(true);
  }
  function tilt(index, axis, angle) {
    turn(index, new Quaternion().setFromAxisAngle(axis, angle));
  }
  function aim(index, from, to, weight) {
    if (from.lengthSq() > 1e-8 && to.lengthSq() > 1e-8)
      turn(index, new Quaternion().setFromUnitVectors(from.normalize(), to.normalize()), weight);
  }
  // Solve two fixed-length links. Limit extension just short of a locked
  // elbow, and blend the bend plane back into the sampled pose on release.
  function arm(target, pole, weight) {
    const shoulder = at(23), elbow = at(24), wrist = at(25);
    const upper = shoulder.distanceTo(elbow), lower = elbow.distanceTo(wrist);
    const axis = wrist.lerp(target, weight).sub(shoulder);
    if (Math.min(upper, lower, axis.length()) < .05) return;
    const reach = clamp(axis.length(), Math.abs(upper - lower) + .035, upper + lower - .008);
    axis.normalize();
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
    const bend = elbow.sub(shoulder).projectOnPlane(axis).normalize()
      .lerp(pole.projectOnPlane(axis).normalize(), .92 * weight).normalize();
    const newElbow = axis.clone().multiplyScalar(along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, upper * upper - along * along)));
    aim(23, at(24).sub(shoulder), newElbow);
    aim(24, at(25).sub(at(24)), shoulder.addScaledVector(axis, reach).sub(at(24)));
  }
  // Rotate about the wrist. Account for each appearance's
  // grip offset by intersecting the blade ray with a sphere around the wrist.
  function passThrough(point, weight) {
    const matrix = bones[25].matrixWorld, wrist = at(25);
    const base = gripLocal.clone().applyMatrix4(matrix);
    const axis = tipLocal.clone().applyMatrix4(matrix).sub(base).normalize();
    const offset = base.sub(wrist), target = point.clone().sub(wrist);
    const k = offset.dot(axis);
    const along = Math.sqrt(Math.max(0, k * k + target.lengthSq() - offset.lengthSq())) - k;
    aim(25, offset.addScaledVector(axis, clamp(along, .05, length)), target, weight);
  }
  function follow(direction, weight) {
    if (weight <= 0) return;
    const matrix = bones[25].matrixWorld;
    aim(25, tipLocal.clone().applyMatrix4(matrix).sub(gripLocal.clone().applyMatrix4(matrix)), direction, weight);
  }
  function draw() {
    if (!saved.size) return;
    const delta = bones[25].matrixWorld.clone().multiply(inverseWrist);
    if (fitted) {
      socket.matrix.copy(socket.parent.matrixWorld).invert().multiply(delta).multiply(socketWorld);
      socket.updateMatrixWorld(true);
    }
    if (fx) {
      fx.root.matrix.premultiply(delta);
      fx.root.updateMatrixWorld(true);
      if (ribbon) ribbon.visible = false;
    }
    skeleton.update();
  }
  function restore() {
    if (!saved.size) return;
    for (const [joint, rotation] of saved) joint.quaternion.copy(rotation);
    saved.clear();
    bones[11].updateMatrixWorld(true);
    if (fitted) {
      socket.matrix.copy(socketMatrix);
      socket.updateMatrixWorld(true);
    }
    if (fx) {
      fx.root.matrix.copy(fxMatrix);
      fx.root.updateMatrixWorld(true);
      if (ribbon) ribbon.visible = showRibbon;
    }
    skeleton.update();
  }
  return { at, tilt, arm, passThrough, follow, draw, restore, reach: tip.distanceTo(at(25)) };
}

function clash(a, d, origin, victim, front, right, distance, contact, age, second, broken) {
  const offset = (x, y, z) => vec(right, front, x, y, z);
  const push = Math.sin(Math.PI * clamp((age + .008) / .15, 0, 1));
  const release = smoothstep(age, .034, .12);
  const load = smoothstep(age, -.013, .025) * (1 - smoothstep(age, .05, .18));
  const weight = 1 - smoothstep(age, .034, .15);
  const cut = (second ? offset(.37, .84, .15) : offset(-1, .64, -.05)).normalize();
  // Start from the actual separation, slope and impact height. The contact
  // stabilises near the centre of each blade instead of chasing a moving tip.
  const height = (a.at(23).y + d.at(23).y) * .5 - (second ? .14 : .05);
  const depth = second ? distance * .49 + .025 : distance * .64 + .12;
  const point = origin.clone().add(offset(second ? -.72 : -.65, 0, depth + .076 * push));
  point.y = height + clamp((contact.y - height) * .18, -.09, .09);
  if (load > 0) {
    a.tilt(11, right, -.102 * load);
    a.tilt(11, up, (second ? -.18 : .155) * load);
    a.tilt(22, up, .13 * load);
    d.tilt(11, right, -.17 * load);
    d.tilt(12, right, .084 * load);
    d.tilt(15, front, .138 * load);
  }
  if (weight > 0) {
    // Ease the arms into the bind after the confirmed hit. The blades meet
    // immediately; the shoulders and elbows absorb the remaining travel.
    const bend = weight * (1 - (second ? .14 : .53) * (1 - smoothstep(age, 0, .035)));
    const strike = second ? offset(0, 1.74 + .12 * release, 1.52 - .055 * push)
                          : offset(-.1, 2.45 - .14 * release, .676 - .111 * push);
    const parry = second ? offset(-.34, 2.73 + .2 * release, -.66) : offset(-.41, 2.97 - .1 * push, -.14);
    a.arm(strike.add(origin), offset(-.92, -.65, -.31), bend);
    d.arm(parry.add(victim).addScaledVector(front, .082 * push), offset(-.76, -.71, .35), bend);
    // A glancing blow may be outside the two fitted swords' joint reach.
    // Leave it to the regular impact effect instead of pinning remote wrists.
    if (age < .034 && a.at(25).distanceTo(d.at(25)) > (a.reach + d.reach) * .96) return null;
    for (const rig of [a, d]) {
      const wrist = rig.at(25);
      point.sub(wrist).clampLength(0, rig.reach * .96).add(wrist);
    }
    a.passThrough(point.clone().addScaledVector(offset(-.84, second ? .73 : -.44, -.26), release), weight);
    d.passThrough(point.clone().addScaledVector(offset(second ? .36 : -.67, second ? .4 : -.62, .54), release), weight);
  }
  if (second) {
    const follow = smoothstep(age, .043, .083) * (1 - smoothstep(age, .105, .15));
    a.follow(offset(-.38, .18, 1), follow);
  }
  if (broken && age > .065) {
    // Cast the sword outward, then let the defender's own guard recover.
    const fade = 1 - smoothstep(age, .4, .62);
    const stretch = smoothstep(age, .065, .18) * fade;
    const open = smoothstep(age, .083, .23) * fade;
    const rise = Math.sin(Math.PI * clamp((age - .065) / .6, 0, 1));
    d.tilt(11, right, -.266 * stretch);
    d.tilt(11, up, .36 * stretch);
    d.tilt(13, right, -.096 * stretch);
    d.tilt(15, front, .4 * stretch);
    d.tilt(16, up, .15 * stretch);
    if (open > 0) {
      d.arm(victim.clone().add(offset(.78, 2.4 + .49 * rise, -.2)), offset(.7, -1, .38), .96 * open);
      d.passThrough(victim.clone().add(offset(1.78, 3.12 + .57 * rise, 1.05)), open);
    }
  }
  return {point, cut};
}

function finish(a, d, origin, victim, front, right, contact, age) {
  const recoil = front.clone().multiplyScalar(.91).addScaledVector(right, -.56).normalize();
  const axis = new Vector3().crossVectors(up, recoil).normalize();
  const load = (.56 + .44 * smoothstep(age, 0, .033)) * (1 - smoothstep(age, .05, .2));
  const lag = smoothstep(age, .025, .06);
  // The regular knockdown owns horizontal and vertical movement.
  d.tilt(11, axis, .39 * load);
  d.tilt(11, up, -.314 * load);
  d.tilt(12, axis, (-.11 + .17 * lag) * load);
  d.tilt(13, axis, (-.105 + .17 * lag) * load);
  d.tilt(13, up, (.19 - .14 * lag) * load);
  d.tilt(14, front, .14 * load);
  d.tilt(22, front, -.14 * load);
  d.tilt(15, front, -.13 * load);
  d.tilt(23, front, .135 * load);
  const depth = clamp(contact.clone().sub(victim).dot(front), -.55, -.19);
  const point = victim.clone().addScaledVector(front, depth);
  point.y = clamp(contact.y, victim.y + 2.05, victim.y + 2.18);
  const cut = vec(right, front, -.3, -.52, 1).normalize();
  const weight = 1 - smoothstep(age, .05, .135);
  if (weight > 0) {
    a.tilt(11, up, -.09 * weight);
    a.tilt(22, up, .08 * weight);
    const strike = vec(right, front, -.54, 1.80 - .26 * smoothstep(age, .033, .083), 1.66);
    a.arm(strike.add(origin), right.clone().negate().sub(up), weight * (.82 + .18 * smoothstep(age, 0, .032)));
    a.passThrough(point.clone().addScaledVector(right, -.58 * smoothstep(age, .033, .1)), weight);
  }
  a.follow(vec(right, front, -.93, -.49, .12), smoothstep(age, .066, .125) * (1 - smoothstep(age, .125, .171)));
  return {point, cut};
}

// Call after a confirmed sword contact and immediately before rendering. The
// caller restores both rigs in finally, before any further gameplay sampling.
export function applySwordClashPose({attacker, defender, age, stage, point, broken = false, hit = false, shaftPoints, meteor}) {
  if (attacker?.weapon !== 'sword' || defender?.weapon !== 'sword' || attacker === defender ||
      attacker.disposed || defender.disposed || !point?.isVector3 || typeof shaftPoints !== 'function' ||
      !(stage >= 1 && stage <= 3) || (hit && stage !== 3) || !(age >= 0 && age < (hit ? .2 : broken ? .62 : .18))) return null;
  const origin = attacker.root.position, victim = defender.root.position;
  const front = victim.clone().sub(origin).setY(0), distance = front.length();
  // Allow a small amount of separation during the defender's recoil. A
  // back guard, teleport or drop-off must never pull either fighter around.
  const limit = broken ? 4.2 + .6 * smoothstep(age, .05, .15) : 4.2;
  if (distance < .2 || distance > limit || Math.abs(origin.y - victim.y) > 1.5) return null;
  front.normalize();
  const facing = ({root}) => Math.sin(root.rotation.y) * front.x + Math.cos(root.rotation.y) * front.z;
  if (facing(attacker) < .08 || (!hit && facing(defender) > -.08)) return null;
  const right = new Vector3().crossVectors(front, up);
  const a = swordRig(attacker, shaftPoints, meteor), d = swordRig(defender, shaftPoints, meteor);
  if (!a || !d) return null;
  const restore = () => { d.restore(); a.restore(); };
  try {
    const result = hit
      ? finish(a, d, origin, victim, front, right, point, age)
      : clash(a, d, origin, victim, front, right, distance, point, age, stage === 2, broken);
    if (!result) { restore(); return null; }
    a.draw(); d.draw();
    return {...result, restore};
  } catch (error) {
    restore();
    throw error;
  }
}
