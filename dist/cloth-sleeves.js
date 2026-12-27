import * as THREE from './vendor/three.module.js';

const {smoothstep,clamp}=THREE.MathUtils;
const vector=()=>new THREE.Vector3();
const step=1/90;

// Liu Xuanche's rest pose runs along ±X. The white fabric is gathered into
// a rigid navy bracer at 13.2. The wrist join and the shoulder cap must stay
// on their original bones, including the duplicate vertices along UV seams.
function fitSleeves({position,skinIndex,skinWeight},first){
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i));
    if(x<=5.52||x>=13.2||position.getZ(i)<28)continue;
    const right=position.getX(i)<0;
    const arm=right?23:15,base=first+(right?3:0);
    const loose=smoothstep(x,5.52,8.25)*(1-smoothstep(x,11.56,13.2));
    // The forearm is single-weighted beyond the elbow blend. At the puff,
    // share that bone's influence between two independently lagging folds.
    const puff=smoothstep(x,11.4,12.46);
    let used=0;
    for(let j=0;j<4;j++)if(skinWeight.getComponent(i,j)>0)used=j+1;
    let next=used;
    for(let j=0;j<used;j++){
      const id=skinIndex.getComponent(i,j),w=skinWeight.getComponent(i,j);
      if(!w||(id!==arm&&id!==arm+1))continue;
      const tip=id===arm+1?puff:0;
      if(next+(tip>0?2:1)>4)continue;
      skinWeight.setComponent(i,j,w*(1-loose));
      skinIndex.setComponent(i,next,base+id-arm);
      skinWeight.setComponent(i,next++,w*loose*(1-tip));
      if(tip>0){
        skinIndex.setComponent(i,next,base+2);
        skinWeight.setComponent(i,next++,w*loose*tip);
      }
    }
  }
}

export function createClothSleeves({mesh,space}){
  const base=mesh.skeleton,parts=[],inverses=[];
  function fold(id,t,lag,drop,reach,k,damping,fullness){
    const parent=base.bones[id],end=base.bones[id+1],bone=new THREE.Bone();
    bone.name='cloth-sleeve-'+parts.length;
    bone.matrixAutoUpdate=false;
    parent.add(bone);
    inverses.push(base.boneInverses[id].clone());
    const anchor=end.position.clone().multiplyScalar(t);
    parts.push({bone,parent,end,anchor,lag,drop,reach,k,decay:Math.exp(-damping*step),
      fullness,pressure:0,oldPressure:0,localAxis:anchor.clone().normalize(),axis:vector(),
      now:vector(),last:vector(),guide:vector(),speed:vector(),offset:vector(),smooth:vector(),previous:vector()});
  }
  for(const arm of [15,23]){
    fold(arm,.65,.62,.54,.99,186,13,.18);
    fold(arm+1,.23,.76,.76,1.22,152,11,.29);
    fold(arm+1,.45,.86,.91,1.26,118,10,.32);
  }
  fitSleeves(mesh.geometry.attributes,base.bones.length);
  const display=new THREE.Skeleton([...base.bones,...parts.map(p=>p.bone)],[...base.boneInverses,...inverses]);
  mesh.skeleton=display;

  const v=vector(),dir=vector(),delta=vector(),body=vector(),spine=vector(),out=vector();
  const inv=new THREE.Matrix4();
  let ready=false,acc=0;
  function reset(){
    ready=false;acc=0;
    for(const p of parts){
      p.pressure=p.oldPressure=0;
      p.speed.set(0,0,0);p.offset.set(0,0,0);p.previous.set(0,0,0);p.smooth.set(0,0,0);
      p.bone.matrix.identity();
      p.bone.updateMatrixWorld(true);
    }
  }
  function advance(f,unit){
    for(const p of parts){
      const {offset,speed,axis}=p;
      p.previous.copy(p.smooth);
      v.lerpVectors(p.last,p.now,f);
      delta.subVectors(p.guide,v).multiplyScalar(p.lag/unit);
      p.guide.copy(v);
      // A sleeve can swing across an arm but should not slide down it.
      delta.addScaledVector(axis,-.86*delta.dot(axis));
      // Gathered fabric fills with air on the broadside of a moving arm.
      // A low-pass response lets it empty progressively when the arm stops.
      p.oldPressure=p.pressure;
      const flow=delta.length()/(p.lag*step);
      const target=flow/(flow+5.4);
      p.pressure+=(target-p.pressure)*(target>p.pressure?.15:.075);
      offset.add(delta);
      dir.set(0,-p.drop,0).addScaledVector(axis,p.drop*axis.y*.9);
      speed.addScaledVector(dir.sub(offset),p.k*step).multiplyScalar(p.decay);
      offset.addScaledVector(speed,step);
      const along=offset.dot(axis);
      offset.addScaledVector(axis,clamp(along,-.24,.24)-along);
      // Preserve clearance beside the ribs when an arm swings across the chest.
      out.subVectors(p.guide,body);
      out.addScaledVector(spine,-clamp(out.dot(spine)/Math.max(1e-12,spine.lengthSq()),0,1));
      const distance=out.length()/unit;
      if(distance<4.6){
        out.normalize();
        const gap=Math.max(.08,distance-3.65);
        offset.addScaledVector(out,Math.max(0,-gap-offset.dot(out)));
      }
      offset.clampLength(0,p.reach);
      p.smooth.lerp(offset,.36);
    }
  }
  function apply(p,alpha,weight,unit){
    // Broaden the loose side while keeping the opposite edge close to the
    // arm. The symmetric stretch is centred on the original arm axis.
    delta.lerpVectors(p.previous,p.smooth,alpha).multiplyScalar(weight);
    inv.copy(p.parent.matrixWorld).invert();
    const m=inv.elements;
    const {x,y,z}=delta;
    dir.set(m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z).multiplyScalar(unit);
    const a=.39/(.32+dir.length());
    v.copy(dir).multiplyScalar(a);
    const pressure=p.oldPressure+alpha*(p.pressure-p.oldPressure);
    const swell=p.fullness*pressure*weight,axis=p.localAxis;
    // Inflate the cross section only. The longitudinal scale remains one.
    const sx=swell*axis.x,sy=swell*axis.y,sz=swell*axis.z;
    const M=p.bone.matrix;
    M.set(1+swell+v.x*dir.x-sx*axis.x,v.x*dir.y-sx*axis.y,v.x*dir.z-sx*axis.z,0,
          v.y*dir.x-sy*axis.x,1+swell+v.y*dir.y-sy*axis.y,v.y*dir.z-sy*axis.z,0,
          v.z*dir.x-sz*axis.x,v.z*dir.y-sz*axis.y,1+swell+v.z*dir.z-sz*axis.z,0,
          0,0,0,1);
    M.setPosition(dir.multiplyScalar(1-v.dot(p.anchor)));
    p.bone.updateMatrixWorld(true);
  }
  function update(dt,weight=1){
    if(!(dt>0))return;
    const unit=Math.max(1e-8,v.setFromMatrixScale(space.matrixWorld).x);
    body.setFromMatrixPosition(base.bones[1].matrixWorld);
    spine.setFromMatrixPosition(base.bones[11].matrixWorld).sub(body);
    for(const p of parts){
      p.now.copy(p.anchor).applyMatrix4(p.parent.matrixWorld);
      p.axis.setFromMatrixPosition(p.end.matrixWorld).sub(p.now).normalize();
      if(!ready)p.guide.copy(p.last.copy(p.now));
    }
    if(!ready){ready=true;return;}
    const elapsed=Math.min(dt,6*step);
    acc+=elapsed;
    while(acc+1e-10>=step){
      acc=Math.max(0,acc-step);
      advance(clamp(1-acc/elapsed,0,1),unit);
    }
    for(const p of parts){
      p.last.copy(p.now);
      apply(p,acc/step,weight,unit);
    }
  }
  return {points:parts.length,reset,update,dispose(){
    for(const p of parts)p.bone.removeFromParent();
    display.dispose();
  }};
}
