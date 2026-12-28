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
  clear(){this.frames=[];this.latestSequence=0;this.latestTime=null;this.clock=null;this.current=null;this.lastArrival=null;this.jitter=0;this.gap=0;this.depth=null;this.rate=1;this.advanced=false;}
  get targetDelay(){
    // Average jitter misses a lost packet when the surviving packets are
    // evenly spaced in simulation time. Retain short gaps, not disconnects.
    const extra=Math.max(0,2*(this.jitter-.018),this.gap?this.gap+.009-this.delay:0);
    return this.delay+Math.min(.075,extra);
  }
  get sample(){
    if(!this.current)return null;
    const from=this.current,to=this.frames[0]||from,span=to.time-from.time;
    return {from,to,weight:span>0?Math.max(0,Math.min(1,(this.clock-from.time)/span)):0};
  }
  receive(frame,arrival,history){
    if(!frame||!Number.isSafeInteger(frame.sequence)||!Number.isFinite(frame.time)||frame.sequence<=this.latestSequence||this.latestTime!==null&&frame.time<this.latestTime)return;
    if(Number.isFinite(arrival)&&Number.isFinite(this.lastArrival)&&frame.time>this.latestTime){
      const interval=arrival-this.lastArrival;
      const variation=Math.abs(interval-(frame.time-this.latestTime));
      // A single rendering hitch should not inflate the next several
      // seconds of low-delay LAN play. Repeated gaps refresh the reserve.
      const decay=this.delay<.05 ? .055 : .01;
      if(interval>0)this.gap=interval>.25?0:Math.max(interval,this.gap-decay*interval);
      this.jitter+=.15*(Math.min(.12,variation)-this.jitter);
    }
    if(Number.isFinite(arrival)&&frame.time!==this.latestTime){
      const advanced=this.advanced && arrival>this.lastArrival;
      this.advanced=false;
      this.lastArrival=arrival;
      // Measure at packet boundaries, not on every draw. Render frames in
      // between naturally drain the queue and are not a sign of starvation.
      if(advanced && this.clock!==null && !frame.result){
        const depth=frame.time-this.clock;
        if(depth>.25){this.depth=null;this.rate=1;}
        else {
          this.depth=this.depth===null?depth:this.depth+.18*(depth-this.depth);
          const error=this.depth-this.targetDelay;
          // A small dead band avoids modulating steady motion at the send
          // cadence. Correct sustained clock drift in either direction.
          const drift=Math.sign(error)*Math.max(0,Math.abs(error)-.006);
          this.rate=1+Math.max(-.08,Math.min(.08,drift*4));
        }
      }
    }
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
    this.advanced=true;
    this.clock=Math.min(this.latestTime,this.clock+dt*this.rate);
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
