'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../../dist/lx-room.js');
function replace(t,key,value){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key]);
}
function media(t){
  const track={enabled:true,stop:t.mock.fn()};
  const stream={getAudioTracks:()=>[track],getTracks:()=>[track]};
  const getUserMedia=t.mock.fn(async()=>stream);
  const document=new EventTarget();
  replace(t,'document',document);
  replace(t,'navigator',{mediaDevices:{getUserMedia}});
  replace(t,'RTCPeerConnection',class{
    addTrack=t.mock.fn();
    addIceCandidate=t.mock.fn(async()=>{});
    close=t.mock.fn();
    async setRemoteDescription(description){this.remoteDescription=description;}
    async setLocalDescription(){
      this.localDescription={type:this.remoteDescription?'answer':'offer',sdp:'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'};
    }
  });
  return {getUserMedia,track,stream,document};
}
async function fixture(t){
  const {RoomVoice}=await load();
  const messages=[];
  const voice=new RoomVoice({code:'ABCDEF',nick:'Host',publish:(suffix,m)=>{messages.push({suffix,...m});return true;}});
  t.after(()=>voice.stop());
  assert.match(voice.id,/^[a-z0-9]{6}$/);
  voice.id='zzzzzz';voice.start();
  return {voice,messages};
}
const member={t:'p',id:'abc123',nick:'Guest',mic:true};
test('Room chat accepts only the seated opponent, bounds history and avoids local echoes',async t=>{
  const {voice,messages}=await fixture(t);
  assert.equal(messages[0].mic,false);
  voice.receive('',member);
  assert.equal(voice.member,undefined);
  voice.setOpponent('Guest');
  voice.receive('',member);
  const chat={t:'chat',id:member.id,nick:member.nick,x:'<img onerror=alert(1)>'};
  voice.receive('/u/'+voice.id,chat);
  voice.receive('',{...chat,id:'xxxxxx'});
  voice.receive('',{...chat,nick:'Other'});
  voice.say('test');
  voice.receive('',messages.at(-1));
  voice.receive('',chat);
  assert.deepEqual(voice.messages,['Host：test','Guest：'+chat.x]);
  for(let i=0;i<21;i++)voice.say(String(i));
  assert.equal(voice.messages.length,20);
  assert.equal(voice.messages[0],'Host：1');
  voice.publish=()=>false;
  assert.equal(voice.say('offline'),false);
});
test('Voice is opt-in and microphone permission resolving after exit releases every track',async t=>{
  const {getUserMedia,stream,track}=media(t);
  const {voice,messages}=await fixture(t);
  voice.setOpponent('Guest');voice.receive('',member);
  assert.equal(getUserMedia.mock.callCount(),0);
  let allow;
  getUserMedia.mock.mockImplementation(()=>new Promise(resolve=>{allow=resolve;}));
  const starting=voice.enableMic();
  voice.stop();allow(stream);await starting;
  assert.equal(track.stop.mock.callCount(),1);
  assert.equal(messages.at(-1).t,'bye');
  assert.equal(voice.stream,null);
});
test('A hidden room mutes outgoing audio and visible state never reopens the microphone',async t=>{
  const {track,document,getUserMedia}=media(t);
  const {voice}=await fixture(t);
  await voice.enableMic();
  assert.equal(getUserMedia.mock.calls[0].arguments[0].video,false);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(track.enabled,false);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(track.enabled,false);
  voice.toggleMute();assert.equal(track.enabled,true);
  voice.disableMic();assert.equal(track.stop.mock.callCount(),1);
});
test('APK voice accepts audio-only SDP and buffers ICE until the matching peer answers',async t=>{
  const {track}=media(t);
  const {voice,messages}=await fixture(t);
  voice.setOpponent('Guest');voice.receive('',member);
  await voice.enableMic();
  const pc=voice.peer.pc;
  const suffix='/u/'+voice.id;
  const offer={t:'sdp',f:member.id,to:voice.id,sdp:{type:'offer',sdp:'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'}};
  voice.receive(suffix,{...offer,f:'other1'});
  voice.receive(suffix,{...offer,sdp:{type:'offer',sdp:offer.sdp.sdp+'m=video 9 UDP/TLS/RTP/SAVPF 99\r\n'}});
  voice.receive(suffix,{t:'ice',f:member.id,to:voice.id,c:{candidate:'candidate:1'}});
  assert.equal(pc.remoteDescription,undefined);
  assert.equal(pc.addIceCandidate.mock.callCount(),0);
  voice.receive(suffix,offer);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pc.remoteDescription.sdp,offer.sdp.sdp);
  assert.equal(pc.addIceCandidate.mock.callCount(),1);
  const reply=messages.at(-1);
  assert.equal(reply.sdp.type,'answer');
  assert.equal(reply.suffix,'/u/'+member.id);
  assert.equal(reply.f,voice.id);
  voice.setOpponent(null);
  assert.equal(pc.close.mock.callCount(),1);
  assert.equal(track.stop.mock.callCount(),1);
});
function mockElements(document){
  class Element extends EventTarget{
    children=[];
    attrs=new Map();
    setAttribute(name,value){this.attrs.set(name,value);}
    removeAttribute(name){this.attrs.delete(name);}
    append(child){child.remove();this.children.push(child);child.parent=this;}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(item=>item!==this);}
  }
  document.createElement=()=>new Element();
  return Element;
}
test('A patched legacy desktop keeps room chat without trying to open the microphone',async t=>{
  replace(t,'meteorDesktop',{isDesktop:true,info:{version:'1.3.8'}});
  const {document,getUserMedia}=media(t);
  const Element=mockElements(document);
  const {voice,messages}=await fixture(t);
  voice.mount(new Element());
  voice.setOpponent('Guest');
  voice.receive('',member);
  assert.equal(voice.status.textContent,'语音需安装新版完整客户端');
  assert.ok(voice.toggle.hidden&&voice.play.hidden&&voice.mute.hidden);
  assert.equal(voice.toggle.attrs.has('data-room-mic'),false);
  await voice.enableMic();
  assert.equal(getUserMedia.mock.callCount(),0);
  assert.equal(voice.say('你好'),true);
  assert.equal(messages.at(-1).x,'你好');
  voice.receive('',{...member,t:'chat',x:'收到'});
  assert.equal(voice.log.children.at(-1).textContent,'Guest：收到');
});
test('A voice-capable desktop can send text after a refusal and later enable voice',async t=>{
  replace(t,'meteorDesktop',{isDesktop:true,supportsRoomMicrophone:true});
  const {document,getUserMedia,stream}=media(t);
  const Element=mockElements(document);
  const {voice,messages}=await fixture(t);
  voice.mount(new Element());
  assert.equal(voice.toggle.attrs.get('data-room-mic'),'start');
  getUserMedia.mock.mockImplementationOnce(async()=>{throw new DOMException('Denied','NotAllowedError');});
  await voice.enableMic();
  assert.equal(voice.status.textContent,'麦克风不可用，请检查权限');
  assert.equal(voice.say('先用文字'),true);
  assert.equal(messages.at(-1).x,'先用文字');
  await voice.enableMic();
  assert.equal(voice.stream,stream);
  assert.equal(getUserMedia.mock.callCount(),2);
});
test('Remount keeps unsent text and the single send handler, and cleanup removes the room UI',async t=>{
  const {document}=media(t);
  const Element=mockElements(document);
  const {voice,messages}=await fixture(t);
  const first=new Element(),second=new Element();
  voice.mount(first);
  assert.equal(voice.toggle.attrs.get('data-room-mic'),'start');
  await voice.enableMic();
  assert.equal(voice.toggle.attrs.has('data-room-mic'),false);
  const field=voice.bar.children[2].children[0];
  field.value='<b>你好</b>';
  voice.mount(second);
  assert.equal(first.children.length,0);
  assert.equal(second.children[0].children[2].children[0],field);
  field.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter',isComposing:true}));
  assert.equal(field.value,'<b>你好</b>');
  field.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter'}));
  assert.equal(field.value,'');
  assert.equal(messages.filter(m=>m.t==='chat').length,1);
  assert.equal(voice.log.children[0].textContent,'Host：<b>你好</b>');
  voice.stop();assert.equal(second.children.length,0);
});
