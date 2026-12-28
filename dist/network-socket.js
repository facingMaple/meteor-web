// One ordered connection carries both snapshots and acknowledged input.
// Keep sequence ownership and retries in NetworkClient, including on failover.
export class NetworkSocket {
  constructor({url,token,onPacket,onStatus,onFallback}){
    Object.assign(this,{url,token,onPacket,onStatus,onFallback});
    this.pending=new Map();
    this.serial=0;
  }
  start(){
    try {
      const url=new URL(this.url,globalThis.location?.href);
      // Only increase the publish rate on a local web room. Public relays
      // keep their existing 30 Hz bandwidth budget even over WebSocket.
      const host=url.hostname;
      this.local=host==='localhost'||host==='[::1]'||
        (/^\d+\.\d+\.\d+\.\d+$/.test(host)&&/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host));
      url.protocol=url.protocol==='https:'?'wss:':'ws:';
      const ws=this.ws=new WebSocket(url);
      this.handshake=setTimeout(()=>this.stop(true),1800);
      ws.onopen=()=>{if(!this.closed)ws.send(JSON.stringify({token:this.token}));};
      ws.onclose=ws.onerror=()=>this.stop(true);
      ws.onmessage=event=>{
        if(this.closed)return;
        try{
          const msg=JSON.parse(event.data);
          if(msg.id===0){
            if(!msg.room)throw Error('无效的联机状态');
            if(!this.active){
              clearTimeout(this.handshake);
              this.active=true;
              this.onStatus(true);
            }
            this.onPacket(msg);
            return;
          }
          const request=this.pending.get(msg.id);
          if(!request)return;
          clearTimeout(request.timer);
          this.pending.delete(msg.id);
          if(msg.error)request.reject(Object.assign(Error(msg.error),{status:msg.status}));
          else request.resolve(msg.result);
        }catch{this.stop(true);}
      };
    }catch{this.stop(true);}
  }
  sync(data){
    // A stalled socket must not hold all upload slots. The HTTP retry uses
    // exactly the same input / snapshot sequence and round.
    if(!this.active || this.ws.bufferedAmount>131072){
      this.stop(true);
      return Promise.resolve(null);
    }
    const id=++this.serial;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>this.stop(true),800);
      this.pending.set(id,{resolve,reject,timer});
      try{this.ws.send(JSON.stringify({id,data}));}
      catch{this.stop(true);}
    });
  }
  stop(fallback=false){
    if(this.closed)return;
    this.closed=true;
    this.active=false;
    clearTimeout(this.handshake);
    this.ws?.close();
    this.onStatus(false);
    for(const {timer,resolve} of this.pending.values()){
      clearTimeout(timer);
      resolve(null);
    }
    this.pending.clear();
    if(fallback)this.onFallback();
  }
}
