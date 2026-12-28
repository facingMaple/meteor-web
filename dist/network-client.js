import {NetworkSocket} from './network-socket.js';
import {NETWORK_PROTOCOL} from './network-rules.js';
import {NetworkPushStream} from './network-push-stream.js';
import {networkEndpoint} from './network-endpoint.js';
const continuous=['forward','back','left','right','guard','crouch'];
const MAX_IN_FLIGHT=6;
const UPLOAD_RETRY_LIMIT_SECONDS=12;
export const NETWORK_SYNC_MS=1000/30;
const PUSH_STALE_SECONDS=3*NETWORK_SYNC_MS/1000;
const PUSH_MIN_GAP_SECONDS=NETWORK_SYNC_MS/1000/4;
export class NetworkClient{
  constructor({onRoom=()=>{},onInput=()=>{},onFrame=()=>{},onError=()=>{},getFrame=()=>null,getAngle=()=>0,getPitch=()=>0,now=()=>performance.now()/1000,stream=typeof window!=='undefined',streamUrl=path=>path,lanAddress,pipelined=true}={}){
    Object.assign(this,{onRoom,onInput,onFrame,onError,getFrame,getAngle,getPitch,now});this.resetInput();this.failures=0;this.closed=false;
    this.lanAddress=lanAddress;this.enableStream=stream;this.streamUrl=streamUrl;this.enablePipelining=pipelined;
  }
  resetInput(){this.queue=[];this.held=new Set();this.pendingInput=null;this.sequence=0;this.processed=new Map();this.lastReceivedFrameSequence=0;this.upload={inFlight:0,serial:0,lastSuccess:0,lastFailure:0,lastSent:0,waitingInput:false};this.resetPush();}
  resetPush(){this.lastPushAt=-Infinity;this.pushReady=false;}
  get pushCurrent(){return this.streamActive&&this.pushReady&&this.now()-this.lastPushAt<PUSH_STALE_SECONDS;}
  noteFreshPush(){
    // A buffered stream can release many packets together. Require two
    // distinct arrivals before relying on push alone for frames or inputs.
    const now=this.now(),gap=now-this.lastPushAt;
    if(gap<PUSH_MIN_GAP_SECONDS)return;
    this.pushReady=gap<PUSH_STALE_SECONDS;
    this.lastPushAt=now;
  }
  setRoom(room){
    if(room.protocol!==NETWORK_PROTOCOL||!Number.isSafeInteger(room.round)||!Number.isSafeInteger(room.revision??0)||(room.revision??0)<0)throw Error('联机协议已更新，请重启服务并刷新所有玩家页面。');
    const previous=this.room,sameRoom=previous?.code===room.code;
    if(sameRoom&&(room.round<previous.round||room.round===previous.round&&(room.revision??0)<(previous.revision??0)))return false;
    if(!sameRoom||previous.round!==room.round)this.resetInput();
    this.room=room;
    // Moving and fighting changes snapshots, not the list of participants.
    // Refresh the lobby and reconcile actor membership only on room changes.
    if(sameRoom&&previous.round===room.round&&previous.revision===room.revision&&previous.phase===room.phase)return true;
    const playerIds=new Set(room.players.map(player=>player.id));
    for(const id of this.processed.keys())if(!playerIds.has(id))this.processed.delete(id);
    this.onRoom(room);return true;
  }
  fail(message){if(this.closed)return;this.closed=true;this.streamer?.stop();clearInterval(this.timer);this.resetInput();this.onError(message);}
  measureRelay(start){
    const sample=this.now()-start;
    if(!Number.isFinite(sample)||sample<=0)return;
    this.relayRtt=this.relayRtt===undefined?sample:this.relayRtt+.15*(sample-this.relayRtt);
  }
  endpoint(path){
    if(this.lanAddress && path.startsWith('/api/rooms/'))path='/api/lan/'+this.lanAddress+path.slice(4);
    return networkEndpoint(path);
  }
  async api(path,data={},auth=false){
    const desktop=this.lanAddress || path==='/api/lan/discover';
    path=this.endpoint(path);
    const controller=typeof AbortController==='function'?new AbortController():null;let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(Error('连接超时，请确认使用同一个游戏地址后重试。'));controller?.abort();},6000);});
    try{return await Promise.race([deadline,(async()=>{
      const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',...(desktop?{'X-Meteor-Client':'desktop'}:{}),...(auth?{Authorization:'Bearer '+this.token}:{})},body:JSON.stringify(data),...(controller?{signal:controller.signal}:{})});
      if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error(`房间接口未返回 JSON（HTTP ${response.status}），请检查游戏地址和部署代理。`);
      const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error||'联机请求失败'),{status:response.status});return result;
    })()]);}catch(error){if(error instanceof TypeError)throw Error('无法连接联机服务，请确认大家使用同一个游戏地址。');throw error;}finally{clearTimeout(timer);}
  }

  async connect(kind,data){
    const result=await this.api('/api/rooms/'+kind,data);
    Object.assign(this,{token:result.token,playerId:result.playerId,code:result.room.code});
    // A room may be created after the user has already left the connecting UI.
    // Release that server identity without callbacks or a resurrected timer.
    if(this.closed){try{await this.command('leave');}catch{}return null;}
    try{this.setRoom(result.room);}catch(error){await this.leave().catch(()=>{});throw error;}
    if(this.closed)return null;
    this.timer=setInterval(()=>{
      // The LAN host publishes completed world ticks. Retain a heartbeat if
      // the tab goes into the background or the simulation stops drawing.
      if(this.liveTicks && this.host && this.now()-this.upload.lastTick<.1)return;
      this.sync();
    },NETWORK_SYNC_MS);
    this.startStream(result.syncSocket===1);
    return result;
  }
  get liveTicks(){
    return this.socket?.active && this.socket.local && this.room?.phase==='playing' &&
      !this.failures && (this.relayRtt??0)<.06;
  }
  get presentationDelay(){return this.liveTicks ? .042 : undefined;}
  startStream(socket=false){
    if(this.closed||!this.enableStream||this.room?.stream!==1||this.streamer)return;
    const code=this.code;
    const options={token:this.token,
      onStatus:active=>{this.streamActive=active&&!this.closed;this.resetPush();},onPacket:result=>{
        if(this.closed||this.code!==code||result.room?.code!==code)return;
        try{if(!this.setRoom(result.room))return;if(this.closed)return;
          const freshInput=result.room.phase==='playing'&&this.host&&this.applyInputs(result.input||[]);
          const freshFrame=result.frame&&this.deliverFrame(result.frame);
          if(freshInput||freshFrame)this.noteFreshPush();
        }catch(error){this.fail('联机状态处理失败：'+error.message);}
      }};
    if(socket&&!this.lanAddress&&this.enablePipelining&&typeof WebSocket!=='undefined'){
      this.streamer=this.socket=new NetworkSocket({...options,url:this.endpoint('/api/rooms/'+code+'/socket'),
        onFallback:()=>{
          if(this.closed||this.code!==code)return;
          this.socket=this.streamer=null;
          this.startStream();
        }});
    }else{
      this.streamer=new NetworkPushStream({...options,headers:this.lanAddress?{'X-Meteor-Client':'desktop'}:{},
        url:this.endpoint(this.streamUrl('/api/rooms/'+code+'/events'))});
    }
    this.streamer.start();
  }
  deliverFrame(frame,history){
    if(frame.sequence<=this.lastReceivedFrameSequence)return false;
    this.lastReceivedFrameSequence=frame.sequence;this.onFrame(frame,history);return true;
  }
  // Peer-hosted rooms can hand validated input to the simulation now,
  // without waiting for the host's next snapshot poll. Drain via the room
  // engine so it records delivery before we acknowledge any sequence.
  drainPeerInput(rooms,result){
    const guest=result.room?.players[1];
    if(!guest||this.room?.phase!=='playing'||!(result.acceptedSequence>(this.processed.get(guest.id)||0)))return;
    const {input}=rooms.request(this.code,this.token,'sync',{}, {touch:false});
    this.applyInputs(input);
  }
  applyInputs(inputs){
    let fresh=false;
    for(const input of inputs){const previous=this.processed.get(input.playerId)||0;
      if(input.sequence!==0&&input.sequence<=previous)continue;
      this.onInput([input]);if(input.sequence>0){this.processed.set(input.playerId,input.sequence);fresh=true;}
    }
    return fresh;
  }
  get host(){return this.room?.hostId===this.playerId;}
  async command(action,data={}){const result=await this.api(`/api/rooms/${this.code}/${action}`,data,true);if(!this.closed&&result.room)this.setRoom(result.room);return result;}
  send(action,active=true,viewTime){
    if(this.closed||this.host||this.room?.phase!=='playing')return;
    // Never silently discard queued attacks. Close explicitly on overload.
    if(this.queue.length+(this.pendingInput?.length||0)>=256){this.fail('联机操作积压过多，本局已断开，请重新加入。');return;}
    if(continuous.includes(action)){if(active)this.held.add(action);else this.held.delete(action);}if(action==='clear')this.held.clear();
    this.queue.push({action,active:!!active,sequence:++this.sequence,angle:this.getAngle(),pitch:this.getPitch(),time:this.now(),...(viewTime===undefined?{}:{viewTime})});
    this.flushInput();
    return this.sequence;
  }
  // Coalesce events from the same task, but do not make a key press wait for
  // the next poll. One in-flight request still owns its exact retry batch.
  flushInput(){
    if(!this.timer||this.closed||this.host||this.room?.phase!=='playing'||!this.queue.length||this.inputScheduled)return;
    this.inputScheduled=true;queueMicrotask(()=>{this.inputScheduled=false;this.sync();});
  }
  // Called after the host has actually simulated a newly received input.
  // Publish that result without another full polling interval of latency.
  flushFrame(){
    if(!this.timer||this.closed||!this.host||this.room?.phase!=='playing')return;
    this.frameDirty=true;
    if(this.busy||this.frameScheduled)return;
    this.frameScheduled=true;queueMicrotask(()=>{this.frameScheduled=false;this.sync();});
  }
  guestInputBatch(){
    const last=this.queue.at(-1);
    // Keep sending the latest heading and held keys behind an unacknowledged
    // strike. Retries retain every original edge in front of this sample.
    // During outage backoff, retry the exact pending inputs without adding
    // obsolete camera samples to the recovery batch.
    if(!last||(!this.failures&&this.queue.length<MAX_IN_FLIGHT&&this.now()-last.time>=NETWORK_SYNC_MS/1000)){
      this.queue.push({action:'look',active:false,sequence:++this.sequence,angle:this.getAngle(),pitch:this.getPitch(),time:this.now(),held:[...this.held]});
    }
    // Each newer upload includes the outstanding action prefix. The relay
    // can process either arrival order while every input edge stays reliable.
    return this.queue.slice(0,64);
  }
  async syncPipelined(){
    const upload=this.upload;
    if(this.now()<(upload.retryAt??0))return;
    if(upload.inFlight>=MAX_IN_FLIGHT){
      // A key edge can arrive while all upload slots are occupied. Send the
      // reliable prefix at the next free slot instead of waiting another poll.
      if(!this.host && this.queue.at(-1)?.sequence>upload.lastSent)upload.waitingInput=true;
      return;
    }
    const {code,host}=this,round=this.room.round,data={round,fastSync:1};
    // Keep afterFrame/inputAck during a stall so the existing POSTs fill
    // gaps without replaying delivered snapshots or acknowledged attacks.
    if(this.socket?.active||this.pushCurrent){data.compact=1;data.revision=this.room.revision;}
    if(host){
      this.frameDirty=false;data.inputAck=Object.fromEntries(this.processed);
      const frame=this.getFrame();
      if(frame){
        data.frame=frame;
        upload.lastTick=this.now();
      }
    }else{
      data.input=this.guestInputBatch();
      upload.lastSent=data.input.at(-1)?.sequence??0;
      upload.waitingInput=false;
      if(this.streamActive)data.afterFrame=this.lastReceivedFrameSequence;
    }
    const serial=++upload.serial;
    upload.inFlight++;
    const start=this.now();
    const current=()=>!this.closed&&this.code===code&&this.room.round===round&&this.upload===upload;
    try{
      let result;
      try{
        if(this.socket?.active)result=await this.socket.sync(data);
        if(!result&&current()){
          // An interrupted socket may already have delivered this write.
          // Resend unchanged sequences and request the full recovery state.
          if(!this.pushCurrent)delete data.compact;
          result=await this.api(`/api/rooms/${code}/sync`,data,true);
        }
      }
      catch(error){
        if(current()&&serial>upload.lastSuccess&&serial>upload.lastFailure){
          upload.lastFailure=serial;
          const now=this.now();
          upload.unavailableSince??=start;
          if(now>=(upload.retryAt??0))this.failures++;
          upload.retryAt=now+Math.min(.8,.05*2**Math.min(this.failures,4));
          if(error.status===403||error.status===404||now-upload.unavailableSince>=UPLOAD_RETRY_LIMIT_SECONDS)this.fail(error.message);
        }
        return;
      }
      if(!current())return;
      this.measureRelay(start);
      if(result.ack){
        if(result.round!==round||result.revision!==this.room.revision||this.room.phase!=='playing')return;
      }else if(!this.setRoom(result.room)||!current())return;
      if(!host&&this.room.phase==='playing'){
        if(!Number.isSafeInteger(result.acceptedSequence)||result.acceptedSequence<(data.input.at(-1)?.sequence??0))throw Error('服务未确认完整操作批次。');
        const acknowledged=this.queue.findIndex(input=>input.sequence>result.acceptedSequence);
        this.queue.splice(0,acknowledged<0?this.queue.length:acknowledged);
      }
      if(host&&this.room.phase==='playing')this.applyInputs(result.input||[]);
      if(result.frame)this.deliverFrame(result.frame);
      if(serial>=upload.lastFailure){this.failures=0;upload.retryAt=0;upload.unavailableSince=undefined;}
      upload.lastSuccess=Math.max(upload.lastSuccess,serial);
    }catch(error){if(current())this.fail('联机状态处理失败：'+error.message);}finally{
      upload.inFlight--;
      if(current()&&this.frameDirty)this.flushFrame();
      if(current()&&upload.waitingInput)this.flushInput();
    }
  }
  async sync(){
    if(!this.closed&&this.code&&this.room?.phase==='playing'&&this.enablePipelining&&this.room.fastSync===1)return this.syncPipelined();
    if(this.busy||this.closed||!this.code)return;this.busy=true;
    const code=this.code,round=this.room.round,playing=this.room.phase==='playing',host=this.host,data={};
    const start=this.now();
    try{
      if(playing){
        data.round=round;
        if(host){this.frameDirty=false;data.inputAck=Object.fromEntries(this.processed);const frame=this.getFrame();if(frame)data.frame=frame;}
        else{
          // A later look sequence must never jump ahead of queued operations.
          if(!this.pendingInput){this.pendingInput=this.queue.splice(0,63);if(!this.queue.length)this.pendingInput.push({action:'look',active:false,sequence:++this.sequence,angle:this.getAngle(),pitch:this.getPitch(),time:this.now(),held:[...this.held]});}
          data.input=this.pendingInput;if(this.streamActive)data.afterFrame=this.lastReceivedFrameSequence;
        }
      }
      let result;
      try{result=await this.api(`/api/rooms/${code}/sync`,data,true);}
      catch(error){if(!this.closed&&this.code===code&&this.room.round===round&&++this.failures>=3)this.fail(error.message);return;}
      // Discard responses belonging to a room or round which is no longer active.
      if(this.closed||this.code!==code||this.room.round!==round)return;
      this.measureRelay(start);
      this.failures=0;if(!this.setRoom(result.room))return;
      if(this.closed||result.room.round!==round)return;if(result.room.phase==='finished'){if(result.frame)this.deliverFrame(result.frame);return;}if(result.room.phase!=='playing')return;
      if(!host&&playing){
        const last=this.pendingInput?.at(-1)?.sequence||0;
        if(!Number.isSafeInteger(result.acceptedSequence)||result.acceptedSequence<last)throw Error('服务未确认完整操作批次，本局已停止。');
        this.pendingInput=null;
      }
      if(host)this.applyInputs(result.input||[]);
      if(result.frame)this.deliverFrame(result.frame);
    }catch(error){this.fail('联机状态处理失败：'+error.message);}
    finally{this.busy=false;if(!this.pendingInput)this.flushInput();if(this.frameDirty)this.flushFrame();}
  }
  async leave(){this.closed=true;this.streamer?.stop();clearInterval(this.timer);this.resetInput();if(this.code)await this.command('leave');}
}
