import * as THREE from './vendor/three.module.js';

// Rendering-only garment clearance; gameplay bones and weapon sockets stay native.
const COUNT=4,PASSES=12;
const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const vector=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
export function validateSkirtCollision(spec,vertices,bones=30,materials=Infinity){
  if(!spec)return;
  if(spec.schema!==1||!Number.isInteger(spec.vertexStart)||!Number.isInteger(spec.vertexCount)||spec.vertexStart<0||spec.vertexCount<1||spec.vertexStart+spec.vertexCount>vertices||!Number.isFinite(spec.pinStart)||!Number.isFinite(spec.pinEnd)||spec.pinEnd<=spec.pinStart||!Array.isArray(spec.materials)||!spec.materials.length||spec.materials.some(i=>!Number.isInteger(i)||i<0||i>=materials)||!Array.isArray(spec.capsules)||spec.capsules.length!==COUNT)throw new Error('Invalid skirt collision range');
  for(const c of spec.capsules)if(![c.fromBone,c.toBone].every(i=>Number.isInteger(i)&&i>=0&&i<bones)||![c.radius,c.tipRadius].every(r=>Number.isFinite(r)&&r>0&&r<5)||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.start>=c.end||c.end>1)throw new Error('Invalid skirt collision capsule');
  if(spec.hemStart!==undefined||spec.hemEnd!==undefined)if(!Number.isFinite(spec.hemStart)||!Number.isFinite(spec.hemEnd)||spec.hemEnd<=spec.hemStart)throw new Error('Invalid skirt hem range');
  if(spec.hip&&(!Number.isInteger(spec.hip.bone)||spec.hip.bone<0||spec.hip.bone>=bones||!vector(spec.hip.center)||!vector(spec.hip.radii)||spec.hip.radii.some(r=>r<=0||r>5)))throw new Error('Invalid skirt hip envelope');
  if(spec.clearanceWeights!==undefined&&(!Array.isArray(spec.clearanceWeights)||spec.clearanceWeights.length!==spec.vertexCount||
    spec.clearanceWeights.some(w=>!Number.isFinite(w)||w<0||w>1)))throw new Error('Invalid skirt clearance weights');
  if(spec.train!==undefined){
    const t=spec.train;
    if(!spec.hip||!t||![t.pivotY,t.pivotZ,t.clearance].every(Number.isFinite)||t.clearance<=0||t.clearance>5)
      throw new Error('Invalid skirt train');
  }
  if(spec.maxOffset!==undefined&&(!Number.isFinite(spec.maxOffset)||spec.maxOffset<=0))throw new Error('Invalid skirt clearance limit');
}
const hipPoint=new THREE.Vector3();
function clearHip(point,hip){
  if(!hip)return false;
  hipPoint.copy(point).applyMatrix4(hip.inverse);
  const x=(hipPoint.x-hip.center.x)/hip.radii.x,y=(hipPoint.y-hip.center.y)/hip.radii.y,z=(hipPoint.z-hip.center.z)/hip.radii.z,d=Math.hypot(x,y,z);
  if(d>=1-1e-5)return false;
  if(d<1e-6)hipPoint.copy(hip.center).add(new THREE.Vector3(0,hip.radii.y,0));
  else hipPoint.set(hip.center.x+x*hip.radii.x/d,hip.center.y+y*hip.radii.y/d,hip.center.z+z*hip.radii.z/d);
  point.copy(hipPoint).applyMatrix4(hip.matrix);return true;
}
// Intersect a fixed panel direction with a tapered leg volume. Choosing the
// outer exit keeps the rear cloth behind the leg even after it crosses the panel.
function legExit(p,d,c){
  let exit=0;
  for(const [q,r] of [[c.start,c.radius],[c.end,c.tipRadius]]){
    const x=p.x-q.x,y=p.y-q.y,z=p.z-q.z,b=x*d.x+y*d.y+z*d.z,h=b*b-x*x-y*y-z*z+r*r;
    if(h>=0)exit=Math.max(exit,-b+Math.sqrt(h));
  }
  let x=c.end.x-c.start.x,y=c.end.y-c.start.y,z=c.end.z-c.start.z;
  const length=Math.hypot(x,y,z);if(length<1e-6)return Math.max(0,exit);x/=length;y/=length;z/=length;
  const ox=p.x-c.start.x,oy=p.y-c.start.y,oz=p.z-c.start.z,h0=ox*x+oy*y+oz*z,hd=d.x*x+d.y*y+d.z*z;
  const slope=(c.tipRadius-c.radius)/length,r0=c.radius+slope*h0,dr=slope*hd;
  const a=1-hd*hd-dr*dr,b=ox*d.x+oy*d.y+oz*d.z-h0*hd-r0*dr,cc=ox*ox+oy*oy+oz*oz-h0*h0-r0*r0;
  const accept=t=>{const h=h0+hd*t;if(h>=0&&h<=length)exit=Math.max(exit,t);};
  if(Math.abs(a)<1e-6){if(Math.abs(b)>1e-6)accept(-cc/(2*b));}
  else{const h=b*b-a*cc;if(h>=0){const r=Math.sqrt(h);accept((-b-r)/a);accept((-b+r)/a);}}
  return Math.max(0,exit);
}
function insideLeg(p,c,factor){
  const ax=c.end.x-c.start.x,ay=c.end.y-c.start.y,az=c.end.z-c.start.z;
  const t=THREE.MathUtils.clamp(((p.x-c.start.x)*ax+(p.y-c.start.y)*ay+(p.z-c.start.z)*az)/Math.max(ax*ax+ay*ay+az*az,1e-8),0,1);
  const radius=THREE.MathUtils.lerp(c.radius,c.tipRadius,t)*factor;
  return Math.hypot(p.x-c.start.x-ax*t,p.y-c.start.y-ay*t,p.z-c.start.z-az*t)<radius;
}
const hipDirection=new THREE.Vector3();
function hipExit(point,direction,hip){
  if(!hip)return 0;
  hipPoint.copy(point).applyMatrix4(hip.inverse).sub(hip.center).divide(hip.radii);
  // Transform a direction without translation, preserving its parameter length.
  const m=hip.inverse.elements;hipDirection.set(m[0]*direction.x+m[4]*direction.y+m[8]*direction.z,m[1]*direction.x+m[5]*direction.y+m[9]*direction.z,m[2]*direction.x+m[6]*direction.y+m[10]*direction.z).divide(hip.radii);
  const a=hipDirection.lengthSq(),b=hipPoint.dot(hipDirection),h=b*b-a*(hipPoint.lengthSq()-1);
  return h>=0&&a>1e-8?Math.max(0,(-b+Math.sqrt(h))/a):0;
}
// The first pair describes the thighs, the second the shins. A folded
// shin can reach the waist, above the usual hem-only collision band.
const TUCK_RADIUS=1.54;
function legScale(c,i,hem){
  return i<2 ? 1 : hem+(c.tuck||0)*(TUCK_RADIUS-hem);
}
// Stateless projection also supplies CPU inspection and regression tests.
export function projectSkirtPoint(point,capsules,weight=1,{hem=1,hip=null,outward=null,layer=0}={}){
  if(weight<=0)return point;
  if(outward){
    if(layer>0){
      capsules=capsules.map(c=>({...c,radius:c.radius+layer,tipRadius:c.tipRadius+layer}));
      if(hip)hip={...hip,radii:hip.radii.clone().addScalar(layer)};
    }
    let exit=hipExit(point,outward,hip);
    for(let i=0;i<capsules.length;i++){
      const c=capsules[i],factor=legScale(c,i,hem);
      if(factor>0&&(i<2||c.tuck>.6||insideLeg(point,c,factor)))exit=Math.max(exit,legExit(point,outward,{start:c.start,end:c.end,radius:c.radius*factor,tipRadius:c.tipRadius*factor}));
    }
    const ox=point.x,oy=point.y,oz=point.z;
    point.addScaledVector(outward,exit);
    // Resolve contacts introduced by moving the cloth past a thigh.
    projectSkirtPoint(point,capsules,1,{hem,hip});
    return point.set(ox+(point.x-ox)*weight,oy+(point.y-oy)*weight,oz+(point.z-oz)*weight);
  }
  const ox=point.x,oy=point.y,oz=point.z;
  for(let pass=0;pass<PASSES;pass++){
    let moved=clearHip(point,hip);
    for(let i=0;i<capsules.length;i++){
      const c=capsules[i],ax=c.end.x-c.start.x,ay=c.end.y-c.start.y,az=c.end.z-c.start.z;
      const t=THREE.MathUtils.clamp(((point.x-c.start.x)*ax+(point.y-c.start.y)*ay+(point.z-c.start.z)*az)/Math.max(ax*ax+ay*ay+az*az,1e-8),0,1);
      const x=c.start.x+ax*t,y=c.start.y+ay*t,z=c.start.z+az*t;
      const dx=point.x-x,dy=point.y-y,dz=point.z-z,d=Math.hypot(dx,dy,dz),radius=THREE.MathUtils.lerp(c.radius,c.tipRadius,t)*legScale(c,i,hem);
      if(d<radius-1e-5){moved=true;const scale=(radius-d)/Math.max(d,1e-6);if(d<1e-6)point.x+=radius;else{point.x+=dx*scale;point.y+=dy*scale;point.z+=dz*scale;}}
    }
    if(!moved)break;
  }
  clearHip(point,hip);
  point.set(ox+(point.x-ox)*weight,oy+(point.y-oy)*weight,oz+(point.z-oz)*weight);return point;
}
const declarations=`
attribute float skirtClearance;
attribute float skirtHemClearance;
attribute vec3 skirtOutward;
attribute float skirtLayerOffset;
uniform float skirtOutwardEnabled;
uniform float skirtEnabled;
uniform float skirtStride;
uniform float skirtMaxOffset;
uniform vec4 skirtFrom[${COUNT}];
uniform vec4 skirtTo[${COUNT}];
uniform float skirtHipEnabled;
uniform mat4 skirtHipToModel;
uniform mat4 skirtModelToHip;
uniform vec3 skirtHipCenter;
uniform vec3 skirtHipRadii;
float sphereExit(vec3 p,vec3 d,vec3 c,float r) {
  vec3 o=p-c;float b=dot(o,d),h=b*b-dot(o,o)+r*r;
  return h>=0.0?max(0.0,-b+sqrt(max(0.0,h))):0.0;
}
float legExit(vec3 p,vec3 d,vec4 from,vec4 to) {
  float result=max(sphereExit(p,d,from.xyz,from.w),sphereExit(p,d,to.xyz,to.w));
  vec3 axis=to.xyz-from.xyz;float len=length(axis);if(len<0.000001)return result;axis/=len;
  vec3 o=p-from.xyz;float h0=dot(o,axis),hd=dot(d,axis),slope=(to.w-from.w)/len;
  float r0=from.w+slope*h0,dr=slope*hd;
  float a=1.0-hd*hd-dr*dr,b=dot(o,d)-h0*hd-r0*dr,c=dot(o,o)-h0*h0-r0*r0;
  if(abs(a)<0.000001){
    if(abs(b)>0.000001){float t=-c/(2.0*b),h=h0+hd*t;if(h>=0.0&&h<=len)result=max(result,t);}
  }else{
    float h=b*b-a*c;
    if(h>=0.0)for(int j=0;j<2;j++){
      float t=(-b+(j==0?-1.0:1.0)*sqrt(max(0.0,h)))/a,z=h0+hd*t;
      if(z>=0.0&&z<=len)result=max(result,t);
    }
  }
  return result;
}
#ifdef SKIRT_KICKS
uniform vec3 skirtKick[2];
#endif
vec4 skirtScales(float hem){
  vec4 scales=vec4(1.,1.,hem,hem);
#ifdef SKIRT_KICKS
  scales.zw=mix(scales.zw,vec2(${TUCK_RADIUS}),vec2(skirtKick[0].z,skirtKick[1].z));
#endif
  return scales;
}
float skirtPadding();
vec3 clearSkirt(vec3 p,float hem);
vec3 clearSkirtOutward(vec3 p,float hem,vec3 d) {
  float result=0.0;
  if(skirtHipEnabled>0.5){
    vec3 o=((skirtModelToHip*vec4(p,1.0)).xyz-skirtHipCenter)/(skirtHipRadii+vec3(skirtPadding()));
    vec3 ray=(skirtModelToHip*vec4(d,0.0)).xyz/(skirtHipRadii+vec3(skirtPadding()));
    float a=dot(ray,ray),b=dot(o,ray),h=b*b-a*(dot(o,o)-1.0);
    if(h>=0.0&&a>0.00000001)result=max(result,(-b+sqrt(max(0.0,h)))/a);
  }
  vec4 scales=skirtScales(hem);
  for(int i=0;i<4;i++){
    float f=scales[i];
    vec3 axis=skirtTo[i].xyz-skirtFrom[i].xyz;
    float t=clamp(dot(p-skirtFrom[i].xyz,axis)/max(dot(axis,axis),0.00000001),0.0,1.0);
    bool contact=distance(p,mix(skirtFrom[i].xyz,skirtTo[i].xyz,t))<(mix(skirtFrom[i].w,skirtTo[i].w,t)+skirtPadding())*f;
#ifdef SKIRT_KICKS
    if(i>=2)contact=contact||skirtKick[i-2].z>.6;
#endif
    if(f>0.0&&(i<2||contact))result=max(result,legExit(p,d,vec4(skirtFrom[i].xyz,(skirtFrom[i].w+skirtPadding())*f),vec4(skirtTo[i].xyz,(skirtTo[i].w+skirtPadding())*f)));
  }
  return clearSkirt(p+d*result,hem);
}
float skirtPadding(){return skirtLayerOffset*skirtOutwardEnabled;}
vec3 clearHip(vec3 p) {
  if(skirtHipEnabled<0.5)return p;
  vec3 local=(skirtModelToHip*vec4(p,1.0)).xyz;
  vec3 q=(local-skirtHipCenter)/(skirtHipRadii+vec3(skirtPadding()));
  float d=length(q);
  if(d>=0.99999)return p;
  local=skirtHipCenter+(d<0.000001?vec3(0.0,skirtHipRadii.y+skirtPadding(),0.0):q*(skirtHipRadii+vec3(skirtPadding()))/d);
  return (skirtHipToModel*vec4(local,1.0)).xyz;
}
vec3 clearSkirt(vec3 p,float hem) {
  vec4 scales=skirtScales(hem);
  for(int pass=0;pass<${PASSES};pass++) {
    vec3 hip=clearHip(p);
    bool moved=distance(hip,p)>0.000001;p=hip;
    for(int i=0;i<${COUNT};i++) {
      vec3 axis=skirtTo[i].xyz-skirtFrom[i].xyz;
      float t=clamp(dot(p-skirtFrom[i].xyz,axis)/max(dot(axis,axis),0.00000001),0.0,1.0);
      vec3 delta=p-mix(skirtFrom[i].xyz,skirtTo[i].xyz,t);
      float d=length(delta),r=(mix(skirtFrom[i].w,skirtTo[i].w,t)+skirtPadding())*scales[i];
      if(d<r-0.00001){moved=true;p+=d<0.000001?vec3(r,0.0,0.0):delta*((r-d)/d);}
    }
    if(!moved)break;
  }
  return clearHip(p);
}
`;
export function createSkirtCollision({spec,mesh,bones,restPose=()=>false,strideWeight=null}){
  validateSkirtCollision(spec,mesh.geometry.attributes.position.count,bones.length,mesh.material.length);
  const positions=mesh.geometry.attributes.position,weights=new Float32Array(positions.count),hemWeights=new Float32Array(positions.count),directions=new Float32Array(positions.count*3),layers=new Float32Array(positions.count);
  for(let i=spec.vertexStart;i<spec.vertexStart+spec.vertexCount;i++){
    directions[i*3]=positions.getX(i)/(3.7*3.7);directions[i*3+1]=(positions.getY(i)+.38)/(2.7*2.7);
    layers[i]=.04+.015*(positions.getX(i)**2+(positions.getY(i)+.38)**2);
    weights[i]=(1-smooth(spec.pinStart,spec.pinEnd,positions.getZ(i)))*(spec.clearanceWeights?.[i-spec.vertexStart]??1);
    hemWeights[i]=spec.hemStart===undefined?1:1-smooth(spec.hemStart,spec.hemEnd,positions.getZ(i));
  }
  mesh.geometry.setAttribute('skirtLayerOffset',new THREE.BufferAttribute(layers,1));
  mesh.geometry.setAttribute('skirtOutward',new THREE.BufferAttribute(directions,3));
  mesh.geometry.setAttribute('skirtClearance',new THREE.BufferAttribute(weights,1));
  mesh.geometry.setAttribute('skirtHemClearance',new THREE.BufferAttribute(hemWeights,1));
  const capsules=spec.capsules.map(c=>({start:new THREE.Vector3(),end:new THREE.Vector3(),radius:c.radius,tipRadius:c.tipRadius}));
  const hip=spec.hip?{matrix:new THREE.Matrix4(),inverse:new THREE.Matrix4(),center:new THREE.Vector3().fromArray(spec.hip.center),radii:new THREE.Vector3().fromArray(spec.hip.radii)}:null;
  const uniforms={skirtStride:{value:0},skirtOutwardEnabled:{value:spec.outward?1:0},skirtEnabled:{value:1},skirtMaxOffset:{value:spec.maxOffset??0},skirtFrom:{value:capsules.map(()=>new THREE.Vector4())},skirtTo:{value:capsules.map(()=>new THREE.Vector4())},skirtHipEnabled:{value:hip?1:0},skirtHipToModel:{value:hip?.matrix||new THREE.Matrix4()},skirtModelToHip:{value:hip?.inverse||new THREE.Matrix4()},skirtHipCenter:{value:hip?.center||new THREE.Vector3()},skirtHipRadii:{value:hip?.radii||new THREE.Vector3(1,1,1)}};
  // A fast heel can cross a long panel entirely between frames. In hip
  // space, swing the trailing fabric behind the shins around the waist.
  // Match this projection in project() for CPU picking and inspection.
  const kicks=spec.highKicks&&hip?[new THREE.Vector3(),new THREE.Vector3()]:null;
  if(kicks)uniforms.skirtKick={value:kicks};
  const train=spec.train;
  const sweep=train?new THREE.Vector4(train.pivotY,train.pivotZ,1,0):null;
  const floor=train?new THREE.Vector3(0,0,.12):null;
  const surfaceNormal=train?new THREE.Vector3():null;
  if(train){
    uniforms.skirtSweep={value:sweep};
    uniforms.skirtFloor={value:floor};
  }
  const swing=train?`
        vec3 local=(skirtModelToHip*vec4(transformed,1.0)).xyz;
        vec2 arm=local.yz-skirtSweep.xy;
        vec2 axis=skirtSweep.zw;
        float fold=.24*max(0.0,position.y-skirtSweep.x);
        float freeEnd=1.0-smoothstep(skirtSweep.y-6.0,skirtSweep.y,position.z);
        float rear=smoothstep(-1.4,2.45,position.y)*freeEnd*skirtClearance;
        if(rear>0.0 && dot(arm,axis)<fold && arm.y<0.0){
          local.yz=skirtSweep.xy+length(arm)*vec2(axis.y,-axis.x)+fold*axis;
          transformed=mix(transformed,(skirtHipToModel*vec4(local,1.0)).xyz,rear);
        }
        float ground=dot(skirtFloor,vec3(transformed.xy,1.0));
        float gap=transformed.z-ground;
        if(gap<.8)transformed.z=ground+.64/(1.6-gap);`:'';
  function install(material){
    const compile=material.onBeforeCompile,cache=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      compile.call(material,shader,renderer);Object.assign(shader.uniforms,uniforms);
      const normal=material.isMeshStandardMaterial?`
#ifndef FLAT_SHADED
        if(skirtOutwardEnabled>0.5){
          float shift=length(corrected-transformed)*skirtClearance;
          // Shadow normalBias uses transformedNormal, while lighting uses vNormal.
          // Both must follow the corrected cloth surface after projection.
          // Small running contacts should retain the light on the pleats.
          float correction=mix(.88*smoothstep(.02,.45,shift),.32*smoothstep(.01,1.35,shift),skirtStride);
          transformedNormal=normalize(mix(transformedNormal,normalize(normalMatrix*direction),correction));
          vNormal=transformedNormal;
        }
#endif
      `:'';
      shader.vertexShader=(kicks?'#define SKIRT_KICKS\n':'')+(train?'uniform vec4 skirtSweep;\nuniform vec3 skirtFloor;\n':'')+declarations+shader.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
      if(skirtEnabled>0.5 && skirtClearance>0.0){
        vec3 radial=skirtOutward;
#ifdef SKIRT_KICKS
        radial.xy/=max(length(radial.xy),1.e-8);
        radial.z=max(0.,max(dot(radial.xy,skirtKick[0].xy),dot(radial.xy,skirtKick[1].xy)));
#endif
        vec3 direction=normalize((skirtHipToModel*vec4(radial,0.0)).xyz);
        vec3 corrected=skirtOutwardEnabled>0.5?clearSkirtOutward(transformed,skirtHemClearance,direction):clearSkirt(transformed,skirtHemClearance);
        ${normal}
        vec3 shift=(corrected-transformed)*skirtClearance;
        if(skirtMaxOffset>0.0)shift*=min(1.0,skirtMaxOffset/max(length(shift),0.000001));
        transformed+=shift;${swing}
      }`);
    };
    material.customProgramCacheKey=()=>cache+':skirt-clearance-v7'+(train?'-train':'')+(kicks?'-kicks':'');material.needsUpdate=true;
  }
  for(const i of spec.materials)install(mesh.material[i]);
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide}),distance=new THREE.MeshDistanceMaterial({side:THREE.DoubleSide});
  install(depth);install(distance);mesh.customDepthMaterial=depth;mesh.customDistanceMaterial=distance;
  const inverse=new THREE.Matrix4(),a=new THREE.Vector3(),b=new THREE.Vector3();
  function sync(ground){
    uniforms.skirtStride.value=strideWeight?.()??0;
    uniforms.skirtEnabled.value=restPose()?0:1;inverse.copy(mesh.matrixWorld).invert();
    spec.capsules.forEach((c,i)=>{
      bones[c.fromBone].getWorldPosition(a).applyMatrix4(inverse);bones[c.toBone].getWorldPosition(b).applyMatrix4(inverse);
      capsules[i].start.copy(a).lerp(b,c.start);capsules[i].end.copy(a).lerp(b,c.end);
      const {start,end}=capsules[i];uniforms.skirtFrom.value[i].set(start.x,start.y,start.z,c.radius);uniforms.skirtTo.value[i].set(end.x,end.y,end.z,c.tipRadius);
    });
    if(hip){hip.matrix.copy(inverse).multiply(bones[spec.hip.bone].matrixWorld).multiply(mesh.skeleton.boneInverses[spec.hip.bone]).multiply(mesh.bindMatrix);hip.inverse.copy(hip.matrix).invert();}
    // Tilt the projection above an extended thigh instead of pushing along
    // its axis. For a tucked knee the shin needs room on the outside too.
    // Two vectors per actor drive the surface, depth pass and CPU inspection.
    if(kicks)for(let i=0;i<2;i++){
      const thigh=capsules[i],shin=capsules[i+2];
      a.subVectors(thigh.end,thigh.start).transformDirection(hip.inverse);
      b.subVectors(shin.end,shin.start).transformDirection(hip.inverse);
      const tuck=smooth(.06,.27,a.z)*smooth(.01,.41,-a.dot(b));
      const lift=1.74*smooth(-.64,.07,a.z)*(1-smooth(.23,.55,a.z)*tuck);
      const k=kicks[i].set(a.x,a.y,0).normalize().multiplyScalar(lift);
      k.z=shin.tuck=tuck;
    }
    // At the start of a crouching sweep both legs press the same pleats.
    // Let the tucked shin guide them before the opposite thigh lifts them.
    if(kicks&&spec.crossRelief){
      const [left,right]=kicks;
      const l=1-spec.crossRelief*right.z,r=1-spec.crossRelief*left.z;
      left.x*=l;left.y*=l;
      right.x*=r;right.y*=r;
    }
    if(train){
      // Approximate the ramp under the train with one support plane, instead
      // of querying the terrain for each vertex of the costume.
      floor.set(0,0,.12);
      if(ground){
        a.setFromMatrixPosition(mesh.matrixWorld);
        surfaceNormal.set(0,1,0);
        const height=ground(a.x,a.z,surfaceNormal);
        if(Number.isFinite(height)){
          a.y=height;a.applyMatrix4(inverse);
          const n=surfaceNormal.transformDirection(inverse);
          if(n.z>.38)floor.set(-n.x/n.z,-n.y/n.z,a.z+.12);
        }
      }
      let slope=0;
      for(const c of capsules){
        a.copy(c.end).applyMatrix4(hip.inverse);
        slope=Math.max(slope,(a.y-train.pivotY+train.clearance)/Math.max(1,train.pivotZ-a.z));
      }
      sweep.z=1/Math.hypot(1,slope);sweep.w=slope*sweep.z;
    }
  }
  sync();
  const outward=new THREE.Vector3(),original=new THREE.Vector3(),offset=new THREE.Vector3();
  return {sync,project(index,point){
    const weight=uniforms.skirtEnabled.value*weights[index];
    if(weight<=0)return point;
    let direction=null;
    if(spec.outward){
      outward.fromArray(directions,index*3);
      if(kicks){
        outward.normalize();
        outward.z=Math.max(0,kicks[0].dot(outward),kicks[1].dot(outward));
      }
      direction=outward.transformDirection(hip?.matrix||mesh.matrix);
    }
    original.copy(point);
    projectSkirtPoint(point,capsules,weight,{hem:hemWeights[index],hip,outward:direction,layer:layers[index]});
    if(spec.maxOffset!==undefined)point.copy(offset.subVectors(point,original).clampLength(0,spec.maxOffset).add(original));
    if(train){
      const y=positions.getY(index),z=positions.getZ(index);
      const rear=smooth(-1.4,2.45,y)*(1-smooth(sweep.y-6,sweep.y,z))*weight;
      if(rear>0){
        a.copy(point).applyMatrix4(hip.inverse);
        const dy=a.y-sweep.x,dz=a.z-sweep.y,fold=.24*Math.max(0,y-sweep.x);
        if(dz<0&&dy*sweep.z+dz*sweep.w<fold){
          const r=Math.hypot(dy,dz);
          a.y=sweep.x+r*sweep.w+fold*sweep.z;a.z=sweep.y-r*sweep.z+fold*sweep.w;
          point.lerp(a.applyMatrix4(hip.matrix),rear);
        }
      }
      // Compress the last .8 units monotonically. A hard plane collapses
      // all lining and embroidery layers onto the same depth in low sweeps.
      const ground=floor.x*point.x+floor.y*point.y+floor.z,gap=point.z-ground;
      if(gap<.8)point.z=ground+.64/(1.6-gap);
    }
    return point;},snapshot(){return capsules.map(c=>({start:c.start.clone(),end:c.end.clone(),radius:c.radius,tipRadius:c.tipRadius}));},dispose(){depth.dispose();distance.dispose();}};
}
