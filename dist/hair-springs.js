import * as THREE from './vendor/three.module.js';
import {createHairFlow} from './hair-flow.js?v=hair-b54587f5873d';

// Cosmetic secondary skeleton. Native BNC bones, animation and gameplay never
// receive physics transforms. Units below are the host's Web world units.
const STEP = 1 / 90;
const finite3 = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const clamp = THREE.MathUtils.clamp;

export function validateHairRig(rig, nativeCount = 30) {
  if (!rig) return 0;
  if (rig.type === 'draped-hair') {
    if (rig.schema !== 1 || nativeCount < 14 || !Array.isArray(rig.anchors) ||
        rig.anchors.length !== 7 || !rig.anchors.every((p,i) => finite3(p) && (!i || p[2] < rig.anchors[i-1][2])))
      throw new Error('Invalid back hair guides');
    return rig.anchors.length;
  }
  if (rig.schema !== 1 || rig.type !== 'web-spring-bone' || rig.nativeBoneCount !== nativeCount || !Array.isArray(rig.bones) || !rig.bones.length || rig.bones.length > 128 || !Array.isArray(rig.colliders)) throw new Error('Invalid hair spring rig');
  const names = new Set();
  for (let i = 0; i < rig.bones.length; i++) {
    const b = rig.bones[i];
    if (typeof b.name !== 'string' || names.has(b.name) || !Number.isInteger(b.parent) || b.parent < 0 || b.parent >= nativeCount + i || !finite3(b.position) || !finite3(b.tail) || !Array.isArray(b.rotation) || b.rotation.length !== 4 || !b.rotation.every(Number.isFinite) || Math.abs(Math.hypot(...b.rotation) - 1) > .001 || Math.hypot(...b.tail.map((v,j) => v-b.position[j])) < .001) throw new Error('Invalid hair spring bone');
    for (const [key, min, max] of [['stiffness', 1, 500], ['damping', .1, 40], ['maxAngle', .01, 1.4], ['gravity', 0, 1], ['radius', 0, 2]]) if (!Number.isFinite(b[key]) || b[key] < min || b[key] > max) throw new Error('Invalid hair spring parameters');
    for (const [key, min, max] of [['follow', 0, 1], ['globalMaxAngle', .005, 1.4]]) if (b[key] !== undefined && (!Number.isFinite(b[key]) || b[key] < min || b[key] > max)) throw new Error('Invalid hair spring parameters');
    names.add(b.name);
  }
  for (const c of rig.colliders) if (!['sphere', 'capsule'].includes(c.shape) || !Number.isInteger(c.bone) || c.bone < 0 || c.bone >= nativeCount || (c.shape === 'capsule' && (!Number.isInteger(c.endBone) || c.endBone < 0 || c.endBone >= nativeCount)) || (c.offset && !finite3(c.offset)) || !Number.isFinite(c.radius) || c.radius <= 0 || c.radius > 10) throw new Error('Invalid hair spring collider');
  return rig.bones.length;
}

export function createHairSprings({ rig, nativeBones, nativeSkeleton, root, restPose = () => false, flow }) {
  validateHairRig(rig, nativeBones.length);
  if (rig.type === 'draped-hair') return createDrapedHair(nativeBones, nativeSkeleton, rig.anchors, restPose, flow);
  const nativeCount = nativeBones.length, bones = [], nodes = [], roots = [];
  const inverses = nativeSkeleton.boneInverses.map(m => m.clone());
  const bindMatrices = nativeSkeleton.boneInverses.map(m => m.clone().invert());
  const tempMatrix = new THREE.Matrix4(), tempScale = new THREE.Vector3();
  const headRestQ=new THREE.Quaternion();bindMatrices[13].decompose(new THREE.Vector3(),headRestQ,new THREE.Vector3());headRestQ.invert();
  for (const spec of rig.bones) {
    const rest = new THREE.Matrix4().compose(new THREE.Vector3().fromArray(spec.position), new THREE.Quaternion().fromArray(spec.rotation), new THREE.Vector3(1,1,1));
    const local = tempMatrix.copy(bindMatrices[spec.parent]).invert().multiply(rest);
    const bone = new THREE.Bone(); bone.name = spec.name;
    local.decompose(bone.position, bone.quaternion, bone.scale);
    (spec.parent < nativeCount ? nativeBones[spec.parent] : bones[spec.parent-nativeCount]).add(bone);
    if (spec.parent < nativeCount) roots.push(bone);
    const axis = new THREE.Vector3().fromArray(spec.tail).sub(new THREE.Vector3().fromArray(spec.position));
    const length = axis.length(); axis.normalize().applyQuaternion(new THREE.Quaternion().fromArray(spec.rotation).invert());
    const settings={...spec,follow:spec.follow??.98,globalMaxAngle:spec.globalMaxAngle??.04};
    const headAxis=new THREE.Vector3().fromArray(spec.tail).sub(new THREE.Vector3().fromArray(spec.position)).normalize().applyQuaternion(headRestQ);
    nodes.push({ spec:settings, bone, restQuaternion: bone.quaternion.clone(), axis,headAxis,length, current: new THREE.Vector3(), previous: new THREE.Vector3(), previousAnchor:new THREE.Vector3(),previousBase:new THREE.Quaternion(),headRadius: null });
    bones.push(bone); bindMatrices.push(rest); inverses.push(rest.clone().invert());
  }
  const skeleton = new THREE.Skeleton([...nativeBones, ...bones], inverses);
  const colliders = rig.colliders.map(spec => ({ spec, a: new THREE.Vector3(), b: new THREE.Vector3(), radius: 0 }));
  const anchor = new THREE.Vector3(), target = new THREE.Vector3(), direction = new THREE.Vector3(), restDirection = new THREE.Vector3(), next = new THREE.Vector3(), velocity = new THREE.Vector3();
  const point = new THREE.Vector3(), closest = new THREE.Vector3(), segment = new THREE.Vector3(), normal = new THREE.Vector3(),headDirection=new THREE.Vector3(),anchorDelta=new THREE.Vector3();
  const parentQ = new THREE.Quaternion(), baseQ = new THREE.Quaternion(), deltaQ = new THREE.Quaternion(), desiredQ = new THREE.Quaternion(), limitedQ = new THREE.Quaternion();
  const previousRoot = new THREE.Vector3(), currentRoot = new THREE.Vector3(), previousHeadQ = new THREE.Quaternion(), headQ = new THREE.Quaternion();
  let enabled = true, initialized = false, accumulator = 0, time = 0, resets = 0, ground = null, disposed = false;

  function updateColliders() {
    for (const c of colliders) {
      c.a.fromArray(c.spec.offset || [0,0,0]).applyMatrix4(nativeBones[c.spec.bone].matrixWorld);
      c.b.copy(c.spec.shape === 'capsule' ? nativeBones[c.spec.endBone].getWorldPosition(point) : c.a);
      c.radius = c.spec.radius * nativeBones[c.spec.bone].getWorldScale(tempScale).x;
    }
  }
  function nearest(c, p, out) {
    if (c.spec.shape === 'sphere') return out.copy(c.a);
    segment.subVectors(c.b,c.a); const length2=segment.lengthSq();
    return out.copy(c.a).addScaledVector(segment, length2 ? clamp(normal.subVectors(p,c.a).dot(segment)/length2,0,1) : 0);
  }
  function restState(node) {
    node.bone.parent.getWorldQuaternion(parentQ);
    baseQ.copy(parentQ).multiply(node.restQuaternion);
    node.bone.getWorldPosition(anchor);
    restDirection.copy(node.axis).applyQuaternion(baseQ).normalize();
    return node.length * node.bone.getWorldScale(tempScale).x;
  }
  function reset() {
    if (disposed) return;
    accumulator=0; resets++;
    for (const n of nodes) n.bone.quaternion.copy(n.restQuaternion);
    root.updateMatrixWorld(true); updateColliders();
    for (const n of nodes) {
      const length=restState(n); n.current.copy(anchor).addScaledVector(restDirection,length); n.previous.copy(n.current);
      // Authored bangs may intentionally touch the face. Fit the skull sphere
      // to their rest clearance, instead of popping them off the forehead.
      n.headRadius=colliders.map(c=>{
        const endClearance=n.current.distanceTo(nearest(c,n.current,closest));point.copy(anchor).lerp(n.current,.5);
        const midClearance=point.distanceTo(nearest(c,point,closest));
        return Math.max(.008,Math.min(c.radius,Math.min(endClearance,midClearance)*.90-n.spec.radius*tempScale.x));
      });
      n.previousAnchor.copy(anchor);n.previousBase.copy(baseQ);
    }
    root.getWorldPosition(previousRoot); nativeBones[13].getWorldQuaternion(previousHeadQ);
    if (ground === null) ground=previousRoot.y;
    initialized=true; skeleton.update();
  }
  function constrainLength(length) {
    direction.subVectors(next,anchor);
    if (direction.lengthSq() < 1e-12) direction.copy(restDirection); else direction.normalize();
    next.copy(anchor).addScaledVector(direction,length);
  }
  function constrainAngle(axis,maximum,length){
    direction.subVectors(next,anchor).normalize();const angle=axis.angleTo(direction);
    if(angle>maximum){deltaQ.setFromUnitVectors(axis,direction);limitedQ.identity().slerp(deltaQ,maximum/angle);next.copy(anchor).addScaledVector(direction.copy(axis).applyQuaternion(limitedQ),length);}
  }
  function step() {
    for (const n of nodes) {
      n.bone.quaternion.copy(n.restQuaternion); n.bone.updateWorldMatrix(true,false);
      const length=restState(n), spec=n.spec;
      // Transport most of the root motion. Only a small fraction becomes hair
      // inertia; full world-space inertia made short strands whip to the limit.
      deltaQ.copy(baseQ).multiply(limitedQ.copy(n.previousBase).invert());limitedQ.identity().slerp(deltaQ,spec.follow);
      anchorDelta.subVectors(anchor,n.previousAnchor).multiplyScalar(spec.follow);
      n.current.sub(n.previousAnchor).applyQuaternion(limitedQ).add(n.previousAnchor).add(anchorDelta);
      n.previous.sub(n.previousAnchor).applyQuaternion(limitedQ).add(n.previousAnchor).add(anchorDelta);
      target.copy(anchor).addScaledVector(restDirection,length);
      velocity.subVectors(n.current,n.previous).multiplyScalar(Math.exp(-spec.damping*STEP));
      next.copy(n.current).add(velocity).addScaledVector(target.sub(n.current),spec.stiffness*STEP*STEP);
      next.y -= 9.8*spec.gravity*STEP*STEP;
      constrainLength(length);
      // A cone around the animated parent's rest direction limits whipping.
      constrainAngle(restDirection,spec.maxAngle,length);
      headDirection.copy(n.headAxis).applyQuaternion(headQ).normalize();constrainAngle(headDirection,spec.globalMaxAngle,length);
      if (spec.depth > 0) for (let pass=0; pass<4; pass++) {
        for (let i=0;i<colliders.length;i++) {
          const c=colliders[i], radius=Math.min(c.radius,n.headRadius[i])+spec.radius*tempScale.x;
          for (const fraction of [.5,1]) {
            point.copy(anchor).lerp(next,fraction); nearest(c,point,closest); normal.subVectors(point,closest);
            const distance=normal.length();
            if (distance < radius) {
              if (distance < 1e-7) normal.copy(restDirection); else normal.multiplyScalar(1/distance);
              next.addScaledVector(normal,Math.min(.012,(radius-distance)/fraction)); constrainLength(length);
            }
          }
        }
        if (ground !== null && next.y < ground+.018) { next.y=ground+.018; constrainLength(length); }
      }
      // Limit the complete strand relative to the head as well as each link.
      // Per-link cones alone accumulated into very large swings on long tails.
      constrainAngle(restDirection,spec.maxAngle,length);constrainAngle(headDirection,spec.globalMaxAngle,length);
      n.previous.copy(n.current); n.current.copy(next);
      n.previousAnchor.copy(anchor);n.previousBase.copy(baseQ);
      deltaQ.setFromUnitVectors(restDirection,direction.subVectors(next,anchor).normalize());
      desiredQ.copy(deltaQ).multiply(baseQ); n.bone.quaternion.copy(parentQ).invert().multiply(desiredQ).normalize();
      n.bone.updateMatrixWorld(true);
    }
    time+=STEP;
  }
  function update(dt, { groundY } = {}) {
    if (disposed || !enabled || !Number.isFinite(dt) || dt < 0) return;
    root.updateMatrixWorld(true);
    if (Number.isFinite(groundY)) ground=groundY;
    root.getWorldPosition(currentRoot); nativeBones[13].getWorldQuaternion(headQ);
    if (!initialized || dt > .2 || currentRoot.distanceTo(previousRoot) > 1.5 || headQ.angleTo(previousHeadQ) > 2.4) reset();
    previousRoot.copy(currentRoot); previousHeadQ.copy(headQ);
    updateColliders(); accumulator+=Math.min(dt,.0667);
    let iterations=0;
    while (accumulator+1e-10 >= STEP && iterations++ < 7) { step(); accumulator-=STEP; }
    root.updateMatrixWorld(true); skeleton.update();
  }
  return {
    skeleton, bones, update, reset,
    setEnabled(value) { enabled=!!value; reset(); },
    get status() { return { available:true, enabled, bones:bones.length, colliders:colliders.length, time, resets }; },
    snapshot() { return nodes.map(n => ({ name:n.spec.name, position:n.bone.getWorldPosition(new THREE.Vector3()).toArray(), tail:n.current.toArray(), previous:n.previous.toArray(), length:n.length*n.bone.getWorldScale(new THREE.Vector3()).x })); },
    dispose() { if(disposed)return; disposed=true; roots.forEach(b=>b.removeFromParent()); skeleton.dispose(); }
  };
}

// A long curtain needs a torso-relative guide. A head-relative spring alone
// would rotate the ends right through the shoulders on a full weapon swing.
function createDrapedHair(nativeBones, skeleton, anchors, restPose, profile) {
  const [hips, chest, head] = [1, 11, 13];
  const inv = skeleton.boneInverses;
  const rest = anchors.map(p => new THREE.Vector3().fromArray(p));
  const flow = profile && createHairFlow(profile,skeleton.bones.length,rest);
  const bind = flow ? rest.concat(flow.bind) : rest;
  const bones = bind.map((_, i) => {
    const b = new THREE.Bone();
    b.name = i < rest.length ? 'back-hair-' + i : flow.names[i-rest.length];
    nativeBones[chest].add(b);
    return b;
  });
  // Append AFTER the skirt panels. Their indices and bind matrices stay intact.
  const display = new THREE.Skeleton([...skeleton.bones, ...bones], [
    ...inv.map(m => m.clone()),
    ...bind.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))
  ]);
  const chestWorld = new THREE.Matrix4(), inverse = new THREE.Matrix4();
  const headFrame = new THREE.Matrix4(), pelvisFrame = new THREE.Matrix4();
  const headQ = new THREE.Quaternion(), rotation = new THREE.Quaternion();
  const neck = new THREE.Vector3(0, .15, 34), neckShift = new THREE.Vector3();
  const bindRotation = new THREE.Quaternion().setFromRotationMatrix(inv[chest]);
  const down = new THREE.Vector3(), base = new THREE.Vector3(), target = new THREE.Vector3();
  const guides = rest.map(() => new THREE.Vector3());
  const rotations = rest.map(() => new THREE.Quaternion());
  const positions = flow ? guides.concat(flow.positions) : guides;
  const orientations = flow ? rotations.concat(flow.rotations) : rotations;
  const velocity = rest.map(() => new THREE.Vector3());
  const middle = new THREE.Vector3(), diff = new THREE.Vector3(), direction = new THREE.Vector3();
  const tilt = new THREE.Quaternion(), twist = new THREE.Quaternion();
  const tangents = rest.map((_,i) => rest[Math.min(rest.length-1,i+1)].clone().sub(rest[Math.max(i-1,0)]).normalize());
  const previous = bind.map(() => new THREE.Vector3()), tips = bind.map(() => new THREE.Vector3());
  const lag = rest.map(() => new THREE.Vector3()), motion = new THREE.Vector3();
  const identity = new THREE.Quaternion(), world = new THREE.Vector3(), last = new THREE.Vector3();
  const smooth = THREE.MathUtils.smoothstep;
  let initialized = false, enabled = true, disposed = false, time = 0, resets = 0;
  function solve(dt,settings) {
    if (disposed) return;
    chestWorld.multiplyMatrices(nativeBones[chest].matrixWorld, inv[chest]);
    inverse.copy(chestWorld).invert();
    headFrame.multiplyMatrices(inverse, nativeBones[head].matrixWorld).multiply(inv[head]);
    pelvisFrame.multiplyMatrices(inverse, nativeBones[hips].matrixWorld).multiply(inv[hips]);
    headQ.setFromRotationMatrix(headFrame).normalize();
    neckShift.copy(neck).applyMatrix4(headFrame).sub(neck);
    const atRest = restPose();
    // Project both edges of the sash onto the rear axis, including the
    // skirt's flare when the hips swing back during a heavy strike.
    const m = pelvisFrame.elements;
    const sash = 22 * m[9] + m[13] + Math.hypot(3.25*m[1], 3.02*m[5]);
    const spread = Math.abs(headFrame.elements[1]);
    // A turn past the shoulder can fold the inside lock under the collar.
    // Ease its twist and lift the root just for this part of the turn.
    const turn = smooth(-headFrame.elements[5], -.27, .24);
    down.set(0,-1,0).transformDirection(inverse);
    // Signed velocity of the animated attachment, in the torso frame. Filter
    // only the secondary lag, never the attachment or the collision envelope.
    world.copy(rest[0]).applyMatrix4(headFrame).applyMatrix4(chestWorld);
    const snap = !initialized || dt > .2 || world.distanceToSquared(last) > 2.25 ||
      (flow && (settings?.clothReset || dt > .12));
    if (dt > 0 || snap) {
      if (snap && flow) {
        if (initialized) resets++;
        flow.reset();
      }
      motion.copy(last).applyMatrix4(inverse).sub(target.copy(world).applyMatrix4(inverse));
      motion.multiplyScalar(.016 / Math.max(dt, .004)).clampLength(0, .88);
      last.copy(world);
    }
    for (let i = 0; i < rest.length; ++i) {
      const p = rest[i], t = i / (rest.length - 1);
      const follow = (1 - t) ** (2.25 + turn * 1.2);
      rotation.copy(identity).slerp(headQ, follow);
      // Transfer turn around the neck, without carrying full pitch into the
      // lower locks when the actor looks up or leans into a jump.
      target.copy(p).sub(neck).applyQuaternion(rotation).add(neck).addScaledVector(neckShift, follow);
      const bend = smooth(t, -.10, .57);
      target.z += bend * (p.z - target.z) * .88 + .58 * turn * (1 - smooth(t, 0, .42));
      // Allow the hair to hang below the neck instead of inheriting head pitch.
      const loose = smooth(t, .01, 1);
      // Exact damped response over the frame. Tips trail the roots, with no
      // accumulated energy on teleports or between preview poses.
      if (snap || !enabled || atRest) {
        lag[i].set(0,0,0);
        velocity[i].set(0,0,0);
      } else if (dt > 0) {
        const rate = 39 - 24*t, decay = Math.exp(-rate*dt);
        diff.subVectors(lag[i], motion);
        velocity[i].addScaledVector(diff, rate);
        diff.addScaledVector(velocity[i], dt);
        lag[i].copy(motion).addScaledVector(diff, decay);
        velocity[i].addScaledVector(diff, -rate).multiplyScalar(decay);
      }
      target.x += loose * (down.x * 1.86 + lag[i].x * 1.65);
      target.y += loose * (down.y * 1.64 + lag[i].y * 1.39);
      target.z += loose * (.50 * (down.z + 1) + lag[i].z * .32);
      // Round the transition over the shoulders. Sample the lower back in the
      // moving pelvis frame so a bent waist never drags the hair inward.
      const lower = smooth(t, .36, 1);
      base.set(0, 2.32, p.z).applyMatrix4(pelvisFrame);
      const shoulder = (1 - smooth(t, .23, .67)) * (.25 + .48*spread + .43*turn);
      const limit = Math.max(p.y - .36, 2.91 + shoulder,
        2.91 + Math.max(0, Math.max(base.y + .5, sash) - 2.46) * 1.62 * lower);
      const gap = limit - target.y;
      target.y += smooth(t, -.045, .257) * .5 * (gap + Math.sqrt(gap*gap + .055));
      guides[i].copy(atRest ? p : target);
      rotations[i].copy(atRest ? identity : rotation);
    }
    if (!atRest) {
      // A turned head and the rear clearance of the shoulder can be several
      // units apart. Share this bend across the nape instead of hinging at it.
      const g = guides, reach = g[1].y - g[0].y;
      const ease = smooth(reach, 1.17, 2.87);
      g[0].y += .273*ease*reach;
      g[1].lerp(middle.lerpVectors(g[0],g[2],.5),.66*ease);
      g[1].z += .08*ease;
      g[2].lerp(middle.lerpVectors(g[1],g[3],.5),.29*ease);
      g[2].z += .048*ease;
      g[3].lerp(middle.lerpVectors(g[2],g[4],.5),.20*ease);
      rotations[0].slerp(identity,.135*ease);
      rotations[1].slerp(identity,.23*ease);
      // The rearward sweep of a sleeve changes the shoulder clearance.
      if (nativeBones[15] && nativeBones[23]) {
        const left = base.set(4.6,0,31.3).applyMatrix4(inv[15]).applyMatrix4(nativeBones[15].matrixWorld).applyMatrix4(inverse).y;
        const right = base.set(-4.6,0,31.3).applyMatrix4(inv[23]).applyMatrix4(nativeBones[23].matrixWorld).applyMatrix4(inverse).y;
        const lift = .8*smooth(Math.max(left,right),.12,1.27);
        g[0].y += .12*lift;
        g[1].y += .50*lift;
        g[2].y += lift;
        g[3].y += .55*lift;
        g[4].y += .16*lift;
      }
      // Distribute the change of direction down the locks. The slower
      // stations near the tips may bend freely without moving the scalp.
      for (let i=1;i<g.length-1;i++) {
        const d = i<3 ? .55 : .37;
        middle.lerpVectors(g[i-1],g[i+1],.5);
        middle.y = Math.max(middle.y, g[i].y - .55);
        g[i].lerp(middle,d);
      }
      // Xuanche's back kick lifts the robe behind a nearly horizontal
      // torso. Bend the free locks around it without stretching the guides.
      if (flow && down.y < -.35) {
        const left = base.setFromMatrixPosition(nativeBones[4].matrixWorld).applyMatrix4(inverse).y;
        const right = base.setFromMatrixPosition(nativeBones[8].matrixWorld).applyMatrix4(inverse).y;
        const flare = smooth(-down.y,.35,.72) * smooth(Math.max(left,right),.2,6);
        if (flare > 0) {
          middle.set(0,0,0);
          for (let i=3;i<g.length;i++) {
            direction.subVectors(g[i],g[i-1]).add(middle);
            const angle = .41 * flare * smooth(i,1,5);
            const c=Math.cos(angle), s=Math.sin(angle);
            middle.y += (c-1)*direction.y - s*direction.z;
            middle.z += s*direction.y + (c-1)*direction.z;
            g[i].add(middle);
          }
        }
      }
      // Follow the curve on the free section, including the tips. Bone
      // positions stay in chest space, independent of the combat skeleton.
      for (let i=2;i<g.length;i++) {
        const t = i / (g.length-1);
        direction.subVectors(g[Math.min(g.length-1,i+1)],g[i-1]).normalize();
        tilt.setFromUnitVectors(tangents[i],direction);
        tilt.slerp(identity,1-.67*smooth(t,.2,1));
        // A small twist lets opposite edges of the wide sheet arrive at
        // different times. No oscillation remains once motion settles.
        const roll = .19 * smooth(t,.25,1) * lag[i].x;
        twist.setFromAxisAngle(direction,roll);
        rotations[i].premultiply(tilt).premultiply(twist);
      }
    }
    if (flow) {
      if (enabled && !atRest && dt>0 && dt<=.12 && !settings?.clothReset) {
        flow.advance(dt,settings,chestWorld,inverse,headFrame,down);
      }
      flow.apply(guides,rotations);
    }
    for (let i=0;i<bones.length;i++) {
      const b = bones[i];
      target.copy(positions[i]);
      b.position.copy(target).applyMatrix4(inv[chest]);
      b.quaternion.copy(bindRotation).multiply(orientations[i]);
      b.updateMatrixWorld(true);
      if (dt > 0 || snap) previous[i].copy(tips[i]);
      tips[i].copy(target).applyMatrix4(chestWorld);
      if (snap) previous[i].copy(tips[i]);
    }
    initialized = true;
    if (enabled) time += dt;
  }
  function reset() {
    initialized = false;
    resets++;
    solve(0);
  }
  return {
    skeleton:display, bones, reset,
    syncPose(){ solve(0); },
    update(dt,settings){ if (Number.isFinite(dt) && dt > 0) solve(dt,settings); },
    setEnabled(value){ enabled = !!value; reset(); },
    get status(){ return {available:true,enabled,bones:bones.length,colliders:2,time,resets}; },
    snapshot(){
      return bones.map((b,i) => {
        const parent = i<rest.length ? i-1 : flow.parents[i-rest.length];
        const start = parent>=0 ? tips[parent] : nativeBones[head].getWorldPosition(new THREE.Vector3());
        return {name:b.name, position:start.toArray(), tail:tips[i].toArray(),
          previous:previous[i].toArray(), length:start.distanceTo(tips[i])};
      });
    },
    dispose(){ if (disposed) return; disposed = true; bones.forEach(b=>b.removeFromParent()); display.dispose(); }
  };
}
