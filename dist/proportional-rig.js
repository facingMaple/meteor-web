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
export function createProportionalRig({rig,nativeBones,nativeSpace}){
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
    roots.forEach(b=>b.updateMatrixWorld(true));neckGuide?.sync();skeleton.update();
  }
  return{bones:displayBones,skeleton,sync,restMatrices,setRestPose(value){restPose=!!value;sync(lastRunWeight);},get restPose(){return restPose;},dispose(){if(disposed)return;disposed=true;roots.forEach(b=>b.removeFromParent());skeleton.dispose();}};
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
