// Offline cross-platform LAN rooms. Exchange only WebRTC descriptions by
// hand. No signalling server, external ICE server or media permissions.
import {NetworkClient} from './network-client.js';
import {NetworkRooms} from './network-rooms.js';
import {NETWORK_PROTOCOL} from './network-rules.js';

const prefix='LX'+NETWORK_PROTOCOL;
export const isDirectInvite=text=>text.trim().startsWith(prefix+'-offer-');
function unpack(text,type) {
  const match=text.trim().match(/^LX(\d+)-(offer|answer)-([0-9A-F]{6})-([A-Za-z0-9+/=]+)$/);
  if(!match||Number(match[1])!==NETWORK_PROTOCOL||match[2]!==type||match[4].length>24000)
    throw Error(type==='offer'?'请粘贴完整的跨端邀请':'请粘贴对方的回执');
  let sdp;
  try{sdp=atob(match[4]);}catch{throw Error('直连信息不完整');}
  if(!/^m=application /m.test(sdp)||/^m=(?!application )/m.test(sdp)||/^a=candidate:.* typ (?!host\b)/m.test(sdp))
    throw Error('仅支持局域网数据连接');
  return {code:match[3],description:{type,sdp}};
}
export async function localDescription(pc,timeout=2800){
  await pc.setLocalDescription();
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
    const done=()=>{clearTimeout(timer);pc.onicegatheringstatechange=null;resolve();};
    const timer=setTimeout(done,timeout);
    pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')done();};
  });
  return pc.localDescription;
}
async function describe(pc,code){
  const {type,sdp}=await localDescription(pc);
  if(!/^a=candidate:/m.test(sdp))throw Error('未找到局域网连接，请允许本地网络权限后重试');
  return [prefix,type,code,btoa(sdp)].join('-');
}
export class DirectClient extends NetworkClient{
  // Two snapshots cover normal data-channel polling. NetworkFrameBuffer
  // adds headroom when packet arrival times start to vary.
  get presentationDelay(){return 2/30;}
  constructor(options){
    super({...options,stream:false});
    this.onPair=options.onPair;
    this.pending=new Map();this.serial=0;
  }
  openPeer(iceServers,hosting){
    const pc=this.pc=new RTCPeerConnection({iceServers});
    const channel=this.channel=pc.createDataChannel('duel',{negotiated:true,id:0,ordered:true});
    channel.onclose=()=>this.disconnect();
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')this.disconnect();};
    channel.onmessage=hosting?event=>this.acceptRequest(event.data):event=>{
      try{
        const {id,result,error,status}=JSON.parse(event.data);
        const request=this.pending.get(id);
        if(request){this.pending.delete(id);clearTimeout(request.timer);if(error)request.reject(Object.assign(Error(error),{status}));else request.resolve(result);}
      }catch{this.disconnect();}
    };
    return pc;
  }
  createRoom(data){
    this.rooms=new NetworkRooms();
    return super.connect('create',data);
  }
  joinRoom(data){return super.connect('join',data);}
  async connect(kind,data){
    if(!globalThis.RTCPeerConnection)throw Error('当前浏览器不支持 WebRTC 局域网直连');
    const pc=this.openPeer([],kind==='create'),channel=this.channel;
    try{
      if(kind==='create'){
        const result=await this.createRoom(data);
        if(this.closed)return null;
        this.invitation=await describe(pc,this.code);
        return result;
      }
      const {code,description}=unpack(data.code,'offer');
      await pc.setRemoteDescription(description);
      this.reply=await describe(pc,code);
      if(this.closed)return null;
      this.onPair();
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('直连超时，请重新交换邀请和回执')),120000);
        channel.onopen=()=>{clearTimeout(timer);this.cancelPair=null;resolve();};
        this.cancelPair=()=>{clearTimeout(timer);reject(Error('直连已取消'));};
        if(channel.readyState==='open')channel.onopen();
      });
      return await this.joinRoom({...data,code});
    }catch(error){this.shutdown();throw error;}
  }
  async acceptReply(text){
    const {code,description}=unpack(text,'answer');
    if(code!==this.code)throw Error('这份回执不属于当前房间');
    await this.pc.setRemoteDescription(description);
  }
  acceptRequest(raw){
    // The peer can act only as the one guest bound to this connection.
    let id;
    try{
      if(typeof raw!=='string'||raw.length>65536)throw Error('请求过大');
      const request=JSON.parse(raw);id=request.id;
      const {action,data}=request;
      let result;
      if(action==='join'&&!this.guest){
        result=this.rooms.join(this.code,data.name,data.selection);
        this.guest=result.token;
      }else{
        if(!this.guest||!['sync','leave','team','ready','loaded','loadout'].includes(action))throw Error('操作无效');
        result=this.rooms.request(this.code,this.guest,action,data);
        if(action==='sync')this.drainPeerInput(this.rooms,result);
      }
      this.channel.send(JSON.stringify({id,result}));
    }catch(error){
      if(this.channel.readyState==='open')this.channel.send(JSON.stringify({id,error:error.status?error.message:'直连请求无效',status:error.status||400}));
    }
  }
  async api(path,data={}){
    const action=path.split('/').pop();
    if(this.rooms){
      if(action==='create')return this.rooms.create(data.name,data);
      return this.rooms.request(this.code,this.token,action,data);
    }
    if(this.channel.readyState!=='open'||this.channel.bufferedAmount>262144)throw Error('直连暂不可用');
    return new Promise((resolve,reject)=>{
      const id=++this.serial;
      this.channel.send(JSON.stringify({id,action,data}));
      const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('直连响应超时'));},4500);
      this.pending.set(id,{resolve,reject,timer});
    });
  }
  disconnect(){
    if(!this.closed)this.fail('对方已离开或局域网连接中断');
    this.shutdown();
  }
  shutdown(){
    this.closed=true;clearInterval(this.timer);this.cancelPair?.();
    for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('连接已关闭'));}
    this.pending.clear();
    if(this.channel)this.channel.onclose=null;
    this.pc?.close();
  }
  async leave(){try{await super.leave();}finally{this.shutdown();}}
}
