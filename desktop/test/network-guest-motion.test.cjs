'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// Drive the actual guest presentation loop. The host runs along a straight,
// obstacle-free path, pausing only to attack. Network time is independent of
// both the simulation and display clocks.
async function trace({action, fps=60, hz=30, rtt=.1, jitter=0, dropEvery=0, clockRate=1,lookJitter=0}) {
  const {NetworkGame} = await import('../../dist/network-game.js');
  const {NATIVE_WEAPONS} = await import('../../dist/native-combat.js');
  const {Group, Scene} = await import('../../dist/vendor/three.module.js');
  const strike = NATIVE_WEAPONS.sword.basic[0], speed = 7;
  const poses = new Map([6,144,151,strike].map(id => [id, {
    id, valid:true, start:0, end:60, source:id===strike?1:0,
    phases:[], drags:[], cancels:[], attacks:id===strike?[{start:6,end:20}]:[]
  }]));
  function fighter(networkId) {
    const character = {source:0, frame:0, setPoseFrame(source,frame){Object.assign(this,{source,frame});}};
    const combat = {timeline:{pose:poses.get(144)}, data:{poses}, play(id){
      this.timeline.pose = poses.get(id);
      this.busy = id===strike;
    }};
    return {networkId, root:new Group(), character, combat, hp:1000, weapon:'sword', grounded:true};
  }
  let now=0, sequence=0;
  const client = {host:false, playerId:'guest', presentationDelay:hz===8 ? .145 : .055,
    relayRtt:rtt, send:()=>++sequence, now:()=>now};
  const hero=fighter('guest'), peer=fighter('host');
  const game = {
    hero, enemies:[peer], scene:new Scene(), cameraAngle:0, matchElapsed:0,
    pause(){}, _hud(){}, _updatePresentation(){}, _groundPose:(_,control,moving)=>moving?144:6,
    _predictGroundMovement(p,c,id,scale,dt){p.x+=dt*speed;},
    _predictAirMovement(p,v,c,scale,dt){p.x+=dt*speed;},
    _selectPlayerAttack:()=>({poseId:strike})
  };
  const session = new NetworkGame(game,client,{players:[{id:'host'},{id:'guest'}]});
  session.play();
  const packets=[];
  for(let k=0;k<=hz*6;k++){
    if(dropEvery && k%dropEvery===1)continue;
    const time = Math.round(k/hz*60*clockRate)/60, inputTime = time-rtt/2;
    const arrival = k/hz+rtt/2+jitter*[.1,.6,-.2,1,-.7,.3,0][k%7];
    const attack = action==='attack' && inputTime>=1 && inputTime<1.4;
    const air = action==='jump' && inputTime>=1 && inputTime<1.6;
    const pause = action==='attack'?Math.min(.4,Math.max(0,inputTime-1)):0;
    const x = speed*(Math.max(0,inputTime-.3)-pause);
    const state = {
      id:'guest',position:[x,air?(inputTime-1)*(1.6-inputTime)*30:0,0],
      grounded:!air,freeAir:air,angle:0,dead:false,hp:1000,maxHp:1000,rage:0,
      moveTime:inputTime+lookJitter*[0,1,-1,.5,-.5][k%5],moveScale:1,moveVelocity:[speed,0,0],actionBusy:attack,
      pose:attack?strike:air?151:144,serial:attack?2:1,source:attack?1:0,frame:time*6,
      inputAck:inputTime<.3?0:inputTime<1?1:3
    };
    const remote = {...state,id:'host',position:[speed*time,0,0],grounded:true,freeAir:false,
      actionBusy:false,pose:144,serial:1,source:0};
    packets.push({arrival,frame:{time,sequence:k+1,players:[state,remote]}});
  }
  packets.sort((a,b)=>a.arrival-b.arrival);
  let last=0, other=0;
  const samples=[];
  try {
    for(let k=0;k<fps*6;k++){
      now=k/fps;
      while(packets[0]?.arrival<=now+1e-8)session.receive(packets.shift().frame);
      if(k===Math.round(.3*fps))game.action('forward',true);
      if(k===fps && action){game.action(action,true);game.action(action,false);}
      game._updatePresentation(1/fps);
      const {x,y}=hero.root.position, target=peer.root.position.x;
      if(now>.7)samples.push({now,y,dx:x-last,remote:target-other,lag:now*clockRate-target/speed-rtt/2});
      last=x;
      other=target;
    }
    return samples;
  } finally {session.dispose();}
}

for(const action of ['jump','attack']) {
  test('Guest running into '+action+' keeps its horizontal lead without snapping onto the buffered path',async()=>{
    for(const options of [{},{jitter:.03,dropEvery:11,rtt:.16},{fps:144,jitter:.025,dropEvery:13,rtt:.12},
      {hz:8,jitter:.02,rtt:.16}]) {
      const samples=await trace({action,...options});
      const frame=7/(options.fps||60);
      assert.ok(samples.every(s=>s.dx>=-.001*frame && s.dx<2.5*frame),JSON.stringify(options));
      if(action==='jump'){
        assert.ok(samples.every(s=>s.dx>.8*frame));
        assert.ok(samples.some(s=>s.now<1.05 && s.y>0));
        assert.equal(samples.at(-1).y,0);
      }else{
        assert.ok(samples.some(s=>s.now<1.05 && s.dx<.001));
        assert.ok(samples.at(-1).dx>.9*frame);
      }
      assert.ok(samples.every(s=>s.remote>0),JSON.stringify(options));
    }
  });
}

test('Look packet timing noise does not become a repeating change in running speed',async()=>{
  const samples=await trace({lookJitter:.016,rtt:.11});
  const steps=samples.filter(s=>s.now>1.5).map(s=>s.dx);
  const spread=Math.max(...steps)-Math.min(...steps);
  assert.ok(spread<.01,'stride spread: '+spread);
});

test('Playout follows sustained clock skew without freezing or accumulating stale motion',async()=>{
  for(const clockRate of [.96,1.03]){
    const samples=await trace({clockRate});
    assert.ok(samples.every(s=>s.remote>0));
    assert.ok(samples.at(-1).lag<.09);
  }
});

test('Jump confirmation keeps the rising arc and a rejected jump returns to the ground',async()=>{
  const {NetworkJumpPreview} = await import('../../dist/network-jump-preview.js');
  const {Group} = await import('../../dist/vendor/three.module.js');
  for(const accepted of [true,false]){
    const actor={root:new Group(),grounded:true};
    const jump=new NetworkJumpPreview(actor,()=>false);
    jump.input('jump',true,1,0);
    jump.input('jump',false,2,.02);
    const step=y=>{
      jump.restore();
      actor.root.position.y=y;
      jump.update(1/60,false);
      return actor.root.position.y;
    };
    let y=0;
    for(let i=0;i<9;i++)y=step(0);
    assert.ok(y>1);
    actor.networkInputAck=2;
    actor.grounded=!accepted;
    for(let i=1;i<=12;i++){
      const next=step(accepted ? .16*i : 0);
      assert.ok(accepted ? next>=y-1e-8 : next<=y);
      y=next;
    }
    if(!accepted)assert.equal(y,0);
    actor.networkReactionPhase='hit';
    assert.equal(step(.5),.5);
    assert.equal(jump.correction,null);
  }
});

test('A predicted attack never overrides an interruption or changes the simulation position',async()=>{
  const {NetworkLocalMovement} = await import('../../dist/network-local-movement.js');
  const {Group} = await import('../../dist/vendor/three.module.js');
  const hero={root:new Group(),grounded:true,networkSerial:2};
  const movement=new NetworkLocalMovement({hero});
  const host={actionBusy:true,grounded:true,serial:3,pose:15,source:1,inputAck:9};
  movement.lastDisplayed=hero.root.position.clone().set(1,0,0);
  movement.attack={pose:{id:15,source:1},sequence:9};
  movement.receive(host,.1,.1);
  movement.update(1/60,.1);
  assert.equal(hero.root.position.x,1);
  movement.restore();
  assert.equal(hero.root.position.x,0);
  movement.receive({...host,reactionPhase:'hit'},.13,.13);
  movement.update(1/60,.13);
  assert.equal(hero.root.position.x,0);
  assert.equal(movement.strikeBridge,null);
});

test('A queued follow-up without a local wind-up does not rewind the running approach',async()=>{
  const {NetworkLocalMovement}=await import('../../dist/network-local-movement.js');
  const {Group}=await import('../../dist/vendor/three.module.js');
  const poses=new Map([[266,{attacks:[{start:8,end:14}]}]]);
  const hero={root:new Group(),grounded:true,networkSerial:1,combat:{data:{poses}}};
  const motion=new NetworkLocalMovement({hero});
  motion.lastDisplayed=hero.root.position.clone().set(.6,0,0);
  motion.receive({actionBusy:true,grounded:true,pose:266,serial:2},.02,.02);
  motion.update(1/60,.02);
  assert.equal(hero.root.position.x,.6);
  motion.restore();
  assert.equal(hero.root.position.x,0);
  hero.networkSerial=2;
  for(let k=1;k<=8;k++){
    hero.root.position.x=.6+k*.05;
    motion.update(1/60,.02+k/60);
    assert.ok(Math.abs(hero.root.position.x-(.6+k*.05))<.06);
    motion.restore();
  }
  assert.equal(motion.strikeBridge,null);
});

test('A saturated guest sends a queued key edge on the first released HTTP slot',async()=>{
  const {NetworkClient} = await import('../../dist/network-client.js');
  const client = new NetworkClient({stream:false});
  const room={phase:'playing',fastSync:1,round:1,revision:2,hostId:'h'};
  Object.assign(client,{room,code:'ABCDEF',playerId:'g',timer:1});
  const calls=[];
  client.api=(_,data)=>new Promise(resolve=>calls.push({data,finish:()=>resolve({
    ack:true,round:1,revision:2,acceptedSequence:data.input.at(-1).sequence
  })}));
  const requests=Array.from({length:6},()=>client.sync());
  assert.equal(calls.length,6);
  client.send('attack');
  client.send('attack',false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,6);
  calls[0].finish();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,7);
  assert.deepEqual(calls[6].data.input.map(i=>[i.action,i.active]),[['attack',true],['attack',false]]);
  for(const call of calls.slice(1).reverse())call.finish();
  await Promise.all(requests);
  assert.equal(client.queue.length,0);
  assert.equal(client.upload.inFlight,0);
});

test('等待攻击确认时持续上报转向与按住的方向，保留原始输入顺序',async()=>{
  const {NetworkClient}=await import('../../dist/network-client.js');
  let now=1,angle=0;
  const client=new NetworkClient({stream:false,now:()=>now,getAngle:()=>angle});
  Object.assign(client,{room:{phase:'playing',hostId:'a'},playerId:'b'});
  client.send('forward');
  client.send('attack');
  const first=client.guestInputBatch();
  angle=1.5;
  now+=.04;
  const next=client.guestInputBatch();
  assert.deepEqual(next.slice(0,2),first);
  assert.equal(next[2].action,'look');
  assert.equal(next[2].angle,angle);
  assert.deepEqual(next[2].held,['forward']);
  assert.deepEqual(client.guestInputBatch(),next);
  client.failures=1;
  now+=.5;
  assert.deepEqual(client.guestInputBatch(),next);
  client.failures=0;
  for(let i=0;i<15;i++){now+=.05;client.guestInputBatch();}
  assert.equal(client.queue.length,6);
  client.send('forward',false);
  assert.equal(client.guestInputBatch().at(-1).action,'forward');
});

async function guestMotion(){
  const {NetworkLocalMovement}=await import('../../dist/network-local-movement.js');
  const {Group}=await import('../../dist/vendor/three.module.js');
  const poses=new Map([[266,{attacks:[{start:8,end:14}]}]]);
  const hero={root:new Group(),grounded:true,networkSerial:1,combat:{data:{poses}}};
  const motion=new NetworkLocalMovement({hero,_groundPose:()=>6,_predictGroundMovement(p,c,id,scale,dt){p.x+=dt*8;}});
  const tick=(i,state)=>{
    motion.restore();
    if(state)motion.receive({grounded:true,position:[0,0,0],moveTime:i/60,...state},i/60,i/60);
    motion.update(1/60,i/60);
    return hero.root.position.x;
  };
  return {motion,hero,tick};
}

test('收招尚未播完时跳过两刀之间的短暂跑动，持续按住前进可在收招后立即起步',async()=>{
  const {motion,hero,tick}=await guestMotion();
  const strike={actionBusy:true,pose:266,serial:1};
  const run={actionBusy:false,pose:144,serial:2,position:[.13,0,0]};
  hero.networkActionBusy=true;
  motion.input('forward',true,1,0);
  tick(1,strike);
  assert.equal(tick(2,run),0);
  assert.equal(tick(3),0);
  assert.equal(tick(4,{...strike,serial:3}),0);
  assert.equal(motion.history.length,0);
  assert.equal(tick(5,{...run,serial:4}),0);
  hero.networkActionBusy=false;
  hero.root.position.x=.13;
  const resumed=tick(6);
  assert.ok(resumed>0&&resumed<.2);
  assert.equal(motion.pending,null);
});

test('接刀时由招式自身前移消化预测差值，画面不倒退且不改动房主位置',async()=>{
  const {motion,hero}=await guestMotion();
  motion.lastDisplayed=hero.root.position.clone().set(.5,0,0);
  motion.receive({actionBusy:true,grounded:true,pose:266,serial:2},0,0);
  motion.update(1/60,0);
  let last=hero.root.position.x;
  hero.networkSerial=2;
  for(let i=0;i<=15;i++){
    motion.restore();
    const x=i*.06;
    hero.root.position.x=x;
    motion.update(1/60,(i+1)/60);
    assert.ok(hero.root.position.x>=last-1e-6,'frame '+i);
    last=hero.root.position.x;
    motion.restore();
    assert.equal(hero.root.position.x,x);
  }
  assert.equal(motion.strikeBridge,null);
  assert.ok(Math.abs(last-.9)<1e-6);
});

test('松开移动键后重复的静止快照不会无限延长位置校正',async()=>{
  const {motion,tick}=await guestMotion();
  motion.input('forward',true,1,0);
  const step=tick(1,{});
  assert.ok(step>0);
  motion.input('forward',false,2,2/60);
  assert.ok(tick(2,{})<step);
  let last;
  for(let i=3;i<=8;i++)last=tick(i,{});
  assert.ok(Math.abs(last)<1e-6);
});
