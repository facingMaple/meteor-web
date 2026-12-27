import * as THREE from './vendor/three.module.js';

const {clamp,smoothstep}=THREE.MathUtils;
const vector=()=>new THREE.Vector3();
const STEP=1/90, ROOTS=7, FIRST_FREE=2, FREE=ROOTS-FIRST_FREE;
const FRONT=3, TOP=33.25, ENDS=[25.68,26.68];

// Xuanche's rear locks share a continuous surface. Interpolate across the
// centre and one side, and between two stations along the length, keeping
// the existing four GPU influences. Only the instance's attributes change.
function fitHair(geometry,first){
  const {position,skinIndex,skinWeight}=geometry.attributes;
  const sideBase=first+ROOTS,frontBase=sideBase+2*FREE;
  const silver=new Uint8Array(position.count);
  for(const group of geometry.groups)if(group.materialIndex===2){
    for(let i=group.start;i<group.start+group.count;i++)silver[geometry.index.getX(i)]=1;
  }
  for(let i=0;i<position.count;i++){
    if(!silver[i])continue;
    const x=position.getX(i),z=position.getZ(i);
    if(z>=TOP)continue;
    if(position.getY(i)<-1.25 && Math.abs(x)>1.1){
      // Preserve the head/neck transition. Only split the chest influence
      // on the two strands that hang in front of the collar.
      if(skinWeight.getW(i)!==0)continue;
      const side=x>0?1:0,start=frontBase+side*FRONT;
      const row=clamp(FRONT*(TOP-z)/(TOP-ENDS[side]),0,FRONT);
      const lo=Math.min(FRONT-1,Math.floor(row)),f=row-lo;
      for(let slot=0;slot<3;slot++){
        const w=skinWeight.getComponent(i,slot);
        if(!w||skinIndex.getComponent(i,slot)!==11)continue;
        skinIndex.setComponent(i,slot,lo===0?11:start+lo-1);
        skinWeight.setComponent(i,slot,w*(1-f));
        skinIndex.setW(i,start+lo);
        skinWeight.setW(i,w*f);
        break;
      }
      continue;
    }
    if(z>32.95)continue;
    let total=0,height=0;
    for(let slot=0;slot<4;slot++){
      const index=skinIndex.getComponent(i,slot)-first;
      if(index<0||index>=ROOTS)continue;
      const w=skinWeight.getComponent(i,slot);
      height+=index*w;total+=w;
    }
    if(total<.99999)continue;
    const row=clamp(height/total,FIRST_FREE-1,ROOTS-1);
    const lo=Math.min(ROOTS-2,Math.floor(row)),f=row-lo;
    const spread=smoothstep(Math.abs(x+.1),0,2.65);
    const start=sideBase+(x<-.1?0:FREE);
    skinIndex.setXYZW(i,first+lo,first+lo+1,
      lo<FIRST_FREE?first+lo:start+lo-FIRST_FREE,start+lo+1-FIRST_FREE);
    skinWeight.setXYZW(i,(1-spread)*(1-f),(1-spread)*f,spread*(1-f),spread*f);
  }
}

// The original seven guides already handle the nape, shoulders and back.
// Append two five-station side curves and two short three-station locks.
// Every point and rotation below lives in the same chest bind space.
export function createHairFlow({geometry,space},first,rest){
  fitHair(geometry,first);
  const names=[],parents=[],bind=[],positions=[],rotations=[];
  function add(name,parent,point){
    names.push(name);parents.push(parent);bind.push(point);
    positions.push(point.clone());rotations.push(new THREE.Quaternion());
  }
  const lanes=[-1,1,0].map(side=>rest.map((point,i)=>{
    const index=positions.length;
    if(i>=FIRST_FREE && side)add('hair-flow-'+(side<0?'left':'right')+'-'+i,
      i===FIRST_FREE?i-1:ROOTS+index-1,point);
    const t=(i-1)/FREE,k=17-8*t+1.1*side;
    return {side,t,pos:vector(),drive:vector(),speed:vector(),index,
      impulse:STEP*k*k,decay:Math.exp(-STEP*k*1.21)};
  }));
  const locks=[];
  for(let side=0;side<2;side++)for(let i=1;i<=FRONT;i++){
    const sign=side?1:-1,t=i/FRONT,index=positions.length;
    const anchor=vector().set(sign*1.44,-1.35,33.8);
    const point=vector().set(sign*1.67,-2.1-t,TOP+(ENDS[side]-TOP)*t);
    add('face-lock-'+side+'-'+i,i===1?-1:ROOTS+index-1,point);
    locks.push({sign,t,anchor,point,index,last:vector(),offset:vector(),speed:vector(),smooth:vector()});
  }

  const last=vector(),root=vector(),heading=vector(),past=vector(),wind=vector(),velocity=vector(),axis=vector();
  const tangent=vector(),d=vector(),from=vector(),to=vector();
  const tilt=new THREE.Quaternion(),turn=new THREE.Quaternion();
  const current=vector(),motion=vector(),shift=vector(),target=vector(),tmp=vector();
  let time=0,acc=0,ready=false,swirl=0,weight=0;

  function reset(){
    time=acc=swirl=weight=0;ready=false;
    for(const lane of lanes)for(const p of lane){p.drive.setScalar(0);p.speed.setScalar(0);}
    for(const p of locks){p.speed.setScalar(0);p.offset.setScalar(0);p.smooth.setScalar(0);}
  }

  function step(air,fall,rise,cross,spin){
    time+=STEP;
    swirl+=(spin-swirl)*.09;
    for(const lane of lanes)for(let i=FIRST_FREE;i<ROOTS;i++){
      const p=lane[i],s=p.side,t=p.t;
      const phase=time*4.65-4.9*t+s*1.12;
      const ripple=Math.sin(phase)+.4*Math.sin(1.87*phase+s);
      const draft=.096+.147*air+.115*fall;
      const bend=(.32+.62*t)*(.064+air*1.02+.72*fall+.13*rise+.27*Math.abs(swirl));
      const lift=bend+draft*t*ripple+s*.055*t;
      const sway=t*(.19*Math.sin(3.12*time-2.1*t+s*.45)+.13*Math.sin(phase)
        +cross*.6+swirl*.76+s*(.096+.13*air));
      d.set(sway,lift,t*(.14*ripple+.26*swirl)).sub(p.drive);
      p.speed.addScaledVector(d,p.impulse).multiplyScalar(p.decay);
      p.drive.addScaledVector(p.speed,STEP);
    }
  }

  function advanceLocks(dt,body,inverse,headFrame,down){
    const count=Math.ceil(dt*100),h=dt/count,now=time+acc;
    for(const p of locks){
      const {t,sign,offset,speed}=p;
      shift.copy(p.anchor).applyMatrix4(headFrame);
      current.lerpVectors(p.point,shift,.31).applyMatrix4(body);
      if(!ready)p.last.copy(current);
      motion.copy(p.last).applyMatrix4(inverse).sub(tmp.copy(current).applyMatrix4(inverse));
      p.last.copy(current);
      motion.multiplyScalar(t*(.39+.27*t)/count).clampLength(0,.34);
      shift.sub(p.anchor);
      const wave=.19*Math.sin(now*2.8-1.5*t+sign*.55)+.09*Math.sin(now*4.2-t*2.2);
      target.set(t*(2.8*down.x+wave+sign*.17)+.29*shift.x*(1-.6*t),
        t*(2.9*down.y-.31)+.18*Math.min(0,shift.y),t*(.57*(down.z+1)+.12));
      const spring=204-124*t+sign*6,decay=Math.exp(-(15-7*t)*h);
      for(let n=0;n<count;n++){
        offset.add(motion);
        speed.addScaledVector(tmp.subVectors(target,offset),spring*h).multiplyScalar(decay);
        offset.addScaledVector(speed,h);
        // Keep the lock on its own side, forward of the collar.
        offset.x=sign*clamp(sign*offset.x,-1.22*t,2.47*t);
        offset.y=clamp(offset.y,-2.65*t,.12*t);
        offset.z=clamp(offset.z,-.55*t,.97*t);
        p.smooth.lerp(offset,1-Math.exp(-38*h));
      }
    }
  }

  function advance(dt,settings,body,inverse,headFrame,down){
    const matrix=space.matrixWorld;
    root.setFromMatrixPosition(matrix);
    heading.setFromMatrixColumn(matrix,0).normalize();
    // Share cloth's NPC distance policy. Keep the original drape at distance.
    const camera=settings?.clothCamera,low=settings?.clothLow;
    const fade=camera?smoothstep(root.distanceTo(camera.position),low?10:20,low?16:30):0;
    if(fade===1){if(ready)reset();return;}
    if(ready && last.distanceToSquared(root)>1.9)reset();
    weight=1-fade;
    if(!ready){last.copy(root);past.copy(heading);}
    velocity.subVectors(last,root).divideScalar(dt);
    const fall=smoothstep(velocity.y,1,13),rise=smoothstep(-velocity.y,1,16);
    velocity.y=0;
    wind.setFromMatrixColumn(matrix,1).normalize();
    const forward=Math.max(0,wind.dot(velocity)),cross=velocity.dot(heading);
    const spin=clamp(axis.crossVectors(past,heading).y/(dt*5),-1,1);
    last.copy(root);past.copy(heading);
    const elapsed=Math.min(dt,6*STEP);
    acc+=elapsed;
    while(acc+1e-10>=STEP){
      step(forward/(forward+1.35),fall,rise,clamp(cross/5,-1,1),spin);
      acc=Math.max(0,acc-STEP);
    }
    advanceLocks(elapsed,body,inverse,headFrame,down);
    ready=true;
  }

  // Reapply the same deformation on render-only pose queries. Solve both
  // edges before changing the centre so all three use the same input guide.
  function apply(points,frames){
    for(const p of locks)positions[p.index].copy(p.point).addScaledVector(p.smooth,weight);
    for(const lane of lanes){
      lane[FIRST_FREE-1].pos.copy(points[FIRST_FREE-1]);
      for(let i=FIRST_FREE;i<ROOTS;i++){
        const p=lane[i],v=p.drive;
        if(!weight){
          if(p.side){positions[p.index].copy(points[i]);rotations[p.index].copy(frames[i]);}
          continue;
        }
        tangent.subVectors(points[i],points[i-1]);
        const length=tangent.length();
        const angle=clamp(Math.atan2(tangent.y,-tangent.z)+v.y,-.23,1.62);
        const lateral=clamp(tangent.x/Math.max(length,.001)+v.x,-.74,.74);
        const width=length*Math.sqrt(1-lateral*lateral);
        p.pos.copy(lane[i-1].pos).add(d.set(length*lateral,width*Math.sin(angle),-width*Math.cos(angle)));
        p.pos.y=Math.max(points[i].y-.08,p.pos.y);
      }
      if(!weight)continue;
      // Compute all tangents before overwriting the central positions.
      for(let i=FIRST_FREE;i<ROOTS;i++){
        const p=lane[i],end=Math.min(i+1,ROOTS-1);
        from.subVectors(points[end],points[i-1]).normalize();
        to.subVectors(lane[end].pos,lane[i-1].pos).normalize();
        tilt.setFromUnitVectors(from,to);
        turn.setFromAxisAngle(to,p.drive.z).multiply(tilt).multiply(frames[i]);
        const out=p.side?rotations[p.index]:frames[i];
        out.copy(frames[i]).slerp(turn,weight);
      }
      for(let i=FIRST_FREE;i<ROOTS;i++){
        const p=lane[i];
        (p.side?positions[p.index]:points[i]).lerpVectors(points[i],p.pos,weight);
      }
    }
  }
  return {names,parents,bind,positions,rotations,reset,advance,apply};
}
