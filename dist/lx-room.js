// APK 1.3.4 room chat and voice. The room client owns the MQTT subscriptions.
// Presence/chat use the room topic. SDP and trickle ICE go to /u/<voice ID>.
const iceServers=['stun:stun.l.google.com:19302','stun:stun.qq.com:3478','stun:stun.miwifi.com:3478'].map(urls=>({urls}));
const voiceId=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>(n%36).toString(36)).join('');
const release=stream=>stream?.getTracks().forEach(track=>track.stop());
const chatText=text=>typeof text==='string'?text.trim().slice(0,120):'';

export class RoomVoice{
  constructor({code,nick,publish}){
    Object.assign(this,{code,nick,publish,id:voiceId(),opponent:null,messages:[]});
    // A content patch changes the displayed version, not the native permission handler.
    this.legacyDesktop=globalThis.meteorDesktop?.isDesktop&&!globalThis.meteorDesktop.supportsRoomMicrophone;
    this.onVisibility=()=>{
      if(!document.hidden)return;
      if(this.request)this.disableMic();
      else if(this.stream&&!this.muted)this.toggleMute();
    };
  }
  start(){
    if(!this.active)globalThis.document?.addEventListener('visibilitychange',this.onVisibility);
    this.active=true;
    this.announce();
    this.beat??=setInterval(()=>{
      if(this.member&&Date.now()-this.member.seen>16000)this.forgetMember();
      this.announce();
    },4000);
    this.render();
  }
  stop(){
    this.send('',{t:'bye',id:this.id});
    globalThis.document?.removeEventListener('visibilitychange',this.onVisibility);
    this.active=false;clearInterval(this.beat);this.beat=null;
    this.disableMic();
    this.member=this.opponent=null;
    this.bar?.remove();this.bar=null;this.messages=[];
  }
  setOpponent(name){
    if(name===this.opponent)return;
    if(this.opponent!==null)this.disableMic();
    this.opponent=name;this.forgetMember();
  }
  forgetMember(){
    this.member=null;
    this.dropPeer();
  }
  send(suffix,message){
    if(!this.active)return false;
    try{return this.publish(suffix,message)!==false;}catch{return false;}
  }
  announce(){
    // The original app disconnects on mic:false. Muting only disables the
    // outgoing audio track so the muted player can still hear their opponent.
    this.send('',{t:'p',id:this.id,nick:this.nick,mic:!!this.stream});
  }
  receive(suffix,m){
    if(!this.active||!this.opponent||!m||m.id===this.id)return;
    if(suffix===''){
      if(typeof m.id!=='string'||!/^[a-z0-9]{6}$/.test(m.id)||this.member&&m.id!==this.member.id)return;
      if(m.t==='bye'){this.forgetMember();return;}
      if(m.nick!==this.opponent)return;
      if(m.t==='chat'){
        const text=chatText(m.x);
        if(text)this.addChat(m.nick+'：'+text);
      }else if(m.t==='p'&&typeof m.mic==='boolean'){
        const first=!this.member;
        this.member={id:m.id,mic:m.mic,seen:Date.now()};
        if(first)this.announce();
        if(m.mic)this.ensurePeer();
        else this.dropPeer();
      }
    }else if(suffix==='/u/'+this.id&&m.to===this.id&&this.member?.mic&&m.f===this.member.id&&this.stream){
      this.signal(m);
    }
  }
  async enableMic(){
    if(this.legacyDesktop||!this.active||this.stream||this.request||globalThis.document?.hidden)return;
    if(!globalThis.navigator?.mediaDevices?.getUserMedia||!globalThis.RTCPeerConnection){
      this.error='当前环境不支持语音';this.render();return;
    }
    const request=this.request={};
    this.error='';this.render();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false
      });
      // The user can close the room or turn voice off while the OS prompt is open.
      if(this.request!==request){release(stream);return;}
      this.stream=stream;this.muted=false;
      for(const track of stream.getAudioTracks()){
        track.onended=()=>{if(this.stream===stream)this.disableMic();};
      }
      this.announce();this.ensurePeer();
    }catch{
      if(this.request===request)this.error='麦克风不可用，请检查权限';
    }finally{
      if(this.request===request){this.request=null;this.render();}
    }
  }
  disableMic(){
    const stream=this.stream;
    this.request=this.stream=null;this.error='';this.muted=false;
    release(stream);this.dropPeer();
    if(stream)this.announce();
  }
  toggleMute(){
    if(!this.stream||this.muted&&globalThis.document?.hidden)return;
    this.muted=!this.muted;
    for(const track of this.stream.getAudioTracks())track.enabled=!this.muted;
    this.render();
  }
  ensurePeer(){
    if(!this.stream||!this.member?.mic)return;
    if(this.peer){
      if(this.peer.pc.connectionState==='connected'||Date.now()-this.peer.started<7500)return;
      this.dropPeer();
    }
    try{
      const pc=new RTCPeerConnection({iceServers});
      const to=this.member.id;
      const peer=this.peer={pc,started:Date.now(),pending:[],send:body=>{
        if(this.peer===peer)this.send('/u/'+to,{...body,f:this.id,to});
      }};
      pc.onicecandidate=({candidate})=>{if(candidate)peer.send({t:'ice',c:candidate});};
      pc.onconnectionstatechange=()=>{
        if(this.peer!==peer)return;
        if(['failed','closed'].includes(pc.connectionState))this.dropPeer();
        else this.render();
      };
      pc.ontrack=({track,streams})=>{
        if(this.peer!==peer||track.kind!=='audio'||peer.audio)return;
        const audio=peer.audio=document.createElement('audio');
        audio.hidden=true;audio.autoplay=true;audio.playsInline=true;
        audio.srcObject=streams[0]||new MediaStream([track]);
        document.body.append(audio);this.playAudio();
      };
      for(const track of this.stream.getAudioTracks())pc.addTrack(track,this.stream);
      if(this.id<to)this.describe(peer);
      this.render();
    }catch{this.dropPeer();}
  }
  async describe(peer){
    try{
      await peer.pc.setLocalDescription();
      peer.send({t:'sdp',sdp:peer.pc.localDescription});
    }catch{if(this.peer===peer)this.dropPeer();}
  }
  async signal(m){
    const peer=this.peer;
    if(!peer)return;
    const {pc,pending}=peer;
    if(m.t==='ice'&&typeof m.c?.candidate==='string'&&m.c.candidate.length<2048){
      if(pc.remoteDescription)await pc.addIceCandidate(m.c).catch(()=>{});
      else if(pending.length<64)pending.push(m.c);
      return;
    }
    if(m.t!=='sdp'||peer.received)return;
    const {sdp,type}=m.sdp||{};
    if(type!==(this.id<m.f?'answer':'offer')||typeof sdp!=='string'||sdp.length>32768||
       (sdp.match(/^m=/gm)||[]).length!==1||!/^m=audio /m.test(sdp))return;
    peer.received=true;
    try{
      await pc.setRemoteDescription({sdp,type});
      if(this.peer!==peer)return;
      for(const candidate of pending.splice(0))pc.addIceCandidate(candidate).catch(()=>{});
      if(type==='offer')await this.describe(peer);
    }catch{if(this.peer===peer)this.dropPeer();}
  }
  async playAudio(){
    const peer=this.peer;
    if(!peer?.audio)return;
    try{await peer.audio.play();peer.blocked=false;}
    catch{peer.blocked=true;}
    this.render();
  }
  dropPeer(){
    const peer=this.peer;
    this.peer=null;
    peer?.pc.close();
    if(peer?.audio){peer.audio.pause();peer.audio.srcObject=null;peer.audio.remove();}
    this.render();
  }
  addChat(line){
    this.messages.push(line);
    if(this.messages.length>20)this.messages.shift();
    if(!this.bar)return;
    const row=document.createElement('div');
    row.textContent=line;this.log.append(row);
    if(this.log.childElementCount>20)this.log.firstChild.remove();
    this.log.scrollTop=this.log.scrollHeight;
  }
  say(text){
    const x=chatText(text);
    if(!x)return false;
    if(!this.send('',{t:'chat',id:this.id,nick:this.nick,x})){
      this.addChat('消息发送失败，请重试');return false;
    }
    this.addChat(this.nick+'：'+x);return true;
  }
  mount(parent){
    if(this.bar){parent.append(this.bar);return;}
    const node=(parent,tag,cls='',text='')=>{
      const el=document.createElement(tag);
      el.className=cls;el.textContent=text;parent.append(el);return el;
    };
    const button=(parent,text,click)=>{
      const el=node(parent,'button','secondary-button',text);
      el.type='button';el.addEventListener('click',click);return el;
    };
    this.bar=node(parent,'section','lx-voice');
    const controls=node(this.bar,'div','lx-voice-controls');
    node(controls,'strong','','房间语音');
    this.status=node(controls,'span');this.status.setAttribute('role','status');
    this.toggle=button(controls,'开启语音',()=>this.stream||this.request?this.disableMic():this.enableMic());
    this.toggle.setAttribute('data-voice-toggle','');
    this.mute=button(controls,'静音',()=>this.toggleMute());
    this.play=button(controls,'播放语音',()=>this.playAudio());
    this.log=node(this.bar,'div','lx-voice-log');this.log.setAttribute('role','log');
    this.log.setAttribute('translate','no');
    for(const line of this.messages)node(this.log,'div','',line);
    const chat=node(this.bar,'div','lx-voice-chat');
    const field=node(chat,'input','setting-select');
    field.maxLength=120;field.placeholder='房间文字（回车发送）';field.setAttribute('aria-label',field.placeholder);
    const submit=()=>{if(this.say(field.value))field.value='';};
    button(chat,'发送',submit);
    for(const type of ['keydown','keyup','keypress'])field.addEventListener(type,event=>{
      event.stopPropagation();
      if(type==='keydown'&&event.key==='Enter'&&!event.isComposing){event.preventDefault();submit();}
    });
    this.render();
  }
  render(){
    if(!this.bar)return;
    if(this.legacyDesktop){
      this.status.textContent='语音需安装新版完整客户端';
      this.toggle.hidden=this.mute.hidden=this.play.hidden=true;
      return;
    }
    this.status.textContent=this.error||(this.request?'等待麦克风授权':!this.stream?'语音已关闭':
      this.muted?'麦克风已静音':!this.member?.mic?'等待对方开启语音':
      this.peer?.pc.connectionState==='connected'?'通话中':'语音连接中…');
    this.toggle.textContent=this.stream||this.request?'关闭语音':'开启语音';
    if(this.active&&!this.stream&&!this.request)this.toggle.setAttribute('data-room-mic','start');
    else this.toggle.removeAttribute('data-room-mic');
    this.mute.disabled=!this.stream;
    this.mute.textContent=this.muted?'取消静音':'静音';
    this.play.hidden=!this.peer?.blocked;
  }
}
