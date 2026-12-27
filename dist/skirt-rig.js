import * as THREE from './vendor/three.module.js';
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
export function validateSkirtRig(spec,nativeCount=30){
  if(!spec)return 0;
  if(spec.schema!==1||!Number.isInteger(spec.panels)||spec.panels<6||spec.panels>16||!Number.isInteger(spec.pelvis)||spec.pelvis<0||spec.pelvis>=nativeCount||!vec(spec.pivot)||!Number.isFinite(spec.maxAngle)||spec.maxAngle<=0||spec.maxAngle>1.5||!Number.isFinite(spec.restFlare)||spec.restFlare<0||spec.restFlare>.6||!Array.isArray(spec.legs)||spec.legs.length!==2||spec.legs.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(i=>!Number.isInteger(i)||i<0||i>=nativeCount)))throw new Error('Invalid skirt panel rig');
  if(spec.maxLegTilt!==undefined&&(!Number.isFinite(spec.maxLegTilt)||spec.maxLegTilt<.8||spec.maxLegTilt>1.5))throw new Error('Invalid skirt leg tilt');
  if(spec.bellSkirt!==undefined&&(typeof spec.bellSkirt!=='boolean'||(spec.bellSkirt&&!spec.heelClearance)))throw new Error('Invalid bell skirt setting');
  if(spec.armClearance!==undefined&&(!Array.isArray(spec.armClearance)||spec.armClearance.length!==2||
    spec.armClearance.some(a=>!Array.isArray(a)||a.length!==5||a.slice(0,3).some(i=>!Number.isInteger(i)||i<0||i>=nativeCount)||![1,-1].includes(a[3])||!vec(a[4]))))throw new Error('Invalid skirt arm clearance');
  const robe=spec.longRobe;
  if(robe!==undefined&&(!Array.isArray(robe?.ankles)||robe.ankles.length!==2||
    robe.ankles.some(i=>!Number.isInteger(i)||i<0||i>=nativeCount)||
    ![robe.length,robe.clearance,robe.aspect].every(v=>Number.isFinite(v)&&v>0)))throw new Error('Invalid long robe setting');
  const heel=spec.heelClearance;
  if(heel!==undefined&&(!Number.isFinite(heel?.limit)||!Array.isArray(heel.ankles)||heel.ankles.length!==2||
    heel.ankles.some(i=>!Number.isInteger(i)||i<0||i>=nativeCount)))throw new Error('Invalid heel clearance');
  if(spec.returnTime!==undefined&&(!Number.isFinite(spec.returnTime)||spec.returnTime<=0||spec.returnTime>.4))throw new Error('Invalid skirt return time');
  if(spec.sleeves!==undefined&&(!Array.isArray(spec.sleeves)||spec.sleeves.length!==2||
    spec.sleeves.some(chain=>!Array.isArray(chain)||chain.length!==3||new Set(chain).size!==3||
      chain.some(i=>!Number.isInteger(i)||i<0||i>=nativeCount))))throw new Error('Invalid sleeve anchors');
  return spec.panels+(spec.sleeves?.length||0)*3;
}
// Keep the visible forearms outside the moving skirt. Work in the pelvis
// frame so an identical pose gives the same correction at any world heading.
function createArmClearance(spec,bones,legs,baseSkeleton){
  const arms=spec.armClearance;
  if(!arms)return null;
  for(const [upper,elbow,wrist] of arms){
    if(bones[wrist].parent!==bones[elbow]||bones[elbow].parent!==bones[upper])throw new Error('Invalid display arm chain');
  }
  const hips=legs.map(()=>new THREE.Vector3());
  // The palm can bend independently of the forearm. Include its centre
  // at the authored rotation in each pass.
  const offsets=arms.map(([,,w,,centre])=>new THREE.Vector3().fromArray(centre)
    .applyMatrix4(baseSkeleton.boneInverses[w]));
  const palmOffset=new THREE.Vector3();
  const shoulder=new THREE.Vector3(),elbow=new THREE.Vector3(),wrist=new THREE.Vector3();
  const p=new THREE.Vector3(),d=new THREE.Vector3(),best=new THREE.Vector3();
  const axis=new THREE.Vector3(),arm=new THREE.Vector3(),correction=new THREE.Quaternion();
  const world=new THREE.Matrix4(),parent=new THREE.Quaternion(),hand=new THREE.Quaternion();
  const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
  const opposite=new THREE.Line3(),contactPoint=new THREE.Vector3();
  const hemPoint=new THREE.Vector3();
  return (inverse,angles,toHem,hemTurn)=>{
    world.copy(inverse).invert();
    spec.legs.forEach(([thigh],k)=>bones[thigh].getWorldPosition(hips[k]).applyMatrix4(inverse));
    for(let index=0;index<arms.length;index++){
      const [u,e,w,side]=arms[index];
      const upper=bones[u];
      if(spec.bellSkirt&&side>0){
        const other=arms[1-index];
        bones[other[0]].getWorldPosition(opposite.start).applyMatrix4(inverse);
        bones[other[1]].getWorldPosition(opposite.end).applyMatrix4(inverse);
      }
      upper.getWorldPosition(shoulder).applyMatrix4(inverse);
      bones[w].getWorldQuaternion(hand);
      bones[w].getWorldPosition(wrist).applyMatrix4(inverse);
      palmOffset.copy(offsets[index]).applyMatrix4(bones[w].matrixWorld).applyMatrix4(inverse).sub(wrist);
      // Allow the free arm more travel than the sword arm.
      const limit=side>0 ? .67 : .57;
      let moved=false,total=0;
      for(let pass=0;pass<4;pass++){
        bones[e].getWorldPosition(elbow).applyMatrix4(inverse);
        bones[w].getWorldPosition(wrist).applyMatrix4(inverse);
        let largest=0;best.set(0,0,0);
        for(let i=-2;i<=(spec.bellSkirt ? 9 : 7);i++){
          if(i<0)p.lerpVectors(elbow,shoulder,-i*.2);
          else if(i>5)p.copy(wrist).addScaledVector(palmOffset,(i-5)*.68);
          else p.lerpVectors(elbow,wrist,i*.2);
          // Clear the crossing elbow during two-arm blocks and wind-ups.
          if(spec.bellSkirt&&side>0&&i>=5&&i<=7){
            opposite.closestPointToPoint(p,true,contactPoint);
            d.subVectors(p,contactPoint);
            const gap=1.83-d.length();
            if(gap>0){
              arm.subVectors(p,shoulder);
              const turn=gap/Math.max(arm.length(),3);
              axis.crossVectors(arm,d);
              if(axis.lengthSq()>1e-6){
                best.addScaledVector(axis.normalize(),turn*turn);
                largest=Math.max(largest,turn);
              }
            }
          }
          if(p.z>27.3||p.z<(spec.bellSkirt ? 13.45 : 16.6))continue;
          const dz=THREE.MathUtils.clamp(26.4-p.z,0,9);
          const width=3.16+(spec.bellSkirt ? .35 : .29)*dz,depth=2.1+(spec.bellSkirt ? .28 : .22)*dz;
          const x=p.x/width,y=(p.y-spec.pivot[1])/depth;
          const contact=(spec.bellSkirt ? smooth(13.45,16.35,p.z) : smooth(16.6,18.5,p.z))*(1-smooth(26.15,27.3,p.z));
          const margin=i>=5 ? (spec.bellSkirt ? 1.44 : 1.04) : i<=0 ? 1.33 : 1.02;
          let push=(margin+(1-Math.hypot(x,y))*depth)*contact;
          d.set(x/width,y/depth,0).normalize();
          // The raised panel also has to clear the near thigh.
          for(let k=0;k<legs.length;k++){
            const l=legs[k],ox=p.x-hips[k].x,oy=p.y-hips[k].y,oz=p.z-hips[k].z;
            // Estimate the panel flare along this radial direction, including
            // raised fabric spanning the gap between two moving thighs.
            const reach=Math.hypot(p.x,p.y-spec.pivot[1]);
            const radial=(l.x*p.x+l.y*(p.y-spec.pivot[1]))/Math.max(.01,reach);
            if(radial>0){
              const lift=Math.max(0,Math.atan2(radial,-l.z)-spec.restFlare);
              const along=Math.min(7.7,Math.max(0,spec.pivot[2]-p.z));
              const extent=Math.min(3.15+along*(.22+Math.tan(lift)),4.55+4.25*Math.sin(lift));
              const gap=(extent+margin-reach+.47)*contact*smooth(0,.36,lift);
              if(gap>push){push=gap;d.set(p.x,p.y-spec.pivot[1],0).normalize();}
            }
            const t=THREE.MathUtils.clamp((ox*l.x+oy*l.y+oz*l.z)/Math.max(1e-8,l.lengthSq()),0,.79);
            const dx=ox-l.x*t,dy=oy-l.y*t,dz=oz-l.z*t;
            const penetration=(2.62-.8*t+margin-Math.hypot(dx,dy,dz))*contact;
            if(penetration>push){push=penetration;d.set(dx,dy,dz).normalize();}
          }
          if(spec.bellSkirt&&i>=3){
            // Compare the hand with the current lifted cloth in panel space.
            // Include the release lag during a change of direction.
            hemPoint.set(p.x-spec.pivot[0],p.y-spec.pivot[1],p.z-spec.pivot[2]);
            if(toHem)hemPoint.applyQuaternion(toHem);
            const {x,y}=hemPoint,drop=-hemPoint.z;
            const r=Math.max(.001,Math.hypot(x,y));
            const azimuth=Math.atan2(y,x)*angles.length/(2*Math.PI)+angles.length;
            const panel=Math.floor(azimuth);
            const tilt=THREE.MathUtils.lerp(angles[panel%angles.length],angles[(panel+1)%angles.length],azimuth-panel);
            const sn=Math.sin(tilt),cs=Math.cos(tilt);
            const length=r*sn+drop*cs;
            const edge=3.28+.89*Math.abs(x)/r+.26*length;
            const near=smooth(-1.2,1.5,length)*(1-smooth(9.95,11.5,length))*smooth(0,.24,tilt);
            const gap=(edge+margin-(r*cs-drop*sn))*near;
            if(gap>push){
              push=gap;
              d.set(x/r*cs,y/r*cs,sn);
              if(toHem)d.applyQuaternion(hemTurn);
            }
          }
          if(push<=0)continue;
          arm.subVectors(p,shoulder);
          const angle=push/Math.max(arm.length(),3);
          d.x+=side*.08;
          axis.crossVectors(arm,d);
          // Combine contacts so sliding across two panels won't switch
          // the shoulder rotation abruptly between competing directions.
          if(axis.lengthSq()>1e-6){
            best.addScaledVector(axis.normalize(),angle*angle);
            largest=Math.max(largest,angle);
          }
        }
        if(best.lengthSq()<1e-12||largest<.001||total>=limit)break;
        const angle=Math.min(largest*1.12,limit-total);total+=angle;
        best.transformDirection(world);
        upper.parent.getWorldQuaternion(parent).invert();
        best.applyQuaternion(parent);
        upper.quaternion.premultiply(correction.setFromAxisAngle(best,angle));
        upper.updateMatrixWorld(true);moved=true;
      }
      // Keep the authored hand rotation and weapon direction.
      if(moved){
        bones[w].parent.getWorldQuaternion(parent).invert();
        bones[w].quaternion.copy(parent).multiply(hand);
        bones[w].updateMatrixWorld(true);
      }
    }
  };
}

// A tucked jump brings the shoes together even when both knees clear the
// hem. Keep the feet on their own side of one another in the pelvis frame.
// Rotate the visual joints only. Bone lengths and animation sockets stay fixed.
function createLegClearance(spec,bones){
  const joints=spec.legs.map(([thigh,knee],i)=>{
    const ankle=spec.heelClearance.ankles[i];
    const toe=bones.findIndex(bone=>bone.parent===bones[ankle]);
    if(toe<0||bones[ankle].parent!==bones[knee]||bones[knee].parent!==bones[thigh])throw new Error('Invalid display leg chain');
    return [thigh,knee,ankle,toe];
  });
  const points=joints.map(chain=>chain.map(()=>new THREE.Vector3()));
  const world=new THREE.Matrix4(),parent=new THREE.Quaternion(),turn=new THREE.Quaternion();
  const start=new THREE.Vector3(),end=new THREE.Vector3();
  function widen(level,amount){
    for(let i=0;i<2;i++){
      const joint=bones[joints[i][level]];
      start.subVectors(points[i][level+1],points[i][level]);
      const length=start.length(),yz=Math.hypot(start.y,start.z);
      const x=THREE.MathUtils.clamp(start.x+(i===0 ? .5 : -.5)*amount,-.98*length,.98*length);
      end.copy(start).multiplyScalar(Math.sqrt(length*length-x*x)/Math.max(.001,yz));
      end.x=x;
      joint.parent.getWorldQuaternion(parent).invert();
      start.transformDirection(world).applyQuaternion(parent);
      end.transformDirection(world).applyQuaternion(parent);
      joint.quaternion.premultiply(turn.setFromUnitVectors(start,end));
      joint.updateMatrixWorld(true);
    }
  }
  return inverse=>{
    world.copy(inverse).invert();
    let tucked=0;
    for(let pass=0;pass<4;pass++){
      for(let i=0;i<2;i++)for(let j=0;j<4;j++){
        bones[joints[i][j]].getWorldPosition(points[i][j]).applyMatrix4(inverse);
      }
      const [l,r]=points;
      if(pass===0){
        // Keep the initial tuck factor throughout the solve. Recomputing it
        // after a correction can make a spinning kick snap across the midline.
        tucked=THREE.MathUtils.smoothstep(Math.min(l[2].z,r[2].z),4.1,7.2)
          *(1-THREE.MathUtils.smoothstep(Math.abs(l[2].y-r[2].y),6.8,12.2));
      }
      const kneeGap=2.68-(l[1].x-r[1].x);
      if(pass===0&&kneeGap>0){
        const lateral=Math.hypot(l[1].y-r[1].y,l[1].z-r[1].z);
        if(lateral<3.5){
          widen(0,Math.min(kneeGap,2.8)*(1-THREE.MathUtils.smoothstep(lateral,1.4,3.5)));
          continue;
        }
      }
      let gap=0;
      for(let i=2;i<=3;i++)for(let j=2;j<=3;j++){
        const span=Math.hypot(l[i].y-r[j].y,l[i].z-r[j].z);
        const proximity=Math.max(tucked,1-THREE.MathUtils.smoothstep(span,2.16,4.18));
        const need=((i===2&&j===2 ? 2.96 : 2.68)-(l[i].x-r[j].x))*proximity;
        gap=Math.max(gap,need);
      }
      if(gap<.001)break;
      widen(1,Math.min(gap,4.2));
    }
  };
}

// Each drape spans three anchors along the animated arm. Only the loose
// fabric uses these frames. Cuffs, hands and weapon attachments keep their pose.
function createSleeves(spec,bones,base,space){
  const points=[],inverses=[],chains=[];
  const inv=new THREE.Matrix4(),gravity=new THREE.Vector3(),out=new THREE.Vector3();
  const chest=new THREE.Vector3(),drop=new THREE.Vector3(),down=new THREE.Vector3(0,0,-1);
  const pelvisSide=new THREE.Vector3(),pelvis=new THREE.Matrix4();
  const thighs=spec.legs.map(()=>new THREE.Line3());
  const point=new THREE.Vector3(),closest=new THREE.Vector3(),push=new THREE.Vector3();
  for(const indices of spec.sleeves){
    const joints=indices.map(i=>bones[i]);
    const rest=indices.map(i=>new THREE.Vector3().setFromMatrixPosition(base.boneInverses[i].clone().invert()));
    const anchors=[];
    for(let j=0;j<3;j++){
      const t=[.54,1,1.80][j],a=Math.min(1,Math.floor(t)),f=t-a;
      const origin=rest[a].clone().lerp(rest[a+1],f);
      const bone=new THREE.Bone();
      bone.name='sleeve_'+indices[0]+'_'+j;
      space.add(bone);
      points.push(bone);
      inverses.push(new THREE.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z));
      anchors.push({origin,bone,a,f});
    }
    chains.push({anchors,joints,side:Math.sign(rest[0].x),positions:rest.map(()=>new THREE.Vector3())});
  }
  function sync(rest){
    inv.copy(space.matrixWorld).invert();
    gravity.set(0,-1,0).transformDirection(inv);
    pelvis.multiplyMatrices(inv,bones[spec.pelvis].matrixWorld).multiply(base.boneInverses[spec.pelvis]);
    pelvisSide.set(1,0,0).transformDirection(pelvis);
    spec.legs.forEach(([hip,knee],i)=>{
      bones[hip].getWorldPosition(thighs[i].start).applyMatrix4(inv);
      bones[knee].getWorldPosition(thighs[i].end).applyMatrix4(inv);
    });
    for(const {anchors,joints,positions,side} of chains){
      joints.forEach((joint,j)=>joint.getWorldPosition(positions[j]).applyMatrix4(inv));
      chest.copy(positions[0]).addScaledVector(pelvisSide,-side*2.7);
      for(const {origin,bone,a,f} of anchors){
        if(rest){
          bone.position.copy(origin);
          bone.quaternion.identity();
        }else{
          bone.position.copy(positions[a]).lerp(positions[a+1],f);
          // Push away from the torso when a bent elbow approaches the waist.
          out.subVectors(bone.position,chest);
          out.addScaledVector(gravity,-out.dot(gravity));
          const near=1-THREE.MathUtils.smoothstep(out.length(),3.5,7);
          out.addScaledVector(pelvisSide,side*1.5).normalize();
          drop.copy(gravity).addScaledVector(out,.29+.92*near).normalize();
          bone.quaternion.setFromUnitVectors(down,drop);
          bone.position.addScaledVector(out,.18+near*.55);
          // Steer the hanging fold clear of a raised knee without moving the wrist.
          push.set(0,0,0);
          for(const leg of thighs){
            for(let d=1;d<=8;d++){
              point.copy(bone.position).addScaledVector(drop,d);
              const t=leg.closestPointToPointParameter(point,true);
              point.sub(leg.at(t,closest));
              const distance=point.length(),gap=3.8-.4*t-distance;
              if(gap>0&&distance>1e-5)push.addScaledVector(point,gap/(distance*5.4));
            }
          }
          bone.position.add(push.clampLength(0,1.15));
        }
        bone.updateMatrixWorld(true);
      }
    }
  }
  return {points,inverses,sync,dispose(){for(const p of points)p.removeFromParent();}};
}

// A small set of display bones lifts the skirt panels with each thigh. The
// original combat skeleton is never altered and source-rest viewing is exact.
export function createSkirtRig({spec,bones,baseSkeleton,meshSpace,restPose=()=>false,footing,stride,strideWeight,hemZ}){
  validateSkirtRig(spec,bones.length);
  const pivot=new THREE.Vector3().fromArray(spec.pivot),restWorld=new THREE.Matrix4().makeTranslation(...spec.pivot),panels=[],restLocal=new THREE.Matrix4().multiplyMatrices(baseSkeleton.boneInverses[spec.pelvis],restWorld);
  const baseRotation=new THREE.Quaternion(),position=new THREE.Vector3(),scale=new THREE.Vector3();restLocal.decompose(position,baseRotation,scale);
  for(let i=0;i<spec.panels;i++){const b=new THREE.Bone();b.name='skirt-panel_'+i;b.position.copy(position);b.quaternion.copy(baseRotation);bones[spec.pelvis].add(b);panels.push(b);}
  const sleeves=spec.sleeves?createSleeves(spec,bones,baseSkeleton,meshSpace):null;
  const skeleton=new THREE.Skeleton([...bones,...panels,...(sleeves?.points||[])],
    [...baseSkeleton.boneInverses.map(m=>m.clone()),...panels.map(()=>restWorld.clone().invert()),...(sleeves?.inverses||[])]);
  const held=new Float64Array(panels.length);
  // Test the upper shin and the shoe as well as the thigh. A high back
  // kick can pass the hem before a local vertex projection sees contact.
  const lift=new Float64Array(panels.length),sample=new THREE.Vector3();
  // The waist follows pelvis yaw, but the weighted hem trails it. Sample
  // contact in that same partially stabilized frame to keep the back of
  // the skirt over the kicking leg rather than over the opposite hip.
  const hemTurn=new THREE.Quaternion(),toHem=new THREE.Quaternion();
  const demands=new Float64Array(panels.length);
  // An ankle-length robe can catch the heel well after it has cleared the
  // thigh. Work in a partially upright frame so leaning over doesn't invert
  // the train. Keep upside-down acrobatics in the actor's own frame.
  function liftRobe(gait){
    const conf=spec.longRobe;
    axis.set(0,0,1);
    // Read the native vertical in pelvis coordinates. Use the existing
    // world-to-pelvis transform for the leg samples below.
    sample.copy(axis).transformDirection(meshSpace.matrixWorld).transformDirection(inverse);
    // In a high kick the pelvis is nearly sideways. Follow that rotation
    // at the waist, otherwise the boot emerges through the middle of a panel.
    let kick=0;
    for(const index of conf.ankles){
      bones[index].getWorldPosition(a).applyMatrix4(inverse).sub(pivot);
      kick=Math.max(kick,THREE.MathUtils.smoothstep(a.dot(sample)/conf.length,.06,.55));
    }
    const upright=THREE.MathUtils.smoothstep(sample.z,-.1,.7)*(1-kick);
    rotation.setFromUnitVectors(axis,sample);
    hemTurn.identity().slerp(rotation,upright*.86);
    toHem.copy(hemTurn).invert();
    demands.fill(0);
    for(let j=0;j<spec.legs.length;j++){
      bones[spec.legs[j][1]].getWorldPosition(a).applyMatrix4(inverse);
      bones[conf.ankles[j]].getWorldPosition(b).applyMatrix4(inverse);
      for(let k=0;k<=4;k++){
        sample.lerpVectors(a,b,k/4).sub(pivot).applyQuaternion(toHem);
        const radius=Math.hypot(sample.x,sample.y),reach=sample.length();
        if(radius<.01)continue;
        const contact=1-THREE.MathUtils.smoothstep(reach,conf.length,conf.length+3);
        const margin=conf.clearance*(.88+k*.045);
        // The robe is wider across the hips. Subtract the space already
        // available at this height before asking a panel to open.
        const width=radius/Math.hypot(sample.x/conf.aspect,sample.y);
        const flare=width*(spec.restFlare+.095*(1-k/4));
        const high=kick*THREE.MathUtils.smoothstep(sample.z/reach,-.68,.15);
        const angle=Math.min(spec.maxAngle+.42*high,Math.atan2(radius,-sample.z)-flare+Math.asin(Math.min(1,margin/reach))+.20*high)*contact;
        if(angle<=0)continue;
        for(let i=0;i<panels.length;i++){
          const theta=i*Math.PI*2/panels.length,x=Math.cos(theta),y=Math.sin(theta)/conf.aspect;
          const dot=Math.max(0,(x*sample.x+y*sample.y)/(radius*Math.hypot(x,y)));
          demands[i]=Math.max(demands[i],angle*dot*Math.sqrt(dot+high*(1-dot)));
        }
      }
    }
    for(let i=0;i<panels.length;i++){
      const y=Math.sin(i*Math.PI*2/panels.length);
      demands[i]=Math.max(demands[i],gait*(.08+.47*Math.max(0,y)));
    }
    return kick;
  }
  function liftPanels(run){
    if(run>0){
      hemTurn.setFromRotationMatrix(delta);
      toHem.identity().slerp(hemTurn,.65*run);
      hemTurn.copy(toHem).invert();
    }
    lift.fill(0);
    for(let j=0;j<spec.legs.length;j++){
      bones[spec.legs[j][1]].getWorldPosition(a).applyMatrix4(inverse);
      bones[spec.heelClearance.ankles[j]].getWorldPosition(b).applyMatrix4(inverse);
      for(let k=run>0?0:1;k<=8;k++){
        sample.lerpVectors(a,b,k/8).sub(pivot);
        if(run>0)sample.applyQuaternion(toHem);
        const radius=Math.hypot(sample.x,sample.y),reach=sample.length();
        if(radius<.01||reach>13.2)continue;
        const contact=1-THREE.MathUtils.smoothstep(reach,10.7,13.2);
        // Account for the shoe extending past the ankle in a tucked kick.
        const margin=1.70+.24*Math.max(0,k-6);
        // Allow a little more room behind the trailing heel as the
        // load is shared with neighbouring panels below.
        const backMargin=.03*run*(1+sample.y/radius);
        const angle=Math.min(.96,Math.atan2(radius,-sample.z)-.375+backMargin+Math.asin(Math.min(1,margin/reach)))*contact;
        if(angle<=0)continue;
        for(let i=0;i<panels.length;i++){
          const theta=i*Math.PI*2/panels.length;
          const along=Math.max(0,(Math.cos(theta)*sample.x+Math.sin(theta)*sample.y)/radius);
          lift[i]=Math.max(lift[i],angle*along*Math.sqrt(along)*(k===0?run:1));
        }
      }
    }
  }
  let initialized=false;
  function reset(){held.fill(0);initialized=false;}
  const delta=new THREE.Matrix4(),inverse=new THREE.Matrix4(),a=new THREE.Vector3(),b=new THREE.Vector3(),axis=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const legs=spec.legs.map(()=>new THREE.Vector3());let disposed=false;
  const separateLegs=spec.bellSkirt?createLegClearance(spec,bones):null;
  const clearArms=createArmClearance(spec,bones,legs,baseSkeleton);
  function sync(dt=0,contact=0,shoeGround){
    if(disposed)return;
    // A low grounded sweep needs its full leg span. During a transition,
    // fade the jump limits out before fitting cloth to the corrected legs.
    if(contact>0&&contact<1)footing.capture();
    // Crossfade the two complete solutions during transitions. Scaling
    // individual passes of the jump solver can still push a planted foot.
    const gait=stride&&!restPose()?THREE.MathUtils.clamp(strideWeight(),0,1):0;
    if(gait>0)stride.sample();
    if(restPose()||dt>.25)reset();
    delta.copy(meshSpace.matrixWorld).invert().multiply(bones[spec.pelvis].matrixWorld).multiply(baseSkeleton.boneInverses[spec.pelvis]);inverse.copy(delta).invert().multiply(meshSpace.matrixWorld.clone().invert());
    // Retarget deep knee tucks to this short skirt: limit only the display
    // thigh swing. Native action bones, root motion and weapon sockets stay intact.
    if(gait<1&&contact<1&&spec.maxLegTilt&&!restPose())for(const pair of spec.legs){
      const thigh=bones[pair[0]],knee=bones[pair[1]];
      thigh.getWorldPosition(a);knee.getWorldPosition(b);
      const worldDirection=b.clone().sub(a).normalize(),localDirection=b.clone().applyMatrix4(inverse).sub(a.clone().applyMatrix4(inverse)).normalize();
      const tilt=Math.atan2(Math.hypot(localDirection.x,localDirection.y),-localDirection.z);
      if(tilt>spec.maxLegTilt){
        const lateral=Math.hypot(localDirection.x,localDirection.y),x=lateral>1e-5?localDirection.x/lateral:0,y=lateral>1e-5?localDirection.y/lateral:-1;
        const target=new THREE.Vector3(x*Math.sin(spec.maxLegTilt),y*Math.sin(spec.maxLegTilt),-Math.cos(spec.maxLegTilt)).transformDirection(inverse.clone().invert());
        const change=new THREE.Quaternion().setFromUnitVectors(worldDirection,target),parent=thigh.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        thigh.quaternion.copy(parent.multiply(change.multiply(thigh.getWorldQuaternion(new THREE.Quaternion()))));thigh.updateMatrixWorld(true);
      }
    }
    // Limit deep heel tucks behind the hem without shortening the skirt.
    if(gait<1&&contact<1&&spec.heelClearance&&!restPose())spec.legs.forEach((pair,i)=>{
      const shin=bones[pair[1]],ankle=bones[spec.heelClearance.ankles[i]];
      shin.getWorldPosition(a).applyMatrix4(inverse);
      ankle.getWorldPosition(b).applyMatrix4(inverse);
      const excess=b.z-spec.heelClearance.limit;
      if(excess<=0||b.y<=-3)return;
      const direction=b.clone().sub(a),horizontal=Math.hypot(direction.x,direction.y);
      if(horizontal<1e-4)return;
      const bend=Math.min(.3,excess/horizontal)*THREE.MathUtils.smoothstep(b.y,-3,.5);
      axis.set(-direction.y,direction.x,0).normalize().transformDirection(inverse.clone().invert());
      axis.applyQuaternion(shin.parent.getWorldQuaternion(rotation).invert());
      shin.quaternion.premultiply(rotation.setFromAxisAngle(axis,bend));
      shin.updateMatrixWorld(true);
      // Preserve stance width in the display frame. Rotate a raised heel
      // around the lateral axis rather than twisting the ankle inwards.
      if(spec.bellSkirt && excess>.3*horizontal){
        const sagittal=direction.transformDirection(delta);
        const extra=Math.min(.54,excess/horizontal-.3)*THREE.MathUtils.smoothstep(b.y,-3,.5);
        axis.set(-1,0,0).transformDirection(meshSpace.matrixWorld);
        axis.applyQuaternion(shin.parent.getWorldQuaternion(rotation).invert());
        shin.quaternion.premultiply(rotation.setFromAxisAngle(axis,extra*THREE.MathUtils.smoothstep(sagittal.y,.05,.55)));
        shin.updateMatrixWorld(true);
      }
    });
    if(gait<1&&contact<1&&separateLegs&&!restPose())separateLegs(inverse);
    if(gait>0)stride.apply(gait);
    if(contact)footing.solve(contact,true);
    if(shoeGround)footing.fitTerrain(shoeGround,gait,contact);
    // Long robes and bell skirts sample the shin as well as the thigh.
    const run=spec.bellSkirt?gait:0;
    spec.legs.forEach((pair,i)=>{bones[pair[0]].getWorldPosition(a).applyMatrix4(inverse);bones[pair[1]].getWorldPosition(b).applyMatrix4(inverse);legs[i].subVectors(b,a);});
    if(spec.bellSkirt&&!restPose())liftPanels(run);
    const robe=spec.longRobe&&!restPose();
    let kick=0;
    if(robe)kick=liftRobe(gait);
    else for(let i=0;i<panels.length;i++){
      const theta=i*Math.PI*2/panels.length,x=Math.cos(theta),y=Math.sin(theta);let angle=0;
      if(run<1&&!restPose())for(const leg of legs){const radial=leg.x*x+leg.y*y;const lateral=Math.hypot(leg.x,leg.y);if(radial>0&&lateral>1e-5)angle=Math.max(angle,(Math.atan2(lateral,-leg.z)-spec.restFlare)*Math.pow(radial/lateral,1.5));}
      if(spec.bellSkirt&&!restPose())angle=Math.max(angle*(1-run),lift[i]);
      demands[i]=THREE.MathUtils.clamp(angle,0,spec.maxAngle);
    }
    for(let i=0;i<panels.length;i++){
      const theta=i*Math.PI*2/panels.length,x=Math.cos(theta),y=Math.sin(theta);
      let angle=demands[i];
      if(run>0){
        // Tension distributes a local push to adjacent panels. The free
        // edges have a little more lag than the centre of a contact.
        const neighbours=demands[(i+1)%panels.length]+demands[(i+panels.length-1)%panels.length];
        angle+=.18*run*(neighbours-2*angle);
        // Keep some air in the moving skirt between footfalls, especially
        // at the trailing edge, instead of folding flat at each crossover.
        const trail=.39*Math.max(0,y)**1.6+.14*Math.max(0,-y)**1.8+.03;
        angle=Math.max(angle,run*Math.min(trail,spec.maxAngle));
      }
      // In a stride the outer cloth can absorb a short rise before the
      // existing per-vertex leg projection takes over. Retain immediate
      // clearance for tucked jumps and kicks. Never advance on pose queries.
      if(spec.returnTime&&!restPose()){
        const riseLag=run*(.075-.04*Math.max(0,y));
        const lag=initialized?THREE.MathUtils.clamp(held[i]-angle,-riseLag,.145+.12*run):0;
        if(dt>0){
          const time=lag<0 ? .044 : spec.returnTime;
          held[i]=angle+lag*Math.exp(-dt/time);
          angle=held[i];
        }else angle+=lag;
      }
      lift[i]=angle;
      axis.set(y,-x,0);rotation.setFromAxisAngle(axis,angle);panels[i].quaternion.copy(baseRotation);
      if(run>0||robe)panels[i].quaternion.multiply(hemTurn);
      panels[i].quaternion.multiply(rotation);
      if(spec.longRobe){
        // Gather the folds near the raised knee instead of swinging a rigid
        // full-length panel through the upper body. Reset on rest previews.
        panels[i].scale.z=1-.42*kick*THREE.MathUtils.smoothstep(angle,.45,1.48);
      }else if(stride&&hemZ!==undefined){
        // The panel pivots are at the pelvis centre. A lifted panel can
        // otherwise fold its middle rows back over the waist. Take up the
        // slack towards the embroidered edge and keep the heel clearance.
        const rear=run*THREE.MathUtils.smoothstep(y,-.1,.90);
        const shorten=.405*rear*Math.sin(angle);
        panels[i].scale.z=1-shorten;
        panels[i].position.copy(position);
        if(rear>0){
          axis.set(0,0,(hemZ-pivot.z)*shorten).applyQuaternion(panels[i].quaternion);
          panels[i].position.add(axis);
          axis.set(x,y,0).applyQuaternion(hemTurn).applyQuaternion(baseRotation);
          panels[i].position.addScaledVector(axis,rear*1.37);
        }
      }
      panels[i].updateMatrixWorld(true);
    }
    if(dt>0&&!restPose())initialized=true;
    if(clearArms&&!restPose())clearArms(inverse,lift,run>0?toHem:null,hemTurn);
    sleeves?.sync(restPose());
    skeleton.update();
  }
  sync();return{skeleton,bones:skeleton.bones,sync,reset,dispose(){if(disposed)return;disposed=true;sleeves?.dispose();for(const p of panels)p.removeFromParent();skeleton.dispose();}};
}
