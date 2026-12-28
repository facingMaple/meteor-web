// Positions, poses and inventory are full snapshots. Short flights and hits
// can span multiple packets. Keep their IDs in order when skipping a draw.
function mergeEvents(older, newer) {
  if (!older.impacts?.length && !older.projectileFlights?.length) return newer;
  const merged = {...newer};
  if (older.impacts?.length) {
    const hits = new Map();
    for (const hit of older.impacts) hits.set(hit.id, hit);
    for (const hit of newer.impacts || []) hits.set(hit.id, hit);
    merged.impacts = [...hits.values()].sort((a,b)=>a.id-b.id).slice(-32);
  }
  if (older.projectileFlights?.length) {
    const flights = new Map();
    for (const flight of [...older.projectileFlights, ...(newer.projectileFlights || [])]) {
      if (flight.endTime >= newer.time - .5) flights.set(flight.kind+':'+flight.id, flight);
    }
    merged.projectileFlights = [...flights.values()].slice(-32);
  }
  return merged;
}

// A short presentation queue absorbs HTTP arrival jitter. It never predicts
// positions, executes inputs, or advances authoritative combat.
export class NetworkFrameBuffer {
  constructor(apply,{delay=1/30,maxFrames=8}={}){this.apply=apply;this.delay=delay;this.maxFrames=maxFrames;this.clear();}
  clear(){this.frames=[];this.latestSequence=0;this.latestTime=null;this.clock=null;this.current=null;this.lastArrival=null;this.jitter=0;this.adjusted=false;}
  get targetDelay(){return this.delay+Math.min(.075,Math.max(0,2*(this.jitter-.018)));}
  get sample(){
    if(!this.current)return null;
    const from=this.current,to=this.frames[0]||from,span=to.time-from.time;
    return {from,to,weight:span>0?Math.max(0,Math.min(1,(this.clock-from.time)/span)):0};
  }
  receive(frame,arrival,history){
    if(!frame||!Number.isSafeInteger(frame.sequence)||!Number.isFinite(frame.time)||frame.sequence<=this.latestSequence||this.latestTime!==null&&frame.time<this.latestTime)return;
    if(Number.isFinite(arrival)&&Number.isFinite(this.lastArrival)&&frame.time>this.latestTime){
      const variation=Math.abs((arrival-this.lastArrival)-(frame.time-this.latestTime));
      this.jitter+=.15*(Math.min(.12,variation)-this.jitter);
    }
    if(Number.isFinite(arrival)&&frame.time!==this.latestTime)this.lastArrival=arrival;
    // Batched pose boundaries share one network arrival. Only the final
    // snapshot measures jitter, anchors prediction and acknowledges inputs.
    if(history&&this.current&&!frame.result)for(const previous of history)this.receive(previous);
    this.latestSequence=frame.sequence;this.latestTime=frame.time;
    if(this.clock===null||frame.result){
      while(this.frames.length)frame=mergeEvents(this.frames.pop(),frame);
      this.clock=frame.time-this.targetDelay;this.current=frame;this.apply(frame);return;
    }
    if(this.frames.at(-1)?.time===frame.time)frame=mergeEvents(this.frames.pop(),frame);
    this.frames.push(frame);
    if(this.frames.length>this.maxFrames){
      const skipped=this.frames.shift();
      if(this.frames.length)this.frames[0]=mergeEvents(skipped,this.frames[0]);
    }
    // Resume near the live stream after a long outage instead of replaying
    // seconds of stale movement. Ordinary packet jitter keeps its cadence.
    if(frame.time-this.clock>.25)this.clock=frame.time-this.targetDelay;
  }
  update(dt){
    if(this.clock===null||!Number.isFinite(dt)||dt<=0)return;
    const extra=this.targetDelay-this.delay;
    const depth=this.latestTime-this.clock;
    if(extra>0)this.adjusted=true;
    const rate=extra>0&&depth<this.targetDelay-.015?.9:this.adjusted&&depth>this.targetDelay+.05?1.08:1;
    this.clock=Math.min(this.latestTime,this.clock+dt*rate);
    // Only one skeleton/VFX pass can be visible per draw. Keep the first
    // future packet for interpolation, including after a burst or slow frame.
    let due;
    while(this.frames.length&&this.frames[0].time<=this.clock+1e-9){
      const next=this.frames.shift();
      due=due?mergeEvents(due,next):next;
    }
    if(due){this.current=due;this.apply(due);}
  }
}
