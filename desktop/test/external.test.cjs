'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../../dist/network-external.js');

test('External invites bind the exact provider, protocol, room and key',async()=>{
  const {parseExternalInvite,EXTERNAL_LINES}=await load();
  const {NETWORK_PROTOCOL}=await import('../../dist/network-rules.js');
  assert.deepEqual(EXTERNAL_LINES.map(x=>x.url),[
    'wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/'
  ]);
  for(const {short,url} of EXTERNAL_LINES){
    const key=Buffer.from(crypto.getRandomValues(new Uint8Array(16)));
    const invite='LX'+NETWORK_PROTOCOL+'-'+short+'-A012BC-'+key.toString('base64url');
    const {line,code,secret}=parseExternalInvite(' '+invite+'\n');
    assert.equal(line.url,url);
    assert.equal(code,'A012BC');
    assert.deepEqual(Buffer.from(secret),key);
    assert.throws(()=>parseExternalInvite(invite.replace(short,'Unknown')));
    assert.throws(()=>parseExternalInvite(invite.replace('A012BC','A01/#C')));
    assert.throws(()=>parseExternalInvite(invite.replace(/^LX\d+/,'LX999')),/联机版本/);
    assert.throws(()=>parseExternalInvite(invite.slice(0,-1)));
  }
  assert.throws(()=>parseExternalInvite('ABCDEF'),/完整外部邀请/);
});

test('Switching to External drops late server results and never queries the server list',async t=>{
  const {NetworkClient}=await import('../../dist/network-client.js');
  const {NetworkLobby}=await import('../../dist/network-lobby.js');
  let complete;
  const api=t.mock.method(NetworkClient.prototype,'api',()=>new Promise(resolve=>{complete=resolve;}));
  const lobby=new NetworkLobby({});
  assert.equal(lobby.route,'own');
  const pending=lobby.refreshRooms();
  lobby.switchNetwork('external');
  await lobby.refreshRooms();
  complete({rooms:[{code:'ABCDEF'}]});await pending;
  assert.deepEqual(lobby.availableRooms,[]);
  assert.equal(api.mock.callCount(),1);
  assert.equal(lobby.listLoading,false);
  await lobby.switchNetwork('lan');
  assert.equal(lobby.lan,true);
  assert.equal(lobby.external,false);
});

function mockSocket(t){
  const original=globalThis.WebSocket;
  t.after(()=>{globalThis.WebSocket=original;});
  globalThis.WebSocket=class{
    readyState=1;
    sent=[];
    send(data){this.sent.push(data);}
    receive(bytes){this.onmessage({data:Uint8Array.from(bytes).buffer});}
    close(){this.readyState=3;}
  };
}
test('MQTT waits for SUBACK, handles split and combined packets and ignores retained offers',async t=>{
  mockSocket(t);
  const {MqttTopic}=await import('../../dist/network-mqtt.js');
  const messages=[];
  const broker=new MqttTopic('wss://example.invalid','dbtmp-room-v1/123456',bytes=>messages.push(bytes),assert.fail);
  t.after(()=>broker.close());
  const open=broker.open(),socket=broker.socket;
  socket.onopen();
  assert.equal(socket.sent[0][0],16);
  socket.receive([32,2,0]);socket.receive([0]);
  assert.equal(socket.sent[1][0],130);
  assert.throws(()=>broker.publish(Uint8Array.of(1)));
  socket.receive([144,3,0,1,0]);await open;
  const payload=new Uint8Array(1600).fill(7);
  broker.publish(payload);
  const frame=socket.sent.at(-1);
  assert.equal(frame[0],48);
  socket.receive(frame.slice(0,2));
  socket.receive([...frame.slice(2),49,...frame.slice(1),...frame]);
  assert.deepEqual(messages,[payload,payload]);
  broker.close();assert.equal(socket.readyState,3);
});
test('Rejected subscriptions and canceled handshakes release the socket',async t=>{
  mockSocket(t);
  const {MqttTopic}=await import('../../dist/network-mqtt.js');
  for(const cancel of [true,false]){
    const broker=new MqttTopic('wss://example.invalid','dbtmp-room-v1/123456',assert.fail,assert.fail);
    const open=broker.open(),socket=broker.socket;
    if(cancel)broker.close();
    else{socket.receive([32,2,0,0]);socket.receive([144,3,0,1,128]);}
    await assert.rejects(open,cancel?/取消/:/节点连接失败/);
    assert.equal(socket.readyState,3);
  }
});
test('Only a matching encrypted session can set a WebRTC answer',async()=>{
  const {ExternalClient}=await load();
  const host=new ExternalClient({line:'EMQX'}),guest=new ExternalClient({line:'EMQX'});
  let sent;const received=[];
  host.key=guest.key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
  host.aad=guest.aad=new TextEncoder().encode('dbtmp-room-v1/A12345');
  host.broker=guest.broker={publish:bytes=>{sent=bytes;}};
  host.attempt=guest.attempt='A'.repeat(22);
  guest.pc={setRemoteDescription:async description=>received.push(description)};
  const sdp='m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
  await host.sendSignal('answer',sdp);
  assert.equal(Buffer.from(sent).includes(sdp),false);
  const damaged=sent.slice();damaged[14]^=1;
  await guest.receiveSignal(damaged);
  guest.attempt='B'.repeat(22);await guest.receiveSignal(sent);
  guest.attempt=host.attempt;
  const valid=sent;
  await host.sendSignal('answer',sdp+'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n');
  await guest.receiveSignal(sent);
  assert.deepEqual(received,[]);
  await guest.receiveSignal(valid);await guest.receiveSignal(valid);
  assert.deepEqual(received,[{type:'answer',sdp}]);
});
