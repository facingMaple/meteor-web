import { MathUtils, Raycaster, Vector3 } from './vendor/three.module.js';

const { clamp, smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);
const corners = [[1,1],[-1,-1],[1,-1],[-1,1]];

// This rig is local to the viewer. Only lock tracking can change the control
// heading. Collision corrections must never become next frame's input orbit.
export class BattleCamera {
  constructor() {
    this.probe = new Raycaster();
    this.probe.near = .001;
    this.hits = [];
    this.direction = new Vector3();
    this.right = new Vector3();
    this.vertical = new Vector3();
    this.start = new Vector3();
    this.orbit = new Vector3();
    this.previousEye = new Vector3();
    this.lockOffset = new Vector3();
    this.offset = new Vector3();
    this.reset();
  }

  reset() {
    this.initialized = this.eyeView = false;
    this.limit = Infinity;
    this.objects = null;
    this.hits.length = this.radius = 0;
    this.paddedGeometry = null;
    this.weight = this.shoulder = this.hold = 0;
    this.tracking = null;
    this.turnSign = 0;
  }

  track(angle, opponent, delta, dt) {
    if (this.tracking !== opponent) {
      this.tracking = opponent;
      this.close = false;
      this.turnSign = 0;
    }
    // Near a crossing the direction to the target is ill-conditioned. Don't
    // chase a target's tiny horizontal motion as it passes over/under us.
    this.lockOffset.copy(delta);
    const range = Math.hypot(delta.x, delta.z);
    this.close = range < (this.close ? 1.25 : .85);
    if (this.close) return angle;
    const error = Math.atan2(-delta.x, -delta.z) - angle;
    let turn = Math.atan2(Math.sin(error), Math.cos(error));
    if (Math.abs(turn) > 2.95 && this.turnSign) turn = this.turnSign * Math.abs(turn);
    this.turnSign = Math.sign(turn);
    const limit = 2.55 * dt;
    return angle + clamp(turn * (1 - Math.exp(-3 * dt)), -limit, limit);
  }

  // Reuse the spatial query (including live props), raycaster and scratch
  // vectors. Expand the query only if an alternative reaches farther.
  sweep(game, eye, desired, cornersEnabled = true) {
    const direction = this.direction.subVectors(desired, eye);
    const length = direction.length();
    if (length < .001) return desired.clone();
    const extent = length + .55 + Math.hypot(eye.x - this.previousEye.x, eye.z - this.previousEye.z);
    if (this.radius < extent) {
      this.radius = Math.max(extent, 8);
      this.objects = game._collisionCandidates(this.previousEye.x, this.previousEye.z, this.radius);
    }
    if (!this.objects.length) return desired.clone();
    direction.divideScalar(length);
    const { probe, hits, start, right, vertical } = this;
    const trace = (origin, objects) => {
      hits.length = 0;
      probe.set(origin, direction);
      probe.intersectObjects(objects, false, hits);
      if (hits.length) probe.far = Math.min(probe.far, hits[0].distance);
    };
    // Include the setback in the query, too. Otherwise a damped arm can
    // repeatedly grow to the ceiling, then pop back by the entire setback.
    probe.far = length + .35;
    trace(eye, this.objects);
    if (cornersEnabled) {
      const camera = game.camera;
      // Use the actual near plane, including the wider horizontal footprint
      // of a landscape phone. Keep a little room for the impact overlay.
      const half = camera.near * Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
      right.crossVectors(up, direction).normalize();
      if (!right.lengthSq()) right.set(1,0,0);
      vertical.crossVectors(direction, right).multiplyScalar(half + .025);
      right.multiplyScalar(half * camera.aspect + .025);
      const objects = this.paddedGeometry ? this.objects.filter(o => o.geometry !== this.paddedGeometry) : this.objects;
      for (const [x,y] of corners) {
        start.copy(eye).addScaledVector(right, x).addScaledVector(vertical, y);
        trace(start, objects);
      }
    }
    if (probe.far >= length + .35) return desired.clone();
    const safe = Math.max(Math.min(.3, probe.far * .5), probe.far - .35);
    return eye.clone().addScaledVector(direction, Math.min(length, safe));
  }

  findSpace(game, eye, arm, back, across, range, delta) {
    const ahead = delta ? -delta.dot(back) : 0;
    const rear = clamp(arm.dot(back), .03, range);
    const raised = back.clone().multiplyScalar(rear);
    raised.y = Math.sqrt(Math.max(0, range * range - rear * rear));
    // Looking up into the ground: slide along the floor, don't turn a
    // deliberate upward look into a bird's eye view.
    if (arm.y < -.6 && game.cameraPitch < -.18) {
      const level = eye.clone().addScaledVector(back, range);
      level.y += arm.y;
      const low = this.sweep(game, eye, level, false);
      if (low.distanceToSquared(eye) >= 3.5 ** 2) raised.subVectors(low, eye);
    }
    let best = this.sweep(game, eye, raised.add(eye));
    // Low lintels can cut off the lifted arm. Compare both shoulders only
    // when needed. Favor the existing side until it actually closes.
    if (best.distanceToSquared(eye) < (this.shoulder ? 3.1 : 2.45) ** 2) {
      const quality = point => {
        const offset = point.clone().sub(eye);
        const length = offset.length();
        if (!delta || ahead <= 0) return length;
        const separation = offset.angleTo(offset.clone().sub(delta));
        return length - Math.max(0, separation - game.camera.fov * Math.PI / 240) * 2;
      };
      const high = best;
      let score = quality(best), side = 0;
      for (const sign of [this.shoulder || 1, -(this.shoulder || 1)]) {
        const lateral = eye.clone().addScaledVector(back, Math.min(rear, 3)).addScaledVector(across, 4.2 * sign);
        lateral.y += .55;
        const option = this.sweep(game, eye, lateral);
        const value = quality(option) - .9 + (this.shoulder === sign ? (this.hold ? 1.3 : .45) : 0);
        if (value > score) { best = option; score = value; side = sign; }
      }
      // Fold a closing shoulder up over the player instead of dragging
      // it through their head on a turn in a three-sided alcove.
      if (side) {
        const room = smoothstep(best.distanceTo(eye), 1.9, 4.2);
        best = high.clone().lerp(best, room);
        if (!room) side = 0;
      }
      if (side !== this.shoulder) { this.shoulder = side; this.hold = .6; }
    } else this.shoulder = 0;
    return best;
  }

  update(game, eye, desired, direct, enemy, dt, paddedGeometry) {
    this.paddedGeometry = paddedGeometry;
    const { camera, cameraTarget: focus } = game;
    const reset = !this.initialized || dt > .25 || this.previousEye.distanceToSquared(eye) > 16;
    if (reset) {
      this.weight = this.shoulder = this.hold = 0;
      this.eyeView = false;
      this.limit = Infinity;
      this.orbit.copy(camera.position);
      this.initialized = true;
    } else this.orbit.y += eye.y - this.previousEye.y;
    this.previousEye.copy(eye);
    if (direct || dt > .25) this.orbit.copy(desired);
    else this.orbit.lerp(desired, 1 - Math.exp(-dt * 10));
    // Anchor collision at the player's eye, not a focus point that can lag
    // around a corner, or be pulled toward the opponent across a railing.
    this.radius = 0;
    // An authored arm is solved about the smoothed pivot. Preserve its
    // heading and still verify a clear sightline back to the moving actor.
    const planned = paddedGeometry ? this.sweep(game, focus, this.orbit) : this.orbit;
    const safe = this.sweep(game, eye, planned);
    const arm = safe.clone().sub(eye);
    const distance = arm.length();
    const blocked = safe.distanceToSquared(this.orbit) > 1e-6;
    const yaw = Math.atan2(this.orbit.x - focus.x, this.orbit.z - focus.z);
    const back = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const across = new Vector3(back.z, 0, -back.x);
    // Don't pull the view away from the hero for a distant lock, or hunt
    // left and right when a target crosses behind the viewer.
    const delta = enemy && enemy.clone().sub(eye);
    const ahead = delta ? -delta.dot(back) : 0;
    const reach = clamp(ahead, 0, 5);
    const range = clamp(Math.max(5 + .56 * reach, ahead + 1.4), 5, 11);
    const amount = blocked ? 1 - smoothstep(distance, 2.4, paddedGeometry ? 3.1 : range) : 0;
    let result = safe.clone();
    this.hold = Math.max(0, this.hold - dt);

    if (amount > 0) {
      const best = this.findSpace(game, eye, arm, back, across, range, delta);
      result.lerp(best, amount);
    }
    if (amount > 0 || this.weight > 0) {
      // Smooth the correction in orbit space so a real drag or mouse turn
      // takes effect immediately. Re-sweep the blend, never lerp through walls.
      const fast = amount >= this.weight;
      const blend = reset ? 1 : 1 - Math.exp(-dt * (fast ? (this.shoulder ? 6 : 11) : 5.75));
      if (!reset) {
        if (this.weight > 0) {
          this.offset.applyAxisAngle(up, yaw - this.yaw);
          result.sub(eye).lerp(this.offset, 1 - blend);
          // Cap only the automatic change of direction. Near the pivot a
          // very small sideways movement can otherwise swing by tens of
          // degrees. Manual yaw was already applied above.
          if (this.offset.angleTo(result) > 3.2 * dt) {
            const length = result.length();
            const axis = this.direction.crossVectors(this.offset, result).normalize();
            result.copy(this.offset).applyAxisAngle(axis, 3.2 * dt).setLength(length);
          }
          result.add(eye);
        } else {
          // A roof edge can enter the ray suddenly. Start the lift at the
          // clipped position unless that would already hide the player.
          result.lerp(safe, (1 - blend) * smoothstep(distance, 1.4, 3.2));
        }
      }
      this.weight += (amount - this.weight) * blend;
      if (!amount && this.weight < .01) {
        this.weight = this.shoulder = this.hold = 0;
        result.copy(safe);
      } else {
        result = this.sweep(game, eye, result);
        this.offset.subVectors(result, eye);
        this.yaw = yaw;
      }
    }
    // Even a distant post can pull in an otherwise normal view. Release
    // only the lost distance, keeping direct look and the bridge's own
    // approach/return rates intact.
    if (!this.weight && !paddedGeometry && distance > this.limit) {
      const limit = distance - (distance - this.limit) * Math.exp(-dt * 8);
      if (distance - limit > .005) result.copy(arm).setLength(limit).add(eye);
    }
    this.limit = !this.weight && !paddedGeometry && (blocked || result.distanceToSquared(safe) > .00001)
      ? result.distanceTo(eye) : Infinity;
    this.frameView(game, result, eye, back, across, delta);
  }

  frameView(game, result, eye, back, across, delta) {
    const { camera, cameraTarget: focus } = game;
    const ahead = delta ? -delta.dot(back) : 0;
    // A fully enclosed recess may leave no third-person position at all.
    // Keep looking forward from eye level instead of looking into the floor.
    this.eyeView = result.distanceToSquared(eye) < (this.eyeView ? 1.1 : .8) ** 2;
    game.hero.root.visible = !this.eyeView;
    if (this.eyeView) {
      camera.position.copy(eye);
      const pitch = ahead > 0 ? Math.atan2(-delta.y - 1.35, ahead) : clamp(game.cameraPitch, -.6, .22);
      camera.lookAt(back.multiplyScalar(-1).setY(-Math.tan(pitch)).add(eye));
      return;
    }
    camera.position.copy(result);
    if (this.weight) {
      // Aim between the visible extremes of both bodies. The player takes
      // precedence if the target is too far away to fit under a low roof.
      const offset = result.clone().sub(eye);
      const forward = Math.max(.02, offset.dot(back));
      const side = offset.dot(across);
      const mid = ahead > 0 ? Math.min(ahead, 5) * .5 : 1.25;
      const slide = Math.atan2(side, forward + mid);
      const axis = back.clone().applyAxisAngle(up, slide);
      const depth = Math.max(.02, offset.dot(axis));
      const bottom = Math.atan2(offset.y + 1.57, depth);
      const top = Math.atan2(offset.y - .65, depth);
      const halfFov = camera.fov * Math.PI / 360 * .91;
      const far = ahead > 0 ? Math.atan2(offset.y - delta.y - 2.25, Math.max(.02, depth - delta.dot(axis))) : Math.atan2(offset.y, depth + 2.7);
      const pitch = clamp(Math.max(bottom - halfFov, (bottom + Math.min(top, far)) * .5), -1.35, 1.35);
      const aim = axis.multiplyScalar(-Math.cos(pitch));
      aim.y = -Math.sin(pitch);
      const normal = focus.clone().sub(result).normalize();
      const mix = Math.max(this.weight, 1 - smoothstep(depth, .6, 2.8));
      camera.lookAt(normal.lerp(aim, mix).add(result));
    } else camera.lookAt(focus);
  }
}
