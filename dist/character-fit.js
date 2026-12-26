import * as T from './vendor/three.module.js';

// A patch addresses one immutable source mesh, before UV seams are expanded
// into GPU buffers. Keep the skirt collider's original vertex range intact.
export function prepareCharacterFit(skin,fit){
  const n=skin.positions.length/3;
  const array=(a,length)=>Array.isArray(a)&&a.length===length&&a.every(Number.isFinite);
  const indices=(a,end)=>Array.isArray(a)&&a.every(i=>Number.isInteger(i)&&i>=0&&i<end);
  const fail=()=>{throw new Error('人物手部与下颌数据不匹配');};
  if(fit.source!==n||!fit.jaw||fit.hands?.length!==2)fail();
  const j=fit.jaw;
  if(!indices(j.vertices,n)||!indices(j.joints,n)||!array(j.positions,j.vertices.length*3)||
    !array(j.normals,j.vertices.length*3)||!array(j.weights,j.joints.length*4)||
    !indices(j.bones,30)||j.bones.length!==j.weights.length)fail();
  for(const [side,h] of fit.hands.entries()){
    const m=h.weight?.length;
    if(h.bone!==(side?17:25)||!m||!indices(h.fore,n)||!indices(h.remove,skin.faces.length)||
      !indices(h.triangles,m)||h.triangles.length%3||!array(h.anchor,3)||!array(h.basis,9)||
      !['positions','normals','closed','closedNormals','colors'].every(k=>array(h[k],3*m))||
      !h.weight.every(w=>Number.isFinite(w)&&w>=0&&w<=1))fail();
  }
  function scatter(ids,size,source,dest){
    for(let i=0;i<ids.length;i++)for(let k=0;k<size;k++)dest[ids[i]*size+k]=source[i*size+k];
  }
  scatter(j.vertices,3,j.positions,skin.positions);
  scatter(j.vertices,3,j.normals,skin.normals);
  scatter(j.joints,4,j.bones,skin.skinIndices);
  scatter(j.joints,4,j.weights,skin.skinWeights);
  for(const h of fit.hands)for(const i of h.fore){
    skin.skinIndices[i*4]=h.bone-1;
    skin.skinWeights[i*4]=1;
    skin.skinWeights.fill(0,i*4+1,i*4+4);
  }
  skin.handFit=fit.hands;
  for(const [slot,portrait] of Object.entries(fit.portraits??{})){
    if(!skin.materials[slot])fail();
    skin.materials[slot].portrait=portrait;
  }
  if(j.softenBake)skin.materials[0].softenJaw=true;
}

// Soften the old scan's relief at the join under the GLB head. Neck
// colours encode the tint weight in red and soft jaw occlusion in green.
export function softenJawBake(material){
  const base=material.onBeforeCompile,cacheKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>cacheKey+':smooth-jaw';
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);
    const varying='varying vec3 jawRest;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n jawRest=position;');
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 jawNormal=normal;
      #include <normal_fragment_maps>
      float jawMask=(1.-smoothstep(.46,1.08,abs(jawRest.x)))*smoothstep(.64,1.11,-jawRest.y)
                   *smoothstep(34.23,34.60,jawRest.z)*(1.-smoothstep(35.05,35.21,jawRest.z));
      #ifdef USE_COLOR
        jawMask=max(jawMask,vColor.r);
        diffuseColor.rgb*=1.-.42*vColor.g;
      #endif
      normal=normalize(mix(normal,jawNormal,jawMask));
    `);
  };
}

// The original faces across the wrist are replaced, not drawn underneath.
// Both sides of the seam have the same forearm weight and normal.
export function appendHands(geometry,materials,indices,hands,soft){
  const old=geometry.attributes.position.count;
  const total=old+hands[0].weight.length+hands[1].weight.length;
  if(!geometry.attributes.color)geometry.setAttribute('color',new T.Uint8BufferAttribute(new Uint8Array(3*old).fill(255),3,true));
  for(const [key,attr] of Object.entries(geometry.attributes)){
    const buffer=new attr.array.constructor(total*attr.itemSize);
    buffer.set(attr.array);
    geometry.setAttribute(key,new T.BufferAttribute(buffer,attr.itemSize,attr.normalized));
  }
  const attrs=geometry.attributes;
  const start=indices.length;
  let first=old;
  for(const h of hands){
    attrs.position.array.set(h.positions,first*3);
    attrs.normal.array.set(h.normals,first*3);
    attrs.color.array.set(h.colors,first*3);
    for(const i of h.triangles)indices.push(i+first);
    for(let i=0;i<h.weight.length;i++){
      attrs.skinIndex.setXYZW(i+first,h.bone,h.bone-1,0,0);
      attrs.skinWeight.setXYZW(i+first,h.weight[i],1-h.weight[i],0,0);
    }
    first+=h.weight.length;
  }
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.75,side:T.DoubleSide});
  if(soft){
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',
        'totalEmissiveRadiance+=diffuseColor.rgb*.273;diffuseColor.rgb*=.705;\n#include <lights_physical_fragment>');
    };
  }
  geometry.addGroup(start,indices.length-start,materials.length);
  materials.push(mat);
}

const handles={
  sword:[.038,1.55,.049],spear:[0,0,0],ninja:[0,1.48,0],dagger:[0,.04,0],
  dual:[-.02,1.20,.015],blade:[.17,1.42,-.03],hammer:[0,0,-.02],
  knuckle:[0,0,0],qiankun:[0,0,0],wheel:[0,.26,0],dart:[0,.25,0],musket:[0,.34,0]
};

function makeHand(mesh,rig,spec,first){
  const {bone,weight}=spec,hand=rig.bones[bone],fore=hand.parent;
  const local=rig.skeleton.boneInverses[bone];
  const anchor=new T.Vector3().fromArray(spec.anchor).applyMatrix4(local);
  const neutral=new T.Quaternion().setFromRotationMatrix(rig.restMatrices[bone-1].clone().invert().multiply(rig.restMatrices[bone]));
  const axis=hand.position.clone().normalize(),twist=new T.Quaternion(),rel=new T.Quaternion();
  const grip=new T.Vector3(),point=new T.Vector3(),offset=new T.Vector3();
  const transform=new T.Matrix4(),nativeInverse=new T.Matrix4();
  const attrs=mesh.geometry.attributes;
  let amount=0,active=false,sliding=false,profile=0;
  let wrapped=spec.closed;
  // Fit the fingers to the cross-section of a round staff or a flatter
  // hilt. Work in the grip frame and blend out before the wrist seam.
  const basis=new T.Matrix3().set(...spec.basis),back=basis.clone().transpose();
  const center=new T.Vector3().fromArray(spec.anchor),radial=new T.Vector3();
  function setProfile(entry){
    if(!entry)return;
    const stock=!entry.modelId?.startsWith('collection-');
    const next=entry.weapon==='hammer'&&stock?3:entry.weapon==='spear'&&stock?2:
      (entry.weapon==='dual'||entry.weapon==='sword')&&stock?1:0;
    if(next===profile)return;
    profile=next;amount=-1;
    wrapped=spec.closed;
    if(!profile)return;
    wrapped=new Float32Array(spec.closed.length);
    const wide=profile===3 ? .285 : profile===2 ? .217 : 0;
    for(let i=0;i<wrapped.length;i+=3){
      radial.fromArray(spec.closed,i).sub(center).applyMatrix3(basis);
      const r=Math.max(.15,Math.hypot(radial.x,radial.z));
      const falloff=1-T.MathUtils.smoothstep(r,.63,1.23);
      radial.x*=1+wide*falloff/r;
      radial.z*=1+(wide||(entry.weapon==='dual'?-.101:-.076))*falloff/r;
      radial.applyMatrix3(back).add(center).toArray(wrapped,i);
    }
  }
  function close(t){
    if(amount===t)return;
    amount=t;
    for(const [attr,from,to] of [[attrs.position,spec.positions,wrapped],[attrs.normal,spec.normals,spec.closedNormals]]){
      for(let i=0;i<to.length;i++)attr.array[first*3+i]=from[i]+(to[i]-from[i])*t;
      attr.addUpdateRange(first*3,weight.length*3);
      attr.needsUpdate=true;
    }
  }
  function equip(entry,support=null){
    setProfile(entry||support);
    active=!!entry;
    if(!support)close(active?1:0);
    if(!active)return;
    sliding=entry.weapon==='spear'||entry.weapon==='hammer';
    grip.fromArray(handles[entry.weapon]||handles.sword);
    if(entry.modelId?.startsWith('collection-'))grip.set(0,0,0);
    if(entry.modelId==='collection-butterfly-blade')grip.set(-.02,-1.36,-.015);
    if(entry.weapon==='dual'&&bone===17&&!entry.modelId?.startsWith('collection-'))grip.x=-.46;
  }
  // Share twist along the forearm. Rotate around the forearm's own axis so
  // the elbow, wrist centre and native combat skeleton all stay in place.
  function relax(){
    rel.copy(hand.quaternion).multiply(twist.copy(neutral).invert());
    const d=rel.x*axis.x+rel.y*axis.y+rel.z*axis.z;
    twist.set(axis.x*d,axis.y*d,axis.z*d,rel.w).normalize();
    if(twist.w<0)twist.set(-twist.x,-twist.y,-twist.z,-twist.w);
    twist.slerp(identity,.36);
    fore.quaternion.multiply(twist);
    hand.quaternion.premultiply(twist.invert());
    const angle=hand.quaternion.angleTo(neutral),limit=active?1.33:.91;
    if(angle>limit)hand.quaternion.slerp(neutral,1-limit/angle);
    fore.updateMatrixWorld(true);
  }
  function align(target,host,pivot,nativeHand){
    if(!active||pivot.parent!==nativeHand||!(host===pivot||host.parent===pivot))return;
    // A spear slides along the shaft. Retain only its axial displacement.
    point.copy(grip);
    if(host!==pivot&&sliding)point.y-=host.position.y;
    transform.multiplyMatrices(hand.matrixWorld,nativeInverse.copy(nativeHand.matrixWorld).invert());
    target.multiplyMatrices(transform,host.matrixWorld);
    offset.copy(anchor).applyMatrix4(hand.matrixWorld).sub(point.applyMatrix4(target));
    target.setPosition(point.setFromMatrixPosition(target).add(offset));
  }
  return {bone,hand,close,equip,align,relax};
}
const identity=new T.Quaternion();

// In the display pelvis frame, lift the free forearm above the crossing
// sword arm. For a two-handed blade move the primary grip before solving
// the supporting arm, preserving both the handle axis and the grip offsets.
function createSleeveClearance(rig){
  const {bones,restMatrices}=rig;
  const toLocal=new T.Matrix4(),toWorld=new T.Matrix4();
  const p=new T.Vector3(),q=new T.Vector3(),delta=new T.Vector3();
  const start=new T.Vector3(),end=new T.Vector3(),axis=new T.Vector3();
  const parent=new T.Quaternion(),turn=new T.Quaternion(),saved=new T.Quaternion();
  const segment=new T.Line3();
  const local=(i,out)=>bones[i].getWorldPosition(out).applyMatrix4(toLocal);
  function redirect(i,point,offset){
    const joint=bones[i];
    start.subVectors(point,local(i,axis));
    end.copy(start).add(offset).normalize();
    start.normalize();
    joint.parent.getWorldQuaternion(parent).invert();
    start.transformDirection(toWorld).applyQuaternion(parent);
    end.transformDirection(toWorld).applyQuaternion(parent);
    joint.quaternion.premultiply(turn.setFromUnitVectors(start,end));
    joint.updateMatrixWorld(true);
  }
  return (matrix,support)=>{
    toLocal.copy(restMatrices[1]).multiply(toWorld.copy(bones[1].matrixWorld).invert());
    toWorld.copy(toLocal).invert();
    if(support){
      p.copy(support).applyMatrix4(matrix).applyMatrix4(toLocal);
      const reach=Math.hypot(p.x,p.y+.39);
      const gap=(6.47-reach)*T.MathUtils.smoothstep(p.z,16,18)*(1-T.MathUtils.smoothstep(p.z,22,25));
      if(gap<=0)return;
      delta.set(p.x,p.y+.39,0).normalize().multiplyScalar(Math.min(.92,gap));
      bones[25].getWorldQuaternion(saved);
      redirect(23,p,delta);
      bones[25].quaternion.copy(bones[24].getWorldQuaternion(parent).invert()).multiply(saved);
      bones[25].updateMatrixWorld(true);
      return true;
    }
    local(24,segment.start);local(25,segment.end);
    local(17,p);
    segment.closestPointToPoint(p,true,q);
    const gap=2.65-q.distanceTo(p);
    if(gap>0)redirect(16,p,delta.set(.35,-.5,.8).multiplyScalar(Math.min(2.5,gap*1.32)));
  };
}

export function createFittedGrip(mesh,rig,hands,createSupport,wideSleeves=false){
  const clear=wideSleeves?createSleeveClearance(rig):null;
  const [right,left]=hands;
  const start=mesh.geometry.attributes.position.count-right.weight.length-left.weight.length;
  const R=makeHand(mesh,rig,right,start),L=makeHand(mesh,rig,left,start+right.weight.length);
  const support=createSupport(rig,left,R.hand);
  const other=new T.Vector3(),matrix=new T.Matrix4(),inverse=new T.Matrix4();
  return {

    equip(attachments,resolve,bones){
      let r=null,l=null;
      if(!rig.restPose)for(const [model,entry] of attachments){
        if(!model.parent||!model.visible)continue;
        const name=model.parent.name.startsWith('d_wpn')?model.parent.name:entry.name;
        const host=resolve(name);
        for(const side of ['R','L']){
          const pivot=resolve('d_wpn'+side+'P');
          if(pivot?.parent!==bones[side==='R'?25:17]||!(host===pivot||host?.parent===pivot))continue;
          if(side==='R')r=entry;else l=entry;
        }
      }
      const shaft=r?.weapon==='spear'||r?.weapon==='hammer';
      const paired=!l&&(r?.weapon==='blade'||shaft);
      R.equip(r);L.equip(l,paired?r:null);
      if(!rig.restPose){
        R.relax();L.relax();
        if(clear&&!l&&r?.weapon==='sword')clear();
        rig.skeleton.update();
      }
      if(paired){
        const pivot=resolve('d_wpnRP'),host=resolve('d_wpnR');
        R.align(matrix,host,pivot,bones[25]);
        if(shaft){
          // The off hand can slide. Project the animated wrist onto the
          // displayed shaft and stay clear of the head and butt of the prop.
          L.hand.getWorldPosition(other).applyMatrix4(inverse.copy(matrix).invert());
          const stockHammer=r.weapon==='hammer'&&!r.modelId?.startsWith('collection-');
          other.set(0,T.MathUtils.clamp(other.y,stockHammer ? -4 : -15.7,15.2),stockHammer ? -.02 : 0);
        }else if(r.modelId==='collection-butterfly-blade')other.set(-.02,1.35,-.015);
        else other.set(.42,4.13,-.03);
        if(clear&&!shaft&&clear(matrix,other))R.align(matrix,host,pivot,bones[25]);
        L.close(support(matrix,other,pivot,bones,shaft));
        rig.skeleton.update();
      }
    },
    align(target,name,host,resolve,bones){
      const side=name[5],h=side==='R'?R:L;
      if(name==='d_wpn'+side||name==='d_wpn'+side+'P')h.align(target,host,resolve('d_wpn'+side+'P'),bones[h.bone]);
    }
  };
}
