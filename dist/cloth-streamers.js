import * as THREE from './vendor/three.module.js';

// Silver-blue silk to match the waist sash. Both tails share one draw and one
// small mipmapped fabric swatch, including the silver piping and woven lozenges.
function makeSilk(){
  const w=48,h=512,pixels=new Uint8Array(w*h*4);
  const smooth=THREE.MathUtils.smoothstep;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=Math.abs((x+.5)/w*2-1),v=(y+.5)/h;
    const diamond=Math.abs(v-.875)*15+u;
    const silver=u>.89||Math.abs(u-.73)<.027||Math.abs(diamond-.51)<.062||
      diamond<.15||Math.abs(v-.956)<.004||Math.abs(v-.973)<.002;
    const sheen=1-.18*u*u+.036*Math.cos(13*u+2*v)-.22*smooth(v,.7,1);
    const d=4*(x+y*w);
    pixels[d]=silver?236:143*sheen;
    pixels[d+1]=silver?233:167*sheen;
    pixels[d+2]=silver?248:214*sheen;
    pixels[d+3]=255;
  }
  const map=new THREE.DataTexture(pixels,w,h);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.48,metalness:.055});
}

const COUNT=10, STEPS=3, ROWS=(COUNT-1)*STEPS+1, WIDTH=5;
const DT=1/60;
const BELT=25.91;
const vec=()=>new THREE.Vector3();
const vectors=(length=COUNT)=>Array.from({length},vec);

function makeRibbons(){
  const geometry=new THREE.BufferGeometry(),indices=[],uv=[];
  const n=ROWS*WIDTH*2;
  for(let side=0;side<2;side++)for(let row=0;row<ROWS;row++)for(let k=0;k<WIDTH;k++){
    uv.push(k/(WIDTH-1),row/(ROWS-1));
    if(row&&k){
      const i=(side*ROWS+row)*WIDTH+k;
      indices.push(i-WIDTH-1,i-WIDTH,i,i-WIDTH-1,i,i-1);
    }
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const ribbons=new THREE.Mesh(geometry,makeSilk());
  ribbons.name='cloth-streamers';
  ribbons.frustumCulled=false;
  ribbons.receiveShadow=true;
  ribbons.visible=false;
  return ribbons;
}

// World-space chains follow the moving back quarters of the robe. The top
// point belongs to the belt on the spine, above the first ring of panels.
export function createClothStreamers({mesh,space,rig,profile,rest,bones,panels}){
  const ribbons=makeRibbons();
  mesh.add(ribbons);
  const {geometry,material}=ribbons;
  const {position}=geometry.attributes;
  const spine=mesh.skeleton.bones[2],bind=mesh.skeleton.boneInverses[2];
  const cols=rig.panels,rows=profile.radius.length;
  const tails=[1,-1].map((side,index)=>({
    side,index,col:side>0?1:cols/2-1,
    anchor:new THREE.Vector3(2.19*side,.61,BELT).applyMatrix4(bind),
    length:side>0?18.6:16.9,
    current:vectors(),last:vectors(),guide:vectors(),p:vectors(),velocity:vectors(),origin:vectors(),
    previous:vectors(),offset:vectors(),samples:vectors(ROWS),
    outward:vec(),oldOutward:vec(),across:vec()
  }));
  const a=vec(),b=vec(),v=vec(),u=vec(),tangent=vec(),normal=vec(),outward=vec(),delta=vec();
  const inverse=new THREE.Matrix4(),spineFrame=new THREE.Matrix4();
  const root=vec(),oldRoot=vec(),back=vec(),flow=vec(),draft=vec();
  const wrists=[vec(),vec()];
  let initialized=false,time=0,acc=0,scale=1,descent=0;

  function sample(tail){
    const {side,col,anchor,length,current}=tail;
    current[0].copy(anchor).applyMatrix4(spine.matrixWorld);
    tail.across.set(side*.63,-.78,0).transformDirection(spineFrame);
    tail.outward.set(side*.82,.57,0).transformDirection(panels[col].matrixWorld);
    // Use the actual simulated rows rather than a static cylinder, so the
    // ribbons ride over the flared skirt on landing and in a spinning kick.
    for(let i=1;i<COUNT;i++){
      const t=i/(COUNT-1);
      const y=(length*t-(BELT-rig.pivot[2]))*(rows-1)/profile.length;
      const row=Math.max(0,Math.min(rows-2,Math.floor(y))),j=row*cols+col;
      a.copy(rest[j]).applyMatrix4(row?bones[j-cols].matrixWorld:panels[col].matrixWorld);
      b.copy(rest[j+cols]).applyMatrix4(bones[j].matrixWorld);
      current[i].lerpVectors(a,b,Math.max(0,y-row))
        .addScaledVector(tail.outward,scale*(.65+1.16*t));
      if(y<0)current[i].lerp(current[0],-y*profile.length/(rows-1)/(BELT-rig.pivot[2]));
    }
  }

  function step(tail,f,passes){
    const {side,length,last,current,guide,p,velocity,origin,previous,offset}=tail;
    const link=length*scale/(COUNT-1),speed=flow.length();
    outward.lerpVectors(tail.oldOutward,tail.outward,f).normalize();
    for(let i=0;i<COUNT;i++){
      const t=i/(COUNT-1);
      previous[i].copy(offset[i]);
      a.lerpVectors(last[i],current[i],f);
      delta.subVectors(a,guide[i]);
      guide[i].copy(a);
      if(i===0){p[i].copy(a);continue;}
      // Part of the frame displacement moves with the belt. The remaining
      // component becomes inertia, increasing towards the unsupported end.
      const wave=Math.sin(4.6*time-6.7*t+.87*side)+.31*Math.sin(7.5*time-8*t);
      velocity[i].multiplyScalar(Math.exp(-DT*(3.5+3*(1-t))));
      velocity[i].addScaledVector(offset[i],-DT*DT*(9+42*(1-t)**2));
      velocity[i].y+=DT*DT*scale*(t*(46+122*wave)*speed-85);
      velocity[i].x+=DT*DT*scale*37*t*wave;
      velocity[i].addScaledVector(outward,DT*DT*scale*t*(35+20*wave));
      velocity[i].addScaledVector(flow,DT*DT*scale*t*(208+45*wave));
      velocity[i].addScaledVector(back,DT*DT*scale*t*(30+12*wave+230*descent));
      origin[i].copy(a).add(offset[i]).addScaledVector(delta,-.91*t);
      p[i].addVectors(origin[i],velocity[i]);
      // Redirect updraft along the back when the character falls, keeping
      // the streamers clear of the head and the raised forearms.
      if(p[i].y>guide[0].y)p[i].addScaledVector(back,Math.max(0,-delta.y)*t*.25);
    }
    // Keep the centreline outside the robe and share stretch between links.
    for(let pass=0;pass<passes;pass++)for(let i=1;i<COUNT;i++){
      if(i<COUNT-1&&pass!==passes-1){
        p[i].lerp(v.lerpVectors(p[i-1],p[i+1],.5),.19);
      }
      const d=v.subVectors(p[i],p[i-1]).length();
      const share=i===1||pass===passes-1?1:.55;
      v.multiplyScalar(1-link/Math.max(1e-9,d));
      p[i].addScaledVector(v,-share);
      p[i-1].addScaledVector(v,1-share);
      const gap=v.subVectors(p[i],guide[i]).dot(outward);
      if(gap<0)p[i].addScaledVector(outward,-gap*.86);
      const rise=p[i].y-guide[0].y-i*link*.18;
      if(rise>0){
        p[i].y-=rise;
        p[i].addScaledVector(back,.48*rise);
      }
      for(const wrist of wrists){
        const distance=v.subVectors(p[i],wrist).length();
        if(distance<1.72*scale)p[i].addScaledVector(v,.85*(1.72*scale/Math.max(distance,1e-6)-1));
      }
    }
    for(let i=1;i<COUNT;i++){
      velocity[i].subVectors(p[i],origin[i]).clampLength(0,link*.75);
      offset[i].subVectors(p[i],guide[i]);
    }
  }

  function draw(tail,alpha,weight){
    const {current,previous,offset,p,samples,side,index}=tail;
    for(let i=0;i<COUNT;i++){
      p[i].lerpVectors(previous[i],offset[i],alpha).multiplyScalar(weight)
        .add(current[i]).applyMatrix4(inverse);
    }
    // Cubic centreline through the simulated points. Carry the width axis
    // along it, adding a gentle twist and a slight cup across the silk.
    for(let row=0;row<ROWS;row++){
      const i=Math.min(COUNT-2,Math.floor(row/STEPS)),s=row/STEPS-i,s2=s*s,s3=s2*s;
      const point=samples[row];
      point.copy(p[Math.max(i-1,0)]).multiplyScalar(-.5*s+s2-.5*s3)
        .addScaledVector(p[i],1-2.5*s2+1.5*s3)
        .addScaledVector(p[i+1],.5*s+2*s2-1.5*s3)
        .addScaledVector(p[Math.min(i+2,COUNT-1)],.5*(s3-s2));
    }
    u.copy(tail.across).transformDirection(inverse);
    for(let row=0;row<ROWS;row++){
      const t=row/(ROWS-1);
      tangent.subVectors(samples[Math.min(ROWS-1,row+1)],samples[Math.max(0,row-1)]).normalize();
      u.addScaledVector(tangent,-u.dot(tangent)).normalize();
      const twist=side*t*(1.26*Math.sin(time*2.7-5*t+.65*side)+.55);
      v.copy(u).applyAxisAngle(tangent,twist);
      normal.crossVectors(tangent,v);
      const half=weight*(.46+.24*Math.sin(Math.PI*.76*t));
      for(let k=0;k<WIDTH;k++){
        const r=2*k/(WIDTH-1)-1;
        a.copy(samples[row]).addScaledVector(v,r*half).addScaledVector(normal,.15*(1-r*r)*half);
        if(row>=ROWS-3)a.addScaledVector(tangent,-Math.abs(r)*.18*(row-ROWS+4));
        position.setXYZ((index*ROWS+row)*WIDTH+k,a.x,a.y,a.z);
      }
    }
  }

  function reset(){initialized=false;time=acc=descent=0;flow.set(0,0,0);ribbons.visible=false;}
  function update(dt,weight=1,low=false){
    if(!(dt>0))return;
    if(weight<=0){reset();return;}
    scale=v.setFromMatrixScale(space.matrixWorld).x;
    root.setFromMatrixPosition(space.matrixWorld);
    back.set(0,1,0).transformDirection(space.matrixWorld);
    wrists[0].setFromMatrixPosition(mesh.skeleton.bones[17].matrixWorld);
    wrists[1].setFromMatrixPosition(mesh.skeleton.bones[25].matrixWorld);
    inverse.copy(mesh.matrixWorld).invert();
    spineFrame.multiplyMatrices(spine.matrixWorld,bind);
    for(const tail of tails){
      sample(tail);
      if(!initialized){
        for(let i=0;i<COUNT;i++){
          tail.guide[i].copy(tail.current[i]);
          tail.offset[i].set(0,0,0);tail.previous[i].set(0,0,0);tail.velocity[i].set(0,0,0);
        }
      }
    }
    if(initialized){
      const fall=THREE.MathUtils.clamp((oldRoot.y-root.y)/(dt*scale*100),0,1);
      draft.subVectors(oldRoot,root);draft.y=0;
      draft.multiplyScalar(1/(draft.length()+dt*scale*11));
      acc+=dt;
      while(acc+1e-10>=DT){
        acc=Math.max(0,acc-DT);time+=DT;
        flow.lerp(draft,.135);
        descent+=(fall-descent)*(fall>descent ? .25 : .09);
        for(const tail of tails)step(tail,1-acc/dt,low?2:4);
      }
    }
    oldRoot.copy(root);
    for(const tail of tails){
      draw(tail,acc/DT,weight);
      for(let i=0;i<COUNT;i++)tail.last[i].copy(tail.current[i]);
      tail.oldOutward.copy(tail.outward);
    }
    initialized=true;ribbons.visible=true;
    position.needsUpdate=true;
    geometry.computeVertexNormals();
  }
  return {points:COUNT*2,reset,update,dispose(){
    ribbons.removeFromParent();geometry.dispose();material.map.dispose();material.dispose();
  }};
}
