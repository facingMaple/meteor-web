import * as THREE from './vendor/three.module.js';

const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
export function validateProportionalRig(rig,nativeCount=30){
  if(!rig)return;
  if(rig.schema!==1||rig.type!=='source-proportions'||!Array.isArray(rig.bones)||rig.bones.length!==nativeCount||!vector(rig.nativeRootBind))throw new Error('Invalid source-proportion rig');
  for(let i=0;i<rig.bones.length;i++){
    const b=rig.bones[i];
    if(b.nativeBone!==i||typeof b.name!=='string'||!Number.isInteger(b.parent)||b.parent< -1||b.parent>=i||!vector(b.position)||!Array.isArray(b.rotation)||b.rotation.length!==4||!b.rotation.every(Number.isFinite)||Math.abs(Math.hypot(...b.rotation)-1)>.001)throw new Error('Invalid source-proportion bone');
  }
  if(rig.neckArc && (rig.neckArc!==true || rig.bones[12]?.parent!==11 || rig.bones[13]?.parent!==12))
    throw new Error('Invalid neck chain');
  if(rig.legChains!==undefined&&(!Array.isArray(rig.legChains)||rig.legChains.length!==2||
    rig.legChains.some(chain=>!Array.isArray(chain)||chain.length!==3||
      chain.some((i,j)=>!Number.isInteger(i)||!rig.bones[i]||(j>0&&rig.bones[i].parent!==chain[j-1])))))
    throw new Error('Invalid source leg chains');
}

// Native bones continue to own gameplay and AMB/POS sampling. Only this display
// skeleton uses source joint spacing; source mesh positions are never warped.
export function createProportionalRig({rig,nativeBones,nativeSpace,strideFit,deferStride=false}){
  validateProportionalRig(rig,nativeBones.length);
  const bones=[],restMatrices=[],roots=[],local=new THREE.Matrix4();
  for(const spec of rig.bones){
    const rest=new THREE.Matrix4().compose(new THREE.Vector3().fromArray(spec.position),new THREE.Quaternion().fromArray(spec.rotation),new THREE.Vector3(1,1,1));
    const bone=new THREE.Bone();bone.name='source-display_'+spec.name;
    local.copy(spec.parent<0?rest:restMatrices[spec.parent].clone().invert().multiply(rest));
    local.decompose(bone.position,bone.quaternion,bone.scale);
    (spec.parent<0?nativeSpace:bones[spec.parent]).add(bone);
    if(spec.parent<0)roots.push(bone);
    bones.push(bone);restMatrices.push(rest);
  }
  const neckGuide=rig.neckArc?createNeckGuide(bones,restMatrices):null;
  const displayBones=neckGuide?bones.slice():bones;
  if(neckGuide)displayBones[12]=neckGuide.guide;
  const skeleton=new THREE.Skeleton(displayBones,restMatrices.map(m=>m.clone().invert()));
  const stride=strideFit?createRunningStride(bones,skeleton,nativeSpace,strideFit,rig.legChains):null;
  const inverseSpace=new THREE.Matrix4(),nativeMatrix=new THREE.Matrix4();
  const position=new THREE.Vector3(),rotation=new THREE.Quaternion(),scale=new THREE.Vector3(),parentRotation=new THREE.Quaternion();
  const worldRotations=bones.map(()=>new THREE.Quaternion());
  // The scan can stand with the knees together while the animation bind
  // pose has splayed legs. Map each segment to its native axis independently
  // so the thigh correction does not accumulate at the ankle or turn the shoe.
  const alignment=[],direction=new THREE.Vector3(),target=new THREE.Vector3(),swing=new THREE.Quaternion();
  for(const chain of rig.legChains??[]){
    for(let j=0;j<2;j++){
      const parent=chain[j],child=chain[j+1];
      const displayAxis=bones[child].position.clone().normalize();
      const nativeAxis=nativeBones[child].position.clone().normalize();
      alignment[parent]={offset:new THREE.Quaternion().setFromUnitVectors(displayAxis,nativeAxis),displayAxis,
        lateral:j===0 ? .33 : .18};
    }
  }
  let restPose=false,disposed=false,lastRunWeight=0;
  function sync(runWeight=0){
    if(disposed)return;
    lastRunWeight=runWeight;
    inverseSpace.copy(nativeSpace.matrixWorld).invert();
    for(let i=0;i<bones.length;i++){
      const bone=bones[i],spec=rig.bones[i];
      if(restPose){
        local.copy(spec.parent<0?restMatrices[i]:restMatrices[spec.parent].clone().invert().multiply(restMatrices[i]));
        local.decompose(bone.position,bone.quaternion,bone.scale);
      }else{
        nativeMatrix.multiplyMatrices(inverseSpace,nativeBones[spec.nativeBone].matrixWorld).decompose(position,rotation,scale);
        const segment=alignment[i];
        if(segment){
          rotation.multiply(segment.offset);
          // In a forward stride keep the heel tracking behind its own knee.
          // Only reduce sideways swing, preserving flexion and segment length.
          if(runWeight>0){
            direction.copy(segment.displayAxis).applyQuaternion(rotation).normalize();
            target.copy(direction);
            target.x*=1-runWeight*(1-segment.lateral);
            rotation.premultiply(swing.setFromUnitVectors(direction,target.normalize()));
          }
        }
        worldRotations[i].copy(rotation);
        if(spec.parent<0){
          bone.position.fromArray(spec.position).add(position.sub(new THREE.Vector3().fromArray(rig.nativeRootBind)));
          bone.quaternion.copy(rotation);
        }else{
          bone.quaternion.copy(parentRotation.copy(worldRotations[spec.parent]).invert()).multiply(rotation).normalize();
        }
      }
    }
    stride?.fitHips(nativeSpace.userData.swordStride,restPose?0:runWeight);
    roots.forEach(b=>b.updateMatrixWorld(true));neckGuide?.sync();
    // Skirt rigs blend between the stride and their crouch/jump clearance
    // after syncing these joints. Other rigs can finish the stride here.
    if(stride&&!deferStride&&!restPose&&runWeight>0){
      stride.sample();
      stride.apply(runWeight);
    }
    skeleton.update();
  }
  return{bones:displayBones,skeleton,stride,sync,restMatrices,setRestPose(value){restPose=!!value;sync(lastRunWeight);},get restPose(){return restPose;},dispose(){if(disposed)return;disposed=true;roots.forEach(b=>b.removeFromParent());skeleton.dispose();}};
}

// In this scan all the turn is in the head track. A direct blend from chest
// to head shrinks the neck by cos(angle/2). Use the neck palette slot for
// the control point of a quadratic arc through the half-rotation instead.
// The actual neck and head joints (and their children) stay on the native pose.
function createNeckGuide(bones, rest) {
  const chest=bones[11], neck=bones[12], head=bones[13];
  const guide=new THREE.Bone();
  guide.name='source-display_neck-guide';
  guide.matrixAutoUpdate=false;
  chest.add(guide);
  const neckRest=rest[11].clone().invert().multiply(rest[12]);
  const headRest=rest[11].clone().invert().multiply(rest[13]);
  const pivot=new THREE.Vector3().setFromMatrixPosition(headRest);
  const inverseRest=headRest.clone().invert();
  const delta=new THREE.Matrix4(), turn=new THREE.Quaternion();
  const identity=new THREE.Matrix4();
  function sync(){
    delta.multiplyMatrices(neck.matrix,head.matrix).multiply(inverseRest);
    turn.setFromRotationMatrix(delta).normalize();
    turn.slerp(identityRotation,.5);
    const control=guide.matrix.makeRotationFromQuaternion(turn);
    // C = 2 R(half) - (I + R(full))/2, pivoted at the base of the skull.
    for(let i=0;i<12;i++)control.elements[i]=2*control.elements[i]-.5*(identity.elements[i]+delta.elements[i]);
    control.setPosition(pivot).multiply(unpivot).multiply(neckRest);
    guide.updateMatrixWorld(true);
  }
  const identityRotation=new THREE.Quaternion();
  const unpivot=new THREE.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z);
  return {guide,sync};
}

// Running and a tucked jump both lift the heel, but in a stride the feet
// pass each other at different depths. Solve in actor space, before the hem
// follows the legs. Only the display joints change, never the motion tracks.
export function createRunningStride(bones,base,space,{toe,heel=0,swordOffset=0,plantOffset,maxLift,stanceRatio,solePad=0,heelPitch=.13,tip,heelRise,arch},chains=[[3,4,5],[7,8,9]]){
  const rest=i=>base.boneInverses[i].clone().invert();
  const legs=chains.map(([upper,lower,foot])=>{
    const bind=rest(foot);
    return {
      toes:bones[foot+1],toeRest:maxLift===undefined
        ? new THREE.Quaternion().setFromRotationMatrix(base.boneInverses[foot].clone().multiply(rest(foot+1)))
        : bones[foot+1].quaternion.clone(),
      socketZ:bones[upper].position.z,thigh:bones[upper],shin:bones[lower],ankle:bones[foot],
      hipX:rest(upper).elements[12],footX:bind.elements[12],ankleHeight:bind.elements[14],
      footInverse:base.boneInverses[foot],footBind:new THREE.Quaternion().setFromRotationMatrix(bind),
      hipTurn:new THREE.Quaternion(),kneeTurn:new THREE.Quaternion(),footTurn:new THREE.Quaternion()
    };
  });
  const inv=new THREE.Matrix4(),matrix=new THREE.Matrix4();
  const hip=new THREE.Vector3(),knee=new THREE.Vector3(),foot=new THREE.Vector3();
  const target=new THREE.Vector3(),bend=new THREE.Vector3(),side=new THREE.Vector3(1,0,0);
  const from=new THREE.Vector3(),to=new THREE.Vector3();
  const parent=new THREE.Quaternion(),turn=new THREE.Quaternion(),world=new THREE.Quaternion();
  // Convert the corrected segment orientation back to its parent frame.
  function aim(joint,origin,end,goal,result){
    from.subVectors(end,origin).normalize();
    to.copy(goal).normalize();
    turn.setFromUnitVectors(from,to);
    world.setFromRotationMatrix(matrix.multiplyMatrices(inv,joint.matrixWorld)).premultiply(turn);
    result.multiplyQuaternions(parent.invert(),world);
    parent.copy(world);
  }
  // Local Z of the two fitted thigh sockets points across the pelvis.
  // Keep their bind separation for every pose outside the sword sprint.
  let hipsAdjusted=false;
  function fitHips(paths,weight){
    if(!paths && !hipsAdjusted)return;
    hipsAdjusted=!!paths;
    for(const leg of legs){
      const side=Math.sign(leg.hipX);
      const inset=paths?.[side>0 ? 0 : 1]?.inset;
      leg.thigh.position.z=leg.socketZ-side*(inset||0)*weight;
    }
  }
  function sample(){
    inv.copy(space.matrixWorld).invert();
    for(const leg of legs){
      const {thigh,shin,ankle,hipX,footX,ankleHeight}=leg;
      thigh.getWorldPosition(hip).applyMatrix4(inv);
      shin.getWorldPosition(knee).applyMatrix4(inv);
      ankle.getWorldPosition(foot).applyMatrix4(inv);
      // Retain the animated heel roll around this shoe's contact point.
      matrix.multiplyMatrices(inv,ankle.matrixWorld).multiply(leg.footInverse);
      const angle=Math.atan2(matrix.elements[6],matrix.elements[5]);
      const limit=angle<0 ? heelPitch : 1.85;
      const swing=limit*Math.tanh(angle/limit);
      const push=THREE.MathUtils.smoothstep(foot.y,5.5,14);
      const path=space.userData.swordStride?.[hipX>0 ? 0 : 1];
      const pitch=path ? path.pitch : swing+Math.max(0,.63-swing)*push;
      // Roll over a rounded boot tip or a raised heel. The arch can
      // become the lowest support before the heel touches the ground.
      const front=tip ? THREE.MathUtils.lerp(toe,tip,THREE.MathUtils.smoothstep(pitch,.12,.52)) : toe;
      const cos=Math.cos(pitch),sin=Math.sin(pitch);
      const sole=heelRise&&pitch<0
        ? Math.max((ankleHeight-heelRise)*cos-heel*sin,ankleHeight*cos+arch*sin)
        : ankleHeight*cos+(pitch>0 ? front : -heel)*sin;
      if(path){
        // Pitch about the point of support under the sole instead of its ankle.
        const pivot=toe*(1-cos)+ankleHeight*sin;
        target.set(Math.sign(hipX)*path.track,path.back+swordOffset-pivot,sole+solePad+path.lift);
      }else{
        // Roll onto the toe without dragging it backwards across the floor.
        const roll=(toe*(Math.cos(swing)-Math.cos(pitch))+ankleHeight*(Math.sin(pitch)-Math.sin(swing)))
          *(1-THREE.MathUtils.smoothstep(foot.z,4.5,8));
        // Account for the height added by retargeting. Ease out of contact
        // as the foot trails the hip without re-timing the original stride.
        const rise=Math.max(0,foot.z-ankleHeight-plantOffset+1.55*THREE.MathUtils.smoothstep(foot.y,5.5,11));
        const lift=maxLift*Math.tanh(rise/maxLift)*THREE.MathUtils.smoothstep(rise,0,.72);
        // A wide T-pose would leave the boots outside the knees. Land nearer
        // the centre line and ease back to hip width on the recovery swing.
        const track=stanceRatio===undefined ? footX :
          hipX*THREE.MathUtils.lerp(stanceRatio,1,THREE.MathUtils.smoothstep(lift,0,8.4));
        target.set(THREE.MathUtils.lerp(track,foot.x,.08),foot.y-roll,sole+solePad+lift);
      }
      // Keep each ankle under its own knee despite the pelvis yaw. Solve
      // the remaining two-link triangle in the forward / vertical plane.
      const kneeTrack=stanceRatio===undefined ? hipX : THREE.MathUtils.lerp(hipX,target.x,.38);
      const x=path ? Math.sign(hipX)*path.knee : THREE.MathUtils.lerp(kneeTrack,knee.x,.16);
      const upper=Math.sqrt(Math.max(0,shin.position.lengthSq()-(x-hip.x)**2));
      const lower=Math.sqrt(Math.max(0,ankle.position.lengthSq()-(target.x-x)**2));
      const dy=target.y-hip.y,dz=target.z-hip.z;
      const distance=Math.max(.001,Math.hypot(dy,dz));
      const reach=THREE.MathUtils.clamp(distance,Math.abs(upper-lower)+.01,upper+lower-.16);
      const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
      const height=Math.sqrt(Math.max(0,upper*upper-along*along));
      bend.set(x-hip.x,(along*dy+height*dz)/distance,(along*dz-height*dy)/distance);
      target.set(target.x-hip.x,reach*dy/distance,reach*dz/distance).sub(bend);
      parent.setFromRotationMatrix(matrix.multiplyMatrices(inv,thigh.parent.matrixWorld));
      aim(thigh,hip,knee,bend,leg.hipTurn);
      aim(shin,knee,foot,target,leg.kneeTurn);
      leg.footTurn.copy(parent).invert().multiply(turn.setFromAxisAngle(side,pitch)).multiply(leg.footBind);
    }
  }
  function apply(weight){
    for(const leg of legs){
      leg.thigh.quaternion.slerp(leg.hipTurn,weight);
      leg.shin.quaternion.slerp(leg.kneeTurn,weight);
      leg.ankle.quaternion.slerp(leg.footTurn,weight);
      // Keep the toe in the sole plane during the roll, including mixed clips.
      leg.toes.quaternion.slerp(leg.toeRest,weight);
      leg.thigh.updateMatrixWorld(true);
    }
  }
  return {sample,apply,fitHips};
}
