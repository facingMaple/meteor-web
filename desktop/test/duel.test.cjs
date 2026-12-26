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
