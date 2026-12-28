'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const flush=()=>new Promise(resolve=>setImmediate(resolve));

// Simulate only the MQTT boundary. The real room engine, input queue and
// both clients still run on the protocol used by Android 1.3.4.
async function fixture(t,unavailable=0){
  const {MqttTopic}=await import('../../dist/network-mqtt.js');
  const {MqttRoomClient,listMqttRooms}=await import('../../dist/network-mqtt-bridge.js');
  const opened=[],wire=[],sockets=new Set(),clients=[];
  t.mock.method(MqttTopic.prototype,'open',async function(){
    opened.push(this.url);
    if(opened.length<=unavailable)throw Error('offline');
    sockets.add(this);this.ready=true;
  });
  t.mock.method(MqttTopic.prototype,'close',function(){
    sockets.delete(this);this.ready=false;
  });
  t.mock.method(MqttTopic.prototype,'publish',function(bytes,topic){
    const text=Buffer.from(bytes).toString();
    wire.push([topic,text?JSON.parse(text):null]);
    for(const target of sockets){
      if(target.url!==this.url||!target.filters.some(f=>f===topic||f.endsWith('/+')&&topic.startsWith(f.slice(0,-1))))continue;
      queueMicrotask(()=>{if(target.ready)target.onMessage(bytes,topic);});
    }
    return true;
  });
  async function connect(code,opts={}){
    const client=new MqttRoomClient({line:'auto',...opts});
    clients.push(client);
    await client.connect(code?'join':'create',{name:code?'Guest':'Host',code});
    clearInterval(client.heartbeat);
    clearInterval(client.timer);client.timer=null;
    await flush();
    return client;
  }
  t.after(()=>{for(const client of clients)client.release();});
  return {connect,opened,wire,sockets,listMqttRooms};
}

test('Public room tries app endpoints in order, isolates its directory and clears its announcement',async t=>{
  const {connect,opened,sockets,wire,listMqttRooms}=await fixture(t,2);
  const host=await connect();
  assert.deepEqual(opened,['wss://broker.emqx.io:8084/mqtt','wss://test.mosquitto.org:8081/','wss://broker.hivemq.com:8884/mqtt']);
  const scan=new AbortController();
  const listing=listMqttRooms('HiveMQ',scan.signal);
  await flush();host.tick();await flush();scan.abort();
  const {rooms}=await listing;
  assert.deepEqual(rooms.map(r=>r.code),[host.code]);
  assert.equal(sockets.size,1);
  assert.ok(!JSON.stringify(wire).includes(host.token));
  await host.leave();
  assert.equal(sockets.size,0);
  assert.ok(wire.some(([topic,message])=>topic==='dbtmp-room-v1/lxadv/'+host.code&&message===null));
});

test('An APK guest can stay idle, but cannot use host actions or a third seat',async t=>{
  const {connect,wire}=await fixture(t);
  const host=await connect(),guest=await connect(host.code);
  await host.sync();
  await assert.rejects(connect(host.code),/房间已满/);
  const packet={i:15,s:guest.sid,op:'ready',a:host.token,d:{ready:true}};
  host.serve(packet);
  host.serve({...packet,a:guest.token,s:'00000000'});
  assert.equal(host.engine.rooms.get(host.code).players.some(p=>p.ready),false);
  assert.equal(JSON.stringify(wire).includes(host.token),false);
  const now=Date.now();
  for(let n=1;n<=8;n++){
    host.engine.now=()=>now+4000*n;
    guest.voice.announce();await flush();await host.sync();
  }
  assert.equal(host.room.players.length,2);
  await guest.leave();await flush();await host.sync();
  assert.equal(host.room.players.length,1);
  assert.equal(host.voice.opponent,null);
});

test('APK-style broadcasts acknowledge inputs, omit retained combat state and clear the previous round',async t=>{
  const {connect,wire,sockets}=await fixture(t);
  let frame;
  const inputs=[],frames=[],errors=[];
  const host=await connect(null,{getFrame:()=>frame,onInput:batch=>inputs.push(...batch)});
  const guest=await connect(host.code,{onFrame:f=>frames.push(f),onError:error=>errors.push(error)});
  const start=async()=>{
    await host.command('ready',{ready:true});await guest.command('ready',{ready:true});
    await host.command('start');await host.command('loaded');await guest.command('loaded');
    await host.sync();await flush();
    assert.equal(guest.room.phase,'playing');
  };
  await start();
  guest.send('attack');guest.send('attack',false);
  await guest.sync();await guest.sync();await host.sync();
  assert.deepEqual(inputs.map(x=>x.active),[true,false]);
  assert.equal(guest.queue.length,2);
  const players=[host,guest].map(p=>({id:p.playerId,position:[0,0,0],angle:0,hp:100,maxHp:100,rage:0,
    pose:6,source:0,frame:7400,serial:1,effectTime:0,inputAck:host.processed.get(p.playerId)||0}));
  frame={sequence:1,time:1,players};
  await host.sync();await flush();
  assert.equal(guest.queue.length,0);
  frame={sequence:2,time:2,players,result:{reason:'score',winnerIds:[host.playerId]}};
  await host.sync();await flush();
  const previous=wire.findLast(([topic,m])=>topic.endsWith('/b')&&m.f?.sequence===2)[1];
  assert.equal(guest.room.phase,'finished');
  frame=null;await host.command('rematch');await start();
  assert.ok(wire.some(([topic,m])=>topic.endsWith('/b')&&m.r?.round===2&&m.f?.sequence===0));
  guest.receiveState(previous);
  assert.deepEqual(frames.map(f=>f.sequence),[1,2]);
  assert.equal(guest.lastReceivedFrameSequence,0);
  frame={sequence:1,time:.01,players};
  await host.sync();await flush();
  assert.deepEqual(frames.map(f=>f.sequence),[1,2,1]);
  await host.leave();await flush();
  assert.deepEqual(errors,['房间已关闭']);
  assert.equal(guest.voice.active,false);
  assert.equal(sockets.size,0);
});
