import * as THREE from './vendor/three.module.js';

// Keep the last two simulation poses available for drawing between ticks.
// Animation clocks and the local transforms used by gameplay stay authoritative.
const MAX_CONTINUOUS_DISTANCE_SQ = 1.5 ** 2;
function interpolatePose(actor) {
  const combat=actor.combat;
  if (!combat?.timeline || actor.dead || combat.reacting || !actor.character?.refreshRenderPose) return false;
  return combat.busy ? !!combat.currentMove : combat.timeline.loop && !combat.poseBlend;
}

function trackJoint(node) {
  return {
    node, parent: null,
    previousPosition: new THREE.Vector3(), previousRotation: new THREE.Quaternion(),
    currentPosition: new THREE.Vector3(), currentRotation: new THREE.Quaternion()
  };
}

export class ActorRenderMotion {
  constructor() {
    this.samples = new WeakMap();
    this.applied = [];
  }

  reset() { this.samples = new WeakMap(); }

  forget(actor) { this.samples.delete(actor); }

  // Direct grounded commands do not have a native ACT crossfade. Ease only
  // the drawn skeleton, without delaying movement or advancing a hit window.
  transition(actor, duration, fromRun) {
    const sample = this.samples.get(actor), timeline = actor.combat.timeline;
    if (!sample || sample.character !== actor.character || !timeline ||
        !actor.character.refreshRenderPose || actor.combat.poseBlend) return;
    const character = actor.character;
    sample.joints ??= [...character.bones, ...character.dummies].map(trackJoint);
    const previous = sample.ease;
    for (const [i,joint] of sample.joints.entries()) {
      const { node } = joint;
      joint.fromPosition ??= new THREE.Vector3();
      joint.fromRotation ??= new THREE.Quaternion();
      // If the player attacks while recovering, start at the last visible pose.
      if (previous && joint.fromParent === node.parent) {
        joint.fromPosition.lerp(node.position, previous.alpha);
        joint.fromRotation.slerp(node.quaternion, previous.alpha);
      } else {
        joint.fromPosition.copy(node.position);
        joint.fromRotation.copy(node.quaternion);
      }
      if (fromRun?.rotations[i]) joint.fromRotation.copy(fromRun.rotations[i]);
      if (fromRun && i===0) joint.fromPosition.z=fromRun.height;
      joint.fromParent = node.parent;
    }
    const firstHit = Math.min(...timeline.pose.attacks.map(a => a.start));
    sample.ease = { timeline, duration, firstHit, alpha: 0, fromStride: fromRun?.stride ?? previous?.stride ?? character.renderStride };
  }

  capture(actor) {
    if (!actor?.root || actor.disposed || actor.scriptRemoved) return;
    let sample = this.samples.get(actor);
    if (!sample || sample.character !== actor.character) {
      sample = {
        actor, character: actor.character,
        previousPosition: new THREE.Vector3(), currentPosition: new THREE.Vector3(),
        joints: null
      };
      this.samples.set(actor, sample);
    }
    sample.previousPosition.copy(actor.root.position);
    sample.previousYaw = actor.root.rotation.y;
    sample.dead = actor.dead;
    sample.timeline = null;
    if (!interpolatePose(actor)) return;

    const character = actor.character;
    sample.timeline = actor.combat.timeline;
    sample.serial = actor.combat.serial;
    sample.blending = !!actor.combat.poseBlend;
    sample.source = character.source;
    sample.frame = character.frame;
    sample.joints ??= [...character.bones, ...character.dummies].map(trackJoint);
    for (const joint of sample.joints) {
      joint.parent = joint.node.parent;
      joint.previousPosition.copy(joint.node.position);
      joint.previousRotation.copy(joint.node.quaternion);
    }
  }

  apply(actors, weight) {
    for (const actor of actors) {
      const sample = this.samples.get(actor);
      if (!sample || actor.disposed || actor.scriptRemoved || actor.dead !== sample.dead ||
          actor.character !== sample.character) continue;
      const { root, character } = actor;
      const distanceSq = root.position.distanceToSquared(sample.previousPosition);
      if (distanceSq > MAX_CONTINUOUS_DISTANCE_SQ) continue;
      const turn = root.rotation.y - sample.previousYaw;
      const yawDelta = Math.atan2(Math.sin(turn), Math.cos(turn));
      const timeline = actor.combat.timeline;
      // The first tick of a queued combo changes timelines. Only join it to
      // the previous clip when the controller explicitly blends from it.
      const blend = actor.combat.poseBlend;
      const joining = sample.timeline && blend && !blend.from.snapshot &&
        blend.from.poseId === sample.timeline.pose.id && sample.serial+1 === actor.combat.serial;
      const interpolate = sample.timeline && interpolatePose(actor) && (joining ||
        (sample.timeline === timeline && sample.source === character.source &&
         (sample.frame !== character.frame || sample.blending || !!blend)));
      let ease = sample.ease;
      if (ease && (timeline !== ease.timeline || timeline.elapsed >= ease.duration ||
          timeline.frame >= ease.firstHit || actor.combat.poseBlend || actor.dead)) {
        ease = sample.ease = null;
      }
      if (ease) {
        const t = timeline.elapsed / ease.duration;
        const hitProgress = (timeline.frame - timeline.pose.start) / (ease.firstHit - timeline.pose.start);
        const u = Math.max(t, hitProgress);
        ease.alpha = u * u * (3 - 2 * u);
        ease.stride = THREE.MathUtils.lerp(ease.fromStride, character.renderStride, ease.alpha);
      }
      const poseChanged = interpolate || !!ease;
      if (!poseChanged && distanceSq < 1e-12 && Math.abs(yawDelta) < 1e-6) continue;

      sample.currentPosition.copy(root.position);
      sample.currentYaw = root.rotation.y;
      sample.poseChanged = poseChanged;
      this.applied.push(sample);
      root.position.lerpVectors(sample.previousPosition, sample.currentPosition, weight);
      root.rotation.y = sample.currentYaw - yawDelta * (1 - weight);
      if (poseChanged) {
        // Blend local transforms through loop wraparound. Interpolating frame
        // numbers there would go backward through the entire animation.
        for (const joint of sample.joints) {
          const { node } = joint;
          joint.currentPosition.copy(node.position);
          joint.currentRotation.copy(node.quaternion);
          if (interpolate && joint.parent === node.parent) {
            node.position.lerpVectors(joint.previousPosition, joint.currentPosition, weight);
            node.quaternion.slerp(joint.previousRotation, 1 - weight);
          }
          if (ease && joint.fromParent === node.parent) {
            node.position.lerp(joint.fromPosition, 1 - ease.alpha);
            node.quaternion.slerp(joint.fromRotation, 1 - ease.alpha);
          }
        }
        character.refreshRenderPose(ease?.stride);
      } else root.updateMatrixWorld(true);
    }
  }

  restore() {
    for (const sample of this.applied) {
      const { actor, character } = sample;
      actor.root.position.copy(sample.currentPosition);
      actor.root.rotation.y = sample.currentYaw;
      if (sample.poseChanged) {
        for (const joint of sample.joints) {
          joint.node.position.copy(joint.currentPosition);
          joint.node.quaternion.copy(joint.currentRotation);
        }
        character.refreshRenderPose();
      } else actor.root.updateMatrixWorld(true);
    }
    this.applied.length = 0;
  }
}
