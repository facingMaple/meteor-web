import {Matrix4,Quaternion,Vector3,MathUtils} from './vendor/three.module.js';
import {NATIVE_MOVE_CATALOG} from './native-move-catalog.js';

// Pose samples also come from previews and remote players, without a combat
// controller. Index the actual clip ranges once per shared POS table.
const groundFrames=new WeakMap();
export function skillFrames(poses){
  if(!poses)return [];
  if(groundFrames.has(poses))return groundFrames.get(poses);
  const ids=new Set(NATIVE_MOVE_CATALOG.filter(m=>m.stance==='ground').map(m=>m.poseId));
  const air=new Set(NATIVE_MOVE_CATALOG.filter(m=>m.stance==='air').map(m=>m.poseId));
  const frames=[];
  for(const id of ids){
    const p=poses.get(id);
    if(!p?.valid||p.source!==0||!Number.isInteger(p.start)||!Number.isInteger(p.end))continue;
    frames.push(p);
    // Follow chained phases, stopping before a stance, reaction or aerial move.
    if(p.link>=200&&!air.has(p.link))ids.add(p.link);
  }
  const mask=new Uint8Array(1+Math.max(0,...frames.map(p=>p.end)));
  for(const p of frames)mask.fill(1,p.start,p.end+1);
  groundFrames.set(poses,mask);
  return mask;
}

// All positions below are display-only, actor-local, Z up.
export function createSkillFooting(mesh,rig,space,nativeBones,kneeClearance=1.36){
  const bones=rig.bones,bind=rig.skeleton.boneInverses;
  const {position:{array:xyz},skinIndex:{array:indices},skinWeight:{array:weights}}=mesh.geometry.attributes;
  const legs=[3,7].map(i=>({
    i,thigh:bones[i],shin:bones[i+1],foot:bones[i+2],points:[],
    normal:new Vector3(),shift:new Vector3(),toe:bones[i+3],toeRest:bones[i+3].quaternion.clone(),
    upper:new Quaternion(),lower:new Quaternion()
  }));
  // Include the sides of boots as well as flat soles for sideways sweeps.
  const used=new Uint8Array(xyz.length/3);
  for(const i of mesh.geometry.index.array){
    if(used[i]||xyz[i*3+2]>4.35)continue;
    used[i]=1;
    // A train can reach ankle height. Its hip and thigh joints have no
    // transforms in the foot palette and cannot be used as sole samples.
    let onBoot=false;
    for(let k=4*i;k<4*i+4;k++){
      const joint=indices[k];
      if(weights[k]>0&&((joint>=4&&joint<=6)||(joint>=8&&joint<=10))){onBoot=true;break;}
    }
    if(!onBoot)continue;
    legs[xyz[i*3]>0?0:1].points.push(i);
  }
  const inv=new Matrix4(),matrix=new Matrix4(),rows=new Float64Array(4*11);
  const hip=new Vector3(),knee=new Vector3(),ankle=new Vector3(),axis=new Vector3(),pole=new Vector3();
  const target=new Vector3(),bend=new Vector3(),from=new Vector3(),to=new Vector3();
  const turn=new Quaternion(),parent=new Quaternion(),spaceRotation=new Quaternion();
  const point=(bone,v)=>v.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inv);

  // Project only the height row of the skinned shoe. The lowest point can
  // switch between the toe, side and heel, even within one weapon strike.
  function project(i){
    for(let j=i+1;j<=i+3;j++){
      const m=matrix.multiplyMatrices(inv,bones[j].matrixWorld).multiply(bind[j]).elements;
      for(let k=0;k<4;k++)rows[4*j+k]=m[4*k+2];
    }
  }
  function lowest({i,points}){
    project(i);
    let min=Infinity;
    for(let p=0;p<points.length;p++){
      const v=points[p],x=xyz[3*v],y=xyz[3*v+1],z=xyz[3*v+2];
      let h=0;
      for(let k=4*v;k<4*v+4;k++){
        if(!weights[k])continue;
        const r=indices[k]*4;
        h+=weights[k]*(rows[r]*x+rows[r+1]*y+rows[r+2]*z+rows[r+3]);
      }
      if(h<min)min=h;
    }
    return min;
  }
  function aim(bone,origin,end,goal){
    from.subVectors(end,origin).normalize();
    to.subVectors(goal,origin).normalize();
    turn.setFromUnitVectors(from,to);
    bone.parent.getWorldQuaternion(parent).invert().multiply(spaceRotation);
    bone.quaternion.premultiply(turn.premultiply(parent).multiply(parent.invert()));
    bone.updateMatrixWorld(true);
  }
  const sideways=new Vector3(),orientation=new Quaternion();
  function fitLeg(leg,dz,minKnee,terrain=false,shift){
    const {thigh,shin,foot}=leg;
    point(thigh,hip);point(shin,knee);point(foot,ankle);
    const a=hip.distanceTo(knee),b=knee.distanceTo(ankle);
    // A planted foot may settle towards the native contact point, but
    // never snap the knee straight to reach it.
    if(dz<0&&!terrain){
      const slack=Math.max(0,a+b-hip.distanceTo(ankle));
      const available=slack*(a+b)/(Math.max(0,hip.z-ankle.z)+Math.sqrt(slack*(a+b))+.001);
      dz=Math.max(dz,-.84*available);
    }
    foot.getWorldQuaternion(orientation);
    axis.subVectors(ankle,hip).normalize();
    pole.subVectors(knee,hip);
    pole.addScaledVector(axis,-pole.dot(axis));
    // The knee plane is ambiguous at full extension.
    if(pole.lengthSq()<.01)pole.set(0,1,0).transformDirection(matrix.multiplyMatrices(inv,thigh.matrixWorld));
    target.copy(ankle);target.z+=dz;
    if(shift)target.add(shift);
    axis.subVectors(target,hip);
    if(terrain&&axis.lengthSq()>(a+b-.01)**2){
      // At full extension keep sole height in preference to stride length.
      const reach=Math.sqrt(Math.max(0,(a+b-.01)**2-axis.z**2));
      const ratio=reach/Math.max(.0001,Math.hypot(axis.x,axis.y));
      target.x=hip.x+axis.x*ratio;target.y=hip.y+axis.y*ratio;
      axis.subVectors(target,hip);
    }
    const d=MathUtils.clamp(axis.length(),Math.abs(a-b)+.0001,a+b-.0001);
    axis.normalize();
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const along=(a*a-b*b+d*d)/(2*d);
    const radius=Math.sqrt(Math.max(0,a*a-along*along));
    bend.copy(hip).addScaledVector(axis,along).addScaledVector(pole,radius);
    // In a low sweep the ankle may be clear while the bent knee is
    // underground. Intersect the two bone-length spheres with the knee's
    // support plane. Pull the ankle inward only if the leg is fully extended.
    if(bend.z<minKnee){
      const upper=Math.sqrt(Math.max(0,a*a-(minKnee-hip.z)**2));
      const lower=Math.sqrt(Math.max(0,b*b-(minKnee-target.z)**2));
      axis.subVectors(target,hip);axis.z=0;
      const length=MathUtils.clamp(axis.length(),Math.abs(upper-lower)+.0001,upper+lower-.0001);
      axis.normalize();
      const x=(upper*upper-lower*lower+length*length)/(2*length);
      sideways.set(-axis.y,axis.x,0);
      const sign=sideways.dot(pole)<0?-1:1;
      bend.copy(hip).addScaledVector(axis,x).addScaledVector(sideways,sign*Math.sqrt(Math.max(0,upper*upper-x*x)));
      bend.z=minKnee;
      target.x=hip.x+axis.x*length;target.y=hip.y+axis.y*length;
    }
    aim(thigh,hip,knee,bend);
    point(shin,knee);point(foot,ankle);
    aim(shin,knee,ankle,target);
    foot.quaternion.copy(shin.getWorldQuaternion(parent).invert()).multiply(orientation);
    foot.updateMatrixWorld(true);
  }
  function capture(){
    for(const leg of legs){
      leg.upper.copy(leg.thigh.quaternion);
      leg.lower.copy(leg.shin.quaternion);
    }
  }
  function solve(weight,skirtBlend=false){
    inv.copy(space.matrixWorld).invert();
    space.getWorldQuaternion(spaceRotation);
    // Correct penetrations early in a transition. Toe roll and the
    // return to the native stance keep the full blend duration.
    const support=MathUtils.smoothstep(weight,0,.12);
    // A few seam vertices carry a small influence from the opposite shoe.
    project(7);
    for(const leg of legs){
      const {thigh,shin,foot,toe,toeRest,i}=leg;
      if(weight<1&&skirtBlend){
        thigh.quaternion.slerp(leg.upper,weight);
        shin.quaternion.slerp(leg.lower,weight);
        thigh.updateMatrixWorld(true);
      }
      // The original flexible toes fold all the way back in some sweeps.
      // Keep small rolls but limit the bend of a rigid sole.
      const angle=toe.quaternion.angleTo(toeRest);
      if(angle>.08){
        toe.quaternion.slerp(toeRest,weight*(1-(.08+.13*Math.tanh((angle-.08)/.13))/angle));
        toe.updateMatrixWorld(true);
      }
      const z=point(foot,ankle).z;
      const h=z<7?lowest(leg):Infinity;
      // Follow a low native support foot through slides and crouches. Keep
      // free swings and intentional lift outside the contact band intact.
      const sourceHeight=Math.min(point(nativeBones[i+2],ankle).z-2.35,point(nativeBones[i+3],ankle).z-.15);
      const contact=(1-MathUtils.smoothstep(sourceHeight,.05,2))*(1-MathUtils.smoothstep(h,3.2,6));
      const dz=h<0 ? (.006-h)*support : h<6 ? -h*contact*weight : 0;
      const kneeZ=point(shin,knee).z;
      if(Math.abs(dz)>.001||kneeZ<kneeClearance){
        const minKnee=MathUtils.lerp(Math.min(kneeZ,kneeClearance),kneeClearance,weight);
        fitLeg(leg,dz,minKnee);
        const residual=lowest(leg);
        if(residual<-.005)fitLeg(leg,(-residual+.006)*support,minKnee);
      }
    }
  }
  // Gather the projected outline *after* skinning. In a lateral sweep the
  // outside of the boot can become the sole, well beyond its rest footprint.
  const outline=Array.from({length:8},()=>new Vector3());
  const floors=new Float64Array(8),scores=new Float64Array(8);
  const dx=[1,1,0,-1,-1,-1,0,1],dy=[0,1,1,1,0,-1,-1,-1];
  const count=Math.max(...legs.map(l=>l.points.length));
  const shoe=new Float64Array(count*3),palette=new Float64Array(11*16);
  const world=new Vector3(),normal=new Vector3(),probe=new Vector3(),up=new Vector3(0,0,1);
  function sample(ground,v){
    world.copy(v).applyMatrix4(space.matrixWorld);
    const y=ground(world.x,world.z,normal);
    if(!Number.isFinite(y))return;
    world.y=y;
    return world.applyMatrix4(inv).z;
  }
  function footprint(leg){
    for(const i of [4,5,6,8,9,10]){
      matrix.multiplyMatrices(inv,bones[i].matrixWorld).multiply(bind[i]).toArray(palette,16*i);
    }
    scores.fill(-Infinity);
    let min=Infinity;
    for(let p=0;p<leg.points.length;p++){
      const v=leg.points[p],x=xyz[3*v],y=xyz[3*v+1],z=xyz[3*v+2];
      let a=0,b=0,c=0;
      for(let k=v*4;k<v*4+4;k++){
        const w=weights[k];if(!w)continue;
        const j=indices[k]*16;
        a+=w*(palette[j]*x+palette[j+4]*y+palette[j+8]*z+palette[j+12]);
        b+=w*(palette[j+1]*x+palette[j+5]*y+palette[j+9]*z+palette[j+13]);
        c+=w*(palette[j+2]*x+palette[j+6]*y+palette[j+10]*z+palette[j+14]);
      }
      shoe[p*3]=a;shoe[p*3+1]=b;shoe[p*3+2]=c;
      if(c<min){min=c;probe.set(a,b,c);}
      for(let i=0;i<8;i++){
        const d=dx[i]*a+dy[i]*b;
        if(d>scores[i]){scores[i]=d;outline[i].set(a,b,c);}
      }
    }
    return min;
  }
  // When only part of a boot overlaps the next step, find the two points
  // where its footprint crosses the lip and test the vertices on that side.
  // Using the high tread for the entire shoe would leave the heel in the air.
  const edgeA=new Vector3(),edgeB=new Vector3(),midpoint=new Vector3();
  function stepContact(ground,leg,top,sx,sy,dz,settle){
    const height=(x,y)=>top+sx*(probe.x-x)+sy*(probe.y-y);
    let edges=0;
    for(let i=0;i<8&&edges<2;i++){
      const j=(i+1)%8;
      if((floors[i]>=top-.08)===(floors[j]>=top-.08))continue;
      const upper=floors[i]>floors[j]?i:j,lower=upper===i?j:i;
      const edge=edges++?edgeB:edgeA;
      let lo=0,hi=1;
      for(let k=0;k<7;k++){
        const t=(lo+hi)/2;
        midpoint.lerpVectors(outline[lower],outline[upper],t);
        if(sample(ground,midpoint)>=height(midpoint.x,midpoint.y)-.08)hi=t;else lo=t;
      }
      edge.lerpVectors(outline[lower],outline[upper],lo);
    }
    if(edges<2)return dz;
    const x=edgeA.y-edgeB.y,y=edgeB.x-edgeA.x;
    const side=(a,b)=>x*(a-edgeA.x)+y*(b-edgeA.y);
    const high=outline[floors.indexOf(top)];
    const sign=Math.sign(side(high.x,high.y));
    if(!sign)return dz;
    // If only the tip overlaps the next step, tuck the shoe back onto the
    // lower tread. Otherwise give the heel some purchase on the upper one.
    // This small horizontal adjustment is for a standing foot only.
    if(settle&&Math.abs(sx)+Math.abs(sy)<.01&&floors.every(Number.isFinite)){
      const k=sign/Math.hypot(x,y);
      let left=0,right=0;
      for(const v of outline){
        const d=side(v.x,v.y)*k;
        left=Math.min(left,d);right=Math.max(right,d);
      }
      const width=right-left;
      const back=right<width*.34&&right<1.45;
      const shift=back?-right-.09:MathUtils.clamp(width*.74-right,0,1.3);
      leg.shift.set(x*k*shift,y*k*shift,0);
      if(back)return Math.min(...floors)-leg.height;
    }
    for(let j=0;j<leg.points.length*3;j+=3){
      if(side(shoe[j],shoe[j+1])*sign>=0)dz=Math.max(dz,height(shoe[j],shoe[j+1])-shoe[j+2]);
    }
    return dz;
  }
  function support(leg,ground,standing=false){
    const h=footprint(leg),floor=sample(ground,probe);
    leg.height=h;
    let mixed=floor===undefined,dz=mixed?-Infinity:floor-h,top=-Infinity,tx=0,ty=0;
    const n=leg.normal.copy(normal).transformDirection(inv);
    const sx=n.x/n.z,sy=n.y/n.z;
    const plane=floor+sx*probe.x+sy*probe.y;
    for(let i=0;i<8;i++){
      const v=outline[i];
      if(i&&v.equals(outline[i-1])){floors[i]=floors[i-1];continue;}
      const z=sample(ground,v);
      if(z===undefined){floors[i]=-Infinity;continue;}
      if(Math.abs(z+sx*v.x+sy*v.y-plane)>.08)mixed=true;
      // Compare adjoining planes at the same horizontal position, even
      // where a stair flight meets an inclined landing or an open edge.
      normal.transformDirection(inv);
      const a=normal.x/normal.z,b=normal.y/normal.z;
      floors[i]=z+a*(v.x-probe.x)+b*(v.y-probe.y);
      if(floors[i]>top){top=floors[i];tx=a;ty=b;}
      dz=Math.max(dz,z-v.z);
    }
    if(mixed){
      n.copy(up);
      const settle=standing&&Math.abs(h)<.8&&floor!==undefined;
      return settle||top>(floor??-Infinity)+.08?stepContact(ground,leg,top,tx,ty,dz,settle):dz;
    }
    // On a continuous slope use the signed distance of the entire boot
    // to the plane. No per-vertex raycasts are needed.
    if(n.z>.99999)return floor-h;
    for(let j=0;j<leg.points.length*3;j+=3){
      dz=Math.max(dz,plane-sx*shoe[j]-sy*shoe[j+1]-shoe[j+2]);
    }
    return dz;
  }
  function fitTerrain(ground,gait,skill){
    inv.copy(space.matrixWorld).invert();
    space.getWorldQuaternion(spaceRotation);
    let drop=0,uneven=false;
    for(const leg of legs){
      const {i,foot,thigh,shin}=leg;
      leg.active=false;
      if(!leg.points.length||point(foot,ankle).z>17)continue;
      leg.shift.set(0,0,0);
      let dz=support(leg,ground,!skill&&!gait);
      const h=leg.height;
      if(!Number.isFinite(dz))continue;
      const n=leg.normal;
      const changed=Math.abs(h+dz)>.025||n.z<.99999||leg.shift.lengthSq()>0;
      uneven||=changed;
      // Settle a support foot. Preserve the clearance of a running recovery
      // swing, toe-off or high kick, lifting only if it would hit a tread.
      const source=Math.min(point(nativeBones[i+2],probe).z-2.35,point(nativeBones[i+3],probe).z-.15);
      const stance=(1-MathUtils.smoothstep(h,.55,2.2-gait*.9))*(1-MathUtils.smoothstep(source,.8,2.5));
      const planted=Math.max(stance,skill*(1-MathUtils.smoothstep(source,.1,2))*(1-MathUtils.smoothstep(h,3,5)));
      if(n.z<.99999&&planted>0){
        // Tilt the shoe without erasing the roll authored into the strike.
        const angle=Math.acos(MathUtils.clamp(n.z,-1,1));
        turn.identity().slerp(orientation.setFromUnitVectors(up,n),planted*Math.min(1,.57/angle));
        shin.getWorldQuaternion(parent).invert().multiply(spaceRotation);
        foot.quaternion.premultiply(turn.premultiply(parent).multiply(parent.invert()));
        foot.updateMatrixWorld(true);
        dz=support(leg,ground);
        if(!Number.isFinite(dz))continue;
      }
      leg.active=true;
      leg.planted=planted;
      const lift=Math.max(0,h)*(1-planted);
      // The trailing shoe must still clear an uphill tread while running
      // downhill, even when its original lift almost equals the step rise.
      const swing=gait*Math.min(1.85,lift*.4);
      leg.dz=Math.max(dz+swing,(dz+lift)*(1-MathUtils.smoothstep(h,1,5)));
      // Compute the common pelvis descent before bending either leg. The
      // display root is rebuilt from the unmodified pose on every sync.
      point(thigh,hip);point(shin,knee);point(foot,ankle);
      const reach=hip.distanceTo(knee)+knee.distanceTo(ankle)-.05;
      const span=(ankle.x+leg.shift.x-hip.x)**2+(ankle.y+leg.shift.y-hip.y)**2;
      const slack=Math.sqrt(Math.max(0,reach*reach-span));
      drop=Math.max(drop,Math.min(-leg.dz,hip.z-ankle.z-leg.dz-slack,hip.z-kneeClearance-.7));
    }
    if(!uneven)return;
    drop=Math.min(drop,7.6);
    if(drop>0){
      bones[0].position.z-=drop;
      bones[0].updateMatrixWorld(true);
    }
    for(const leg of legs){
      if(!leg.active)continue;
      const floor=sample(ground,point(leg.shin,knee));
      const minKnee=floor===undefined?-Infinity:floor+kneeClearance;
      const move=leg.dz+drop;
      if(Math.abs(move)<.001&&knee.z>=minKnee&&!leg.shift.lengthSq())continue;
      point(leg.foot,ankle);
      const x=ankle.x,y=ankle.y;
      fitLeg(leg,move,minKnee,true,leg.shift);
      // Recheck wide strikes (boot sides also carry shin weights) and
      // changes of stride length. Normal vertical IK keeps the footprint.
      point(leg.foot,ankle);
      if(!skill&&Math.hypot(x-ankle.x,y-ankle.y)<.001)continue;
      let residual=support(leg,ground);
      if(!Number.isFinite(residual))continue;
      if(residual<-.01&&leg.planted>.95){
        fitLeg(leg,residual,minKnee,true);
        residual=support(leg,ground);
      }
      if(residual>.005)fitLeg(leg,residual,minKnee,true);
    }
  }
  return {capture,solve,fitTerrain};
}
