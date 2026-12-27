import * as THREE from './vendor/three.module.js';

const {clamp,smoothstep}=THREE.MathUtils;
const vector=()=>new THREE.Vector3();
const STEP=1/60;
const joints=[0,1,2,3,7];

// The scan welds the trousers and fur together, including on the inside.
// The outer surface of the trim clears this tapered ellipse. Fade across
// its thickness and up to the belt, independently of the many UV seams.
function bindTrim({position,skinIndex,skinWeight},start){
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i);
    if(z<14.75||z>=21.55)continue;
    const h=z-16,x=position.getX(i),y=position.getY(i);
    const radius=Math.hypot(x/(5.22-.215*h),(y+.09+.065*h)/(3.45-.108*h));
    const free=smoothstep(radius,.962,1.095)*(1-smoothstep(z,16.45,21.55));
    if(!free)continue;
    let used=4;
    while(used&&!skinWeight.getComponent(i,used-1))used--;
    if(used<4){
      // With a spare slot we can split one influence exactly.
      let left=free;
      for(let j=0;j<used&&left>0;j++){
        const id=skinIndex.getComponent(i,j),index=joints.indexOf(id);
        if(index<0)continue;
        const w=skinWeight.getComponent(i,j);
        if(w<=left)skinIndex.setComponent(i,j,start+2*index+1);
        else{
          skinWeight.setComponent(i,j,w-left);
          skinWeight.setComponent(i,used,left);
          skinIndex.setComponent(i,used,start+2*index+1);
        }
        left-=w;
      }
    }else{
      // All four weights matter in a high kick. Keep them intact and
      // distribute the requested motion between full, half and fixed bones.
      let error=free-.5;
      for(let j=0;j<4;j++){
        const index=joints.indexOf(skinIndex.getComponent(i,j));
        const half=skinWeight.getComponent(i,j)*.5;
        if(index<0||!half)continue;
        const level=clamp(Math.round(error/half),-1,1);
        if(level>=0)skinIndex.setComponent(i,j,start+2*index+level);
        error-=level*half;
      }
    }
  }
  skinWeight.needsUpdate=skinIndex.needsUpdate=true;
}

function applyDelta(bone){
  const e=bone.matrix.elements;
  e[0]++;e[5]++;e[10]++;e[15]=1;
  bone.updateMatrixWorld(true);
}

export function createWukongCloth({mesh,space}){
  const base=mesh.skeleton,start=base.bones.length;
  const bones=base.bones.slice(),inverses=base.boneInverses.slice();
  const pairs=joints.map(id=>{
    const parent=base.bones[id],bind=inverses[id].clone().invert();
    function helper(){
      const bone=new THREE.Bone();
      bone.name='cloth-wukong-'+(bones.length-start);
      bone.matrixAutoUpdate=false;
      parent.add(bone);
      bones.push(bone);inverses.push(inverses[id].clone());
      return bone;
    }
    return {parent,bind,half:helper(),full:helper()};
  });
  bindTrim(mesh.geometry.attributes,start);
  const display=new THREE.Skeleton(bones,inverses);
  mesh.skeleton=display;

  // Average skinning under each patch of the white trim. The two sides of
  // the scan have different thigh weights, so sample each side separately.
  function patch(x,y,z,weights){
    const local=weights.map((w,i)=>vector().set(x,y,z).applyMatrix4(inverses[joints[i]]));
    return {weights,local,now:vector(),last:vector(),guide:vector(),out:vector(),
      offset:vector(),previous:vector(),velocity:vector(),draw:vector()};
  }
  const rim=[
    patch(5.41,0,16.07,[0,0,.376,.624,0]),
    patch(0,3.55,16.39,[.268,.332,.215,0,.185]),
    patch(-5.40,0,16,[0,.065,.03,0,.905]),
    patch(0,-3.57,17.38,[0,.246,.397,.09,.267])
  ];
  const v=vector(),center=vector(),root=vector(),lastRoot=vector();
  const next=vector(),push=vector(),dx=vector(),dy=vector(),drift=vector();
  const field=new THREE.Matrix4(),inverse=new THREE.Matrix4();
  let ready=false,acc=0,time=0;
  function reset(){
    ready=false;acc=time=0;
    for(const p of rim){
      p.previous.set(0,0,0);p.offset.set(0,0,0);p.velocity.set(0,0,0);
    }
    for(const {half,full} of pairs){
      half.matrix.identity();full.matrix.identity();
      half.updateMatrixWorld(true);full.updateMatrixWorld(true);
    }
  }
  function step(f,unit,fall){
    time+=STEP;
    for(let i=0;i<rim.length;i++){
      const p=rim[i];
      p.previous.copy(p.offset);
      next.lerpVectors(p.last,p.now,f);
      push.subVectors(p.guide,next).multiplyScalar(1/unit).clampLength(0,.89);
      p.guide.copy(next);
      const travel=push.length(),pressure=travel/(.26+travel);
      const wave=Math.sin(time*6.8+i*Math.PI/2);
      // A short pelt opens out on the descent. Keep the windward side
      // close to the posed surface instead of dragging it through a thigh.
      const open=(.52*pressure+.45*fall)*(.95+.21*wave);
      v.copy(p.out).multiplyScalar(open);
      v.y+=.17*pressure+.17*fall+.22*pressure*wave;
      p.velocity.addScaledVector(v.sub(p.offset),STEP*155).multiplyScalar(.81);
      push.y*=.27;
      p.offset.addScaledVector(push,.33).addScaledVector(p.velocity,STEP);
      p.offset.addScaledVector(p.out,Math.max(0,-.055-p.offset.dot(p.out)));
      p.offset.clampLength(0,1.1);
    }
  }
  function apply(alpha,weight,unit){
    // A single affine displacement across the rim keeps the fur continuous
    // where the original four-bone blends meet. Express that world-space
    // displacement in each parent's local coordinates, then add identity.
    drift.set(0,0,0);
    for(const p of rim){
      p.draw.lerpVectors(p.previous,p.offset,alpha).multiplyScalar(.72*unit*weight);
      drift.addScaledVector(p.draw,.105);
    }
    dx.subVectors(rim[0].draw,rim[2].draw).multiplyScalar(1/10.81);
    dy.subVectors(rim[1].draw,rim[3].draw).multiplyScalar(1/7.12);
    field.set(dx.x,dy.x,0,drift.x,dx.y,dy.y,0,drift.y,dx.z,dy.z,0,drift.z,0,0,0,0);
    for(const {parent,bind,full,half} of pairs){
      inverse.copy(parent.matrixWorld).invert();
      full.matrix.multiplyMatrices(inverse,field).multiply(bind);
      half.matrix.copy(full.matrix).multiplyScalar(.5);
      applyDelta(half);applyDelta(full);
    }
  }
  function update(dt,{clothCamera,clothLow,clothReset}={}){
    if(!(dt>0))return;
    root.setFromMatrixPosition(space.matrixWorld);
    const weight=clothCamera?1-smoothstep(root.distanceTo(clothCamera.position),clothLow?10:20,clothLow?16:30):1;
    if(!weight){if(ready)reset();return;}
    const unit=Math.max(1e-8,v.setFromMatrixScale(space.matrixWorld).x);
    if(ready&&(clothReset||dt>.12||root.distanceToSquared(lastRoot)>225*unit*unit))reset();
    center.set(0,0,0);
    for(const p of rim){
      p.now.set(0,0,0);
      for(let i=0;i<pairs.length;i++)if(p.weights[i])
        p.now.addScaledVector(v.copy(p.local[i]).applyMatrix4(pairs[i].parent.matrixWorld),p.weights[i]);
      center.addScaledVector(p.now,.25);
      if(!ready)p.guide.copy(p.now);
    }
    if(ready){
      for(const p of rim)p.out.subVectors(p.now,center).normalize();
      const fall=smoothstep((lastRoot.y-root.y)/(dt*unit),5,60);
      const elapsed=Math.min(dt,4*STEP);
      acc+=elapsed;
      while(acc+1e-10>=STEP){
        acc=Math.max(0,acc-STEP);
        step(clamp(1-acc/elapsed,0,1),unit,fall);
      }
      apply(acc/STEP,weight,unit);
    }
    for(const p of rim)p.last.copy(p.now);
    lastRoot.copy(root);ready=true;
  }
  return {points:rim.length,parts:{robe:rim.length,sleeves:0,streamers:0},update,reset,dispose(){
    for(const {half,full} of pairs){half.removeFromParent();full.removeFromParent();}
    display.dispose();
  }};
}
