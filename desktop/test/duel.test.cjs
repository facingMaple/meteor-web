'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const loadRooms = () => import('../../dist/network-rooms.js');
const original = (character,weapon) => ({character,characterAppearance:'original',weapon});

test('Both network transports enforce two seats and the Bagua map',async()=>{
  const {NetworkRooms}=await loadRooms();
  const rooms=new NetworkRooms();
  for(const maxPlayers of [1,3,4,16,'2'])assert.throws(()=>rooms.create('A',{maxPlayers}));
  const a=rooms.create('A',{map:'sifang'});
  assert.equal(a.room.maxPlayers,2);
  assert.equal(a.room.map,'sn06bg');
  const b=rooms.join(a.room.code,'B');
  assert.throws(()=>rooms.join(a.room.code,'C'),/满/);
  assert.throws(()=>rooms.request(a.room.code,b.token,'start'),/房主/);
  assert.throws(()=>rooms.request(a.room.code,a.token,'start'),/准备/);
});

test('Each seat controls its own fighter and weapon until ready, then both must load',async()=>{
  const {NetworkRooms}=await loadRooms(),rooms=new NetworkRooms();
  const a=rooms.create('A',{selection:original(1,'spear')}),b=rooms.join(a.room.code,'B');
  const call=(p,op,data={})=>rooms.request(a.room.code,p.token,op,data).room;
  const pick=selection=>call(b,'loadout',{playerId:a.playerId,selection});
  assert.throws(()=>pick(original(2,'invalid')),/兵器/);
  assert.throws(()=>pick(original(999,'sword')),/人物/);
  assert.equal(pick(original(0,'sword')).players[1].selection.characterAppearance,'xinghun-new');
  assert.equal(pick(original(1,'sword')).players[1].selection.characterAppearance,'lengyan-new');
  assert.deepEqual(pick(original(2,'dual-sword')).players.map(p=>[p.selection.character,p.selection.characterAppearance,p.selection.weapon]),
    [[0,'lengyan-new','spear'],[2,'original','dual-sword']]);
  call(b,'ready',{ready:true});
  assert.throws(()=>pick(original(3,'hammer')),/取消准备/);
  call(b,'ready',{ready:false});
  pick(original(3,'hammer'));
  for(const p of [a,b])call(p,'ready',{ready:true});
  assert.equal(call(a,'start').phase,'loading');
  assert.throws(()=>pick(original(2,'blade')));
  assert.equal(call(a,'loaded').phase,'loading');
  assert.equal(call(b,'loaded').phase,'playing');
});

test('Room weapon skins match their weapon, stay locked through the round and reopen on rematch',async()=>{
  const {NetworkRooms}=await loadRooms(),rooms=new NetworkRooms();
  const {NATIVE_WEAPON_APPEARANCES}=await import('../../dist/native-weapon-appearances.js');
  const {NATIVE_WEAPON_MENU}=await import('../../dist/native-weapon-menu.js');
  const host=rooms.create('A'),code=host.room.code,guest=rooms.join(code,'B');
  const call=(p,op,data={})=>rooms.request(code,p.token,op,data).room;
  const pick=(p,weapon,skin)=>call(p,'loadout',{selection:{...original(2,weapon),weaponAppearances:{[weapon]:skin}}});
  for(const weapon of Object.keys(NATIVE_WEAPON_MENU)){
    const skins=NATIVE_WEAPON_APPEARANCES[weapon];
    assert.ok(skins.length,weapon);
    for(const {id} of skins){
      const {selection}=pick(host,weapon,id).players[0];
      assert.equal(selection.weapon,weapon);
      assert.equal(selection.weaponAppearances[weapon],id);
    }
  }
  assert.equal(pick(host,'spear','butterfly-fbx-sword').players[0].selection.weaponAppearances.spear,'original');
  pick(host,'spear','butterfly-fbx-spear');
  pick(guest,'hammer','lollipop');
  const locked=()=>{
    for(const player of [host,guest])assert.throws(()=>pick(player,'sword','fairy-wand'),/锁定/);
    assert.throws(()=>pick(host,'spear','phoenix'),/锁定/);
  };
  for(const p of [host,guest])call(p,'ready',{ready:true});
  assert.throws(()=>pick(host,'spear','phoenix'),/取消准备/);
  call(host,'start');locked();
  call(host,'loaded');
  const {players,round}=call(guest,'loaded');locked();
  const states=players.map(({id})=>({id,position:[0,0,0],angle:0,hp:1,maxHp:1,rage:0,pose:6,source:0,frame:0,serial:1,effectTime:0}));
  call(host,'sync',{round,frame:{sequence:1,time:1,players:states,result:{reason:'time',winnerIds:[]}}});
  locked();
  const next=call(host,'rematch');
  assert.deepEqual(next.players.map(({selection:s})=>[s.weapon,s.weaponAppearances[s.weapon]]),
    [['spear','butterfly-fbx-spear'],['hammer','lollipop']]);
  assert.equal(pick(guest,'sword','fairy-wand').players[1].selection.weaponAppearances.sword,'fairy-wand');
});

test('Push acknowledgements remain compact only while the stream is connected and current',async()=>{
  const {NetworkRooms}=await loadRooms(),rooms=new NetworkRooms();
  const a=rooms.create('A'),code=a.room.code,b=rooms.join(code,'B');
  const call=(p,op,data={})=>rooms.request(code,p.token,op,data);
  for(const p of [a,b])call(p,'ready',{ready:true});
  call(a,'start');call(a,'loaded');
  const {room}=call(b,'loaded');
  const data={round:room.round,compact:1,revision:room.revision};
  const stop=rooms.subscribe(code,b.token,()=>{});
  assert.equal(call(b,'sync',data).ack,true);
  assert.ok(call(b,'sync',{...data,revision:0}).room);
  stop();
  assert.ok(call(b,'sync',data).room);
  const {DUAL_SWORD_ITEM_ID,SUCHOU_STYLE_ITEMS}=await import('../../dist/weapon-selections.js');
  for(const [i,weaponId] of [DUAL_SWORD_ITEM_ID,...SUCHOU_STYLE_ITEMS.map(x=>x.itemId)].entries()){
    const players=room.players.map(({id})=>({id,weaponId,position:[0,0,0],angle:0,hp:1,maxHp:1,rage:0,pose:6,source:0,frame:7400,serial:1,effectTime:0}));
    call(a,'sync',{round:room.round,frame:{sequence:i+1,time:i+1,players}});
    assert.equal(call(b,'sync').frame.players[0].weaponId,weaponId);
  }
});

for(const host of [false,true])test(`Stalled HTTP push falls back to polling and recovers for the ${host?'host':'guest'}`,async t=>{
  const {NetworkClient}=await import('../../dist/network-client.js');
  const {NetworkPushStream}=await import('../../dist/network-push-stream.js');
  // Drive real stream callbacks with a manual clock, without opening sockets.
  t.mock.method(NetworkPushStream.prototype,'start',function(){this.onStatus(true);});
  let now=0;
  const {NetworkRooms}=await loadRooms(),rooms=new NetworkRooms({now:()=>now*1000});
  const a=rooms.create('A'),code=a.room.code,b=rooms.join(code,'B'),self=host?a:b;
  const call=(p,op,data={})=>rooms.request(code,p.token,op,data);
  for(const p of [a,b])call(p,'ready',{ready:true});
  call(a,'start');call(a,'loaded');
  const {room}=call(b,'loaded'),round=room.round;
  const players=room.players.map(({id})=>({id,position:[0,0,0],angle:0,hp:1,maxHp:1,rage:0,pose:6,source:0,frame:0,serial:1,effectTime:0}));
  const seen=[],client=new NetworkClient({stream:true,now:()=>now,
    onInput:inputs=>seen.push(...inputs.map(x=>x.sequence)),onFrame:frame=>seen.push(frame.sequence)});
  Object.assign(client,{code,token:self.token,playerId:self.playerId});
  client.setRoom(room);
  const unsubscribe=rooms.subscribe(code,self.token,()=>{});
  client.startStream();
  t.after(()=>{client.streamer.stop();unsubscribe();});
  let request,response;
  client.api=async(path,data)=>{request=data;return response=call(self,'sync',data);};
  const sync=async compact=>{
    const before=seen.at(-1)??0;
    await client.sync();
    assert.equal(!!request.compact,compact,`compact at ${now}s`);
    assert.equal(!!response.ack,compact);
    if(host)assert.equal(request.inputAck[b.playerId]??0,before);
    else{
      assert.equal(request.afterFrame,before);
      assert.equal(client.queue.length,0,'POST still acknowledges every submitted input');
    }
  };
  const publish=sequence=>{
    if(host)call(b,'sync',{round,input:[{sequence,action:'attack',active:true,angle:0,time:now}]});
    else call(a,'sync',{round,frame:{sequence,time:sequence/30,players}});
    return call(self,'sync');
  };
  const push=packet=>client.streamer.onPacket(packet);
  await sync(false); // Headers alone do not imply a healthy stream.
  push(publish(1));await sync(false);
  now=.033;const second=publish(2);push(second);await sync(true);
  now=.066;const delayed=publish(3);await sync(true);
  assert.deepEqual(seen,[1,2]);
  now=.12;push(second); // Duplicate packets cannot extend the deadline.
  now=.14;await sync(false);
  assert.deepEqual(seen,[1,2,3]);
  now=.17;push(delayed);publish(4);await sync(false);
  assert.deepEqual(seen,[1,2,3,4]);
  now=1;push(publish(5));push(publish(6));await sync(false);
  now=2;push(publish(7));push(publish(8));await sync(false);
  now=2.033;push(publish(9));await sync(true);
  assert.deepEqual(seen,[1,2,3,4,5,6,7,8,9]);
  client.streamer.onStatus(false);client.streamer.onStatus(true);
  now=2.066;push(publish(10));await sync(false);
  now=2.099;push(publish(11));await sync(true);
  call(a,'sync',{round,frame:{sequence:12,time:3,players,result:{reason:'time',winnerIds:[]}}});
  call(a,'rematch');
  for(const p of [a,b])call(p,'ready',{ready:true});
  call(a,'start');call(a,'loaded');
  client.setRoom(call(b,'loaded').room);
  seen.length=0;
  now=2.132;await sync(false);
});
