// MQTT 3.1.1 over binary WebSocket, clean session, QoS 0. Only live
// traffic is accepted. Old retained APK frames and room ads may be stale.
const encoder=new TextEncoder(), decoder=new TextDecoder();
const MAX_PACKET=262144;
function matches(filter,topic){
  if(!filter.endsWith('/+'))return filter===topic;
  const root=filter.slice(0,-1);
  return topic.startsWith(root)&&!topic.slice(root.length).includes('/');
}
function concat(...parts){
  const result=new Uint8Array(parts.reduce((size,part)=>size+part.length,0));
  let offset=0;
  for(const part of parts){result.set(part,offset);offset+=part.length;}
  return result;
}
function field(text){
  const bytes=encoder.encode(text);
  return concat([bytes.length>>8,bytes.length&255],bytes);
}
function packet(type,...parts){
  const body=concat(...parts),header=[type];
  let n=body.length;
  do{const digit=n%128;n=Math.floor(n/128);header.push(digit+(n?128:0));}while(n);
  return concat(header,body);
}

export class MqttTopic{
  constructor(url,topic,onMessage,onDisconnect){
    Object.assign(this,{url,topic,onMessage,onDisconnect});
    this.filters=Array.isArray(topic)?topic:[topic];
    this.buffer=new Uint8Array();
  }
  open(){
    return new Promise((resolve,reject)=>{
      const socket=this.socket=new WebSocket(this.url,'mqtt');
      socket.binaryType='arraybuffer';
      const fail=()=>this.close(Error('外部节点连接失败，请换一个节点重试。'));
      this.reject=reject;
      this.timeout=setTimeout(fail,10000);
      socket.onclose=socket.onerror=fail;
      socket.onopen=()=>{
        const id='lx'+Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>b.toString(16).padStart(2,'0')).join('');
        socket.send(packet(0x10,field('MQTT'),[4,2,0,40],field(id)));
      };
      socket.onmessage=event=>{
        if(!(event.data instanceof ArrayBuffer)||event.data.byteLength>MAX_PACKET)return fail();
        this.buffer=concat(this.buffer,new Uint8Array(event.data));
        while(this.buffer.length>=2){
          // WebSocket messages can split or combine MQTT packets.
          const bytes=this.buffer;
          let offset=1,size=0,multiplier=1,digit;
          do{
            if(offset>3)return fail();
            if(offset===bytes.length)return;
            digit=bytes[offset++];size+=(digit&127)*multiplier;multiplier*=128;
          }while(digit&128);
          if(size>MAX_PACKET)return fail();
          if(bytes.length<offset+size)return;
          const body=bytes.subarray(offset,offset+size);
          this.buffer=bytes.subarray(offset+size);
          switch(bytes[0]){
            case 0x20:
              if(size!==2||body[0]!==0||body[1]!==0||this.subscribing)return fail();
              this.subscribing=true;
              socket.send(packet(0x82,[0,1],...this.filters.flatMap(filter=>[field(filter),[0]])));
              break;
            case 0x90:
              if(!this.subscribing||this.ready||size!==2+this.filters.length||body[0]!==0||body[1]!==1||body.subarray(2).some(q=>q!==0))return fail();
              this.ready=true;
              clearTimeout(this.timeout);
              this.heartbeat=setInterval(()=>{
                if(this.waiting||socket.readyState!==1)return fail();
                this.waiting=true;socket.send(packet(0xc0));
              },15000);
              resolve();
              break;
            case 0xd0:this.waiting=false;break;
            case 0x30:{
              const start=2+body[0]*256+body[1];
              if(!this.ready||size<2||start>size)break;
              const name=decoder.decode(body.subarray(2,start));
              if(this.filters.some(filter=>matches(filter,name)))this.onMessage(body.slice(start),name);
              break;
            }
            // Ignore retained publishes and unrelated control packets.
          }
        }
      };
    });
  }
  publish(payload,topic=this.topic){
    if(!this.ready||this.socket.readyState!==1)throw Error('外部节点已断开');
    if(this.socket.bufferedAmount>MAX_PACKET)return false;
    this.socket.send(packet(0x30,field(topic),payload));
    return true;
  }
  close(error){
    if(this.closed)return;
    this.closed=true;
    clearTimeout(this.timeout);clearInterval(this.heartbeat);
    const socket=this.socket;
    if(socket){
      socket.onmessage=socket.onopen=socket.onclose=socket.onerror=null;
      if(socket.readyState===1)socket.send(packet(0xe0));
      socket.close();
    }
    if(!this.ready)this.reject?.(error||Error('已取消连接'));
    else if(error)this.onDisconnect(error);
    this.ready=false;
  }
}
