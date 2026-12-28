'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setTimeout:delay} = require('node:timers/promises');
let WebSocket;
try{WebSocket=require('ws');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}

async function until(ok){
  for(let i=0;i<400;i++){if(ok())return;await delay(5);}
  assert.fail('等待双向联机状态超时');
}

async function duel(t){
  const {createNetworkServer,NetworkRooms}=await import('../../network-server.mjs');
  const {NetworkClient}=await import('../../dist/network-client.js');
  const rooms=new NetworkRooms();
  const server=createNetworkServer({rooms});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const previous=globalThis.WebSocket;
  globalThis.WebSocket=class extends WebSocket{
    constructor(url){super(url,{origin:base});}
  };
  const inputs=[],frames=[],errors=[];
  const host=new NetworkClient({stream:true,onInput:batch=>inputs.push(...batch),onError:e=>errors.push(e)});
  const guest=new NetworkClient({stream:true,onFrame:f=>frames.push(f),onError:e=>errors.push(e)});
  const clients=[host,guest];
  t.after(async()=>{
    for(const c of [guest,host])if(!c.closed)await c.leave().catch(()=>{});
    if(previous)globalThis.WebSocket=previous;
    else delete globalThis.WebSocket;
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    assert.deepEqual(errors,[]);
  });
  for(const c of clients)c.endpoint=path=>new URL(path,base).href;
  await host.connect('create',{name:'房主'});
  await guest.connect('join',{name:'客人',code:host.code});
  await until(()=>clients.every(c=>c.socket?.active));
  for(const c of clients){
    clearInterval(c.timer);
    await c.command('ready',{ready:true});
  }
  await host.command('start');
  for(const c of clients)await c.command('loaded');
  await until(()=>clients.every(c=>c.room.phase==='playing'));
  const frame=sequence=>({sequence,time:sequence/60,players:clients.map(c=>({
    id:c.playerId,position:[0,0,0],angle:0,hp:100,maxHp:100,rage:0,pose:1,source:0,frame:0,serial:1,effectTime:0
  }))});
  return {base,rooms,host,guest,inputs,frames,frame};
}

test('自有线路通过双向连接交付输入和快照，按序确认且不重复执行',{skip:!WebSocket},async t=>{
  const {host,guest,inputs,frames,frame,rooms}=await duel(t);
  assert.ok(host.liveTicks&&guest.liveTicks);
  assert.ok(guest.presentationDelay<.055);
  guest.send('forward');guest.send('attack');guest.send('attack',false);
  await until(()=>inputs.length>=3 && guest.queue.length===0);
  const changes=inputs.filter(x=>x.action!=='look').map(x=>[x.action,x.active]);
  assert.deepEqual(changes,[['forward',true],['attack',true],['attack',false]]);
  let n=0;
  host.getFrame=()=>frame(++n);
  host.flushFrame();
  await until(()=>frames.length===1);
  assert.equal(rooms.rooms.get(host.code).players[1].input.length,0);
  assert.equal(frames[0].sequence,1);
  const error=await guest.socket.sync({round:guest.room.round,frame:frame(2)}).catch(e=>e);
  assert.equal(error.status,403);
  assert.ok(guest.socket.active);
  assert.equal(rooms.rooms.get(host.code).frameSequence,1);
  await guest.leave();
  await until(()=>!rooms.listeners.get(host.code)?.has(guest.token));
});

test('双向连接在确认前断开时，原序号重试并自动回退到实时推送',{skip:!WebSocket},async t=>{
  const {host,guest,inputs,frames,frame}=await duel(t);
  const ws=guest.socket.ws;
  // Drop the acknowledgement after the room has committed the attack.
  const receive=ws.onmessage;
  ws.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id>0)ws.terminate();
    else receive(event);
  };
  guest.send('attack');guest.send('attack',false);
  await until(()=>guest.streamActive&&!guest.socket&&guest.queue.length===0&&inputs.length>=2);
  host.getFrame=()=>frame(1);
  await host.sync();
  await until(()=>frames.length===1);
  guest.send('jump');
  await until(()=>inputs.some(x=>x.action==='jump'));
  assert.deepEqual(inputs.filter(x=>x.action!=='look').map(x=>[x.action,x.active]),
    [['attack',true],['attack',false],['jump',true]]);
  assert.equal(frames[0].sequence,1);
});

test('不接受跨站或缺少房间身份的双向连接',{skip:!WebSocket},async t=>{
  const {base,host,rooms}=await duel(t);
  const url=base.replace('http:','ws:')+'/api/rooms/'+host.code+'/socket';
  const wrongSite=new WebSocket(url,{origin:'https://example.org'});
  await new Promise((resolve,reject)=>{wrongSite.on('error',resolve);wrongSite.on('open',()=>{wrongSite.close();reject(Error('跨站请求被接受'));});});
  const invalid=new WebSocket(url,{origin:base});
  invalid.on('open',()=>invalid.send(JSON.stringify({token:'0'.repeat(40)})));
  const code=await new Promise(resolve=>invalid.once('close',resolve));
  assert.equal(code,1008);
  assert.equal(rooms.listeners.get(host.code).size,2);
});
