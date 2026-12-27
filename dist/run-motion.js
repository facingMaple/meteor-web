// Presentation-only run. Save the simulation pose before drawing and restore it
// afterwards so attacks, weapon contacts and root motion keep their native timing.
import { Euler, Quaternion } from './vendor/three.module.js';
import { nativeStrideSpeed } from './native-movement-profile.js';
import { usesEnhancedLocomotion } from './character-catalog.js';

const joints=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,22,23,24,25];
const upright=new Quaternion(.5,.5,.5,.5);
const rootBasis=new Quaternion(-.5,-.5,-.5,.5);
const hanging=new Quaternion(-.5,.5,-.5,.5);
const facingBack=new Quaternion(0,1,0,0);
const grip=new Quaternion(.026,-.017,-.827,.561).normalize();
const leftGrip=new Quaternion(-grip.z,-grip.w,-grip.x,grip.y);
const euler=new Euler(), delta=new Quaternion();
const pelvis=new Quaternion(),waist=new Quaternion(),chest=new Quaternion(),neck=new Quaternion();
const joint=new Quaternion(),arm=new Quaternion(),forearm=new Quaternion();

function orient(out,pitch,yaw,roll) {
  return out.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'));
}
function local(bone,parent,target,weight) {
  delta.copy(parent).invert().multiply(target);
  bone.quaternion.slerp(delta,weight);
}
// Sample 03, timed against the supplied sprint recording.
export const RUN_PERIOD=.528;
// Meshes without a stride solver. Sole lift, roll through mid-stance and
// optional opposite sole lift, measured on the skinned shoes in model units.
const soleLift={
  hutao:[1.909,.5,2.123],
  doubao:[2.668], ganyu:[3.32,.025], yaemiko:[3.108,.2], shogun:[3.111,.225],
  lumine:[3.288,.25], furina:[3.139,.175], keqing:[3.086,.075], ningguang:[3.293,.075]
};
function shoeOffset(c,t) {
  if(c.terrainFooting)return 0;
  const profile=soleLift[c.appearance];
  if(!profile)return 0;
  const [left,roll=0,right=left]=profile;
  const transfer=.5-.5*Math.cos((t-7.8)*Math.PI/6.5);
  return left+(right-left)*transfer+roll*Math.sin((t-7.6)*Math.PI*2/6.5);
}

// Source frames 54..66, with the opposite leg projected a half-cycle away.
// Columns in degrees: thigh, shin and shoe pitch in the running plane.
const legRest=new Quaternion(.5,-.5,-.5,.5);
const baseStep=[
 [-22,-125,-150],[-10,-132,-154], // 54: high, folded heel
 [  6,-129,-149],[ 26,-117,-142],
 [ 49, -90,-121],[ 63, -66, -86],
 [ 71, -49, -66],[ 75, -34, -43], // 57: knee leads the foot
 [ 76, -21, -21],[ 70,  -9,   1],
 [ 61,  -2,  13],[ 50,  -8,   8], // 59: reach and pull back
 [ 37, -14,   0],[ 31, -21,   0],
 [ 26, -29,  -1],[ 20, -36,  -4],
 [ 10, -40, -11],[  1, -44, -24], // 62: foot passes under the hip
 [-18, -47, -40],[-34, -51, -60],
 [-49, -58, -88],[-53, -64,-109], // 64: push off
 [-50, -76,-123],[-39, -96,-127],
 [-30,-112,-136],[-25,-121,-143]
];
// Upper arm and elbow for the free hand, spine lean, sword arm and elbow.
// The left arm drives while the weapon hand stays just behind the hip.
const baseDrive=[
 [-38, 86,37,-65,23],[-54,74,38,-66,24],[-70,65,40,-67,25],
 [-94,60,42,-67,27],[-107,64,43,-68,27],[-103,73,44,-68,27],
 [-86,80,45,-67,24],[-67,83,46,-65,22],[-44,90,47,-62,20],
 [-22,108,43,-59,18],[-7,127,40,-57,17],[-4,129,38,-58,18],
 [-17,106,37,-61,20]
];

// Leng Yan's longer shins need an earlier heel recovery in the rear view.
// Keep the supporting sole travelling back at the ground speed before toe-off.
export const LENGYAN_RUN_PERIOD=.608;
// One full left/right cycle. Use the same elapsed time on hosts and guests.
export const SWORD_RUN_PERIOD=0.7;
const lengyanStep=[
 [-16,-131,-153],[-1,-135,-155],[19,-128,-151],[40,-111,-143],
 [57,-88,-122],[69,-65,-89],[76,-47,-66],[80,-31,-43],
 [80,-18,-20],[73,-8,1],[63,0,13],[52,-6,8],
 [39,-12,1],[32,-20.5,0],[26,-29.5,-1],[18.5,-37.5,-4],
 [9,-41.8,-11],[0,-45,-24],[-6,-51,-38],[-24,-57,-60],
 [-42,-61,-85],[-49,-67,-106],[-48,-83,-120],[-41,-99,-131],
 [-33,-117,-141],[-24,-127,-149]
];
const lengyanDrive=[
 [-29,112,36,-65,29],[-47,104,37,-59,29],[-66,94,38,-54,28],
 [-82,85,39,-51,26],[-91,78,39,-50,25],[-88,79,38,-52,25],
 [-76,88,37,-55,25],[-58,101,36,-59,26],[-37,110,36,-65,26],
 [-17,114,37,-69,27],[-6,116,38,-71,28],[-6,118,38,-71,29],
 [-16,115,37,-69,29]
];

// Each planted key retreats by the distance travelled during 1/16 of the
// cycle. Continue that slope through the tangents on either side of contact.
// The fitted model uses 0.08 world units per local unit. The rig supplies
// the toe pivot, so this is measured along the floor, before shoe roll.
// Columns: ground travel, sole lift, shoe pitch, ankle/knee track,
// thigh & calf angles (backup pose during entry or release).
const retreat=nativeStrideSpeed(0,144)*SWORD_RUN_PERIOD/(16*.08);
const runningFoot=[
 [ -9.520, 2.90,  4,1.41,0.99, 59,  -3],
 [.76-2*retreat, 0.44,  1,1.08,1.13, 48,  -6],
 [  .76-retreat, 0.00,  0,1.08,1.25, 37, -14],
 [          .76, 0.00,  1,1.08,1.26, 29, -25],
 [  .76+retreat, 0.00,  9,1.08,1.16, 17, -33],
 [.76+2*retreat, 0.00, 26,1.08,1.09,  4, -39],
 [.76+3*retreat, 0.55, 46,1.08,1.08,-14, -52],
 [ 18.550, 3.34, 64,0.93,1.11,-39, -58],
 [ 21.050, 6.16, 83,0.72,1.16,-49, -77],
 [ 19.410, 9.95, 94,0.95,1.18,-38,-111],
 [ 15.310,10.95, 96,1.08,1.27,-14,-130],
 [ 10.860,10.23, 91,1.14,1.23, 11,-129],
 [  7.250, 9.13, 75,1.26,1.08, 36,-111],
 [  3.520, 7.22, 56,1.38,0.96, 57, -82],
 [  0.040, 6.10, 35,1.48,0.94, 68, -49],
 [ -5.880, 4.67, 17,1.49,0.91, 67, -22]
];
// Free shoulder, elbow, torso pitch, upper-arm twist. The wrist passes the hip twice.
const swordArms=[
 [-84, 73,25, 1],[-75, 61,25, 2],[-58, 53,26, 4],[-38, 50,26, 7],
 [-16, 59,26,10],[  7, 79,25,13],[ 25, 96,24,16],[ 36,103,24,18],
 [ 33,102,25,21],[ 19, 91,25,24],[ -3, 75,26,23],[-26, 61,26,20],
 [-48, 54,26,14],[-68, 57,25, 7],[-81, 68,24, 2],[-87, 76,24, 1]
];
function sampleLeg(f,inset) {
  return {back:interpolate(runningFoot,f,0),lift:interpolate(runningFoot,f,1),pitch:curve(runningFoot,f,2),
          inset,track:interpolate(runningFoot,f,3),knee:interpolate(runningFoot,f,4)};
}

// The sword and spear share the long step. Sample Meng Xinghun's native
// spear carry at that cadence without advancing the combat animation.
function usesLongStride(weapon) {
  return weapon==='sword'||weapon==='spear';
}
const runKeys=new WeakMap();
const ancestors=[0,1,2,11,12],arms=[14,15,16,17,22,23,24,25];
function armKey(clip,frame) {
  let keys=runKeys.get(clip);
  if(!keys)runKeys.set(clip,keys=new Map());
  if(!keys.has(frame)){
    const start=clip.frameOffset(frame)+20,v=clip.view,key=[];
    for(const i of [...ancestors,...arms]){
      const at=start+16*i;
      key[i]=new Quaternion(v.getFloat32(at+4,true),v.getFloat32(at+8,true),
        v.getFloat32(at+12,true),v.getFloat32(at,true)).normalize();
    }
    keys.set(frame,key);
  }
  return keys.get(frame);
}
function nativeSpearArms(c,weight,f) {
  const {source,loopStart,loopEnd}=c.combatPoses.get(144);
  const clip=c.animations[source],count=loopEnd-loopStart+1;
  // P0's left foot reaches forward two keys into the loop. Include the
  // short interpolation from the last key to the first at the seam.
  const phase=((f+2)%16)*count/16,lo=Math.floor(phase),t=phase-lo;
  const a=armKey(clip,loopStart+lo),b=armKey(clip,loopStart+(lo+1)%count);
  // Rebase only the clavicles so the fitted stride and pelvis stay intact.
  arm.copy(c.nativeSpace.quaternion);
  for(const i of ancestors)arm.multiply(joint.slerpQuaternions(a[i],b[i],t));
  forearm.copy(neck).invert().multiply(arm);
  for(const i of arms){
    joint.slerpQuaternions(a[i],b[i],t);
    if(i===14||i===22)joint.premultiply(forearm);
    c.bones[i].quaternion.slerp(joint,weight);
  }
}

function longRun(c,weight,f,elapsed,entry,spear) {
  const b=c.bones;
  const phase=(f+.8)*Math.PI/8,lead=Math.cos(phase),pass=Math.sin(phase);
  const sink=.5-.5*Math.cos((f+.85)*Math.PI/4);
  const turn=-.096*lead+.015*pass,bank=.008*lead+.020*pass;
  // Shift toward the planted leg, without sliding the shoe or swaying the camera.
  b[0].position.x+=.115*pass*weight;
  // Keep the hip just below the previous flight peak. Give slightly
  // through the pelvis on contact and bring it back under the ribs on push-off.
  b[0].position.z+=(18.35-1.06*sink-b[0].position.z)*weight;
  const pelvisPitch=.108+.034*sink;
  const lean=curve(swordArms,f,2);
  orient(joint,pelvisPitch,turn,bank).multiply(rootBasis);
  local(b[0],c.nativeSpace.quaternion,joint,weight);
  orient(pelvis,pelvisPitch,turn,bank).multiply(upright);
  local(b[1],joint,pelvis,weight);
  // The fitted thigh sockets are children of the lower spine. Take some
  // lean out here too, so straightening the pelvis doesn't push them back.
  orient(waist,lean-.157,.77*turn,.65*bank+.009*pass).multiply(upright);
  local(b[2],pelvis,waist,weight);
  const inset=c.appearance==='lengyan-new' ? .22 : 0;
  c.nativeSpace.userData.swordStride=[sampleLeg(f,inset),sampleLeg(f+8,inset)];
  for(const i of [3,7]){
    const time=f+(i===3?0:8),top=curve(runningFoot,time,5),calf=curve(runningFoot,time,6);
    orient(joint,-top,0,0).multiply(legRest);local(b[i],waist,joint,weight);
    b[i+1].quaternion.slerp(orient(joint,0,0,calf-top),weight);
    b[i+2].quaternion.slerp(orient(joint,0,0,-curve(runningFoot,time,2)-calf),weight);
  }
  const shoulder=-.135+.225*lead-.022*pass;
  orient(chest,lean+.112,shoulder,-.015-.047*pass+.085*lead).multiply(upright);local(b[11],waist,chest,weight);
  orient(neck,lean+.054,.94*shoulder,-.012-.04*pass+.085*lead).multiply(upright);local(b[12],chest,neck,weight);
  orient(joint,.115+.026*sink,-.036+.017*lead,.024*pass).multiply(upright);local(b[13],neck,joint,weight);
  if(spear)return nativeSpearArms(c,weight,f);
  for(const i of [14,22]){
    const left=i===14, side=left?1:-1;
    orient(joint,-.35,shoulder,-side*.185-.016*pass+.166*lead);
    if(!left)joint.multiply(facingBack);
    local(b[i],neck,joint,weight);
    const lift=left?curve(swordArms,f,0):-1.306+.05*lead,elbow=left?curve(swordArms,f,1):.46;
    const yaw=left?-.125-.068*lead:.005-.015*lead;
    const spread=left?.211+.002*lead:-.423;
    arm.setFromEuler(euler.set(-lift,yaw,spread,'YZX')).multiply(hanging);
    if(left)arm.multiply(orient(delta,curve(swordArms,f,3),0,0));
    local(b[i+1],joint,arm,weight);
    orient(forearm,0,0,-elbow);
    if(!left)forearm.multiply(orient(joint,.26,0,0));
    b[i+2].quaternion.slerp(forearm,weight);
    if(left){
      orient(joint,-1.16+.08*lead,-.045,-.095-.04*pass);
      b[17].quaternion.slerp(joint,weight);
    }else{
      forearm.premultiply(arm);
      joint.setFromEuler(euler.set(1.48+.033*lead,0,-.377+.017*pass,'ZXY'));
      joint.multiply(orient(delta,0,0,.53)).multiply(grip);
      const u=entry && elapsed!==undefined ? Math.min(1,elapsed/.20) : 1;
      if(entry && u<1){
        drawn.copy(entry).slerp(joint,u*u*(3-2*u));
        drawn.premultiply(orient(delta,0,0,-.34*Math.sin(Math.PI*u*u*(3-2*u))));
        b[25].quaternion.copy(gripParent(c)).invert().multiply(drawn);
      }else local(b[25],forearm,joint,weight);
    }
  }
}

function curve(table,t,column) {
  return interpolate(table,t,column)*Math.PI/180;
}
function interpolate(table,t,column) {
  const i=Math.floor(t),u=t-i,n=table.length;
  const a=table[(i+n-1)%n][column],b=table[i%n][column],d=table[(i+1)%n][column],e=table[(i+2)%n][column];
  // Shape-preserving cubic tangents avoid a pop at the knee's furthest reach.
  let m=(b-a)*(d-b)>0 ? 2*(b-a)*(d-b)/(d-a) : 0;
  let k=(e-d)*(d-b)>0 ? 2*(d-b)*(e-d)/(e-b) : 0;
  // Match the ground speed exactly at both ends of stance, including
  // the incoming and outgoing tangents of the airborne foot.
  if(table===runningFoot && column===0){
    const j=i%n;
    if(j===1 || j===6)m=retreat;
    if(j===0 || j===5)k=retreat;
  }
  return (b+u*(m+u*(3*(d-b)-2*m-k+u*(m+k-2*(d-b)))));
}
// Hold an actor-space grip orientation as the initial pose. The blade goes
// around the outside of the right arm instead of interpolating through the legs.
const parentWorld=new Quaternion(), drawn=new Quaternion();
function gripParent(c) {
  parentWorld.copy(c.nativeSpace.quaternion);
  for (const i of [0,1,2,11,12,22,23,24]) parentWorld.multiply(c.bones[i].quaternion);
  return parentWorld;
}
// Keep the same footwork with other weapons. Long weapons need a shallower
// carry, and the off hand on a paired weapon cannot swing like a free hand.
function carryWeapon(b,i,weight,weapon,lead,pass) {
  const left=i===14, side=left?1:-1;
  const longWeapon=weapon==='hammer';
  const carry=side*(lead+.11*pass)*(longWeapon ? .64 : 1);
  arm.setFromEuler(euler.set(.68+.29*carry,-.04*side,side*.30,'YZX')).multiply(hanging);
  local(b[i+1],joint,arm,weight);
  orient(forearm,0,0,-.84-.14*carry);
  b[i+2].quaternion.slerp(forearm,weight);
  forearm.premultiply(arm);
  orient(joint,.17+.089*carry,side*(longWeapon ? .045 : .245),.065*pass).multiply(left?leftGrip:grip);
  local(b[i+3],forearm,joint,weight);
}

function runPose(c,weight,elapsed,entry,weapon) {
  const b=c.bones;
  const lengyan=c.appearance==='lengyan-new';
  const longStride=usesLongStride(weapon);
  const step=lengyan?lengyanStep:baseStep, drive=lengyan?lengyanDrive:baseDrive;
  // Guests interpolate the received frame and do not advance the combat clock.
  let loop;
  if (elapsed!==undefined) loop=(elapsed-1/6)/(longStride?SWORD_RUN_PERIOD:lengyan?LENGYAN_RUN_PERIOD:RUN_PERIOD);
  else {
    const p=c.combatPoses.get(144);
    loop=(c.frame-p.loopStart)/(p.loopEnd-p.loopStart);
  }
  if(longStride){
    const f=((loop%1+1)*16+14)%16;
    return longRun(c,weight,f,elapsed,entry,weapon==='spear');
  }
  loop+=3/13;
  const t=(loop-Math.floor(loop))*13;
  const phase=(t-4.15)*Math.PI*2/13;
  const lead=Math.cos(phase),pass=Math.sin(phase);
  const sink=.5-.5*Math.cos((t-4.43)*Math.PI*2/6.5);
  const turn=-.087*lead+.016*pass, bank=.026*lead+.008*pass;
  b[0].position.z+=(17.50-2.01*sink+shoeOffset(c,t)-b[0].position.z)*weight;
  const lean=curve(drive,t,2);
  orient(joint,.32,turn,bank).multiply(rootBasis);
  local(b[0],c.nativeSpace.quaternion,joint,weight);
  orient(pelvis,.32,turn,bank).multiply(upright);
  local(b[1],joint,pelvis,weight);
  orient(waist,lean+.12,.76*turn,.6*bank).multiply(upright);
  local(b[2],pelvis,waist,weight);
  for(const i of [3,7]) {
    const phase=t*2+(i===3?0:13);
    const top=curve(step,phase,0), calf=curve(step,phase,1), toe=curve(step,phase,2);
    orient(joint,-top,0,0).multiply(legRest);
    local(b[i],waist,joint,weight);
    b[i+1].quaternion.slerp(orient(joint,0,0,calf-top),weight);
    b[i+2].quaternion.slerp(orient(joint,0,0,toe-calf),weight);
  }
  const shoulder=lengyan ? -.055+.184*lead+.032*pass : -.102+.195*lead+.03*pass;
  orient(chest,lean+.162,shoulder,lengyan?-.024-.036*pass:-.039-.028*pass).multiply(upright);
  local(b[11],waist,chest,weight);
  orient(neck,lean+.096,.94*shoulder,lengyan?-.022-.03*pass:-.036-.023*pass).multiply(upright);
  local(b[12],chest,neck,weight);
  orient(joint,-.147+.034*sink,-.015+.021*lead,-.016*pass).multiply(upright);
  local(b[13],neck,joint,weight);
  for(const i of [14,22]){
    const left=i===14,side=left?1:-1;
    orient(joint,-.41,shoulder,-side*.185-.016*pass);
    if(!left)joint.multiply(facingBack);
    local(b[i],neck,joint,weight);
    const paired=weapon==='dual'||weapon==='qiankun';
    if (paired || (!left && weapon!=='dagger' && weapon!=='ninja')) {
      carryWeapon(b,i,weight,weapon,lead,pass);
      continue;
    }
    const lift=curve(drive,t,left?0:3)-(left ? 0 : .147), elbow=curve(drive,t,left?1:4);
    // Let the free elbow clear the waist on the backswing. Keep the
    // weapon hand outside the thigh while the opposite knee drives up.
    const yaw=lengyan ? (left ? -.18-.112*lead : -.084+.013*lead) : (left ? -.125+.18*lead : -.048);
    const spread=lengyan ? (left ? .236 : -.442) : (left ? .213 : -.395);
    arm.setFromEuler(euler.set(-lift,yaw,spread,'YZX')).multiply(hanging);
    local(b[i+1],joint,arm,weight);
    orient(forearm,0,0,-elbow);
    if(!left)forearm.multiply(orient(joint,.26,0,0));
    b[i+2].quaternion.slerp(forearm,weight);
    if(left){
      orient(joint,lengyan?-1.16+.125*lead:-1.28+.25*lead,-.045,-.074-.04*pass);
      b[17].quaternion.slerp(joint,weight);
    }else{
      forearm.premultiply(arm);
      if(lengyan)joint.setFromEuler(euler.set(1.49+.077*lead,0,-.567+.038*pass,'ZXY'));
      else joint.setFromEuler(euler.set(1.51+.052*lead,0,-.497+.014*pass,'ZXY'));
      joint.multiply(orient(delta,0,0,.53)).multiply(grip);
      const u=entry && elapsed!==undefined ? Math.min(1,elapsed/.20) : 1;
      if(entry && u<1){
        drawn.copy(entry).slerp(joint,u*u*(3-2*u));
        drawn.premultiply(orient(delta,0,0,-.34*Math.sin(Math.PI*u*u*(3-2*u))));
        b[25].quaternion.copy(gripParent(c)).invert().multiply(drawn);
      }else local(b[25],forearm,joint,weight);
    }
  }
}

// Keep one displayed pose for pause and for the existing stance / attack
// crossfade. Never leave the running rotations on the simulation skeleton.
function snapshot() {
  const rotations=[];
  for(const i of joints)rotations[i]=new Quaternion();
  return {rotations,height:0,stride:0};
}
function save(c,pose) {
  pose.lateral=c.bones[0].position.x;
  pose.height=c.bones[0].position.z;
  pose.stride=c.renderStride;
  pose.path=c.nativeSpace.userData?.swordStride;
  for(const i of joints)pose.rotations[i].copy(c.bones[i].quaternion);
}
function load(c,pose) {
  c.bones[0].position.x=pose.lateral;
  c.bones[0].position.z=pose.height;
  const info=c.nativeSpace.userData;
  if(pose.path)info.swordStride=pose.path;
  else if(info?.swordStride)delete info.swordStride;
  for(const i of joints)c.bones[i].quaternion.copy(pose.rotations[i]);
}

// A guest receives a looping 30 fps track. Unwrap it before sampling the
// longer stride so that the original clip boundary doesn't cut the step short.
function guestRunTime(s,continuing,longStride,dt) {
  // Native characters have different clip playback rates. Once moving, use
  // presentation time for the long stride, just like the host's elapsed time.
  if(longStride && continuing && Number.isFinite(dt))return s.runTime+=dt;
  const {frame,combatPoses}=s.c;
  const {start,loopStart,loopEnd}=combatPoses.get(144);
  const span=loopEnd-loopStart;
  if(!continuing || frame<loopStart)s.wrappedFrames=0;
  else if(s.frame-frame>span/2)s.wrappedFrames+=span;
  s.frame=frame;
  const elapsed=(frame-start+s.wrappedFrames)/30;
  if(!longStride)return elapsed;
  return s.runTime=elapsed*nativeStrideSpeed(s.c.nativeCharacterId,144)/nativeStrideSpeed(0,144);
}

// The wrap and the skin share seams, but not vertex indices. Use the
// same bind-space falloff on both so the edge stays closed in the stride.
const wrapFits=new WeakMap();
function fitForRun(c) {
  const attrs=c.mesh?.geometry?.attributes;
  if(!attrs?.skinWeight || !attrs.skinIndex || !attrs.position)return;
  const {position:p,skinWeight:base,skinIndex:indices}=attrs;
  let fit=wrapFits.get(base);
  if(!fit){
    const adjusted=base.clone(), weights=adjusted.array,bones=indices.array;
    const ease=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      if(z<=18.7 || z>=24)continue;
      const x=Math.abs(p.getX(i)),y=p.getY(i);
      if(x>=4.55 || y<=-.18)continue;
      const share=.50*ease(-.18,1.10,y)*ease(18.7,20.7,z)*(1-ease(22,24,z))*(1-ease(3.25,4.55,x));
      const end=i*4+4;
      let waist=-1;
      for(let j=i*4;j<end;j++){
        if(bones[j]===1){waist=j;break;}
        if(bones[j]===2 || (waist<0 && bones[j]===0))waist=j;
      }
      if(waist<0)continue;
      for(let j=i*4;j<end;j++){
        if(bones[j]!==3 && bones[j]!==7)continue;
        const transfer=weights[j]*share;
        weights[j]-=transfer;
        weights[waist]+=transfer;
      }
    }
    fit={adjusted,reset(){attrs.skinWeight=base;}};
    wrapFits.set(base,fit);
  }
  attrs.skinWeight=fit.adjusted;
  return fit;
}

export class RunMotion {
  constructor(){
    this.saved=new WeakMap();
    this.applied=[];
  }

  forget(actor) { this.saved.delete(actor); }

  last(actor,timeline) {
    const s=this.saved.get(actor);
    if(s && s.timeline===timeline && s.c===actor.character && s.appearance===s.c.appearance &&
       s.weapon===actor.weapon)return s.shown;
  }

  apply(actor,paused=false,dt) {
    const c=actor?.character,timeline=actor?.combat?.timeline;
    // The guest can already display a predicted run before a new pose arrives.
    // renderStride tracks the frame on screen, including the sprint blend.
    const replica=actor?.networkSerial!=null;
    if(!c?.refreshRenderPose || !actor.grounded || !timeline || (!replica && timeline.pose?.id!==144) ||
       c.bones?.length!==30 || !c.nativeSpace ||
       !usesEnhancedLocomotion(c.nativeCharacterId,c.appearance) || c.sourceRestPose || actor.guard ||
       actor.dead || actor.disposed || actor.scriptRemoved || actor.wallRun || actor.wallKick ||
       actor.networkActionBusy || actor.networkReactionPhase || actor.combat.busy ||
       actor.combat.reacting || !(c.renderStride>0))return;
    let s=this.saved.get(actor);
    if(!s || s.c!==c){
      s={c,original:snapshot(),shown:snapshot()};
      this.saved.set(actor,s);
    }
    save(c,s.original);
    this.applied.push(s);
    if(paused && this.last(actor,timeline))load(c,s.shown);
    else{
      const continuing=this.last(actor,timeline);
      let elapsed=!replica && Number.isFinite(timeline.elapsed) ? timeline.elapsed : undefined;
      const longStride=usesLongStride(actor.weapon);
      if(replica && (longStride || c.appearance==='lengyan-new')){
        elapsed=guestRunTime(s,continuing,longStride,dt);
      }
      if (!continuing){
        s.entry=elapsed<.08 ? gripParent(c).clone().multiply(c.bones[25].quaternion) : null;
      }
      runPose(c,c.renderStride,elapsed,s.entry,actor.weapon);
      save(c,s.shown);
      s.timeline=timeline;
      s.appearance=c.appearance;
      s.weapon=actor.weapon;
    }
    // The wrap weights are specific to Leng Yan's mesh.
    if(s.shown.path && c.appearance==='lengyan-new')s.waistFit=fitForRun(c);
    c.refreshRenderPose(s.shown.stride,actor.weapon==='sword' ? .26*s.shown.stride : 0);
  }

  restore() {
    for(const sample of this.applied){
      const {c,original}=sample;
      if(sample.waistFit){sample.waistFit.reset();sample.waistFit=null;}
      load(c,original);
      c.refreshRenderPose(original.stride);
    }
    this.applied.length=0;
  }
}
