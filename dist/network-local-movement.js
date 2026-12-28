import {FixedStepClock} from './fixed-step.js';
import {NativePoseTimeline,NATIVE_WEAPONS} from './native-combat.js';
import {recordNativeDirection} from './native-input.js';
import {nativeStrideSpeed} from './native-movement-profile.js';

const directions=['forward','back','left','right'];
const movementKeys=new Set([...directions,'guard','crouch']);
const HISTORY_SECONDS=.25;
const MAX_ATTACK_WAIT=.45;
const MAX_ATTACK_HANDOFF=.3;
const CORRECTION_SECONDS=.10;
const MAX_RUN_CORRECTION_SPEED=4;
const SNAP_DISTANCE=1.5;
const commandDirections={forward:'up',back:'down',left:'left',right:'right'};

export class NetworkLocalMovement {
  constructor(game){
    this.game=game;
    this.actor=game.hero;
    this.keys=new Set();
    this.clock=new FixedStepClock();
    const position=this.actor.root.position;
    this.position=position.clone();
    this.renderPosition=position.clone();
    this.offset=position.clone().set(0,0,0);
    this.velocity=this.offset.clone();
    this.renderVelocity=this.velocity.clone();
    this.history=[];
    this.control={keys:this.keys,directionBuffer:[],lookLocked:true,cameraAngle:0};
  }
  input(action,down,sequence,time,attackWait=HISTORY_SECONDS){
    if(action==='clear'){this.clear();return;}
    const actor=this.actor;
    if(down&&action==='guard')this.attack=null;
    if(down&&action==='attack'){
      if(this.attack||!this.canMove(this.anchor)||actor.combat.busy||this.keys.has('guard')||this.keys.has('crouch')||actor.weapon==='musket')return;
      const move=this.game._selectPlayerAttack?.(actor,this.control,{time});
      const weapon=NATIVE_WEAPONS[actor.weapon];
      if(!weapon||move&&(move.pending||move.rage||move.switchesWeapon||move.weaponMode&&move.weaponMode!==actor.combat.weaponMode))return;
      const pose=actor.combat.data.poses.get(move?.poseId??(weapon.modes?.[actor.combat.weaponMode]?.basic||weapon.basic)[0]);
      if(!pose?.valid||!pose.attacks.length)return;
      const entry=pose.entryFrame??pose.start,stop=Math.min(...pose.attacks.map(window=>window.start))-.01;
      if(!(stop>entry))return;
      const wait=Math.min(MAX_ATTACK_WAIT,Math.max(HISTORY_SECONDS,attackWait));
      this.attack={sequence,time,pose,entry,stop,wait,
        timeline:new NativePoseTimeline(pose,{frameTable:actor.combat.data.frameTable}),from:actor.character.capturePose?.()};
      this.attack.timeline.frame=entry;
      this.control.directionBuffer=[];
      this.dirtyInput=true;
      return;
    }
    if(!movementKeys.has(action))return;
    if(down&&commandDirections[action]&&!this.keys.has(action))this.control.directionBuffer=recordNativeDirection(this.control.directionBuffer,commandDirections[action],time,!actor.grounded);
    if(down!==this.keys.has(action))this.dirtyInput=true;
    if(down)this.keys.add(action);else this.keys.delete(action);
  }
  clear(){
    this.restore();this.keys.clear();this.history.length=0;this.clock.reset();
    this.moveOffset=undefined;this.strikeBridge=null;this.recoveryPosition=null;this.anchor=null;this.pending=null;this.lastDisplayed=null;this.timeline=null;this.attack=null;this.correction=0;this.control.directionBuffer=[];this.lastStep=null;this.hostTime=undefined;
    this.offset.set(0,0,0);
  }
  restore(){
    if(!this.basePosition)return;
    this.actor.root.position.copy(this.basePosition);
    this.actor.root.rotation.y=this.baseAngle;
    this.basePosition=null;
  }
  receive(state,time,hostTime){
    this.pending={state,time,hostTime};
  }
  get isMoving(){
    return this.keys.has('forward')!==this.keys.has('back')||this.keys.has('left')!==this.keys.has('right');
  }
  canMove(state){
    return state?.grounded&&!state.dead&&!state.actionBusy&&!state.reactionPhase&&!state.musketAim;
  }
  canSteer(state){return state?.freeAir&&Array.isArray(state.moveVelocity)&&!state.dead&&!state.actionBusy&&!state.reactionPhase;}
  simulate(position,velocity,step,dt){
    if(!step||dt<=0)return;
    if(step.air)this.game._predictAirMovement(position,velocity,step.control,step.scale,dt);
    else if(step.moving)this.game._predictGroundMovement(position,step.control,step.pose,step.scale,dt);
  }
  replayTime(moveTime,hostTime){
    if(!Number.isFinite(hostTime)||!Number.isFinite(moveTime)){
      this.moveOffset=undefined;
      return moveTime;
    }
    // Look packets arrive between fixed simulation ticks. Replacing the
    // clock offset on every look adds and removes a partial stride at 30 Hz.
    // Track that offset slowly, re-anchoring after a pause or clock jump.
    const sample=moveTime-hostTime;
    if(this.moveOffset===undefined||Math.abs(sample-this.moveOffset)>.12)this.moveOffset=sample;
    else if(hostTime!==this.hostTime){
      const error=sample-this.moveOffset;
      const step=Math.min(.004,Math.max(0,hostTime-this.hostTime)*.1);
      this.moveOffset+=Math.max(-step,Math.min(step,.12*error));
    }
    return hostTime+this.moveOffset;
  }
  reconcile(now){
    if(!this.pending)return;
    const {state,time,hostTime}=this.pending;
    const previous=this.anchor;
    // The newest snapshot can be a one-tick gap between two attacks.
    // Resume locomotion when recovery is visible. A queued follow-up or
    // interruption may supersede this snapshot before we ever get there.
    if(previous?.actionBusy && previous.grounded && this.actor.networkActionBusy &&
       this.canMove(state) && !previous.reactionPhase && !previous.dead && !this.actor.networkReactionPhase)return;
    this.pending=null;
    const replayTime=this.replayTime(state.moveTime,hostTime);
    this.anchor=state;
    if(hostTime===undefined||this.hostTime!==hostTime){this.hostTime=hostTime;this.receivedAt=time;}
    const ground=this.canMove(state),air=this.canSteer(state);
    if(!(ground||air)||!Number.isFinite(state.moveTime)){
      // The newest packet may confirm a strike while the playout queue is
      // still showing its approach. Never drop the local fighter back onto
      // that older running path. A buffered combo or directional strike
      // can start without a local wind-up. Use the confirmed pose then.
      if (this.lastDisplayed && state.actionBusy && state.grounded &&
          !state.reactionPhase && !state.dead && !state.guard && !state.musketAim &&
          (this.deferAttackPose(state) || this.actor.combat?.data?.poses?.get(state.pose)?.attacks?.length)) {
        this.strikeBridge = { position: this.lastDisplayed, serial: state.serial, start: now };
      }
      this.history.length=0;this.lastDisplayed=null;this.timeline=null;
      this.offset.set(0,0,0);this.correction=0;
      return;
    }
    this.position.fromArray(state.position);
    if(air)this.velocity.fromArray(state.moveVelocity);
    const cutoff=Math.max(replayTime,now-HISTORY_SECONDS);
    // A jump changes the movement integrator, not the held directions.
    // Replay the unacknowledged interval in the confirmed movement mode.
    this.history=this.history.filter(step=>step.end>cutoff);
    for(const step of this.history) {
      const replay=step.air===!!air ? step : {...step,air:!!air,pose:state.pose};
      this.simulate(this.position,this.velocity,replay,Math.min(step.duration,step.end-cutoff));
    }
    const continuous=(this.canMove(previous)||this.canSteer(previous)) &&
      Math.hypot(state.position[0]-previous.position[0],state.position[2]-previous.position[2])<SNAP_DISTANCE;
    const leavingStrike = previous?.actionBusy && previous.grounded && ground &&
      !previous.dead && !previous.reactionPhase && !this.actor.networkReactionPhase;
    // The interpolated root may already include this draw's first step.
    // Use the last visible point so prediction never adds that step twice.
    if (leavingStrike) this.lastDisplayed=this.recoveryPosition??this.actor.root.position.clone();
    this.recoveryPosition=null;
    this.strikeBridge=null;
    if(!continuous){this.timeline=null;this.lastStep=null;this.clock.reset();}
    // Identical stop packets share one correction deadline. Restarting the
    // whole interval at every snapshot produces a long slide after key-up.
    const settling=continuous&&ground&&previous.grounded&&this.correction>0&&
      !this.isMoving&&!this.dirtyInput&&!this.lastStep?.moving&&!this.history.length&&
      state.position.every((v,i)=>v===previous.position[i]);
    this.correctionDuration=settling?this.correction:CORRECTION_SECONDS;
    this.correction=0;this.offset.set(0,0,0);
    if((continuous||leavingStrike)&&this.lastDisplayed){
      this.renderPosition.copy(this.position);
      this.renderVelocity.copy(this.velocity);
      this.simulate(this.renderPosition,this.renderVelocity,this.lastStep,this.clock.accumulator);
      this.offset.copy(this.lastDisplayed).sub(this.renderPosition);
      if (air || !previous.grounded || !this.actor.grounded) this.offset.y=0;
      const distance=this.offset.length();
      if(distance<SNAP_DISTANCE){
        if(ground&&this.isMoving&&!this.attack)this.correctionDuration=Math.max(this.correctionDuration,distance/MAX_RUN_CORRECTION_SPEED);
        this.correction=this.correctionDuration;
      }else this.offset.set(0,0,0);
    }
  }
  deferAttackPose(state){
    const attack=this.attack;
    if(!attack||state.dead||!state.grounded||state.reactionPhase||state.guard||state.musketAim)return false;
    if(!(state.inputAck>=attack.sequence))return !attack.handoff&&this.canMove(state);
    return state.pose===attack.pose.id&&state.source===attack.pose.source&&(!attack.handoff||attack.handoff.serial===state.serial);
  }
  presentAttack(dt,now){
    const attack=this.attack,actor=this.actor;
    if(!attack)return false;
    const cancel=()=>{this.attack=null;return false;};
    if(actor.dead||actor.disposed||actor.networkReactionPhase||!actor.grounded||actor.guard||actor.musketAim)return cancel();
    if(!attack.handoff&&now-attack.time>MAX_ATTACK_WAIT)return cancel();
    const {entry,stop,timeline}=attack,{source}=attack.pose;
    const span=Math.min(5,stop-entry),end=entry+span;
    if(actor.networkInputAck>=attack.sequence){
      const host=actor.combat.timeline;
      if(host?.pose?.id!==attack.pose.id||host.pose.source!==source||!(host.frame<end))return cancel();
      const handoff=attack.handoff??={serial:actor.networkSerial,time:now,start:host.frame,progress:now,frame:host.frame};
      // Keep a moving wind-up continuous through short packet gaps. A
      // stopped host or a changed move must still release the preview.
      if(host.frame>handoff.frame){handoff.frame=host.frame;handoff.progress=now;}
      if(handoff.serial!==actor.networkSerial||now-handoff.progress>MAX_ATTACK_HANDOFF||
         now-handoff.time>MAX_ATTACK_WAIT||timeline.frame<=handoff.start)return cancel();
    }else{
      // Allow a confirmed packet already waiting in the presentation buffer
      // to catch up, but never keep an unresponsive guest in preview forever.
      const queued=this.anchor?.inputAck>=attack.sequence&&this.deferAttackPose(this.anchor);
      if(attack.handoff||actor.networkActionBusy||(!queued&&now-attack.time>attack.wait))return cancel();
    }
    // Keep moving through the host's initial blend (a held entry frame).
    // Gradually absorb any visual lead before contact, never into the hit.
    const remaining=1-(timeline.frame-entry)/span;
    timeline.advance(dt*remaining*remaining,{stopAtFrame:entry+span*.85});
    let frame=timeline.frame;
    if(attack.handoff){
      const {start}=attack.handoff,host=actor.combat.timeline.frame;
      frame+=(end-frame)*(host-start)/(end-start);
    }
    const blend=Math.min(1,(now-attack.time)/.045);
    if(attack.from&&actor.character.setPoseBlend&&blend<1)actor.character.setPoseBlend(attack.from,{source,frame},blend);
    else actor.character.setPoseFrame(source,frame);
    return true;
  }
  bridgeStrike(now,dt) {
    const bridge=this.strikeBridge, actor=this.actor, state=this.anchor;
    if (!bridge) return;
    if (!state?.actionBusy || state.serial!==bridge.serial || state.reactionPhase ||
        state.dead || state.guard || state.musketAim || actor.dead || actor.disposed || actor.networkReactionPhase ||
        !actor.grounded || (!bridge.offset && now-bridge.start>HISTORY_SECONDS)) {
      this.strikeBridge=null;
      return;
    }
    const p=actor.root.position;
    if (actor.networkSerial===bridge.serial) {
      // Blend just the residual error. The host drives all attack motion.
      if (!bridge.offset) {
        bridge.offset=bridge.position.clone().sub(p).setY(0);
        bridge.remaining=CORRECTION_SECONDS;
        bridge.base=p.clone();
        bridge.deadline=now+2*CORRECTION_SECONDS;
      }
      const error=bridge.offset.lengthSq();
      if (error<1e-8 || error>=SNAP_DISTANCE**2 || now>=bridge.deadline) {
        this.strikeBridge=null;
        return;
      }
      // While the blade is driving forward, consume a lead out of that
      // travel. A pure time-based correction can reverse a slow lunge.
      const advance=((p.x-bridge.base.x)*bridge.offset.x+(p.z-bridge.base.z)*bridge.offset.z)/error;
      const timeLeft=bridge.deadline-now;
      let fraction=bridge.remaining>dt?dt/bridge.remaining:1;
      if(advance>0)fraction=Math.max(dt/timeLeft,Math.min(fraction,advance*.85));
      else if(bridge.remaining===CORRECTION_SECONDS&&error>.01)fraction=0;
      bridge.offset.multiplyScalar(1-Math.min(1,fraction));
      bridge.base.copy(p);
      bridge.remaining=Math.max(bridge.remaining-dt,0);
    } else if (Math.hypot(bridge.position.x-p.x,bridge.position.z-p.z)>2*SNAP_DISTANCE) {
      this.strikeBridge=null;
      return;
    }
    this.basePosition=p.clone();
    this.baseAngle=actor.root.rotation.y;
    if (bridge.offset) p.add(bridge.offset);
    else { p.x=bridge.position.x; p.z=bridge.position.z; }
  }
  update(dt,now,{suspended=false,airborne=false}={}){
    this.reconcile(now);
    if(suspended){this.attack=null;this.strikeBridge=null;}
    const state=this.anchor,actor=this.actor;
    const air=!!this.canSteer(state);
    if(suspended||!(air||this.canMove(state))||!Number.isFinite(state?.moveTime)||actor.dead||actor.disposed||actor.networkReactionPhase){
      this.bridgeStrike(now,dt);
      if(state?.actionBusy&&!suspended&&!state.dead&&!state.reactionPhase){
        this.recoveryPosition??=actor.root.position.clone();
        this.recoveryPosition.copy(actor.root.position);
      }else this.recoveryPosition=null;
      this.lastDisplayed=null;this.clock.reset();this.timeline=null;this.lastStep=null;
      return;
    }
    if(this.dirtyInput&&(this.lastStep?.moving||this.lastStep?.air)&&this.clock.accumulator>0){
      const duration=this.clock.accumulator;
      this.history.push({...this.lastStep,end:this.lastTickNow,duration});
      this.simulate(this.position,this.velocity,this.lastStep,duration);
      this.clock.reset();
    }
    this.dirtyInput=false;
    const movementAllowed=now-this.receivedAt<=HISTORY_SECONDS;
    const moving=movementAllowed&&this.isMoving&&!this.keys.has('guard')&&!this.attack;
    this.control.cameraAngle=this.game.cameraAngle;
    this.control.locked=this.game.locked;
    const visualActor={...actor,grounded:true,guard:this.keys.has('guard'),musketAim:false,heldPose:this.timeline?.pose.id??state.pose,standingTurn:null};
    const poseId=air?state.pose:this.game._groundPose(visualActor,this.control,moving);
    const scale=state.moveScale??1;
    const step={moving,air:air&&movementAllowed,pose:poseId,scale,control:{cameraAngle:this.control.cameraAngle,facing:this.control.locked?actor.root.rotation.y:undefined,keys:new Set(this.keys)}};
    this.clock.advance(dt,seconds=>{
      const end=now-this.clock.accumulator;
      if(moving||step.air){this.history.push({...step,end,duration:seconds});this.simulate(this.position,this.velocity,step,seconds);}
      while(this.history.length&&this.history[0].end<end-HISTORY_SECONDS)this.history.shift();
    });
    this.lastStep=step;this.lastTickNow=now;
    this.renderPosition.copy(this.position);
    this.renderVelocity.copy(this.velocity);
    this.simulate(this.renderPosition,this.renderVelocity,step,this.clock.accumulator);
    this.correction=Math.max(0,this.correction-dt);
    if(this.correction)this.renderPosition.addScaledVector(this.offset,this.correction/this.correctionDuration);
    this.basePosition=actor.root.position.clone();this.baseAngle=actor.root.rotation.y;
    // Height belongs to buffered motion / jump preview until landing is shown.
    if(air||airborne||!actor.grounded)this.renderPosition.y=this.basePosition.y;
    actor.root.position.copy(this.renderPosition);
    if(!this.control.locked&&!this.keys.has('guard'))actor.root.rotation.y=this.control.cameraAngle+Math.PI;
    this.lastDisplayed??=this.renderPosition.clone();this.lastDisplayed.copy(this.renderPosition);
    if(air||airborne||!actor.grounded||actor.networkActionBusy)return;
    const pose=actor.combat.data.poses.get(poseId);
    if(!pose?.valid)return;
    if(this.timeline?.pose!==pose){
      this.timeline=new NativePoseTimeline(pose,{loop:true,frameTable:actor.combat.data.frameTable});
      if(state.pose===poseId)this.timeline.frame=state.frame;
    }
    const stride=nativeStrideSpeed(actor.character.nativeCharacterId??0,poseId);
    this.timeline.playbackRate=stride>0?nativeStrideSpeed(0,poseId)*scale/stride:1;
    this.timeline.advance(dt);
    // Report whether prediction supplied the visible pose. On a suspension,
    // jump or rejected input the caller still needs the interpolated pose.
    if(!this.attack){
      actor.character.setPoseFrame(pose.source,this.timeline.frame);
      return true;
    }
  }
}
