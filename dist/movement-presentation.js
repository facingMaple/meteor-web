// Render-only locomotion. Sample Leng Yan's personal BANIM directly: selecting
// her replacement mesh normally resolves to character 0, including its clips.
import { MathUtils, Quaternion, Vector3 } from './vendor/three.module.js';
import { readGameAsset } from './game-assets.js';
import { parseNativeAnimation } from './native-character.js';
import { characterMovementStyle, MOVEMENT_STYLES } from './character-catalog.js';

const { clamp, lerp, smoothstep } = MathUtils;
// Four performances share the same phase/foot constraints. Classic bypasses
// the layer entirely. Times below affect settling only, never the action clock.
const profiles = {
  light:  {reference:.80, width:.26, swing:.71, wrist:.58, lag:.32, lean:0,    tuck:.14, dip:.65, settle:.215, ease:.105},
  grace:  {reference:.96, width:.43, swing:.56, wrist:.42, lag:.57, lean:-.05, tuck:.10, dip:.52, settle:.25,  ease:.135},
  swift:  {reference:.53, width:.20, swing:.58, wrist:.70, lag:.14, lean:.06,  tuck:.20, dip:.72, settle:.155, ease:.075},
  strong: {reference:.24, width:.39, swing:.86, wrist:.45, lag:.23, lean:-.03, tuck:.09, dip:.82, settle:.23,  ease:.115}
};

// P1.POS start, loop-start, loop-end for steps; endpoints for jumps.
// Backflips use different rotations and timing on P1. Keep the native flip.
const steps = { 141:[467,472,511], 142:[540,545,583], 143:[611,616,656] };
const jumps = { 151:[686,700], 152:[701,705], 153:[730,744], 154:[745,749], 155:[774,788], 156:[789,793] };
const heavy = new Set(['spear','blade','hammer','musket','qiankun']);
const paired = new Set(['dual','ninja']);
const body = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,22,23,24,25];
const sides = [1,-1];
const right = new Vector3(1,0,0), up = new Vector3(0,1,0), forward = new Vector3(0,0,1);
const a = new Quaternion(), b = new Quaternion(), parent = new Quaternion(), change = new Quaternion();
const axis = new Vector3(), target = new Vector3();

function readRotation(view, offset, q) {
  return q.set(view.getFloat32(offset+4,true), view.getFloat32(offset+8,true),
    view.getFloat32(offset+12,true), view.getFloat32(offset,true)).normalize();
}

// Only take local rotations and pelvis height. Never import d_base displacement,
// weapon dummies, their parents or the other character's limb lengths.
function mixFrame(bones, clip, frame, weight, armWeight = weight, next) {
  const low = Math.floor(frame), frac = frame-low, view = clip.view;
  const x = clip.frameOffset(low), y = clip.frameOffset(next ?? low+1);
  const hip = bones[0].position;
  hip.z = lerp(hip.z, lerp(view.getFloat32(x+16,true),view.getFloat32(y+16,true),frac), weight);
  for (const i of body) {
    const amount = i >= 14 ? armWeight : weight;
    if (!amount) continue;
    const at = 20 + i*16;
    readRotation(view,x+at,a).slerp(readRotation(view,y+at,b),frac);
    bones[i].quaternion.slerp(a,amount);
  }
}

// Rotate in the actor's axes, regardless of world yaw or the BNC bind pose.
function turn(c, i, direction, angle) {
  const bone = c.bones[i];
  bone.parent.getWorldQuaternion(parent).invert().multiply(c.group.quaternion);
  axis.copy(direction).applyQuaternion(parent);
  bone.quaternion.premultiply(change.setFromAxisAngle(axis,angle));
}

function aim(c, i, x, y, z, weight) {
  const bone = c.bones[i];
  bone.parent.getWorldQuaternion(parent).invert().multiply(c.group.quaternion);
  axis.copy(c.bones[i+1].position).applyQuaternion(bone.quaternion).normalize();
  target.set(x,y,z).normalize().applyQuaternion(parent);
  change.setFromUnitVectors(axis,target).multiply(bone.quaternion);
  bone.quaternion.slerp(change,weight);
}

function stepPose(actor, clip, pose, frame, style) {
  const c = actor.character, id = pose.id, run = id === 144;
  const phase = clamp((frame-pose.loopStart)/(pose.loopEnd-pose.loopStart),0,1);
  const intro = smoothstep(frame,pose.start,pose.loopStart);
  const twoHanded = heavy.has(actor.weapon);
  const sameLead = c.poses[141]?.source===1;
  const weightBody = style.reference * (run ? intro : 1);
  if (run) {
    // Opposite leading feet. Align the toe-offs before mixing, including the
    // seam from frame 339 to 323, and keep the player's existing step clock.
    const sample = 323 + (phase*17+(sameLead ? 0 : 6.65))%17;
    mixFrame(c.bones,clip,sample,weightBody,twoHanded ? 0 : .93*weightBody, sample>=339 ? 323 : undefined);
  } else {
    const [start,lo,hi] = steps[id];
    const sample = frame<pose.loopStart ? lerp(start,lo,(frame-pose.start)/(pose.loopStart-pose.start)) : lerp(lo,hi,phase);
    mixFrame(c.bones,clip,sample,weightBody,twoHanded ? 0 : .9*weightBody);
  }
  const cycle = (phase-(sameLead && run ? 6.65/17 : 0)) * 2 * Math.PI;
  turn(c,11,right,style.lean*intro);
  turn(c,12,right,-style.lean*.48*intro);
  if (actor.standingTurn) {
    const yaw = (id===141 ? -1 : 1) * (1-smoothstep(actor.standingTurn.elapsed,0,.2));
    turn(c,11,up,.07*yaw);
    turn(c,12,up,.13*yaw);
    return;
  }
  if (twoHanded) return;
  for (const side of sides) {
    const index = side===1 ? 15 : 23;
    // Keep the weapon hand restrained. The free arm supplies the counter-swing.
    const weight = (side===-1 || paired.has(actor.weapon) ? .3 : 1) * intro;
    if (run) {
      const swing = -side*Math.cos(cycle-1.02), lift = -side*Math.cos(cycle-1.02-style.lag);
      aim(c,index,style.width*side,-.84,-.2+style.swing*swing,.78*weight);
      aim(c,index+1,side*(.02-.21*lift),-.2+style.wrist*lift,.95,.92*weight);
    } else {
      const offset = side*Math.cos(cycle-.5);
      aim(c,index,style.width*side,-.85,-.21-.24*side+.12*offset,.63*weight);
      aim(c,index+1,side*(.05+.08*side),-.08-.38*side+.09*offset,.94,.84*weight);
    }
  }
}

function airPose(actor, clip, pose, frame, style) {
  const range = jumps[pose.id];
  if (!range) return;
  const c = actor.character, u = (frame-pose.start)/(pose.end-pose.start);
  const twoHanded = heavy.has(actor.weapon);
  mixFrame(c.bones,clip,lerp(range[0],range[1],u),style.reference,twoHanded ? 0 : .9*style.reference);
  if (twoHanded || pose.id>152) return;
  const t = pose.id===151 ? 14*u : 15+4*u;
  const w = smoothstep(t,1,7)*(1-smoothstep(t,13,19));
  const apex = Math.sin((t-1)*Math.PI/18);
  aim(c,15,.3+style.width,-.62+.28*apex,-.82,.8*w);
  aim(c,16,.69,-.7,-.16,.87*w);
  aim(c,23,-.6,-.79+.33*apex,.73,.26*w);
  aim(c,24,.15,.14+.5*apex,.93,.3*w);
}

// Two-link leg solver. Preserve the knee's original bend plane and the shoe's
// world orientation. Saturate at reach instead of scaling any bone.
const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3(), pole = new Vector3();
const goal = new Vector3(), bend = new Vector3(), toe = new Vector3(), other = new Vector3();
const shoe = new Quaternion();
function pointAt(bone, from, to, desired) {
  axis.subVectors(to,from).normalize();
  target.subVectors(desired,from).normalize();
  change.setFromUnitVectors(axis,target);
  bone.parent.getWorldQuaternion(parent);
  change.premultiply(a.copy(parent).invert()).multiply(parent);
  bone.quaternion.premultiply(change);
}
function solveLeg(bones, index, end) {
  const thigh = bones[index], shin = bones[index+1], foot = bones[index+2];
  thigh.getWorldPosition(hip);
  shin.getWorldPosition(knee);
  foot.getWorldPosition(ankle);
  foot.getWorldQuaternion(shoe);
  const upper = hip.distanceTo(knee), lower = knee.distanceTo(ankle);
  const length = clamp(end.distanceTo(hip), Math.abs(upper-lower)+.001, upper+lower-.001);
  axis.subVectors(end,hip).normalize();
  pole.subVectors(knee,hip);
  pole.addScaledVector(axis,-pole.dot(axis));
  if (pole.lengthSq()<1e-7) return;
  const along = (upper*upper-lower*lower+length*length)/(2*length);
  bend.copy(hip).addScaledVector(axis,along).addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,upper*upper-along*along)));
  pointAt(thigh,hip,knee,bend);
  foot.getWorldPosition(ankle);
  pointAt(shin,bend,ankle,end);
  shin.getWorldQuaternion(parent);
  foot.quaternion.copy(parent.invert()).multiply(shoe);
}

function newFoot() {
  return {anchor:new Vector3(), planted:false, height:0, probe:0};
}
function plantFeet(actor, state, dt, ground) {
  const {bones} = actor.character, base = actor.root.position;
  for (const leg of [3,7]) {
    const foot = leg===3 ? state.left : state.right;
    bones[leg+2].getWorldPosition(ankle);
    bones[leg+3].getWorldPosition(toe);
    const height = Math.min(ankle.y-.18,toe.y-.07)-base.y;
    const contact = 1-smoothstep(height,.025,.14);
    if (!contact) { foot.planted=false; foot.height=0; continue; }
    if (!foot.planted || Math.hypot(foot.anchor.x-ankle.x,foot.anchor.z-ankle.z)>.32) {
      foot.anchor.copy(ankle);
      foot.planted=true;
      foot.probe=0;
    }
    // Only the local player's supporting feet probe terrain, bounded to the
    // same step and never used by movement or collision.
    if (ground && actor.hero && (foot.probe-=dt)<=0) {
      const floor = ground(foot.anchor.x,foot.anchor.z,base.y+.3);
      foot.height = Math.abs(floor-base.y)<.28 ? floor-base.y : 0;
      foot.probe=.06;
    }
    goal.copy(ankle);
    goal.x+=clamp(foot.anchor.x-ankle.x,-.12,.12)*contact;
    goal.z+=clamp(foot.anchor.z-ankle.z,-.12,.12)*contact;
    goal.y+=clamp(foot.height-height,-.09,.16)*contact;
    if (goal.distanceToSquared(ankle)>.000004) solveLeg(bones,leg,goal);
  }
}

function evade(actor, pose, frame, roll, style) {
  const c = actor.character, bones = c.bones;
  const t = (frame-pose.start)/(pose.end-pose.start);
  const envelope = smoothstep(t,0,.2)*(1-smoothstep(t,.64,1));
  if (!envelope) return;
  bones[5].getWorldPosition(ankle);
  bones[9].getWorldPosition(other);
  if (roll) {
    // Tuck only airborne feet. The hands, shoulder and supporting leg retain
    // their original contacts even while the torso is upside down.
    const base = actor.root.position.y;
    for (const leg of [3,7]) {
      bones[leg+2].getWorldPosition(ankle);
      const tuck = envelope*smoothstep(ankle.y-base,.38,.93);
      if (tuck>0) {
        bones[leg].getWorldPosition(hip);
        goal.copy(ankle).lerp(hip,style.tuck*tuck);
        solveLeg(bones,leg,goal);
      }
    }
  } else {
    const spread = Math.hypot(ankle.x-other.x,ankle.z-other.z);
    const amount = (.09+.12*style.reference)*envelope*smoothstep(spread,1.65,2.55);
    if (!amount) return;
    const leg = ankle.y>other.y ? 3 : 7;
    goal.copy(leg===3 ? ankle : other);
    bones[leg].getWorldPosition(hip);
    goal.x=lerp(goal.x,hip.x,amount);
    goal.z=lerp(goal.z,hip.z,amount);
    solveLeg(bones,leg,goal);
    turn(c,11,right,.27*amount);
  }
}

function snapshot() {
  return {rotations:body.map(()=>new Quaternion()), height:0};
}
function save(out, bones) {
  out.height=bones[0].position.z;
  for (let k=0;k<body.length;k++) out.rotations[k].copy(bones[body[k]].quaternion);
}
function set(bones, src, weight=1) {
  bones[0].position.z = weight===1 ? src.height : lerp(bones[0].position.z,src.height,weight);
  for (let k=0;k<body.length;k++) {
    const q = bones[body[k]].quaternion;
    if (weight===1) q.copy(src.rotations[k]);
    else q.slerp(src.rotations[k],weight);
  }
}
function actorState(actor, style) {
  return {style,character:actor.character, appearance:actor.character.appearance, weapon:actor.weapon,
    original:snapshot(), last:snapshot(), from:snapshot(), left:newFoot(), right:newFoot(),
    position:actor.root.position.clone(), kind:null, age:0, clock:0, landing:Infinity};
}

function movement(actor, id) {
  if (actor.dead || actor.guard || actor.musketAim || actor.wallRun || actor.wallKick ||
      actor.combat.reacting || actor.networkReactionPhase || actor.scriptInputBlocked) return null;
  if (id>=176 && id<=179) return 'roll';
  if ((id>=164 && id<=175) || (id>=505 && id<=512)) return 'dash';
  if (actor.combat.busy || actor.combat.poseBlend) return null;
  if (id>=151 && id<=158 || id===180) return 'air';
  if (!actor.grounded) return null;
  if (id===actor.combat.stance || id===0) return 'idle';
  if (id>=141 && id<=144) return id;
  if (id===10 || (id>=145 && id<=148)) return 'crouch';
  return null;
}

function shape(actor, s, clip, kind, pose, frame, dt, ground) {
  const {character:c} = actor, bones = c.bones;
  const style = profiles[s.style];
  const entering = s.kind!==kind;
  if (entering) {
    if (s.kind==='air' && actor.grounded && kind!=='dash' && kind!=='roll') s.landing=0;
    if (kind==='air' || kind==='dash' || kind==='roll') s.landing=Infinity;
    const stopping = kind==='idle' && typeof s.kind==='number';
    s.duration = s.kind===null || kind==='roll' || kind==='dash' ? 0 :
      stopping ? style.settle*.76 : kind==='air' ? .07 : style.ease;
    s.stopping = stopping;
    [s.from,s.last]=[s.last,s.from];
    s.kind=kind;
    s.age=0;
    s.left.planted=s.right.planted=false;
  }
  s.age+=dt;
  s.clock+=dt;
  if (kind==='roll' || kind==='dash') {
    evade(actor,pose,frame,kind==='roll',style);
    return;
  }
  if (kind==='air') airPose(actor,clip,pose,frame,style);
  else if (typeof kind==='number') stepPose(actor,clip,pose,frame,style);
  else if (kind==='idle') {
    const breath = Math.sin(s.clock*(3.15-7.5*style.ease));
    const brake = s.stopping ? Math.sin(Math.PI*clamp(s.age/.235,0,1)) : 0;
    turn(c,11,right,.015*breath+.105*brake);
    turn(c,12,right,-.009*breath-.057*brake);
    turn(c,11,forward,.012*Math.sin(s.clock*1.175));
    bones[0].position.z+=.095*breath-.59*brake;
  } else if (kind==='crouch') {
    turn(c,11,right,-.052);
    turn(c,12,right,.04);
  }
  if (s.age<s.duration) set(bones,s.from,1-smoothstep(s.age,0,s.duration));
  // 180 normally holds frame 811 until touchdown, then the controller
  // switches to the next command. Recover just the planted compression.
  const settle = style.settle*(kind==='idle' ? 1 : .68);
  if (s.landing<settle) {
    s.landing+=dt;
    const p = s.landing/settle;
    const w = smoothstep(p,0,.27)*(1-smoothstep(p,.34,1));
    mixFrame(bones,c.animations[0],812+3*smoothstep(p,0,.6),style.dip*w,heavy.has(actor.weapon) ? 0 : .4*w);
  }
  if (kind!=='air') plantFeet(actor,s,dt,ground);
}

// Applied after fixed-step interpolation (and guest prediction), before hair,
// clothing and weapons. Each draw is paired with restore() in the frame finally.
export class MovementPresentation {
  constructor(ground) {
    this.ground=ground;
    this.preference='auto';
    this.states=new WeakMap();
    this.applied=[];
  }
  styleFor(character,appearance,hero) {
    if (hero && this.preference!=='auto') return this.preference;
    return characterMovementStyle(character,appearance) ?? 'classic';
  }
  setPreference(value) {
    this.preference = Object.hasOwn(MOVEMENT_STYLES,value) ? value : 'auto';
  }
  prepare() {
    if (!this.loading) {
      const url = new URL('./assets/original/characters/p1/p1.amb',import.meta.url);
      this.loading=readGameAsset(url,'arrayBuffer').then(buffer=>{
        const clip=parseNativeAnimation(buffer);
        if (clip.boneCount!==30 || clip.frameCount<794) throw new Error('冷燕动作与人物骨架不匹配');
        this.clip=clip;
      }).catch(error=>console.warn('身法动作未能载入，本局保留经典动作',error));
    }
    return this.loading;
  }
  reset() {
    this.states=new WeakMap();
    if (!this.clip) this.loading=null;
  }
  forget(actor) { this.states.delete(actor); }
  apply(actor,dt,paused=false) {
    const c = actor.character, timeline = actor.combat?.timeline;
    const style=this.styleFor(actor.modelId ?? c.nativeCharacterId,c.appearance,actor.hero);
    if (style==='classic' || !timeline || actor.disposed || actor.scriptRemoved || !actor.root.visible ||
        c.sourceRestPose || c.bones?.length!==30 || !c.refreshRenderPose) {
      this.forget(actor);
      return;
    }
    if (!this.clip) { this.prepare(); return; }
    const pose = timeline.pose;
    let s = this.states.get(actor);
    if (s && (s.style!==style || s.character!==c || s.appearance!==c.appearance || s.weapon!==actor.weapon ||
              s.position.distanceToSquared(actor.root.position)>2.25)) {
      this.forget(actor);
      s=null;
    }
    // A predicted attack or snapshot may already have moved to a different
    // source from the authoritative timeline. Do not overwrite that pose.
    const kind = movement(actor,pose.id);
    const matched = c.source===pose.source && c.frame>=pose.start && c.frame<=pose.end;
    let release=0;
    if (!kind || !matched) {
      if (s && matched && !actor.dead && !actor.guard && !actor.combat.reacting && pose.attacks?.length) {
        const hit = Math.min(...pose.attacks.map(window=>window.start));
        if (hit>pose.start && c.frame<hit) {
          release=1-smoothstep(Math.max(timeline.elapsed/.085,(c.frame-pose.start)/(hit-pose.start)),0,1);
        }
      }
      if (!release) { this.forget(actor); return; }
    }
    if (!s) {
      s=actorState(actor,style);
      this.states.set(actor,s);
    }
    save(s.original,c.bones);
    this.applied.push(s);
    if (release) {
      set(c.bones,s.last,release);
    } else if (paused && s.kind===kind) {
      set(c.bones,s.last);
    } else {
      shape(actor,s,this.clip,kind,pose,c.frame,dt,this.ground);
      save(s.last,c.bones);
      s.position.copy(actor.root.position);
    }
    c.refreshRenderPose(c.renderStride);
  }
  restore() {
    for (const s of this.applied) {
      const c=s.character;
      set(c.bones,s.original);
      c.refreshRenderPose(c.renderStride);
    }
    this.applied.length=0;
  }
}
