import * as THREE from './vendor/three.module.js';
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
export function validateSkirtRig(spec,nativeCount=30){
  if(!spec)return 0;
  if(spec.schema!==1||!Number.isInteger(spec.panels)||spec.panels<6||spec.panels>16||!Number.isInteger(spec.pelvis)||spec.pelvis<0||spec.pelvis>=nativeCount||!vec(spec.pivot)||!Number.isFinite(spec.maxAngle)||spec.maxAngle<=0||spec.maxAngle>1.5||!Number.isFinite(spec.restFlare)||spec.restFlare<0||spec.restFlare>.6||!Array.isArray(spec.legs)||spec.legs.length!==2||spec.legs.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(i=>!Number.isInteger(i)||i<0||i>=nativeCount)))throw new Error('Invalid skirt panel rig');
  if(spec.maxLegTilt!==undefined&&(!Number.isFinite(spec.maxLegTilt)||spec.maxLegTilt<.8||spec.maxLegTilt>1.5))throw new Error('Invalid skirt leg tilt');
  return spec.panels;
}
// A small set of display bones lifts the skirt panels with each thigh. The
// original combat skeleton is never altered and source-rest viewing is exact.
export function createSkirtRig({spec,bones,baseSkeleton,meshSpace,restPose=()=>false}){
  validateSkirtRig(spec,bones.length);
  const pivot=new THREE.Vector3().fromArray(spec.pivot),restWorld=new THREE.Matrix4().makeTranslation(...spec.pivot),panels=[],restLocal=new THREE.Matrix4().multiplyMatrices(baseSkeleton.boneInverses[spec.pelvis],restWorld);
  const baseRotation=new THREE.Quaternion(),position=new THREE.Vector3(),scale=new THREE.Vector3();restLocal.decompose(position,baseRotation,scale);
  for(let i=0;i<spec.panels;i++){const b=new THREE.Bone();b.name='skirt-panel_'+i;b.position.copy(position);b.quaternion.copy(baseRotation);bones[spec.pelvis].add(b);panels.push(b);}
  const skeleton=new THREE.Skeleton([...bones,...panels],[...baseSkeleton.boneInverses.map(m=>m.clone()),...panels.map(()=>restWorld.clone().invert())]);
  const delta=new THREE.Matrix4(),inverse=new THREE.Matrix4(),a=new THREE.Vector3(),b=new THREE.Vector3(),axis=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const legs=spec.legs.map(()=>new THREE.Vector3());let disposed=false;
  function sync(){
    if(disposed)return;
    delta.copy(meshSpace.matrixWorld).invert().multiply(bones[spec.pelvis].matrixWorld).multiply(baseSkeleton.boneInverses[spec.pelvis]);inverse.copy(delta).invert().multiply(meshSpace.matrixWorld.clone().invert());
    // Retarget deep knee tucks to this short skirt: limit only the display
    // thigh swing. Native action bones, root motion and weapon sockets stay intact.
    if(spec.maxLegTilt&&!restPose())for(const pair of spec.legs){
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
    spec.legs.forEach((pair,i)=>{bones[pair[0]].getWorldPosition(a).applyMatrix4(inverse);bones[pair[1]].getWorldPosition(b).applyMatrix4(inverse);legs[i].subVectors(b,a);});
    for(let i=0;i<panels.length;i++){
      const theta=i*Math.PI*2/panels.length,x=Math.cos(theta),y=Math.sin(theta);let angle=0;
      if(!restPose())for(const leg of legs){const radial=leg.x*x+leg.y*y;const lateral=Math.hypot(leg.x,leg.y);if(radial>0&&lateral>1e-5)angle=Math.max(angle,(Math.atan2(lateral,-leg.z)-spec.restFlare)*Math.pow(radial/lateral,1.5));}
      angle=THREE.MathUtils.clamp(angle,0,spec.maxAngle);axis.set(y,-x,0);rotation.setFromAxisAngle(axis,angle);panels[i].quaternion.copy(baseRotation).multiply(rotation);panels[i].updateMatrixWorld(true);
    }
    skeleton.update();
  }
  sync();return{skeleton,bones:[...bones,...panels],sync,dispose(){if(disposed)return;disposed=true;for(const p of panels)p.removeFromParent();skeleton.dispose();}};
}
