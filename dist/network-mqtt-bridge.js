// Protocol 6, compatible with the public rooms in the 1.3.4 Android app.
// Scope the bridge to one client. Never intercept fetch or change LAN rules.
import {NetworkClient} from './network-client.js';
import {NetworkRooms} from './network-rooms.js';
import {NETWORK_PROTOCOL,NETWORK_MODES,MAX_NETWORK_PLAYERS} from './network-rules.js';
import {EXTERNAL_LINES} from './network-external.js';
import {MqttTopic} from './network-mqtt.js';
import {RoomVoice} from './lx-room.js';

const prefix='dbtmp-room-v1';
const ads=prefix+'/lxadv/';
const encode=new TextEncoder(),decode=new TextDecoder();
const validCode=code=>typeof code==='string'&&/^[0-9A-F]{6}$/.test(code);
const validSid=id=>typeof id==='string'&&/^[a-f0-9]{1,32}$/.test(id);
const phases=['waiting','loading','playing','finished'];
const guestOps=new Set(['join','loadout','team','ready','loaded','sync','leave']);
// On the public EMQX route, sending every 30 Hz tick caused long bursts
// followed by silence. Leave room for the directory and presence messages.
const EMQX_INTERVAL=.12;
function validFrame(f,r){
  return Number.isSafeInteger(f?.sequence)&&Number.isFinite(f.time)&&Array.isArray(f.players)&&f.players.length===r.players.length&&
    f.players.every(p=>p&&r.players.some(x=>x.id===p.id)&&Array.isArray(p.position)&&p.position.length===3&&p.position.every(Number.isFinite));
}
const requestError=(message,status=400)=>Object.assign(Error(message),{status});
const serial=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');
function parse(bytes){
  try{return JSON.parse(decode.decode(bytes));}catch{return null;}
}
function validSummary(r){
  return r&&validCode(r.code)&&Object.hasOwn(NETWORK_MODES,r.mode)&&r.maxPlayers===MAX_NETWORK_PLAYERS&&phases.includes(r.phase);
}
function validRoom(r,code){
  return validSummary(r)&&r.code===code&&r.protocol===NETWORK_PROTOCOL&&Number.isSafeInteger(r.round)&&r.round>=0&&
    Number.isSafeInteger(r.revision)&&r.revision>=0&&Array.isArray(r.players)&&r.players.length>0&&r.players.length<=MAX_NETWORK_PLAYERS&&
    r.players.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.length<=16&&p.selection&&typeof p.selection.weapon==='string')&&
    r.players[0].id===r.hostId;
}
function linesFor(line){
  const names=line==='auto'?['EMQX','Mosquitto','HiveMQ']:[line];
  return names.map(name=>EXTERNAL_LINES.find(item=>item.short===name)).filter(Boolean);
}
async function openLine(line,filters,receive,disconnect,signal){
  let error;
  for(const provider of linesFor(line)){
    const broker=new MqttTopic(provider.url,filters,receive,disconnect);
    const abort=()=>broker.close();
    if(signal.aborted)throw Error('已取消连接');
    signal.addEventListener('abort',abort,{once:true});
    try{
      await broker.open();
      if(signal.aborted)throw Error('已取消连接');
      return {broker,line:provider};
    }catch(e){
      broker.close();
      if(signal.aborted)throw e;
      error=e;
    }finally{signal.removeEventListener('abort',abort);}
  }
  throw error||Error('请选择外部节点。');
}

// APK hosts announce every second. A bounded scan sees live rooms without
// staying subscribed to the public directory while the player is elsewhere.
export async function listMqttRooms(line,signal){
  const found=new Map();
  let finish;
  const done=new Promise(resolve=>{finish=resolve;});
  const connection=await openLine(line,ads+'+',(bytes,topic)=>{
    const code=topic.slice(ads.length);
    if(!validCode(code)||bytes.length>2048)return;
    if(!bytes.length){found.delete(code);return;}
    const ad=parse(bytes);
    if(!validSummary(ad)||ad.p!==NETWORK_PROTOCOL||ad.code!==code||typeof ad.hostName!=='string'||
      !Number.isInteger(ad.players)||ad.players<1||ad.players>MAX_NETWORK_PLAYERS||found.size>=64)return;
    found.set(code,{code,hostName:ad.hostName.slice(0,16),mode:ad.mode,players:ad.players,maxPlayers:ad.maxPlayers,phase:ad.phase});
  },finish,signal);
  const timer=setTimeout(finish,1800);
  signal.addEventListener('abort',finish,{once:true});
  try{
    if(!signal.aborted)await done;
    if(!connection.broker.ready)throw Error('外部节点已断开');
    return {line:connection.line,rooms:[...found.values()]};
  }finally{
    signal.removeEventListener('abort',finish);
    clearTimeout(timer);
    connection.broker.close();
  }
}

export class MqttRoomClient extends NetworkClient{
  get publishInterval(){return this.line?.short==='EMQX'?EMQX_INTERVAL:0;}
  get presentationDelay(){return this.publishInterval ? this.publishInterval+.025 : .1;}
  resetPacing(){
    this.lastSend=-Infinity;
    this.lastFull=-Infinity;
    this.intermediate=[];
  }
  constructor(options={}){
    super({...options,stream:false});
    this.preferred=options.line||'auto';
    this.sid=serial();
    this.pending=new Map();
    this.rpc=0;
    this.controller=new AbortController();
  }
  async connect(kind,data){
    try{
      const result=await super.connect(kind,data);
      if(!result||this.closed)return null;
      this.lastHeard=this.now();
      this.voice.start();
      this.heartbeat=setInterval(()=>this.tick(),1000);
      this.tick();
      return result;
    }catch(error){this.release();throw error;}
  }
  async open(){
    const topics=[this.base,this.base+'/u/'+this.voice.id];
    if(this.engine)topics.push(this.base+'/p');
    else topics.push(this.base+'/rsp/'+this.sid,this.base+'/b');
    const connection=await openLine(this.line?.short||this.preferred,topics,
      (bytes,topic)=>this.receive(bytes,topic),()=>this.disconnected(),this.controller.signal);
    if(this.closed){connection.broker.close();throw Error('已取消连接');}
    Object.assign(this,connection);
    this.resetPacing();
  }
  disconnected(){
    if(this.closed||!this.room)return;
    this.rejectPending(Error('外部节点已断开'));
    this.offlineSince??=this.now();
    if(this.now()-this.offlineSince>14){this.fail('外部节点已断开');return;}
    clearTimeout(this.reconnect);
    this.reconnect=setTimeout(async()=>{
      try{await this.open();}
      catch{this.disconnected();return;}
      this.offlineSince=null;
      this.voice.start();this.tick();
    },800);
  }
  publish(topic,message){
    if(!this.broker?.ready)return false;
    try{
      let bytes=encode.encode(message===null?'':JSON.stringify(message));
      if(bytes.length>262144&&message?.history)bytes=encode.encode(JSON.stringify({...message,history:undefined}));
      return this.broker.publish(bytes,topic);
    }
    catch{return false;}
  }
  async api(path,data={}){
    const op=path.split('/').pop();
    if(op==='create'||op==='join'){
      if(op==='create')this.engine=new NetworkRooms();
      const created=this.engine?.create(data.name,data);
      const code=created?.room.code||data.code;
      if(!validCode(code))throw Error('请输入六位房间号');
      this.base=prefix+'/'+code;
      this.voice=new RoomVoice({code,nick:String(data.name||'').trim().slice(0,16)||'江湖来客',
        publish:(suffix,message)=>this.publish(this.base+suffix,message)});
      await this.open();
      if(created){
        // Trying three endpoints can take longer than the room's idle timeout.
        this.engine.rooms.get(code).players[0].seen=this.engine.now();
        return created;
      }
      const result=await this.remote('join',{...data,compactFrames:1});
      if(!validRoom(result?.room,code)||typeof result.token!=='string'||result.playerId===result.room.hostId||
         !result.room.players.some(p=>p.id===result.playerId))throw Error('外部房间信息无效');
      return result;
    }
    if(!this.engine)return this.remote(op,data);
    const result=this.engine.request(this.code,this.token,op,data);
    if(op!=='sync'||data.frame)this.broadcast(op==='sync');
    return result;
  }
  remote(op,d){
    const i=++this.rpc;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{
        this.pending.delete(i);reject(requestError('房主没有响应，请确认节点和房间号。',504));
      },8000);
      this.pending.set(i,{resolve,reject,timer});
      if(!this.publish(this.base+'/p',{i,op,d,a:this.token||null,s:this.sid})){
        clearTimeout(timer);this.pending.delete(i);reject(Error('外部节点已断开'));
      }
    });
  }
  setRoom(room){
    if(!this.engine&&this.room&&room.hostId!==this.room.hostId)return false;
    const changed=this.room?.revision!==room.revision;
    const accepted=super.setRoom(room);
    if(accepted&&changed){
      this.resetPacing();
      this.voice?.setOpponent(room.players.find(p=>p.id!==this.playerId)?.name??null);
    }
    return accepted;
  }
  receive(bytes,topic){
    if(this.closed||bytes.length>262144)return;
    const m=parse(bytes);
    if(!m||typeof m!=='object')return;
    const part=topic.slice(this.base.length);
    if(part===''||part==='/u/'+this.voice.id){
      if(!this.room||bytes.length>32768)return;
      this.voice.receive(part,m);
      // Older APK guests send no room sync while waiting or loading.
      // Their four-second presence serves as the idle heartbeat.
      if(this.engine&&m.t==='p'&&this.voice.member&&this.voice.member.id===m.id&&this.voice.opponent===m.nick){
        const r=this.engine.rooms.get(this.code);
        if(r?.phase!=='playing'&&r?.players[1])r.players[1].seen=this.engine.now();
      }
    }else if(this.engine&&part==='/p'&&this.room)this.serve(m);
    else if(!this.engine&&part==='/rsp/'+this.sid){
      const request=this.pending.get(m.i);
      if(!request)return;
      clearTimeout(request.timer);this.pending.delete(m.i);
      if(!m.ok)request.reject(requestError(typeof m.e==='string'?m.e.slice(0,160):'房间请求失败',m.st));
      else if(this.room&&(!validRoom(m.r?.room,this.code)||m.r.room.hostId!==this.room.hostId))
        request.reject(Error('外部房间信息无效'));
      else request.resolve(m.r);
    }else if(!this.engine&&part==='/b'&&this.room)this.receiveState(m);
  }
  serve({s,i,op,a,d={}}){
    if(!validSid(s)||!guestOps.has(op)||!d||typeof d!=='object'||(op!=='sync'&&!Number.isSafeInteger(i)))return;
    const reply=message=>this.publish(this.base+'/rsp/'+s,{i,...message});
    try{
      let r;
      if(op==='join'){
        if(d.code&&d.code!==this.code)return;
        r=this.engine.join(this.code,d.name,d.selection);
        this.guestSid=s;
        this.compactFrames=d.compactFrames===1;
      }else{
        const guest=this.engine.rooms.get(this.code)?.players[1];
        if(!guest||s!==this.guestSid||a!==guest.token)throw requestError('房间身份无效',403);
        r=this.engine.request(this.code,a,op,d);
        if(op==='sync'){this.drainPeerInput(this.engine,r);return;}
      }
      if(r.room)r.room.stream=0;
      reply({ok:1,r});
      this.broadcast();
    }catch(error){
      if(op!=='sync')reply({ok:0,e:error.status?error.message:'房间请求失败',st:error.status||400});
    }
  }
  tick(){
    if(this.closed||!this.broker?.ready)return;
    if(this.engine){
      const r=this.engine.rooms.get(this.code);
      if(!r)return;
      this.publish(ads+this.code,{p:NETWORK_PROTOCOL,code:this.code,hostName:r.players[0].name,mode:r.rules.mode,
        players:r.players.length,maxPlayers:r.rules.maxPlayers,phase:r.phase});
      if(r.phase!=='playing')this.broadcast();
    }else{
      if(this.now()-this.lastHeard>20){this.fail('房主没有响应，请确认节点和房间号。');return;}
      if(this.room.phase!=='playing')this.sendSync({});
    }
  }
  broadcast(snapshot=false){
    const room=this.engine.rooms.get(this.code);
    if(!room||room.players.length<2)return;
    const live=snapshot&&room.phase==='playing'&&room.frame;
    const paced=live&&this.publishInterval>0;
    const now=this.now();
    if(paced&&now-this.lastSend<this.publishInterval){
      // Keep a short action that starts and ends between publishes. The
      // latest full snapshot stays in f for older clients and lost packets.
      this.intermediate.push(room.frame);
      if(this.intermediate.length>3)this.intermediate.shift();
      return;
    }
    // During a round, equipment and seats are fixed. A new guest can reuse
    // the matching revision. Send full metadata on changes and once a second
    // for recovery. Legacy guests always receive the original envelope.
    const compact=live&&this.compactFrames&&now-this.lastFull<1&&room.revision===this.fullRevision;
    const r=compact?undefined:this.engine.public(room);
    if(r)r.stream=0;
    // APK 1.3.4 only replaces its cached frame on a truthy value. Sequence
    // zero clears the previous round without delivering a phantom snapshot.
    const empty=room.round>1&&['loading','playing'].includes(room.phase)?{sequence:0}:null;
    const message=compact?{round:room.round,revision:room.revision}:{r};
    message.f=room.frame||empty;
    message.ack=room.players[1].lastSequence;
    if(paced&&this.compactFrames&&this.intermediate.length){
      const history=this.intermediate.filter((frame,i,frames)=>{
        const next=frames[i+1]||room.frame;
        return frame.time<next.time&&frame.players.some((p,j)=>p.serial!==next.players[j].serial||p.pose!==next.players[j].pose);
      });
      if(history.length)message.history=history;
    }
    if(this.publish(this.base+'/b',message)){
      this.intermediate=[];
      if(paced)this.lastSend=now;
      if(live&&!compact){this.lastFull=now;this.fullRevision=room.revision;}
    }
  }
  receiveState({r,round,revision,f,history,ack,closed}){
    if(closed===this.room.hostId){this.fail('房间已关闭');return;}
    if(!r&&this.room.phase==='playing'&&round===this.room.round&&revision===this.room.revision&&f&&!f.result)r=this.room;
    if(!validRoom(r,this.code)||r.hostId!==this.room.hostId||r.round<this.room.round||r.revision<this.room.revision)return;
    if(!r.players.some(p=>p.id===this.playerId)){this.fail('已离开外部房间');return;}
    this.lastHeard=this.now();
    try{
      if(!this.setRoom(r)||this.closed||!['playing','finished'].includes(r.phase))return;
      if(f?.sequence===0)return;
      if(f&&!validFrame(f,r))return;
      const accepted=ack??f?.players.find(p=>p.id===this.playerId)?.inputAck;
      if(Number.isSafeInteger(accepted)&&accepted>0&&accepted<=this.sequence){
        let count=0;
        while(count<this.queue.length&&this.queue[count].sequence<=accepted)count++;
        if(count){this.measureRelay(this.queue[count-1].time);this.queue.splice(0,count);}
      }
      if(f){
        const prior=Array.isArray(history)&&history.length<=3?history.filter(h=>validFrame(h,r)&&!h.result&&
          h.sequence>this.lastReceivedFrameSequence&&h.sequence<f.sequence&&h.time<f.time&&h.time>=f.time-.2):undefined;
        this.deliverFrame(f,prior);
      }
    }catch(error){this.fail('联机状态处理失败：'+error.message);}
  }
  sendSync(d){
    return this.publish(this.base+'/p',{op:'sync',d,a:this.token,s:this.sid});
  }
  async sync(){
    if(this.engine)return super.sync();
    if(!this.closed&&this.room?.phase==='playing'&&this.broker?.ready){
      // The APK does not reply to sync. Retry the unacknowledged prefix
      // until the host confirms it in a broadcast or the player's frame.
      const now=this.now();
      if(now-this.lastSend<this.publishInterval)return;
      // Every button edge includes the view at that instant. Only the last
      // continuous look sample is needed when retrying the unacknowledged batch.
      const input=this.guestInputBatch().filter((entry,i,batch)=>entry.action!=='look'||i===batch.length-1);
      if(this.sendSync({round:this.room.round,fastSync:1,input}))this.lastSend=now;
    }
  }
  rejectPending(error){
    for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(error);}
    this.pending.clear();
  }
  fail(message){
    if(this.closed)return;
    try{super.fail(message);}finally{this.release();}
  }
  release(){
    if(this.controller.signal.aborted)return;
    this.closed=true;
    clearInterval(this.timer);clearInterval(this.heartbeat);clearTimeout(this.reconnect);
    this.controller.abort();
    this.voice?.stop();
    this.broker?.close();
    this.rejectPending(Error('已取消连接'));
  }
  async leave(){
    if(this.controller.signal.aborted)return;
    if(this.room){
      if(this.engine){
        this.publish(this.base+'/b',{closed:this.playerId});
        this.publish(ads+this.code,null);
        this.engine.rooms.delete(this.code);
      }else this.publish(this.base+'/p',{i:++this.rpc,op:'leave',d:{},a:this.token,s:this.sid});
    }
    this.closed=true;
    this.release();this.resetInput();
  }
}
