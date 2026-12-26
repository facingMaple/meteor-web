'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { LanRooms, PORT, VERSION, interfaces, sameNetwork, broadcast } = require('../app/lan.cjs');
const { startLocalServer } = require('../app/local-server.cjs');

test('LAN addresses must be private IPv4 peers on the selected subnet', () => {
  const nic = {address:'192.168.2.25', netmask:'255.255.254.0'};
  assert.equal(broadcast(nic), '192.168.3.255');
  assert.ok(sameNetwork('192.168.3.12',nic));
  for (const ip of ['127.0.0.1','192.168.4.12','192.168.2.288','8.8.8.8','example.org','::1']) {
    assert.equal(sameNetwork(ip,nic),false);
  }
});

// Explicit opt-in: opens the actual game port and sends discovery broadcasts.
test('two offline desktop clients discover, join, stream, start and shut down a LAN room',
  {skip:process.env.METEOR_TEST_LAN !== '1',timeout:20000}, async t => {
    const {address} = interfaces()[0];
    const source = path.resolve(__dirname,'../../network-server.mjs');
    const lan = new LanRooms(source);
    const setup = async service => {
      const local = await startLocalServer({root:path.resolve(__dirname,'../../dist'),lan:service,getRemoteServer:()=> 'off',logger:null});
      t.after(()=>local.close());
      return local.url+'api/lan/';
    };
    const a = await setup(lan);
    const b = await setup(new LanRooms(source));
    const post = async (base,action,body={},token) => {
      const url = base+(action==='discover'?action:address+'/rooms/'+action);
      const response = await fetch(url,{method:'POST',headers:{'X-Meteor-Client':'desktop',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
      const json = await response.json();
      assert.equal(response.status,200,JSON.stringify(json.error));
      return json;
    };
    assert.equal((await fetch(a+'discover',{method:'POST'})).status,403);
    const host = await post(a,'create',{name:'房主',mode:'leader',maxPlayers:2});
    const {code} = host.room;
    assert.ok(lan.server.listening);
    for (const route of ['index.html','api/rooms/create','api/analytics']) {
      const response = await fetch('http://'+address+':'+PORT+'/'+route,{method:'POST',headers:{'X-Meteor-LAN':VERSION}});
      assert.equal(response.status,403);
    }
    const {rooms} = await post(b,'discover');
    assert.ok(rooms.some(r=>r.address===address && r.code===code && r.hostName==='房主'));
    const guest = await post(b,'join',{name:'来客',code});
    const events = await fetch(b+address+'/rooms/'+code+'/events',{headers:{'X-Meteor-Client':'desktop',Authorization:'Bearer '+guest.token}});
    assert.match(events.headers.get('content-type'),/ndjson/);
    const reader = events.body.getReader();
    assert.ok(new TextDecoder().decode((await reader.read()).value).includes(code));
    await reader.cancel();
    await post(a,code+'/ready',{ready:true},host.token);
    await post(b,code+'/ready',{ready:true},guest.token);
    assert.equal((await post(a,code+'/start',{},host.token)).room.phase,'loading');
    await post(a,code+'/loaded',{},host.token);
    await post(b,code+'/loaded',{},guest.token);
    assert.equal((await post(b,code+'/sync',{},guest.token)).room.phase,'playing');
    await post(b,code+'/leave',{},guest.token);
    assert.ok(lan.server.listening);
    await post(a,code+'/leave',{},host.token);
    assert.equal(lan.server,null);
  });
