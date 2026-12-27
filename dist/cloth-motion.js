import * as THREE from './vendor/three.module.js';
import {createClothSleeves} from './cloth-sleeves.js?v=cloth-a76167cbe9c2';
import {createClothStreamers} from './cloth-streamers.js?v=cloth-c036ca07f2ca';
import {createClothEdges} from './cloth-edges.js?v=cloth-de0122f51b1b';
import {createWukongCloth} from './cloth-wukong.js?v=cloth-0b398064e428';

// A fitted panel skirt supplies animated collision-safe guides. Simulate only
// deviations from them, so a kick can still open the garment in a single frame.
// Profile dimensions are in bind space (Z up), radii measured on the depth axis.
// Pleated skirts have up to four original influences, including the hip
// and thigh. Drive the existing panels rather than dropping any of them.
const pleats = {
  compact:true, inertia:.62, damping:9.6, recovery:112,
  travel:.265, breeze:.022, flare:.16, trail:.17, ripple:.062, canopy:.14
};
export const clothProfiles = Object.freeze({
  liuxuanche: {
    radius: [2.35, 2.65, 3.08, 3.60, 3.98],
    length: 18.9, aspect: 1.43, inertia: .94, damping: 6.4, recovery: 58,
    travel: .60, breeze: .043, flare: .22,
    trail: .32, ripple: .088, canopy: .26, sleeves: true, streamers: true
  },
  liuhengzhi: {
    radius:[2.95,3.28,3.78,4.12,4.5],
    length:20.6, aspect:1.48, inertia:.87, damping:6.9, recovery:62,
    travel:.55, breeze:.037, flare:.21, trail:.30, ripple:.079, canopy:.23,
    sleeves:'liuhengzhi'
  },
  cizhaoyiseng: {
    radius:[3.94,4.12,4.35,4.4,4.42],
    length:20.6, aspect:1.38, inertia:.74, damping:8.5, recovery:78,
    travel:.40, breeze:.024, flare:.145, trail:.215, ripple:.061, canopy:.17,
    sleeves:'cizhaoyiseng'
  },
  liuruyan: {...pleats, radius:[2.96,4,5.05,5.78],length:9.32,aspect:1.17,
    kick:{maxAngle:1.14,maxOffset:5.45},
    inertia:.83,damping:7.4,recovery:74,travel:.41,trail:.26,canopy:.22,breeze:.036},
  'doujie-new': {...pleats,radius:[2.71,3.37,3.86],length:5.96,aspect:1.38,travel:.315,
    kick:{maxAngle:.88,maxOffset:4.28,crossRelief:.68}},
  doubao: {...pleats,radius:[2.23,3,3.67],length:7.7,aspect:1.4,travel:.34,recovery:94},
  liumu: {...pleats,radius:[2.16,2.55,2.85],length:4.5,aspect:1.5,travel:.235,
    kick:{maxAngle:.72,maxOffset:4.35,thigh:.25,knee:.18,clearanceRamp:.32}},
  liuxingling: {...pleats,radius:[2.68,3.24,3.72],length:4.95,aspect:1.4,travel:.28,
    kick:{maxAngle:.72,maxOffset:4.35,thigh:.07,knee:.10,crossRelief:.68}},
  'liuchao-new': {edges:'train'},
  'lengyan-new': {edges:'tails'},
  'xinghun-new': {edges:'sash',sleeves:'xinghun-new'},
  'liuxi-one': {edges:'shorts'},
  wukong: {tigerSkirt:true}
});

// Keep simulation guides and GPU clearance on the same fitted dimensions.
// A cached skin can be shared by several actors. Never edit its bind data.
export function fitSkirtMotion({skirtRig:rig,skirtCollision:region},profile){
  const fit=profile?.kick;
  if(!fit||!rig||!region)return {rig,region};
  const fitted={...region,maxOffset:fit.maxOffset,highKicks:true,crossRelief:fit.crossRelief};
  if(fit.thigh)fitted.capsules=region.capsules.map((c,i)=>i<2?
    {...c,radius:c.radius+fit.thigh,tipRadius:c.tipRadius+fit.knee}:c);
  if(fit.clearanceRamp&&region.clearanceWeights){
    fitted.clearanceWeights=region.clearanceWeights.map(w=>THREE.MathUtils.smoothstep(w,0,fit.clearanceRamp));
  }
  return {rig:{...rig,maxAngle:fit.maxAngle},region:fitted};
}

const STEP = 1/60, MAX_STEPS = 4;
const clamp = THREE.MathUtils.clamp;

// Remap only the per-instance GPU attributes. Each of two angular weights
// becomes a pair of vertical weights. Leave the mixed waist/body seam pinned.
function bindRows(geometry, first, count, start, rows, top, length, region) {
  const {position,skinIndex,skinWeight}=geometry.attributes;
  const end=region.vertexStart+region.vertexCount;
  for(let i=region.vertexStart;i<end;i++){
    const row=clamp((top-position.getZ(i))*(rows-1)/length,0,rows-1);
    if(row<=0)continue;
    let mixed=false;
    for(let j=0;j<4;j++){
      const b=skinIndex.getComponent(i,j);
      if(skinWeight.getComponent(i,j)>0 && (b<first || b>=first+count || j>1))mixed=true;
    }
    if(mixed)continue;
    const lo=Math.min(rows-2,Math.floor(row)),f=row-lo;
    for(let j=0;j<2;j++){
      const w=skinWeight.getComponent(i,j);
      if(w===0)continue;
      const c=skinIndex.getComponent(i,j)-first;
      skinIndex.setComponent(i,j,lo===0?first+c:start+(lo-1)*count+c);
      skinIndex.setComponent(i,j+2,start+lo*count+c);
      skinWeight.setComponent(i,j,w*(1-f));
      skinWeight.setComponent(i,j+2,w*f);
    }
  }
}

// Structural, shear and two-row bend constraints on a closed strip.
// Compliance is already divided by the square of the fixed timestep.
function makeLinks(cols,rows){
  const links=[];
  function link(i,j,alpha){links.push(i*3,j*3,alpha);}
  for(let r=1;r<rows;r++)for(let c=0;c<cols;c++){
    const i=r*cols+c,j=r*cols+(c+1)%cols;
    link(i,i-cols,.08);
    link(i,j,.34);
    link(i,j-cols,2.45);
    link(j,i-cols,2.45);
    if(r>1)link(i,i-2*cols,2.8);
  }
  return new Float32Array(links);
}

export function createClothMotion({mesh,space,rig,region,firstPanel,profile}){
  if(profile.tigerSkirt)return createWukongCloth({mesh,space});
  if(profile.edges){
    const sleeves=profile.sleeves?createClothSleeves({mesh,space,fit:profile.sleeves}):null;
    return createClothEdges({mesh,space,region,fit:profile.edges,sleeves});
  }
  if(!rig||!region)return null;
  const cols=rig.panels,rows=profile.radius.length,n=cols*rows;
  const base=mesh.skeleton,start=base.bones.length;
  const panels=base.bones.slice(firstPanel,firstPanel+cols);
  const bones=[],bind=[],rest=[],inverses=panels.map(()=>new THREE.Matrix4());
  const heights=rows-1;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const phi=2*Math.PI*c/cols,rad=profile.radius[r];
    rest.push(new THREE.Vector3(Math.cos(phi)*rad*profile.aspect,Math.sin(phi)*rad,-profile.length*r/heights));
    if(!r||profile.compact)continue;
    const b=new THREE.Bone();
    b.name='cloth-'+c+'-'+r;
    panels[c].add(b);
    bones.push(b);
    bind.push(base.boneInverses[firstPanel+c].clone());
  }
  const display=profile.compact?null:new THREE.Skeleton([...base.bones,...bones],[...base.boneInverses,...bind]);
  if(display){
    bindRows(mesh.geometry,firstPanel,cols,start,rows,rig.pivot[2],profile.length,region);
    mesh.skeleton=display;
  }
  const sleeves=profile.sleeves?createClothSleeves({mesh,space,fit:profile.sleeves}):null;
  const streamers=profile.streamers?createClothStreamers({mesh,space,rig,profile,rest,bones,panels}):null;

  // World-space point motion includes translation, yaw and actual waist sway.
  // Float64 keeps small differences accurate far from the scene origin.
  const vectorField=()=>new Float64Array(n*3);
  const last=vectorField(),now=vectorField(),guide=vectorField(),pos=vectorField();
  const velocity=vectorField(),origin=vectorField(),offset=vectorField(),prevOffset=vectorField();
  const equilibrium=vectorField(),direction=new THREE.Vector3(),oldDirection=new THREE.Vector3();
  const center=new THREE.Vector3(),travel=new THREE.Vector3(),radial=new THREE.Vector3();
  const flow=new THREE.Vector3(),targetFlow=new THREE.Vector3();
  const links=makeLinks(cols,rows),lengths=new Float64Array(links.length/3),lambda=new Float64Array(lengths.length);
  const presets=profile.radius.map((_,r)=>{
    const t=r/heights,loose=t*t;
    return {
      t, loose,
      inertia:profile.inertia*t**1.17,
      decay:Math.exp(-STEP*(profile.damping+7*(1-t))),
      restore:STEP*STEP*profile.recovery*(1+5*(1-t)**2),
      reach:profile.travel*t**1.7
    };
  });
  const v=new THREE.Vector3(),axis=new THREE.Vector3(),tangent=new THREE.Vector3();
  const root=new THREE.Vector3(),oldRoot=new THREE.Vector3();
  const twist=new THREE.Quaternion();
  const caps=region.capsules.map(c=>({
    a:base.bones[c.fromBone],b:base.bones[c.toBone],spec:c,
    start:new THREE.Vector3(),delta:new THREE.Vector3(),inv:0,
    lastStart:new THREE.Vector3(),lastDelta:new THREE.Vector3(),
    nextStart:new THREE.Vector3(),nextDelta:new THREE.Vector3()
  }));
  let initialized=false,acc=0,time=0,span=1,spin=0,fall=0,rise=0,still=0;

  // Short skirts can rotate about their original waist anchors. Capture
  // the fitted pose after each rig sync, before applying any cloth motion.
  const panelPose=profile.compact?panels.map(p=>p.quaternion.clone()):null;
  const rotations=panelPose?.map(()=>new THREE.Quaternion());
  function posePanels(){
    for(let c=0;c<cols;c++){
      panels[c].quaternion.copy(panelPose[c]).multiply(rotations[c]);
      panels[c].updateMatrixWorld(true);
    }
  }
  function syncPose(dt){
    for(let c=0;c<cols;c++)panelPose[c].copy(panels[c].quaternion);
    if(!dt&&initialized)posePanels();
  }

  function reset(){
    sleeves?.reset();
    streamers?.reset();
    initialized=false;acc=0;time=0;spin=0;fall=0;rise=0;still=0;
    flow.set(0,0,0);
    velocity.fill(0);offset.fill(0);prevOffset.fill(0);
    if(panelPose){
      for(const rotation of rotations)rotation.identity();
      posePanels();
    }
    for(const b of bones){
      b.position.set(0,0,0);b.quaternion.identity();b.updateMatrixWorld(true);
    }
  }
  function sample(){
    root.setFromMatrixPosition(space.matrixWorld);
    direction.setFromMatrixColumn(space.matrixWorld,0).normalize();
    const scale=v.setFromMatrixScale(space.matrixWorld).x;
    span=scale*profile.length;
    for(let i=0;i<n;i++)v.copy(rest[i]).applyMatrix4(panels[i%cols].matrixWorld).toArray(now,i*3);
    for(const capsule of caps){
      const {a,b,spec,nextStart:start,nextDelta:delta}=capsule;
      start.setFromMatrixPosition(a.matrixWorld);
      delta.setFromMatrixPosition(b.matrixWorld).sub(start);
      start.addScaledVector(delta,spec.start);
      delta.multiplyScalar(spec.end-spec.start);
    }
  }
  function saveSample(){
    last.set(now);oldRoot.copy(root);oldDirection.copy(direction);
    for(const cap of caps){
      cap.lastStart.copy(cap.nextStart);cap.lastDelta.copy(cap.nextDelta);
    }
  }
  function solveLinks(){
    for(let k=0,l=0;k<links.length;k+=3,l++){
      const i=links[k],j=links[k+1],alpha=links[k+2],free=j>=3*cols;
      const x=pos[i]-pos[j],y=pos[i+1]-pos[j+1],z=pos[i+2]-pos[j+2];
      const d=Math.sqrt(x*x+y*y+z*z+1e-14);
      const dl=(lengths[l]-d-alpha*lambda[l])/((free?2:1)+alpha);
      lambda[l]+=dl;
      const s=dl/d;
      pos[i]+=s*x;pos[i+1]+=s*y;pos[i+2]+=s*z;
      if(free){pos[j]-=s*x;pos[j+1]-=s*y;pos[j+2]-=s*z;}
    }
  }
  function contacts(){
    // Conservative capsule pass. The original per-vertex shader remains the
    // final safety net for folds between samples, heels and sloping ground.
    const scale=span/profile.length;
    for(let i=cols*3;i<pos.length;i+=3){
      // Keep a shallow envelope just inside the posed robe. When the front
      // panel trails too far behind the knee, per-vertex pushout alone would
      // create a sharp protrusion. Share that pressure across the column.
      const a=guide[i]-center.x,b=guide[i+2]-center.z;
      const length=Math.sqrt(a*a+b*b+1e-10);
      const gap=(a*(guide[i]-pos[i])+b*(guide[i+2]-pos[i+2]))/length;
      const allowance=span*(.055-.031*Math.max(0,(a*travel.x+b*travel.z)/length));
      if(gap>allowance){
        const push=(gap-allowance)*.72/length;
        pos[i]+=push*a;pos[i+2]+=push*b;
      }
      for(let j=0;j<caps.length;j++){
        const {start,delta,spec,inv}=caps[j];
        const x=pos[i]-start.x,y=pos[i+1]-start.y,z=pos[i+2]-start.z;
        const t=clamp((x*delta.x+y*delta.y+z*delta.z)*inv,0,1);
        const dx=x-t*delta.x,dy=y-t*delta.y,dz=z-t*delta.z;
        const d2=dx*dx+dy*dy+dz*dz;
        const radius=(spec.radius+t*(spec.tipRadius-spec.radius))*scale;
        if(d2>=radius*radius||d2<1e-12)continue;
        const s=radius/Math.sqrt(d2)-1;
        pos[i]+=s*dx;pos[i+1]+=s*dy;pos[i+2]+=s*dz;
      }
    }
  }
  function integrate(f,passes){
    time+=STEP;
    prevOffset.set(offset);
    for(const cap of caps){
      cap.start.lerpVectors(cap.lastStart,cap.nextStart,f);
      cap.delta.lerpVectors(cap.lastDelta,cap.nextDelta,f);
      cap.inv=1/Math.max(1e-10,cap.delta.lengthSq());
    }
    center.set(0,0,0);
    for(let i=0;i<3*cols;i+=3){
      center.x+=last[i]+(now[i]-last[i])*f;
      center.z+=last[i+2]+(now[i+2]-last[i+2])*f;
    }
    center.multiplyScalar(1/cols);
    const speed=flow.length(),airborne=Math.min(1,rise+fall);
    const pressure=Math.min(1,speed+.78*airborne+.65*spin);
    for(let r=0;r<rows;r++){
      const {inertia,decay,restore,t,loose}=presets[r];
      // The waistband is fixed. Draft and the moving fold that follows a
      // footfall reach the free edge later than the middle of the robe.
      const phase=time*5.1-3.9*t;
      const wind=profile.breeze*(Math.sin(2.3*time-2.1*t)+.48*Math.sin(3.8*time-3.2*t));
      const sideWave=Math.sin(phase)+.37*Math.sin(1.9*phase+1.25);
      const reach=span*loose;
      for(let c=0;c<cols;c++){
        const j=3*(r*cols+c);
        radial.set(last[j]+(now[j]-last[j])*f-center.x,0,last[j+2]+(now[j+2]-last[j+2])*f-center.z);
        // The knee may have raised a panel almost horizontally already.
        // Leave slack for a moving crest instead of inflating a flat disk.
        const taut=THREE.MathUtils.smoothstep(radial.length()/span,.35+.16*t,.43+.49*t);
        radial.normalize();
        const phi=c*Math.PI*2/cols;
        const along=radial.dot(flow),lee=Math.max(0,-along);
        const fold=Math.sin(3*phi-phase*1.54)+.48*Math.sin(2*phi+phase);
        const ripple=profile.ripple*pressure*fold;
        // A closed robe catches air on the descent. Lift follows the
        // outward swing in an arc. Keep the front close to the shins and
        // bend the train further back where it can move freely.
        const opening=(profile.flare*spin+profile.canopy*(fall+.43*rise))*(1-.73*taut);
        const billow=opening*(1+.2*fold)+.06*speed+ripple;
        const trail=profile.trail*(1-.74*Math.max(0,along)-.29*Math.abs(along))*(1-.46*taut);
        const drift=sideWave*(.17*speed+.063*airborne);
        const dx=radial.x*billow+wind-flow.x*trail+flow.z*drift;
        const dz=radial.z*billow-flow.z*trail-flow.x*drift;
        const lift=(.43*opening+.07*speed+.115*lee)*(1+.31*fold)
          +.046*airborne+.10*pressure*Math.sin(2*phi-phase*1.1)
          -.11*taut*airborne*t;
        // On the windward side, the shin must push a whole panel forward
        // before a single vertex catches on the knee.
        const leading=Math.max(0,radial.dot(travel));
        for(let i=j;i<j+3;i++){
          const target=last[i]+(now[i]-last[i])*f;
          const dr=(target-guide[i])*inertia*(i===j+1 ? .38 : 1-.74*leading);
          const airForce=reach*(i===j+1 ? lift : i===j ? dx : dz);
          // Store velocity in distance per fixed tick. A moving target passes
          // part of its displacement to the free cloth, retaining momentum.
          origin[i]=target+offset[i]-dr;
          pos[i]=origin[i]+velocity[i]*decay+(airForce-offset[i])*restore;
          guide[i]=target;
          equilibrium[i]=target+airForce;
        }
      }
    }
    // Pre-strain from the fitted pose keeps the authored silhouette during
    // wide stances. Only motion relative to this changing shape is constrained.
    lambda.fill(0);
    for(let k=0,l=0;k<links.length;k+=3,l++){
      const i=links[k],j=links[k+1];
      const x=equilibrium[i]-equilibrium[j],y=equilibrium[i+1]-equilibrium[j+1],z=equilibrium[i+2]-equilibrium[j+2];
      lengths[l]=Math.sqrt(x*x+y*y+z*z);
    }
    for(let pass=0;pass<passes;pass++){solveLinks();contacts();}
    for(let r=1;r<rows;r++){
      const limit=presets[r].reach*span;
      for(let i=r*cols*3;i<(r+1)*cols*3;i+=3){
        // Tether each point to its own belt anchor. A folded row may curve
        // freely, but cannot keep stretching when knees and airflow coincide.
        const anchor=i%(3*cols);
        const dx=pos[i]-guide[anchor],dy=pos[i+1]-guide[anchor+1],dz=pos[i+2]-guide[anchor+2];
        const length=span*(r/heights)*1.095;
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2>length*length){
          const pull=1-length/Math.sqrt(d2);
          pos[i]-=dx*pull;pos[i+1]-=dy*pull;pos[i+2]-=dz*pull;
        }
        const x=pos[i]-guide[i],y=pos[i+1]-guide[i+1],z=pos[i+2]-guide[i+2];
        const reduction=Math.min(1,limit/Math.sqrt(x*x+1.65*y*y+z*z+1e-14));
        for(let k=i;k<i+3;k++){
          const a=(pos[k]-guide[k])*reduction;
          velocity[k]=clamp(a+guide[k]-origin[k],-span*.085,span*.085);
          offset[k]=a;
        }
      }
    }
  }

  const local=rest.map(()=>new THREE.Vector3());
  const sweep=new THREE.Quaternion(),side=new THREE.Vector3(),lateral=new THREE.Vector3();
  const curve=rest.map(()=>new THREE.Vector3());
  function apply(alpha,weight){
    // Convert world displacements back through the parent panel, including
    // its nonuniform kick scale. Rotate normals with the curve about each row.
    for(let c=0;c<cols;c++)inverses[c].copy(panels[c].matrixWorld).invert();
    for(let j=cols;j<n;j++){
      const i=j*3,m=inverses[j%cols].elements;
      const x=prevOffset[i]+alpha*(offset[i]-prevOffset[i]);
      const y=prevOffset[i+1]+alpha*(offset[i+1]-prevOffset[i+1]);
      const z=prevOffset[i+2]+alpha*(offset[i+2]-prevOffset[i+2]);
      curve[j].set(x,y,z).multiplyScalar(weight);
      local[j].set(m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z).multiplyScalar(weight);
    }
    if(panelPose){
      // Use both the moving fold and the tip. The waist remains pinned and
      // the existing skin weights fade the motion into the fitted bodice.
      for(let c=0;c<cols;c++){
        const end=n-cols+c;
        axis.copy(rest[end]).normalize();
        tangent.copy(rest[end]).addScaledVector(local[end],.85)
          .addScaledVector(local[end-cols],.3).normalize();
        rotations[c].setFromUnitVectors(axis,tangent);
      }
      posePanels();
      return;
    }
    for(let j=cols;j<n;j++){
      const next=j+cols<n?j+cols:j,b=bones[j-cols];
      axis.subVectors(rest[next],rest[j-cols]);
      tangent.subVectors(local[next],local[j-cols]).add(axis).normalize();
      twist.setFromUnitVectors(axis.normalize(),tangent);
      b.quaternion.identity().slerp(twist,.55);
      // Also rotate across a fold. Linear skinning then interpolates two
      // gently curved patches instead of drawing a crease at every column.
      const col=j%cols,left=col===0?j+cols-1:j-1,right=col===cols-1?j-cols+1:j+1;
      side.subVectors(rest[right],rest[left]);
      v.subVectors(curve[right],curve[left]);
      const m=inverses[col].elements;
      lateral.set(m[0]*v.x+m[4]*v.y+m[8]*v.z,m[1]*v.x+m[5]*v.y+m[9]*v.z,m[2]*v.x+m[6]*v.y+m[10]*v.z).add(side).normalize();
      side.normalize().applyQuaternion(b.quaternion);
      sweep.setFromUnitVectors(side,lateral);
      b.quaternion.premultiply(twist.identity().slerp(sweep,.43));
      b.position.copy(rest[j]).add(local[j]).sub(v.copy(rest[j]).applyQuaternion(b.quaternion));
      b.updateMatrixWorld(true);
    }
  }
  function update(dt,{clothCamera,clothLow,clothReset}={}){
    if(!(dt>0))return;
    // Only NPCs receive a camera. Reduce constraint passes with distance and
    // blend to the original panel rig before dropping the simulation.
    let weight=1;
    if(clothCamera){
      const distance=v.setFromMatrixPosition(space.matrixWorld).distanceTo(clothCamera.position);
      weight=1-THREE.MathUtils.smoothstep(distance,clothLow?10:20,clothLow?16:30);
      if(!weight){if(initialized)reset();return;}
    }
    sample();
    const low=clothLow||weight<1;
    if(!initialized||clothReset||dt>.12||root.distanceToSquared(oldRoot)>span*span*.8){
      if(initialized)reset();
      initialized=true;guide.set(now);saveSample();
      sleeves?.update(STEP,weight,low);
      streamers?.update(STEP,weight,low);
      return;
    }
    const elapsed=Math.min(dt,STEP*MAX_STEPS);
    if(panelPose){
      // The short, fitted hems come to rest with their guide. Decay the
      // remaining folds after the last step, including a turn in place.
      let movement=0;
      for(let i=3*(n-cols);i<now.length;i++)movement+=(now[i]-last[i])**2;
      const moving=movement>cols*(span*dt*.04)**2;
      if(still>=.68&&!moving){saveSample();return;}
      still=moving?0:still+elapsed;
      if(still>=.68){
        reset();initialized=true;still=.68;
        guide.set(now);saveSample();
        return;
      }
      weight*=1-THREE.MathUtils.smoothstep(still,.26,.68);
    }
    const speed=direction.distanceTo(oldDirection)/dt;
    const targetSpin=clamp(speed*speed/27,0,1);
    const vertical=(root.y-oldRoot.y)/(span*dt);
    const targetFall=THREE.MathUtils.smoothstep(-vertical,.6,7);
    const targetRise=THREE.MathUtils.smoothstep(vertical,.6,7);
    travel.subVectors(root,oldRoot);travel.y=0;
    const groundSpeed=travel.length()/Math.max(1e-6,span*dt);
    // Walking produces a visible draft; faster movement eventually saturates.
    targetFlow.copy(travel).normalize().multiplyScalar(groundSpeed/(groundSpeed+.28));
    travel.multiplyScalar(1/Math.max(1e-6,travel.length(),span*dt*3));
    acc+=elapsed;
    while(acc+1e-10>=STEP){
      acc=Math.max(0,acc-STEP);
      spin+=(targetSpin-spin)*(targetSpin>spin ? .25 : .088);
      rise+=(targetRise-rise)*(targetRise>rise ? .17 : .064);
      fall+=(targetFall-fall)*(targetFall>fall ? .21 : .086);
      flow.lerp(targetFlow,.145);
      integrate(clamp(1-acc/elapsed,0,1),low ? 2 : 4);
    }
    saveSample();
    apply(acc/STEP,weight);
    sleeves?.update(elapsed,weight,low);
    // Both ribbons use this frame's deformed skirt as their contact surface.
    streamers?.update(elapsed,weight,low);
  }
  const parts=Object.freeze({robe:n,sleeves:sleeves?.points??0,streamers:streamers?.points??0});
  return {points:n+parts.sleeves+parts.streamers,parts,update,reset,syncPose:panelPose?syncPose:null,dispose(){
    streamers?.dispose();
    sleeves?.dispose();
    for(const b of bones)b.removeFromParent();
    display?.dispose();
  }};
}
