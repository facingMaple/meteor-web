import {nativeIsInvisible,nativeMovementScale,nativeAirMovementScale,nativeItemStatusSnapshot,PICKUP_CUE_SECONDS} from './native-items.js';
import {networkSpawns} from './network-spawns.js';
import {roomRules,matchResult,NETWORK_MODES} from './network-rules.js';
import { battleCharacterSelection } from './character-appearances.js';
import { normalizeNativeWeaponAppearances } from './native-weapon-appearances.js';
// Listen-host simulation adapter: guests submit inputs, never HP/damage.
// Uses the same native POS/ACT/RES combat, movement and collision paths.
const continuous=['forward','back','left','right','guard','crouch'];
import {createPlayerControl,clearPlayerCommands,applyPlayerLook,PLAYER_LOOK_YAW_SCALE} from './player-control.js';
import {nativeSameTeam} from './native-teams.js';
import {networkProjectileSnapshot,NetworkProjectileMotion,NetworkShortFlights} from './network-projectiles.js';
import {NetworkFrameBuffer} from './network-frame-buffer.js';
import { JumpMotion } from './jump-motion.js';
import {NetworkJumpPreview} from './network-jump-preview.js';
import {NetworkLocalMovement} from './network-local-movement.js';
import {NetworkMeleeHistory} from './network-melee-history.js';
import {RAGE_BURST} from './rage-burst.js';

function freshNetworkPickup(cue, time) {
  return cue && Number.isFinite(cue.time) && time >= cue.time && time - cue.time < PICKUP_CUE_SECONDS ? cue : null;
}

export function networkPoseBlend(blend){
  if(!blend)return null;
  // Interrupted-hit snapshots stay local: transmit two frame descriptors,
  // then capture the guest's currently displayed pose once per cast serial.
  const descriptor=value=>({source:value.source,frame:value.frame});
  return {from:descriptor(blend.from),to:descriptor(blend.to),weight:blend.weight,duration:blend.duration,fromSnapshot:!!blend.from.snapshot};
}
// Presentation only: never advance combat, collisions, damage or movement rules.
export class NetworkReplicaMotion{
  constructor(){this.samples=new Map();}
  receive(actor,state,duration,{poseChanged=false,deferGroundPose=false,deferAttackPose=false}={}){
    const previous=this.samples.get(actor),position=actor.root.position,from=position.toArray();
    // Push and POST can deliver the same simulation tick with new packet IDs.
    // Do not restart an unfinished movement/blend for an unchanged target.
    if(previous&&!poseChanged&&previous.serial===state.serial&&previous.source===state.source&&previous.frame===state.frame&&previous.dead===!!state.dead&&previous.targetAngle===state.angle&&previous.to.every((n,i)=>n===state.position[i])&&!!previous.hostBlend===!!state.blend&&(!state.blend||previous.toWeight===state.blend.weight&&previous.blend.to.source===state.blend.to.source&&previous.blend.to.frame===state.blend.to.frame))return;
    const snap=!previous||previous.dead!==!!state.dead||Math.hypot(...state.position.map((n,i)=>n-from[i]))>6;
    const sample={from,to:[...state.position],angle:actor.root.rotation.y,
      turn:Math.atan2(Math.sin(state.angle-actor.root.rotation.y),Math.cos(state.angle-actor.root.rotation.y)),
      targetAngle:state.angle,elapsed:0,duration:Math.max(1/120,Math.min(.15,duration||.07)),dead:!!state.dead,
      source:state.source,frame:state.frame,fromFrame:actor.character.frame,serial:state.serial,
      animate:!snap&&!poseChanged&&previous.serial===state.serial&&previous.source===state.source&&state.frame>=actor.character.frame};
    if(state.blend&&actor.character.setPoseBlend){
      const same=previous?.hostBlend&&previous.serial===state.serial;
      const from=same?previous.blend.from:state.blend.fromSnapshot?actor.character.capturePose?.()||{source:actor.character.source,frame:actor.character.frame}:state.blend.from;
      sample.blend={from,to:state.blend.to};sample.hostBlend=true;sample.serial=state.serial;
      sample.fromWeight=same?previous.weight:state.blend.weight;sample.toWeight=state.blend.weight;
      if(snap||sample.fromWeight>sample.toWeight)sample.fromWeight=sample.toWeight;
      sample.weight=sample.fromWeight;sample.animate=false;
    }else if(!deferAttackPose&&!snap&&!poseChanged&&previous?.serial===state.serial&&previous?.blend&&previous.weight<1&&actor.character.setPoseBlend){
      // Only finish a partial blend within the same authoritative action.
      // An unblended new action must not inherit an interrupted old blend.
      sample.blend={from:actor.character.capturePose?.()||{source:actor.character.source,frame:actor.character.frame},to:{source:state.source,frame:state.frame}};
      sample.fromWeight=0;sample.toWeight=1;sample.weight=0;sample.animate=false;
    }
    this.samples.set(actor,sample);
    if(snap){position.fromArray(state.position);actor.root.rotation.y=state.angle;sample.elapsed=sample.duration;}
    if(deferAttackPose){actor.combat.timeline.frame=state.frame;return;}
    if(sample.blend){this.blend(actor,sample);return true;}
    if(!sample.animate&&(!deferGroundPose||snap||poseChanged))this.frame(actor,state.source,state.frame);
  }
  blend(actor,sample){actor.combat.timeline.frame=sample.blend.to.frame;actor.character.setPoseBlend(sample.blend.from,sample.blend.to,sample.weight);}
  frame(actor,source,frame){const pose=actor.combat.timeline?.pose;if(!pose)return;const at=Math.max(pose.start,Math.min(pose.end,frame));actor.combat.timeline.frame=at;actor.character.setPoseFrame(source,at);}
  present(actor,from,to,weight,deferGroundPose=false,deferAttackPose=false){
    // Interpolate two authoritative snapshots on one shared server clock,
    // rather than starting another chase from each packet's display position.
    const a=from.position,b=to.position;
    const continuous=!!from.dead===!!to.dead&&Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])<=6;
    const t=continuous?weight:0;
    actor.root.position.set(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t);
    actor.root.rotation.y=from.angle+Math.atan2(Math.sin(to.angle-from.angle),Math.cos(to.angle-from.angle))*t;
    const sample=this.samples.get(actor),same=from.serial===to.serial&&from.pose===to.pose&&from.source===to.source;
    let frame=from.frame;
    if(same&&to.frame>=from.frame)frame+=(to.frame-from.frame)*t;
    else if(same){
      const pose=actor.combat.timeline?.pose,start=pose?.loopStart,end=pose?.loopEnd;
      if(Number.isFinite(start)&&end>start&&from.frame>=start&&from.frame<=end&&to.frame>=start&&to.frame<=end){
        frame=from.frame+(end-from.frame+to.frame-start)*t;if(frame>end)frame=start+frame-end;
      }
    }
    // A missing blend on the next tick of the same move means it finished.
    // Interpolate the last fraction too, without crossing into a new strike.
    const blendWeight=from.blend&&same?from.blend.weight+((to.blend?.weight??1)-from.blend.weight)*t:from.blend?.weight;
    if(deferAttackPose){
      // Keep the host timeline exact even while the guest displays a leading
      // wind-up. Supply its pose for immediate fallback on rejection/expiry.
      actor.combat.timeline.frame=frame;
      const pending={source:from.source,frame};
      if(sample?.blend&&from.blend){
        sample.weight=blendWeight;
        pending.blend={from:sample.blend.from,weight:sample.weight};
      }
      return pending;
    }
    if(sample?.blend&&from.blend&&same&&actor.character.setPoseBlend){
      sample.weight=blendWeight;
      if(sample.timedWeight!==blendWeight||sample.timedFrame!==frame){
        actor.combat.timeline.frame=frame;actor.character.setPoseBlend(sample.blend.from,{source:from.source,frame},blendWeight);
        sample.timedWeight=blendWeight;sample.timedFrame=frame;
      }
    }else if(!from.blend){
      if(sample?.blend){sample.weight=1;delete sample.blend;}
      if(actor.character.source!==from.source||actor.character.frame!==frame){
        if(deferGroundPose&&actor.combat.timeline?.pose){
          // Position and combat time still follow the host. Only defer the
          // skinning pass which local locomotion usually replaces below.
          const timeline=actor.combat.timeline;
          timeline.frame=Math.max(timeline.pose.start,Math.min(timeline.pose.end,frame));
          return {source:from.source,frame:timeline.frame};
        }
        this.frame(actor,from.source,frame);
      }
    }
  }
  update(actor,dt){const s=this.samples.get(actor);if(!s||!(dt>0)||!Number.isFinite(dt))return;
    if(s.elapsed>=s.duration&&s.presented)return; // No extrapolation or repeated skeleton work while stalled.
    s.elapsed=Math.min(s.duration,s.elapsed+dt);const t=s.elapsed/s.duration;
    actor.root.position.fromArray(s.from.map((n,i)=>n+(s.to[i]-n)*t));
    // Snapped states must stay at their destination, including after respawn.
    if(t===1)actor.root.position.fromArray(s.to);
    actor.root.rotation.y=t===1?s.targetAngle:s.angle+s.turn*t;
    if(s.blend){s.weight=s.fromWeight+(s.toWeight-s.fromWeight)*t;this.blend(actor,s);}
    else if(s.animate)this.frame(actor,s.source,s.fromFrame+(s.frame-s.fromFrame)*t);
    s.presented=true;
  }
}
const changesLoadout=action=>action==='switch'||action==='drop'||/^weapon/.test(action);
export class NetworkGame{
  static async create(game,client,room,{isCurrent=()=>true}={}){
    const valid=()=>isCurrent()&&!client.closed&&!game.disposed;
    if(!valid())return null;
    game.pause(true);
    game.projectiles?.clear('network-start');game.muskets?.clear();game.wheels?.clear();
    for(const f of game.enemies){game._disposeNameplate(f);game._disposeActorWeaponVisuals?.(f);f.character.dispose();f.root.removeFromParent();}
    const self=room.players.find(p=>p.id===client.playerId),created=[];
    game.enemies=[];await game._equip(game.hero,self.selection?.weapon||'sword');if(!valid())return null;game.setInfiniteRage(false);
    let retained=false,previousSpawns,matchSpawns;
    game.hero.name=self.name;game.hero.networkId=self.id;
    try{
      for(const player of room.players.filter(p=>p.id!==client.playerId)){
        const selection=battleCharacterSelection(player.selection);
        const peer=await game._createFighter(selection.character,player.name,false,null,selection.characterAppearance);created.push(peer);
        if(!valid())return null;peer.networkId=player.id;peer.networkWeaponAppearances=normalizeNativeWeaponAppearances(player.selection?.weaponAppearances);game.scene.add(peer.root);game.enemies.push(peer);await game._equip(peer,player.selection?.weapon||'sword');if(!valid())return null;
      }
      previousSpawns=game.currentMap.spawns;matchSpawns=networkSpawns(game,room.players.length);game.currentMap.spawns=matchSpawns;
      for(const player of room.players){
        const actor=player.id===self.id?game.hero:created.find(f=>f.networkId===player.id),index=room.players.indexOf(player);
        actor.team=actor.teamMask=room.mode==='deathmatch'?(player.team||index%2+1):1<<index;actor.spawnIndex=index;
        game._placeFighter(actor,game.currentMap.spawns[index%game.currentMap.spawns.length]);
        if(actor!==game.hero){game._disposeNameplate(actor);game._nameplate(actor);}
      }
      if(game.localControl){game.localControl.locked=null;game.localControl.autoLockEnabled=true;}
      const session=new NetworkGame(game,client,room);session.previousSpawns=previousSpawns;session.matchSpawns=matchSpawns;retained=true;return session;
    }finally{if(!retained&&previousSpawns&&game.currentMap.spawns===matchSpawns)game.currentMap.spawns=previousSpawns;if(!retained)for(const peer of created){game.enemies=game.enemies.filter(actor=>actor!==peer);game._disposeNameplate(peer);game._disposeActorWeaponVisuals?.(peer);peer.disposed=true;peer.character.dispose();peer.root.removeFromParent();}}
  }

  constructor(game,client,room){
    Object.assign(this,{game,client,room,active:false,sequence:0,lastFrame:0,actors:new Map([game.hero,...game.enemies].map(f=>[f.networkId,f]))});
    this.rules=roomRules(room);this.result=null;this.scores=new Map(room.players.map(p=>[p.id,{kills:0,deaths:0}]));
    this.shortFlights=client.host?new NetworkShortFlights(game):null;this.presentation=new NetworkReplicaMotion();this.projectilePresentation=client.host?null:new NetworkProjectileMotion(game,this.actors);
    // At 60 Hz a burst can fill the whole 250 ms recovery window. Keep
    // the next interpolation target even when the last packet is far ahead.
    this.frameBuffer=client.host?null:new NetworkFrameBuffer(frame=>this.apply(frame),{maxFrames:16});
    this.previousMeleeHistory=game.networkMeleeHistory;
    if(client.host)game.networkMeleeHistory=new NetworkMeleeHistory();
    this.localMovement=!client.host&&game._predictGroundMovement?new NetworkLocalMovement(game):null;
    this.jumpPreview=client.host?null:new NetworkJumpPreview(game.hero,(position,y,rise)=>{
      if(!game._ceilingBlocked)return false;
      const probe=position.clone();probe.y=y;return game._ceilingBlocked(probe,rise);
    });
    this.lastImpactId=0;game.combatFeedbackEvents=[];
    this.previousLootReplica=game.lootReplica;game.lootReplica=!client.host;
    this.controls=new Map();this.previousControls=new Map();
    for(const actor of game.enemies){const control=createPlayerControl({cameraAngle:(actor.root.rotation.y||0)-Math.PI,lookLocked:true});this.controls.set(actor.networkId,control);this.previousControls.set(actor,actor.playerControl);actor.playerControl=control;}
    this.peer=game.enemies[0];this.remote=this.controls.get(this.peer?.networkId);
    this.previousNetworkCombat=game.networkCombat;game.networkCombat=true;
    this.original={};for(const key of ['action','pause','releaseInput','_updateFighter','_updatePresentation','_separateCharacters','_kill','_stepWorld'])this.original[key]=game[key];
    const session=this;
    if(typeof document!=='undefined'&&game.renderer?.domElement?.parentElement){this.board=document.createElement('aside');this.board.className='network-match-board';this.board.setAttribute('aria-label','联机比分');this.board.style.cssText='position:absolute;right:20px;top:110px;padding:12px 16px;background:#101818cc;border:1px solid #a88b5880;color:#eee7cf;white-space:pre-line;pointer-events:none;z-index:5;max-height:52vh;overflow:auto;font:12px/1.45 system-ui';game.renderer.domElement.parentElement.append(this.board);}

    game.action=function(name,down=true){
      if(!session.active||session.result||session.inputSuspended&&down)return;
      if(changesLoadout(name)){
        if(down)game._emit?.('本局装备已锁定，请在下一局备战时更换','info');
        return;
      }
      if(!client.host){
        if(name==='lock'&&down){game._toggleCombatLock?.(game.hero,game.localControl||game);game.cameraManualUntil=0;}
        const viewTime=name==='attack'&&down?session.attackViewTime():undefined;
        const sequence=client.send(name,down,viewTime),time=client.now?.();
        if(name==='lock'&&down&&Number.isSafeInteger(sequence)&&Number.isFinite(time))
          session.pendingLock={sequence,time};
        // Measure the complete trip to the host simulation and back,
        // not just the relay's acknowledgement of our upload.
        if(session.rx&&down&&Number.isSafeInteger(sequence)&&!session.rx.pending)
          session.rx.pending={sequence,time};
        if(sequence!==undefined)session.localMovement?.input(name,down,sequence,time,
          name==='attack'?(client.relayRtt??.2)+session.frameBuffer.targetDelay+.05:undefined);
        if(session.localMovement?.attack)game.jumpMotion?.forget(game.hero);
        session.jumpPreview?.input(name,down,sequence,time);
        return;
      }
      return session.original.action.call(game,name,down);
    };
    game.releaseInput=function(options={}){if(options.releaseMouse!==false)session.inputSuspended=true;session.pendingLock=null;session.jumpPreview?.cancel();session.localMovement?.clear();client.send('clear',false);session.original.releaseInput.call(game,options);};
    game.pause=function(value=true){session.inputSuspended=!!value;session.original.pause.call(game,session.result?true:session.active?false:value);if(value)game.mouseLook?.release();};
    game._updateFighter=function(f,dt){if(session.active&&client.host&&!session.result){if(session.rules.mode==='deathmatch'&&f.dead){const state=f.combat?.update(dt);if(state)f.character?.setPoseFrame(state.source,state.frame);return;}return session.original._updateFighter.call(game,f,dt);}};
    game._separateCharacters=function(dt){if(session.active&&client.host)return session.original._separateCharacters.call(game,dt);};
    game._updatePresentation=function(dt,airPreview,clothReset,elapsed=dt){
      if(session.active&&!client.host){
        session.restoreLocalPresentation();
        const before=session.frameBuffer.clock;
        session.frameBuffer.update(elapsed);
        if(session.rx&&elapsed>0&&before!==null&&before===session.frameBuffer.clock&&!session.result)session.rx.stalls++;
        const pendingPose=session.presentActors(dt);
        session.projectilePresentation.update(dt);
        // Use the same elapsed interval as the input history on slow draws.
        // Bound replay work after tab suspension; never advance combat here.
        const movementDt=Math.min(.1,elapsed);
        const predicted=session.localMovement?.update(movementDt,client.now(),{suspended:session.inputSuspended||!!session.result,airborne:!!session.jumpPreview.flight});
        session.jumpPreview.update(movementDt,session.result);
        const preview=!session.inputSuspended&&session.localMovement?.presentAttack(dt,client.now());
        if(pendingPose&&!predicted&&!preview){
          const {source,frame,blend}=pendingPose;
          if(blend)game.hero.character.setPoseBlend(blend.from,{source,frame},blend.weight);
          else game.hero.character.setPoseFrame(source,frame);
        }
      }
      session.original._updatePresentation.call(game,dt,session.jumpPreview?.baseY!==undefined?game.hero:airPreview,clothReset);
      session.boardTime=(session.boardTime||0)+elapsed;
      if(session.boardTime>.15){session.boardTime=0;session.updateBoard();session.updateNameplates();}
    };
    game._stepWorld=function(dt){session.restoreLocalPresentation();if(session.result)return;if(client.host&&session.active)game.networkMeleeHistory.capture(game.matchElapsed,session.actors.values());if(session.shortFlights)session.shortFlights.stepStart=game.matchElapsed;try{session.original._stepWorld?.call(game,dt);}finally{if(session.shortFlights)session.shortFlights.stepStart=null;}if(client.host&&session.active){session.checkFinished();if(session.pendingNetworkInput||client.liveTicks){session.pendingNetworkInput=false;client.flushFrame?.();}}};
    game._kill=function(target,options={}){
      const wasDead=target.dead;session.original._kill.call(game,target,options);
      if(!wasDead&&target.dead){
        const victim=session.scores.get(target.networkId);if(victim)victim.deaths++;
        const killer=options.attacker?.networkId||[...session.actors].find(([,actor])=>actor.root===options.attacker?.root)?.[0];
        if(options.awardKill!==false&&killer&&killer!==target.networkId&&!nativeSameTeam(options.attacker,target)&&session.scores.has(killer))session.scores.get(killer).kills++;
        if(session.rules.mode==='deathmatch')target.respawn=Infinity;
      }
      const score=session.scores.get(client.playerId);if(score){game.kills=score.kills;game.deaths=score.deaths;}
    };
  }
  reconcile(room){
    this.room=room;
    for(const [id,actor] of this.actors){if(room.players.some(p=>p.id===id))continue;
      if(this.game.locked===actor)this.game.locked=null;for(const control of this.controls.values())if(control.locked===actor)control.locked=null;
      this.projectilePresentation?.removeOwner(id);
      for(const system of [this.game.projectiles,this.game.wheels])for(const shot of [...(system?.active||[])])if(shot.owner===actor)system.remove(shot,'departure');
      this.controls.delete(id);this.actors.delete(id);this.scores.delete(id);this.presentation.samples.delete(actor);
      this.game._stopSounds?.(actor);
      actor.disposed=true;this.game._disposeNameplate?.(actor);actor.character?.dispose();actor.root.removeFromParent();this.game.enemies=this.game.enemies.filter(f=>f!==actor);
    }
  }
  checkFinished(){
    if(this.result)return;
    const players=[...this.actors].map(([id,f])=>({id,team:f.team,dead:f.dead,...this.scores.get(id)}));
    const result=matchResult(this.rules,players,this.game.matchElapsed);if(result)this.finish(result);
  }
  updateNameplates(){
    const hero=this.game.hero,near=[...this.actors.values()].filter(f=>f!==hero&&!f.dead&&!f.disposed&&(!nativeIsInvisible(f)||nativeSameTeam(f,hero))).sort((a,b)=>a.root.position.distanceToSquared(hero.root.position)-b.root.position.distanceToSquared(hero.root.position));
    const visible=new Set(near.slice(0,3));if(this.game.locked&&!this.game.locked.dead&&!nativeIsInvisible(this.game.locked))visible.add(this.game.locked);
    for(const actor of this.actors.values())if(actor.nameplate)actor.nameplate.visible=visible.has(actor);
  }
  updateBoard(){
    if(!this.board)return;
    const rows=[`${NETWORK_MODES[this.rules.mode]} · 击杀 / 阵亡`];
    if(this.client.voice||Number.isFinite(this.client.relayRtt)){
      const direct=!!this.client.channel;
      const mqtt=!!this.client.voice;
      const network=[this.client.failures?'上传重试':mqtt?'MQTT':direct?'WebRTC 直连':this.client.socket?.active?'WebSocket':this.client.pushCurrent?'实时推送':'轮询'];
      if((direct||mqtt)&&this.client.host)network.push('房主');
      else if(Number.isFinite(this.client.relayRtt))network.push((direct?'直连往返':'中继往返')+` ${Math.round(this.client.relayRtt*1000)} ms`);
      if(this.frameBuffer)network.push(`显示缓冲 ${Math.round(this.frameBuffer.targetDelay*1000)} ms`);
      rows.push(network.join(' · '));
    }
    if(this.frameBuffer&&this.game.frameOverlay?.visible){
      const now=this.client.now();
      const rx=this.rx??={since:now,last:now,count:0,gap:0,stalls:0};
      if(now-rx.since>=1){
        rx.rate=Math.round(rx.count/(now-rx.since));
        rx.maxMs=Math.round(1000*Math.max(rx.gap,now-rx.last));
        rx.waiting=rx.stalls;rx.count=rx.gap=rx.stalls=0;rx.since=now;
      }
      if(rx.rate!==undefined)rows.push(this.board.ownerDocument.documentElement.lang==='en'
        ? `RX ${rx.rate} Hz · Max gap ${rx.maxMs} ms`
        : `收帧 ${rx.rate} Hz · 最长间隔 ${rx.maxMs} ms`);
      if(rx.rate!==undefined){
        const ack=rx.pending ? Math.round((now-rx.pending.time)*1000)+'+'
          : rx.ackMs??'—';
        rows.push(this.board.ownerDocument.documentElement.lang==='en'
          ? `Input ACK ${ack} ms · Waited ${rx.waiting} frames`
          : `按键回包 ${ack} ms · 等帧 ${rx.waiting} 次`);
      }
    }else this.rx=null;
    for(const [id,actor] of [...this.actors].sort((a,b)=>(this.scores.get(b[0])?.kills||0)-(this.scores.get(a[0])?.kills||0))){const score=this.scores.get(id)||{};rows.push(`${this.rules.mode==='deathmatch'?(actor.team===1?'红队 ':'蓝队 '):''}${actor.name||id} · ${score.kills||0}/${score.deaths||0}${actor.dead?' · 阵亡':''}`);}
    const text=rows.join('\n');
    if(text!==this.boardText){this.board.textContent=text;this.boardText=text;}
  }
  restoreLocalPresentation(){this.jumpPreview?.restore();this.localMovement?.restore();}
  finish(result){if(this.result||!result)return;this.jumpPreview?.cancel();this.localMovement?.clear();this.result=result;this.inputSuspended=true;this.original.pause.call(this.game,true);this.updateBoard();}


  play(){this.active=true;this.inputSuspended=false;this.original.pause.call(this.game,false);}
  inputs(batch){if(!this.client.host||!this.active)return;for(const input of batch){const actor=this.actors.get(input.playerId),control=this.controls.get(input.playerId);if(!actor||!control||this.result)continue;
      if(changesLoadout(input.action))continue;
      // Continuous look samples already have a 30 Hz snapshot timer. Keep
      // the first orientation and button edges immediate, including repairs.
      if(input.action!=='look'||!control.receivedLook)this.pendingNetworkInput=true;
      // Client clock is used only for command intervals. World time, movement,
      // recovery expiration and damage continue on the host's fixed ticks.
      control.inputTime=Number.isFinite(input.time)?input.time:this.game.elapsed;
      if(input.sequence>0&&Number.isFinite(input.time))control.moveClock={clientTime:input.time,hostTime:this.game.matchElapsed};
      if(input.action==='clear'){control.keys.clear();clearPlayerCommands(control);actor.guard=false;actor.musketAim=false;continue;}
      if(input.action==='look')control.lookDeltaX=(control.lookDeltaX||0)-(input.angle-control.cameraAngle)/PLAYER_LOOK_YAW_SCALE;
      control.cameraAngle=input.angle;control.aimPitch=input.pitch??0;
      applyPlayerLook(actor,control);
      if(input.action==='look'){
        control.receivedLook=true;
        const held=new Set(input.held||[]);
        for(const key of continuous)if(control.keys.has(key)!==held.has(key)){
          this.pendingNetworkInput=true;
          this.game._actionFighter(actor,control,key,held.has(key));
        }
        continue;
      }
      control.attackViewDelay=input.action==='attack'&&input.active?this.game.networkMeleeHistory?.delay(this.game.matchElapsed,input.viewTime):0;
      try{this.game._actionFighter(actor,control,input.action,input.active);}finally{control.attackViewDelay=0;}
    }
  }
  attackViewTime(){
    const sample=this.frameBuffer.sample;
    return sample?sample.from.time+(sample.to.time-sample.from.time)*sample.weight:undefined;
  }
  presentActors(dt){
    const sample=this.frameBuffer.sample;
    if(!sample?.from.players){for(const actor of this.actors.values())this.presentation.update(actor,dt);return;}
    if(this.motionTargetFrame!==sample.to){this.motionTargetFrame=sample.to;this.motionTargets=new Map(sample.to.players.map(state=>[state.id,state]));}
    let pendingPose;
    for(const state of sample.from.players){
      const actor=this.actors.get(state.id);
      if(!actor||actor.disposed)continue;
      const local=actor===this.game.hero?this.localMovement:null;
      const pending=this.presentation.present(actor,state,this.motionTargets.get(state.id)||state,sample.weight,
        local?.canMove(state),local?.deferAttackPose(state));
      if(pending)pendingPose=pending;
      // Remote poses interpolate at render rate. Sample the two fast sword
      // effects on that same frame, even between widely spaced packets.
      if(!state.blend && (state.pose===560 || state.pose===561))
        this.game.rageVfx?.presentSwordFrame?.(actor,state.serial,actor.combat.timeline?.frame);
    }
    return pendingPose;
  }
  receive(frame,history){
    if(this.client.host||!this.active)return;
    const previous=this.frameBuffer.latestSequence;
    this.frameBuffer.delay=this.client.presentationDelay??(this.client.streamActive ? .055 : .1);
    const arrival=this.client.now?.();
    this.frameBuffer.receive(frame,arrival,history);
    if(this.rx&&this.frameBuffer.latestSequence>previous){
      this.rx.count++;this.rx.gap=Math.max(this.rx.gap,arrival-this.rx.last);this.rx.last=arrival;
    }
    if(this.localMovement&&this.frameBuffer.latestSequence>previous){
      const self=frame.players.find(state=>state.id===this.client.playerId);
      if(self)this.localMovement.receive(self,arrival,frame.time);
      const pending=this.rx?.pending;
      if(pending&&self?.inputAck>=pending.sequence){
        this.rx.ackMs=Math.round((arrival-pending.time)*1000);
        this.rx.pending=null;
      }
    }
  }
  movementClock(actor){
    const clock=this.controls.get(actor.networkId)?.moveClock;
    return clock?clock.clientTime+Math.max(0,Math.min(.10,this.game.matchElapsed-clock.hostTime)):undefined;
  }
  // A queued move can start after the host skinned the outgoing pose.
  // Read the serial, clip and frame from the same simulation tick.
  snapshot(){if(!this.active||!this.client.host)return null;const g=this.game;return {sequence:++this.sequence,time:g.matchElapsed,result:this.result,loot:g._lootSnapshot?.(),projectiles:networkProjectileSnapshot(g),projectileFlights:this.shortFlights?.snapshot(this.actors)||[],impacts:g._combatFeedbackSnapshot?.(),players:[...this.actors.values()].map(f=>({id:f.networkId,team:f.team,moveTime:this.movementClock(f),moveScale:f.grounded?nativeMovementScale(f):nativeAirMovementScale(f),freeAir:!f.grounded&&!f.wallRun&&!f.wallKick&&!f.nativeJump&&!f.scriptInputBlocked,moveVelocity:f.velocity?[f.velocity.x,f.vy||0,f.velocity.z]:undefined,inputAck:this.client.processed?.get(f.networkId)??0,actionBusy:!!f.combat.busy,lockTargetId:this.game._controlFor?.(f)?.locked?.networkId??null,autoLockEnabled:this.game._controlFor?.(f)?.autoLockEnabled!==false,weaponId:f.weaponId,weaponRefined:!!f.weaponRefined,weaponMode:f.combat.weaponMode??'blade',weapon2Id:f.weapon2Id??null,pickupSerial:f.pickupSerial||0,pickupCue:f.pickupSerial?freshNetworkPickup(f.pickupCue,g.matchElapsed):undefined,statuses:(f.scriptItems||[]).map(nativeItemStatusSnapshot),position:f.root.position.toArray(),angle:f.root.rotation.y,hp:f.hp,maxHp:f.maxHp,rage:f.rage,dead:f.dead,grounded:f.grounded,guard:f.guard,reactionPhase:f.combat.reactionPhase??null,queuedMoveName:f.combat.queuedMove?.name??null,musketAim:!!f.musketAim,aimPitch:this.game._controlFor?.(f)?.aimPitch||0,pose:f.combat.timeline?.pose.id||0,source:f.combat.timeline?.pose.source??f.character.source??0,frame:f.combat.timeline?.frame??f.character.frame??0,serial:f.combat.serial,effectTime:f.combat._effectElapsed||0,blend:networkPoseBlend(f.combat.poseBlend),context:f.combat.currentMove?{name:f.combat.currentMove.name||'',rage:f.combat.currentMove.rage||0,poseId:f.combat.currentMove.poseId,command:f.combat.currentMove.command||'',...(Number.isFinite(f.combat.currentMove.deathEffectTime)?{deathEffectTime:f.combat.currentMove.deathEffectTime,deathEffectAt:f.combat.currentMove.deathEffectAt}:{})}:null,...this.scores.get(f.networkId)}))};}
  apply(frame){if(this.client.host||!this.active||frame.sequence<=this.lastFrame||Number.isFinite(this.presentationTime)&&frame.time<this.presentationTime)return;this.restoreLocalPresentation();this.lastFrame=frame.sequence;const g=this.game,duration=frame.time-this.presentationTime;this.presentationTime=frame.time;g.matchElapsed=frame.time;
    g._applyLootState?.(frame.loot);
    for(const state of frame.players){const f=this.actors.get(state.id);if(!f||!f.combat.data.poses.has(state.pose))continue;
      const preview=f===g.hero&&this.localMovement?.attack;
      const previousFrame=preview?(f.combat.timeline?.frame??f.character.frame):f.character.frame,previousSerial=f.networkSerial,wasGrounded=f.grounded;
      const enteringAim=!f.musketAim&&state.musketAim;if(f===g.hero&&enteringAim){(g.localControl||g).aimPitch=Number.isFinite(state.aimPitch)?state.aimPitch:0;g.cameraAngle=state.angle-Math.PI;}
      if(Number.isInteger(state.kills)&&Number.isInteger(state.deaths))this.scores.set(state.id,{kills:state.kills,deaths:state.deaths});
      if ((!f.dead && state.dead && state.context?.poseId !== 468) || (!f.networkReactionPhase && state.reactionPhase)) g._stopSounds?.(f);
      Object.assign(f,{hp:state.hp,maxHp:state.maxHp,rage:state.rage,dead:!!state.dead,grounded:!!state.grounded,guard:!!state.guard,networkReactionPhase:state.reactionPhase??null,networkInputAck:state.inputAck,networkActionBusy:state.actionBusy,networkQueuedMoveName:state.queuedMoveName??null});
      // Equipment comes from the round's ready screen. A stance change
      // (e.g. qiankun) is still part of the live combat state.
      f.musketAim=!!state.musketAim;
      if(['blade','spear','sheath'].includes(state.weaponMode))f.combat.weaponMode=state.weaponMode;
      if(Array.isArray(state.statuses))f.networkItemStatuses=state.statuses.map(item=>({...item}));
      if (Number.isInteger(state.pickupSerial)) {
        const cue = freshNetworkPickup(state.pickupCue, frame.time);
        // Older hosts omit pickupCue. New hosts use null once a cue has expired.
        const legacy = state.pickupCue === undefined && f.pickupSerial !== undefined;
        if (!f.dead && state.pickupSerial > (f.pickupSerial ?? 0) && (cue || legacy)) {
          g._presentNativePickup?.(f, cue);
        }
        f.pickupSerial = state.pickupSerial;
      }
      const serial=f.networkSerial!==state.serial||f.combat.timeline?.pose.id!==state.pose;
      // A wall kick can reuse the backflip pose. Stop the ordinary jump
      // layer even when the incoming pose number itself hasn't changed.
      if (!state.grounded) {
        // A second launch in midair is a wall kick, not an ordinary jump.
        const launch=serial && state.moveVelocity?.[1]>0 && state.pose>=151 && state.pose<=160;
        if (!state.freeAir || (launch && !wasGrounded)) g.jumpMotion?.forget(f);
        else if (launch) {
          g.jumpMotion ??= new JumpMotion();
          g.jumpMotion.receive(f,g.elapsed,state);
        }
        g.jumpMotion?.observe(f,g.elapsed,state.moveVelocity?.[1]);
      }
      if(serial){f.combat.play(state.pose,{force:true,context:state.context,attack:f.combat.data.poses.get(state.pose).attacks.length>0});f.networkSerial=state.serial;}
      const deferGroundPose=!frame.result&&f===g.hero&&this.localMovement?.canMove(state);
      const deferAttackPose=!!preview&&!frame.result&&this.localMovement.deferAttackPose(state);
      const appliedBlend=this.presentation.receive(f,state,duration,{poseChanged:serial,deferGroundPose,deferAttackPose});
      const pose=f.combat.timeline.pose,at=Math.max(pose.start,Math.min(pose.end,state.frame));
      const from=previousSerial===state.serial&&previousFrame<=at?Math.max(pose.start,previousFrame):Math.max(pose.start,at-1),span=Math.min(.15,Math.max(1/60,Number.isFinite(duration)?duration:1/15));
      const displayed=this.presentation.samples.get(f),fxBlend=state.blend&&displayed?.blend?{...displayed.blend,weight:displayed.weight,duration:state.blend.duration}:state.blend;
      g.rageVfx?.sample(f,{pose,context:state.context,serial:state.serial,frame:at,source:state.source,effectTime:state.effectTime,blend:fxBlend,blendReady:!!appliedBlend,deathEffectAge:Math.max(0,frame.time-(state.context?.deathEffectAt??frame.time)),consumed:span,frameIntervals:[{from,to:at,timeFrom:0,timeTo:span}]});
      if(!fxBlend&&displayed?.blend)this.presentation.blend(f,displayed);
      if(!fxBlend&&f.networkAudioSerial!==state.serial&&state.context&&state.pose!==367&&!state.reactionPhase&&!state.dead){
        f.networkAudioSerial=state.serial;
        g._soundDefinition?.(pose.raw?.fields.effectid,{actor:f,age:state.effectTime||0});
      }
      if(f===g.hero){g.kills=state.kills;g.deaths=state.deaths;}
    }
    this.projectilePresentation?.receive(frame.projectiles,duration,frame.projectileFlights,frame.time);
    const self=frame.players.find(state=>state.id===this.client.playerId);
    if(self&&Object.hasOwn(self,'lockTargetId')){
      const control=g.localControl||g;
      // A snapshot from before a manual toggle must not turn the camera
      // back until the host has had a chance to process that input.
      const pending=this.pendingLock;
      const waiting=pending&&self.inputAck<pending.sequence&&this.client.now()-pending.time<.45;
      if(!waiting||frame.result||self.dead||self.reactionPhase||self.musketAim||
         control.locked?.dead||control.locked?.disposed){
        this.pendingLock=null;
        control.locked=self.lockTargetId?this.actors.get(self.lockTargetId)||null:null;
        control.autoLockEnabled=self.autoLockEnabled!==false;
      }
    }
    for (const event of frame.impacts || []) {
      if (event.id <= this.lastImpactId) continue;
      this.lastImpactId = event.id;
      const age = Math.max(0, frame.time - event.time);
      const local = event.attackerId === this.client.playerId || event.targetId === this.client.playerId;
      if (event.kind === 'rage-burst') {
        if (age < RAGE_BURST.effectTime) g._playCombatFeedback?.(event, local, null, age);
      } else if (age <= .4) {
        if (event.projectile) this.projectilePresentation.scheduleFeedback(event, local);
        else g._playCombatFeedback?.(event, local);
      }
    }
    if(g.locked?.dead)g.locked=null;
    // Normal HUD and standings are already refreshed by the game and the
    // presentation timer. The final packet may arrive after the game paused.
    if(frame.result){
      for(const actor of this.actors.values())this.presentation.update(actor,.15);
      this.projectilePresentation?.update(.15);
      if(this.result)this.updateBoard();else this.finish(frame.result);
      g._hud();
    }
  }
  dispose(){this.active=false;this.jumpPreview?.cancel();this.localMovement?.clear();this.frameBuffer?.clear();this.projectilePresentation?.dispose();this.shortFlights?.dispose();if(this.matchSpawns&&this.game.currentMap?.spawns===this.matchSpawns)this.game.currentMap.spawns=this.previousSpawns;this.board?.remove();this.game.lootReplica=this.previousLootReplica;this.game.networkCombat=this.previousNetworkCombat;this.game.networkMeleeHistory=this.previousMeleeHistory;for(const actor of this.actors.values()){this.game.stealthFeedback?.clearActor(actor);delete actor.networkItemStatuses;delete actor.networkQueuedMoveName;delete actor.networkReactionPhase;delete actor.networkInputAck;delete actor.networkActionBusy;if(actor.nameplate)actor.nameplate.visible=true;}this.game._clearDroppedWeapons?.();for(const [actor,previous] of this.previousControls){const control=this.controls.get(actor.networkId);control?.keys.clear();clearPlayerCommands(control);if(actor.playerControl===control){if(previous)actor.playerControl=previous;else delete actor.playerControl;}}for(const [key,value] of Object.entries(this.original))this.game[key]=value;this.original.pause.call(this.game,true);}
}
