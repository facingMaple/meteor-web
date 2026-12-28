import {DirectClient,localDescription} from './network-direct.js';
import {MqttTopic} from './network-mqtt.js';
import {NETWORK_PROTOCOL} from './network-rules.js';

export const EXTERNAL_LINES=[
  {name:'EMQX 公共（国内较稳）',short:'EMQX',url:'wss://broker.emqx.io:8084/mqtt'},
  {name:'HiveMQ 公共（欧洲）',short:'HiveMQ',url:'wss://broker.hivemq.com:8884/mqtt'},
  {name:'Mosquitto 公共',short:'Mosquitto',url:'wss://test.mosquitto.org:8081/'}
];
const prefix='dbtmp-room-v1';
const iceServers=[{urls:'stun:stun.cloudflare.com:3478'}];
const encoder=new TextEncoder(), decoder=new TextDecoder();
const random=()=>crypto.getRandomValues(new Uint8Array(16));
const encode=bytes=>btoa(String.fromCharCode(...bytes)).slice(0,22).replaceAll('+','-').replaceAll('/','_');
export function parseExternalInvite(text){
  const match=text.trim().match(/^LX(\d+)-([a-zA-Z]+)-([0-9A-F]{6})-([\w-]{22})$/);
  const line=match&&EXTERNAL_LINES.find(item=>item.short===match[2]);
  if(!line)throw Error('请粘贴房主复制的完整外部邀请。');
  if(+match[1]!==NETWORK_PROTOCOL)throw Error('联机版本不一致，请双方更新游戏。');
  const secret=Uint8Array.from(atob(match[4].replaceAll('-','+').replaceAll('_','/')+'=='),c=>c.charCodeAt(0));
  if(encode(secret)!==match[4])throw Error('外部邀请无效，请重新复制。');
  return {line,code:match[3],secret};
}

// The invitation key is shared out of band. Only authenticated SDP for this
// room is accepted. Neither the key nor the game credentials go to MQTT.
export class ExternalClient extends DirectClient{
  constructor(options){
    super(options);
    this.line=EXTERNAL_LINES.find(item=>item.short===options.line);
  }
  async connect(kind,data){
    if(!globalThis.RTCPeerConnection||!globalThis.crypto?.subtle)
      throw Error('外部线路需要支持 WebRTC 的 HTTPS 页面、本机网页或桌面版。');
    try{
      if(kind==='create'){
        if(!this.line)throw Error('请选择外部节点。');
        return await this.createRoom(data);
      }
      const {line,code,secret}=parseExternalInvite(data.code);
      this.line=line;
      await this.subscribe(code,secret);
      if(this.closed)return null;
      const pc=this.openPeer(iceServers,false);
      this.attempt=encode(random());
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('未能直连房主，请检查邀请、网络或改用自有线路。')),24000);
        this.channel.onopen=()=>{clearTimeout(timeout);this.cancelPair=null;this.endSignaling();resolve();};
        this.cancelPair=error=>{clearTimeout(timeout);reject(error||Error('已取消连接'));};
        this.offer(pc).catch(reject);
      });
      if(this.closed)return null;
      return await this.joinRoom({...data,code});
    }catch(error){this.shutdown();throw error;}
  }
  async api(path,data){
    const result=await super.api(path,data);
    if(path==='/api/rooms/create'&&!this.closed){
      const secret=random(),code=result.room.code;
      await this.subscribe(code,secret);
      this.invitation='LX'+NETWORK_PROTOCOL+'-'+this.line.short+'-'+code+'-'+encode(secret);
    }
    return result;
  }
  async subscribe(code,secret){
    const topic=prefix+'/'+code;
    this.aad=encoder.encode(topic);
    this.key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt']);
    if(this.closed)throw Error('已取消连接');
    this.broker=new MqttTopic(this.line.url,topic,bytes=>this.receiveSignal(bytes),error=>{
      if(this.cancelPair)this.cancelPair(error);
      else this.fail(error.message);
    });
    await this.broker.open();
  }
  async sendSignal(type,sdp){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=encoder.encode(JSON.stringify({type,sdp,attempt:this.attempt}));
    const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:this.aad},this.key,bytes);
    const packet=new Uint8Array(12+payload.byteLength);
    packet.set(iv);packet.set(new Uint8Array(payload),12);
    this.broker?.publish(packet);
  }
  async offer(pc){
    const {sdp}=await localDescription(pc,4000);
    if(!this.broker)return;
    await this.sendSignal('offer',sdp);
    if(this.broker&&!this.answering){
      this.retry=setInterval(()=>this.sendSignal('offer',sdp).catch(error=>this.cancelPair?.(error)),2500);
    }
  }
  async receiveSignal(packet){
    if(packet.length<29||packet.length>32768)return;
    let signal;
    try{
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.slice(0,12),additionalData:this.aad},this.key,packet.slice(12));
      signal=JSON.parse(decoder.decode(plain));
    }catch{return;}
    if(!this.broker||!signal||this.closed)return;
    const {type,sdp,attempt}=signal;
    if(typeof sdp!=='string'||!/^m=application /m.test(sdp)||/^m=(?!application )/m.test(sdp)||
       typeof attempt!=='string'||!/^[-\w]{22}$/.test(attempt))return;
    if(this.rooms&&type==='offer'){
      if(this.attempt){
        if(attempt===this.attempt&&this.answer)
          await this.sendSignal('answer',this.answer).catch(error=>this.fail(error.message));
        return;
      }
      this.attempt=attempt;
      try{
        const pc=this.openPeer(iceServers,true);
        this.channel.onopen=()=>this.endSignaling();
        this.pairTimeout=setTimeout(()=>this.resetOffer(),22000);
        await pc.setRemoteDescription({type,sdp});
        const description=await localDescription(pc,4000);
        if(this.pc!==pc||!this.broker)return;
        this.answer=description.sdp;
        await this.sendSignal('answer',this.answer);
      }catch{if(this.attempt===attempt)this.resetOffer();}
    }else if(!this.rooms&&type==='answer'&&attempt===this.attempt&&!this.answering){
      this.answering=true;clearInterval(this.retry);
      try{await this.pc.setRemoteDescription({type,sdp});}
      catch{this.cancelPair?.(Error('外部连接失败，请重新加入。'));}
    }
  }
  resetOffer(){
    clearTimeout(this.pairTimeout);
    if(this.channel)this.channel.onclose=this.channel.onopen=null;
    if(this.pc){this.pc.onconnectionstatechange=null;this.pc.close();}
    this.pc=this.channel=this.attempt=this.answer=null;
  }
  endSignaling(){
    clearTimeout(this.pairTimeout);clearInterval(this.retry);
    this.broker?.close();this.broker=null;
    this.key=this.answer=null;
  }
  disconnect(){
    if(this.rooms&&this.broker&&!this.closed){this.resetOffer();return;}
    if(this.cancelPair)this.cancelPair(Error('未能直连房主，请检查邀请、网络或改用自有线路。'));
    else if(!this.closed)this.fail('对方已离开或外部直连中断');
    this.shutdown();
  }
  shutdown(){this.endSignaling();super.shutdown();}
}
