// Ordinary jumps only. A fitted native jump takes precedence over the
// procedural layer. Neither changes scene motion or the attack timeline.
import { Euler, MathUtils, Quaternion, Vector3 } from './vendor/three.module.js';
import { usesEnhancedLocomotion } from './character-catalog.js';
import { NATIVE_AIR_PHYSICS, NATIVE_JUMP_POSES, NATIVE_JUMP_HOLD_SECONDS, nativeTraversalDirection } from './native-traversal.js';

const { lerp, smoothstep } = MathUtils;
// Shared BANIM skeleton. Leave fingers, weapon sockets and root X/Y alone.
const joints = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,22,23,24,25];
// Sample only local angles from these common poses. No attack events, root
// translation, or weapon tracks from the donor poses enter the simulation.
const brace = 655; // first crouched frame of 151
const clips = new WeakMap();
const temporary = new Quaternion();

function key(clip, frame) {
  let keys = clips.get(clip);
  if (!keys) {
    keys = new Map();
    clips.set(clip, keys);
  }
  if (!keys.has(frame)) {
    const start = clip.frameOffset(frame)+20, data = clip.view;
    keys.set(frame,joints.map(i=>{
      const at=start+16*i;
      return new Quaternion(data.getFloat32(at+4,true),data.getFloat32(at+8,true),
        data.getFloat32(at+12,true),data.getFloat32(at,true)).normalize();
    }));
  }
  return keys.get(frame);
}

function sample(c, frame, weight, first=0, last=25) {
  if (!weight) return;
  const clip=c.animations[0], index=Math.floor(frame);
  const a=key(clip,index), b=key(clip,index+1);
  for(let k=0;k<joints.length;k++) {
    const i=joints[k];
    if(i<first || i>last)continue;
    temporary.slerpQuaternions(a[k],b[k],frame-index);
    c.bones[i].quaternion.slerp(temporary,weight);
  }
}

function snapshot() {
  return { rotations:joints.map(()=>new Quaternion()), height:0, curl:0 };
}
function save(pose,c) {
  pose.height=c.bones[0].position.z;
  for(let k=0;k<joints.length;k++)pose.rotations[k].copy(c.bones[joints[k]].quaternion);
}
function blend(c,pose,amount=1,armAmount=amount) {
  if (!amount && !armAmount) return;
  const hip=c.bones[0].position;
  hip.z=amount===1 ? pose.height : lerp(hip.z,pose.height,amount);
  for(let k=0;k<joints.length;k++){
    const q=c.bones[joints[k]].quaternion;
    const weight=joints[k]>=14 ? armAmount : amount;
    if(weight===1)q.copy(pose.rotations[k]);
    else if(weight)q.slerp(pose.rotations[k],weight);
  }
}

// Native thigh +X is along the femur, the knee hinges around -Z.
// Set thigh pitch in actor space so turning the pelvis doesn't cross the legs.
const neutral = new Quaternion(.5, -.5, -.5, .5);
const hinge = new Vector3(0,0,1);
const parentInverse = new Quaternion();
const angles = new Euler();
const rad = Math.PI / 180;

function leg(b, i, lift, bend, point, spread, outward=.05) {
  const side = i===3 ? 1 : -1;
  angles.set(-lift*rad, side*spread*rad, side*outward, 'ZYX');
  b[i].quaternion.setFromEuler(angles).multiply(neutral).premultiply(parentInverse);
  b[i+1].quaternion.setFromAxisAngle(hinge, -bend*rad);
  b[i+2].quaternion.setFromAxisAngle(hinge, (bend-lift-point)*rad);
}

// Keep the ankle and toe in place while folding the planted leg. The root
// displacement is in native rig units, and never changes the collision body.
function compress(c, depth) {
  const b=c.bones;
  for(const index of [3,7]) {
    const half=Math.acos(Math.min(1,Math.abs(b[index+1].quaternion.w)));
    const delta=Math.acos(Math.max(0,Math.cos(half)-depth/18.21))-half;
    b[index].rotateZ(delta*.96);
    b[index+1].rotateZ(-2*delta);
    b[index+2].rotateZ(delta*1.04);
  }
  b[0].position.z-=depth;
  b[11].rotateZ(.073*depth);
  b[13].rotateZ(-.042*depth);
}

function takeoffLeg(c,run) {
  if(run<.2)return 3;
  const left=c.bones[5].getWorldPosition(new Vector3());
  const right=c.bones[9].getWorldPosition(new Vector3());
  const stride=c.group.worldToLocal(left).sub(c.group.worldToLocal(right));
  // Lift the free foot, letting the lower foot finish its push.
  return (Math.abs(stride.y)>.07 ? stride.y : stride.z)>=0 ? 3 : 7;
}

function singleBlade(weapon) {
  return weapon==='sword' || weapon==='dagger' || weapon==='ninja';
}

function swordArms(s,phase,pulse,reach) {
  const {c,lead,run}=s, b=c.bones;
  // The shoulder leads, then the elbow folds and the wrist settles.
  const follow=smoothstep(phase,.16,.57)*(1-smoothstep(phase,.61,1));
  const swing=lead===7 ? run : 0;
  sample(c,10345,1,14,17);
  sample(c,11350,.76-.20*pulse,14,17);
  b[15].rotateY(.06*run);
  b[15].rotateZ(-run*(.28-.14*pulse));
  sample(c,15713,swing*(.73+.27*pulse),14,17);
  b[16].rotateZ(.11-.13*follow-.21*swing*follow);
  b[16].rotateX(-.24*(1-swing));
  b[17].rotateZ(-.04-.08*follow);
  // Carry the hilt beside the hip with a bent elbow. Turn the forearm
  // with the grip so the blade stays forward through takeoff and landing.
  sample(c,5781.82-.52*pulse+.14*reach,1,22,25);
  sample(c,10343,.32,22,25);
  b[23].rotateY(-.19);
  b[23].rotateZ(-.12-.06*run+.09*swing);
  b[23].rotateX(.35+.08*pulse);
  b[24].rotateZ(-.06-.16*follow);
  b[24].rotateX(-.1);
  b[25].rotateY(.12+.09*follow+.14*swing);
}

function arms(s,phase,pulse,reach) {
  const {c,weapon,run}=s;
  if (weapon==='sword') return swordArms(s,phase,pulse,reach);
  if (weapon==='spear' || weapon==='hammer') {
    // Keep both grips from the same two-handed sample throughout the jump.
    sample(c,weapon==='spear' ? 2570.9+.85*pulse : 7592+32*phase,1,14,25);
    return;
  }
  // Carry the free hand out and back, with the elbow following the shoulder.
  sample(c,3652.68-.81*pulse+.2*reach,1,14,17);
  if (singleBlade(weapon)) sample(c,6851-(1.65+run)*pulse+reach,1,22,25);
  else sample(c,3919.75+1.2*phase,1,22,25);
}

function leap(s,phase,approach) {
  const {c,lead,run,large,lateral}=s, b=c.bones;
  // Thigh and heel peak at different times. Let the knee open as the mass
  // of the body passes its apex. The rear heel follows a little later.
  const lift=smoothstep(phase,.04,.45)*(1-smoothstep(phase,.46,1));
  const fold=smoothstep(phase,.04,.36)*(1-smoothstep(phase,.37,.94));
  const trail=smoothstep(phase,.14,.64)*(1-smoothstep(phase,.66,1));
  const pulse=smoothstep(phase,.1,.54)*(1-smoothstep(phase,.58,1));
  const side=lead===3?1:-1;
  const twist=.38-side*(.11+.32*run)*lift;
  const lean=-.12+.21*run+.23*(1-pulse)-.11*pulse+.12*approach;
  // The common pose supplies the spine, neck, head and toe curls. Counter
  // the pelvis turn at the shoulders so the gaze follows the jump.
  sample(c,16065,1,0,13);
  sample(c,13664.5,.47,0,13);
  b[0].position.z=19.75+.46*lift;
  b[0].rotateZ(twist);
  if(lateral) {
    // Bank into the launch, then let the lead foot come under the body.
    const bank=lateral*(.28-.47*smoothstep(phase,.18,.8));
    b[0].rotateX(-bank);
    b[11].rotateY(-.36*bank);
  }
  b[11].rotateX(-twist-.14*side*run*lift);
  b[11].rotateZ(lean);
  b[13].rotateZ(-.67*lean-.075*pulse);
  parentInverse.copy(c.nativeSpace.quaternion).multiply(b[0].quaternion)
    .multiply(b[1].quaternion).multiply(b[2].quaternion).invert();
  leg(b,lead,
    lerp(16+(51+19*run+10*large)*lift,14+18*run,approach),
    lerp(32+(79+16*large+4*run)*fold,20+7*run,approach),
    lerp(28+19*lift,3,approach),8+3*lift+(lateral?21:0));
  leg(b,lead===3 ? 7 : 3,
    lerp(-11-17*run+(19+18*run)*trail,-6-11*run,approach),
    lerp(10+(30+20*run+9*large)*trail,10+22*run,approach),
    lerp(51-8*trail,12,approach),6,lateral ? .13+.29*(1-approach) : .05);
  arms(s,phase,pulse,approach);
  // Start unwinding toward the ground stance before the first foot plants.
  // Never reach back to a stride sample when landing out of a full sprint.
  if(!s.falling && !lateral)blend(c,s.from,.23*approach*(1-run),.25*approach*(1-run));
}

// The feet sweep down in an arc during rotation blending. Keep the heel
// and toe clear of the contact plane without moving the simulation root.
const foot = new Vector3();
function support(c,weight) {
  const y=c.group.getWorldPosition(foot).y;
  const scale=c.nativeSpace.scale.x;
  const height=i=>(c.bones[i].getWorldPosition(foot).y-y)/scale;
  // Retargeted boots end before the long native toe marker.
  const tip=c.terrainFooting ? .61 : 1;
  const sole=i=>{
    const heel=height(i);
    return Math.min(heel-2.18,lerp(heel,height(i+1),tip)-.45);
  };
  const offset=-Math.min(sole(5),sole(9));
  c.bones[0].position.z+=weight*MathUtils.clamp(offset,0,3);
}

function land(s, time) {
  const {actor,c}=s;
  if (s.touch===undefined) {
    s.touch=time;
    [s.from,s.last]=[s.last,s.from];
    const id=actor.combat.timeline.pose.id;
    const moving=(id>=140 && id<=148) || (actor.motionVelocity||actor.velocity)?.lengthSq?.()>.1;
    // Use incoming velocity even on the tick that resets actor.vy to zero.
    const weight=smoothstep(s.impact ?? s.speed,14,38);
    s.recovery=(moving ? .145 : .19)+.044*weight;
    s.depth=(moving ? 1.25 : 2.3)+1.8*weight;
  }
  const age=time-s.touch;
  const dip=smoothstep(age,0,.068)*(1-smoothstep(age,.075,s.recovery));
  const settle=1-smoothstep(age,0,s.recovery);
  blend(c,s.from,settle);
  s.last.curl=s.from.curl*settle;
  compress(c,s.depth*dip);
  support(c,1-smoothstep(age,s.recovery-.045,s.recovery));
}

function directional(s, id, time, approach) {
  const {c,sequence}=s;
  // Retain the somersault and blocked side hops. Ease the seams at changes
  // of clip, then brace for the floor rather than snapping to generic fall.
  if(s.id!==id) {
    [s.from,s.last]=[s.last,s.from];
    s.id=id;
    s.change=time;
  }
  if (id===180) {
    sample(c,brace,1);
    sample(c,811,.6*(1-approach),0,10);
    c.bones[0].position.z=lerp(19.8,17.7,approach);
    blend(c,s.from,1-smoothstep(time-s.change,0,.105));
  } else {
    blend(c,s.from,1-smoothstep(time-s.change,0,id===sequence.start ? .105 : .087));
    sample(c,brace,approach);
    c.bones[0].position.z=lerp(c.bones[0].position.z,17.7,approach);
  }
}

function animate(s,time) {
  const {actor,c,sequence,gravity,speed}=s;
  const age=Math.max(0,time-s.start);
  if(s.charge) {
    const push=smoothstep(age,0,.092);
    compress(c,(2.25-1.25*s.run)*push);
    support(c,push);
    return;
  }
  if(actor.grounded) {
    land(s,time);
    return;
  }

  // Use real velocity between physics ticks. Fall back to a ballistic clock
  // until the first movement sample, or when inspecting a clip in isolation.
  const dt=Math.max(0,time-s.sampleTime);
  const vy=(s.vy ?? speed)-gravity*dt;
  const phase=MathUtils.clamp((1-vy/speed)*.5,0,1);
  let approach=smoothstep(phase,.66,.985);
  if(s.distance!=null) {
    const distance=Math.max(0,s.distance + (s.vy-.5*gravity*dt)*dt);
    const remaining=vy<0 && Number.isFinite(distance) ? 2*distance/(Math.sqrt(vy*vy+2*gravity*distance)-vy) : Infinity;
    approach=1-smoothstep(remaining,.01,.185);
  }
  if(!s.falling && !s.lateral && sequence.start!==NATIVE_JUMP_POSES.forward.start) {
    directional(s,actor.combat.timeline.pose.id,time,approach);
    return;
  }
  leap(s,s.falling ? .71+.24*smoothstep(-vy,3,38) : phase,approach);
  const enter=1-smoothstep(age,0,s.falling ? .23 : .16);
  const armEnter=singleBlade(s.weapon) ? 1-smoothstep(age,0,.225) : enter;
  blend(c,s.from,enter,armEnter);
  if(s.weapon==='sword')s.last.curl=lerp(.32,s.from.curl,armEnter);
}

function ready(c) {
  return c?.refreshRenderPose && usesEnhancedLocomotion(c.nativeCharacterId,c.appearance) &&
    c.bones?.length===30 && c.animations?.[0]?.frameCount>16066;
}

// Blend only on the ground. The jump itself follows the native frames and
// POS transitions, including the final fall frame on the tick of contact.
function drawNative(s,time,id,ground,paused) {
  const {c,native}=s;
  s.stride=c.renderStride;
  if(s.charge){
    const direction=nativeTraversalDirection(s.control.keys)||'forward';
    if(!paused)s.weight=smoothstep(time-s.start,0,NATIVE_JUMP_HOLD_SECONDS);
    native.prepare(NATIVE_JUMP_POSES[direction].start,s.weight);
  }else if(ground){
    s.touch??=time;
    s.recovery=.14;
    if(!paused)s.weight=1-smoothstep(time-s.touch,0,s.recovery);
    native.land(s.weight);
  }else{
    native.apply(id);
    s.weight=1;
    s.shown=true;
  }
  c.refreshRenderPose(s.stride*(1-s.weight));
}

function state(actor,time,previous) {
  const c=actor.character;
  if(c.nativeJumpMotion)return {actor,c,start:time,weapon:actor.weapon,native:c.nativeJumpMotion,weight:0};
  const chaining=previous?.c===c && !previous.native && previous.weapon===actor.weapon;
  const from=chaining ? previous.last : snapshot(), last=snapshot();
  if (!chaining) save(from,c);
  save(last,c);
  const velocity=actor.motionVelocity || actor.velocity;
  return {actor,c,start:time,sampleTime:time,weapon:actor.weapon,original:snapshot(),from,last,
    run:smoothstep(Math.hypot(velocity?.x||0,velocity?.z||0),.6,7)};
}

export class JumpMotion {
  constructor() {
    this.states=new WeakMap();
    this.applied=[];
  }

  prepare(actor,time,control) {
    if(!ready(actor.character) || !Number.isFinite(time) || !actor.grounded)return;
    // The input recognizer already waits for tap/hold. Use that interval for
    // anticipation without adding a frame of latency or changing jump height.
    const current=this.states.get(actor);
    if(current?.touch!==undefined)return;
    this.states.set(actor,{...state(actor,time),control,charge:control.jumpCharge});
  }

  begin(actor, time, gravity, replica) {
    const sequence=replica?.sequence ?? actor.jumpSequence;
    const speed=replica?.speed ?? actor.vy;
    if (!sequence || !Number.isFinite(time) || !(gravity>0 && speed>0) || !ready(actor.character)) return;
    const s=state(actor,time,this.states.get(actor));
    if(s.native){
      this.states.set(actor,{...s,sequence,replica:!!replica});
      return;
    }
    if(replica)s.run=smoothstep(replica.horizontal,.6,7);
    const lateral=sequence.start===NATIVE_JUMP_POSES.left.start ? 1 :
      sequence.start===NATIVE_JUMP_POSES.right.start ? -1 : 0;
    Object.assign(s,{
      sequence, speed, gravity, replica:!!replica, change:time, id:sequence.start,
      side:lateral, lateral:replica?.horizontal>.1 ? lateral : 0,
      lead:lateral ? (lateral>0 ? 3 : 7) : takeoffLeg(s.c,s.run),
      large:smoothstep(speed,NATIVE_AIR_PHYSICS.jumpVelocity,NATIVE_AIR_PHYSICS.largeJumpVelocity)
    });
    this.states.set(actor,s);
  }

  fall(actor,time,gravity) {
    if(!ready(actor.character) || !Number.isFinite(time))return;
    this.states.set(actor,{...state(actor,time),falling:true,gravity,
      speed:NATIVE_AIR_PHYSICS.jumpVelocity,lead:3,large:0,vy:0});
  }

  observe(actor,time,vy,distance) {
    const s=this.states.get(actor);
    if(!s || s.native || s.charge || !Number.isFinite(vy) || !Number.isFinite(time))return;
    // Skip the bank on a blocked side jump. Once moving, keep the same
    // lead even if the player releases the direction midway through.
    const v=actor.velocity || actor.motionVelocity;
    if(s.side && !s.lateral && time-s.start<.085 && vy>0 && v && Math.hypot(v.x,v.z)>.1) {
      s.lateral=s.side;
    }
    s.vy=vy;
    s.sampleTime=time;
    s.distance=distance;
    if(vy<0)s.impact=-vy;
  }

  // Guests see host poses and velocities, never a local charge or jumpSequence.
  receive(actor,time,state) {
    const speed=state.moveVelocity?.[1];
    if (!state.freeAir || state.grounded || state.actionBusy || !(speed>0)) return;
    const sequence=Object.values(NATIVE_JUMP_POSES).find(p=>p.start===state.pose);
    if (!sequence) return;
    const {gravity}=NATIVE_AIR_PHYSICS;
    const pose=actor.combat.data.poses.get(state.pose);
    const age=Math.max(0,(state.frame-pose.start)/(actor.combat.fps || 30));
    const horizontal=Math.hypot(state.moveVelocity[0],state.moveVelocity[2]);
    this.begin(actor,time-age,gravity,{sequence,speed:speed+age*gravity,horizontal});
  }

  forget(actor) { this.states.delete(actor); }

  apply(actor,time,paused=false) {
    const s=this.states.get(actor);
    if(!s)return;
    const {combat,character:c}=actor;
    const id=combat.timeline?.pose?.id;
    const air=s.sequence && (id===s.sequence.start || id===s.sequence.air || id===180);
    const ground=id===combat.stance || (id>=140 && id<=148);
    let continuing;
    if(s.charge) continuing=actor.grounded && ground && s.control.jumpCharge===s.charge;
    else if(s.falling) continuing=!actor.jumpSequence && (ground || id===152 || id===180);
    else continuing=actor.grounded ? ground || air : air && (s.replica || actor.jumpSequence===s.sequence);
    // A live appearance switch can keep the same character and bone objects.
    if((s.falling && actor.grounded && time-s.start<.1) || !continuing || c!==s.c || !ready(c) ||
        s.native!==c.nativeJumpMotion || actor.weapon!==s.weapon || actor.dead || actor.disposed || actor.scriptRemoved ||
        actor.wallRun || actor.wallKick || actor.guard || actor.musketAim || combat.busy ||
        combat.reacting || actor.networkReactionPhase || actor.networkActionBusy || c.sourceRestPose ||
        (s.touch!==undefined && time-s.touch>=s.recovery)) {
      this.forget(actor);
      return;
    }
    if(s.native){
      if(ground && !s.charge && (!actor.grounded || !s.shown)){
        if(actor.grounded)this.forget(actor);
        return;
      }
      this.applied.push(s);
      drawNative(s,time,id,ground,paused);
      return;
    }
    save(s.original,c);
    this.applied.push(s);
    if(paused)blend(c,s.last);
    else {
      animate(s,time);
      save(s.last,c);
    }
    c.refreshRenderPose(c.renderStride,s.last.curl);
  }

  restore() {
    for(const {c,original,native,stride} of this.applied) {
      if(native)native.restore();
      else blend(c,original);
      c.refreshRenderPose(stride??c.renderStride);
    }
    this.applied.length=0;
  }
}
