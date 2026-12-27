import * as THREE from './vendor/three.module.js';

const {clamp,smoothstep}=THREE.MathUtils;
const vec=()=>new THREE.Vector3();
const step=1/90;

// These meshes have no skirt panels, and some free edges already use all
// four skin weights. Sample two curves after skinning and before clearance.
// Dimensions and material slots refer to each outfit's Z-up bind pose.
const fits={
  train: {material:2,top:23,end:1.5,half:4.4,reach:6.8,rate:9,
    mask:(x,y,z)=>smoothstep(y,-2.7,2.2)*.72+.28},
  tails: {material:0,top:22.25,end:11.7,half:4.6,reach:3.45,rate:11,
    mask:(x,y,z)=>smoothstep(z,10.25,11.45)*smoothstep(x,3.45,4.52)},
  sash: {material:0,top:22.9,end:16.3,half:1.25,reach:1.58,rate:13,
    mask:(x,y,z)=>smoothstep(z,15.6,16.3)*(1-smoothstep(y,-3.06,-2.68))*(1-smoothstep(x,2.23,2.63))},
  shorts: {material:9,top:22.8,end:19.58,half:2.2,reach:.48,rate:17,
    mask:(x,y,z)=>smoothstep(z,18.65,19.5)*smoothstep(x,.42,2.9)}
};

function bind(mesh,fit,region,offsets){
  const {geometry}=mesh, {position}=geometry.attributes;
  const map=new Uint8Array(4*position.count);
  for(const group of geometry.groups){
    if(group.materialIndex!==fit.material)continue;
    for(let k=group.start;k<group.start+group.count;k++){
      const i=geometry.index.getX(k),z=position.getZ(i);
      if(z>=fit.top)continue;
      const x=position.getX(i),y=position.getY(i);
      const clearance=region?(region.clearanceWeights[i-region.vertexStart]??0):1;
      const amount=clearance*fit.mask(Math.abs(x),y,z);
      if(!amount)continue;
      const row=clamp((fit.top-z)/(fit.top-fit.end),0,1)*3;
      const lo=Math.min(2,Math.floor(row));
      map[4*i]=lo*2;
      map[4*i+1]=Math.round(255*(row-lo));
      map[4*i+2]=Math.round(255*smoothstep(x,-fit.half,fit.half));
      map[4*i+3]=Math.round(255*amount);
    }
  }
  geometry.setAttribute('clothEdge',new THREE.BufferAttribute(map,4));
  function install(material){
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);
      shader.uniforms.edgeShift={value:offsets};
      shader.vertexShader='attribute vec4 clothEdge;\nuniform vec3 edgeShift[8];\n'+
        shader.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
        if(clothEdge.w>0.0){
          int index=int(clothEdge.x);
          vec3 f=clothEdge.yzw/255.0;
          vec3 a=mix(edgeShift[index],edgeShift[index+1],f.y);
          vec3 b=mix(edgeShift[index+2],edgeShift[index+3],f.y);
          transformed+=mix(a,b,f.x)*f.z;
        }`);
    };
    material.customProgramCacheKey=()=>key+':cloth-edge-1';
    material.needsUpdate=true;
  }
  install(mesh.material[fit.material]);
  const ownDepth=!mesh.customDepthMaterial;
  if(ownDepth){
    mesh.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
    mesh.customDistanceMaterial=new THREE.MeshDistanceMaterial({side:THREE.DoubleSide});
  }
  install(mesh.customDepthMaterial);
  install(mesh.customDistanceMaterial);
  const a=vec(),b=vec();
  return {
    project(i,point){
      const weight=map[4*i+3];
      if(!weight)return;
      const j=map[4*i],side=map[4*i+2]/255;
      a.lerpVectors(offsets[j],offsets[j+1],side);
      b.lerpVectors(offsets[j+2],offsets[j+3],side);
      point.addScaledVector(a.lerp(b,map[4*i+1]/255),weight/255);
    },
    dispose(){
      if(ownDepth){mesh.customDepthMaterial.dispose();mesh.customDistanceMaterial.dispose();}
    }
  };
}

export function createClothEdges({mesh,space,fit,region,sleeves}){
  const config=fits[fit],{half,rate,reach,top}=config;
  const offsets=Array.from({length:8},vec);
  const surface=bind(mesh,config,region,offsets);
  const hips=mesh.skeleton.bones[1],inverse=mesh.skeleton.boneInverses[1];
  const sides=[-1,1].map(sign=>({
    anchor:vec().set(half*sign,0,top).applyMatrix4(inverse),
    sign,last:vec(),now:vec(),wind:vec(),points:[1,2,3].map(row=>{
      const t=row/3,k=rate*(1.8-.8*t);
      return {t,k:k*k,delta:vec(),speed:vec(),out:offsets[2*row+(sign>0?1:0)]};
    })
  }));
  const root=vec(),previous=vec(),local=new THREE.Matrix4(),target=vec();
  let time=0,ready=false;
  function reset(){
    ready=false;time=0;sleeves?.reset();
    for(const side of sides)for(const p of side.points){
      p.delta.setScalar(0);p.speed.setScalar(0);p.out.setScalar(0);
    }
  }
  function update(dt,{clothCamera,clothLow,clothReset}={}){
    if(!(dt>0))return;
    root.setFromMatrixPosition(space.matrixWorld);
    const weight=clothCamera?1-smoothstep(root.distanceTo(clothCamera.position),clothLow?10:20,clothLow?16:30):1;
    if(!weight){if(ready)reset();return;}
    if(clothReset||dt>.12||root.distanceToSquared(previous)>1.6)reset();
    previous.copy(root);
    const elapsed=Math.min(6*step,dt);
    sleeves?.update(elapsed,weight);
    if(!ready){
      for(const side of sides)side.last.copy(side.anchor).applyMatrix4(hips.matrixWorld);
      ready=true;
      return;
    }
    const count=Math.ceil(elapsed/step),h=elapsed/count;
    local.copy(space.matrixWorld).invert();
    const scale=target.setFromMatrixScale(space.matrixWorld).x;
    time+=elapsed;
    for(const side of sides){
      const {sign,now,last,wind}=side;
      now.copy(side.anchor).applyMatrix4(hips.matrixWorld);
      wind.copy(last).applyMatrix4(local).sub(target.copy(now).applyMatrix4(local)).multiplyScalar(scale/dt);
      last.copy(now);
      const speed=Math.hypot(wind.x,wind.y),draft=speed/(speed+2.8);
      const falling=smoothstep(wind.z,1,11),air=falling+.42*smoothstep(-wind.z,1,11);
      const across=wind.x/(speed+2.8),back=wind.y/(speed+2.8);
      for(const p of side.points){
        const {t,k,delta,speed:velocity}=p;
        const phase=time*5.8-3.5*t+sign*.85;
        const wave=(.045+.18*draft+.1*air)*Math.sin(phase);
        // Keep front ties in front, the train behind, and the two tails
        // outside the thighs. Airflow around fitted shorts opens the edge.
        let x=across+wave+sign*(.23*draft+.26*air),y=back+.12*wave;
        if(fit==='train')y=Math.max(-.05,y)+.34*air;
        if(fit==='sash')y=-.19-.62*draft-.32*air+.15*wave;
        if(fit==='shorts')x=sign*(.12+.63*draft+.41*air)+.23*across+wave;
        else if(fit!=='sash')x=sign*Math.max(-.08,x*sign);
        const z=.34*draft+.65*air+.15*wave-.13*smoothstep(-wind.z,1,10);
        target.set(x,y,z).clampLength(0,1).multiplyScalar(reach*t*t);
        const decay=Math.exp(-1.32*Math.sqrt(k)*h);
        for(let n=0;n<count;n++){
          velocity.addScaledVector(target,k*h).addScaledVector(delta,-k*h).multiplyScalar(decay);
          delta.addScaledVector(velocity,h);
        }
        p.out.copy(delta).multiplyScalar(weight);
      }
    }
  }
  const ribbons=fit==='tails'||fit==='sash';
  const parts=Object.freeze({robe:ribbons?0:8,sleeves:sleeves?.points??0,streamers:ribbons?8:0});
  return {parts,points:8+parts.sleeves,update,reset,project:surface.project,
    dispose(){surface.dispose();sleeves?.dispose();}};
}
