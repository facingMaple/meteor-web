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
    if(h.wrist!=null&&(!array(h.wrist,3)||!skin.bodyRig?.bones?.[h.bone]))fail();
    if(h.supportSlope!=null&&(!Number.isFinite(h.supportSlope)||Math.abs(h.supportSlope)>.75))fail();
    if(h.handleCenters!=null&&(typeof h.handleCenters!=='object'||Array.isArray(h.handleCenters)||
      !Object.values(h.handleCenters).every(center=>array(center,3))))fail();
    // Optional per-weapon sections store radial offsets, centre and taper.
    if(h.handleProfiles!=null&&(typeof h.handleProfiles!=='object'||Array.isArray(h.handleProfiles)||
      !Object.values(h.handleProfiles).every(profile=>array(profile,5))))fail();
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
  // Some scan wrists were placed in the palm. Retain the original landmark
  // for combat sampling while moving the display joint to the cuff.
  for(const h of fit.hands)if(h.wrist){
    const joint=skin.bodyRig.bones[h.bone];
    h.sourceWrist=joint.position;
    joint.position=h.wrist;
  }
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

// Grip centres in d_wpnR space and effective radii of the wrapped sections.
// Feixi's equipped clone also has an axial offset, applied in seatFeixiGrip.
const swordHilts=new Map([
  ['collection-meteor-feixi-sword',{center:[-.035,-1.90,0],rx:.221,rz:.174}],
  ['collection-meteor-jinyao-sword',{center:[-.022,-1.90,0],rx:.234,rz:.17}],
  ['collection-butterfly-sword',{center:[0,-.22,0],rx:.24,rz:.22}],
  ['w0_0',{center:handles.sword,rx:.346,rz:.16}],
  ['w0_4',{center:[-.056,2.93,.304],rx:.528,rz:.534,diamond:true}]
]);

// A straight fist puts the hilt perpendicular to the metacarpals. Let it
// cross the palm diagonally as the arm extends, so a thrust doesn't require
// bending the wrist through the entire angle or turning the blade away.
function createSwordWrist(attrs,first,spec,local,back,center){
  const frame=new T.Matrix4().setFromMatrix3(back).premultiply(local);
  const acrossLocal=new T.Vector3().setFromMatrixColumn(frame,0).normalize();
  const shaft=new T.Vector3().setFromMatrixColumn(frame,1).normalize();
  const normal=new T.Vector3().setFromMatrixColumn(frame,2).normalize();
  const axis=new T.Vector3().setFromMatrix3Column(back,2).normalize();
  const arm=new T.Vector3(),q=new T.Quaternion(),turn=new T.Matrix4();
  const point=new T.Vector3(),rotated=new T.Vector3();
  const across=new T.Vector3().setFromMatrix3Column(back,0);
  const along=new T.Vector3().setFromMatrix3Column(back,1);
  // Normalize the open-hand landmarks to the reference pose. The wrist
  // centre comes from this rig's inverse bind, not the model's world X.
  const length=-point.copy(center).applyMatrix4(local).dot(acrossLocal)/1.26048;
  let width=0;
  const blend=new Float32Array(spec.weight.length);
  for(let i=0;i<blend.length;i++){
    const x=point.fromArray(spec.closed,i*3).sub(center).dot(across)/length;
    const open=point.fromArray(spec.positions,i*3).sub(center).dot(across)/length;
    if(open<0)width=Math.max(width,point.dot(along)/.878575);
    const finger=1-T.MathUtils.smoothstep(open,-.4,.22);
    // Vertices sewn to the forearm must follow it through the entire arm swing.
    if(spec.weight[i]>0)blend[i]=Math.max(finger,1-T.MathUtils.smoothstep(x,.01,1.31));
  }
  // Doujie's wider palm has a deeper thumb arc and longer curled tips.
  const spread=width-length;
  function wrap(radial,open,hilt){
    const {rx,rz}=hilt;
    const r=Math.max(.15,Math.hypot(radial.x,radial.z));
    const falloff=1-T.MathUtils.smoothstep(r/length,.445,1.535);
    // The festive wand has four flat sides rather than a round wrap.
    const flat=hilt.diamond?r/Math.max(.28,Math.abs(radial.x)/rx+Math.abs(radial.z)/rz):0;
    radial.x+=((flat||rx)-.323*length)*radial.x/r*falloff;
    radial.z+=((flat||rz)-.307*length)*radial.z/r*falloff;
    // Use the open pose to distinguish individual fingers before they overlap.
    const x=open.x/length,y=open.y/width;
    const thumb=(1-T.MathUtils.smoothstep(y,-1.27,-.71))*T.MathUtils.smoothstep(x,-1.11,-.69);
    const tips=(1-T.MathUtils.smoothstep(x,-1.51,-1.08))*(hilt.diamond ? .34 : 1);
    const little=T.MathUtils.smoothstep(y,.33,.71);
    const curl=1-T.MathUtils.smoothstep(x,-1.04,-.48);
    radial.y+=thumb*(.19*width+spread)-radial.y*.075*falloff-tips*.06*open.y;
    radial.x+=thumb*(.072*length-spread)+tips*length*(.225-.05*little-.10*Math.abs(radial.y/width));
    radial.z+=thumb*(.034*length+1.25*spread)+curl*.058*little*length+
      tips*(.45*spread+length*(.019+.06*little+.144*T.MathUtils.smoothstep(radial.x/length,.18,.42)));
    // The hand scales with the actor. The hilt itself stays the same size.
    const radius=hilt.diamond?Math.abs(radial.x)/rx+Math.abs(radial.z)/rz:Math.hypot(radial.x/rx,radial.z/rz);
    if(radius>0&&radius<1.08){
      const pad=(1.08-radius)*.76/radius;
      radial.x*=1+pad;
      radial.z*=1+pad;
    }
  }
  let previous,normals;
  function pose(hand,foreAxis,wrapped,changed){
    arm.copy(foreAxis).applyQuaternion(q.copy(hand.quaternion).invert());
    // Roll about the shaft first. This eases palm flexion without moving
    // the sword tip. Keep the roll continuous even when pointing forward.
    const x=-arm.dot(acrossLocal),z=arm.dot(normal);
    const roll=.65*Math.atan2(z,Math.max(.26,x));
    const deviation=Math.atan2(-arm.dot(shaft),Math.max(.12,x*Math.cos(roll)+z*Math.sin(roll)));
    const slope=T.MathUtils.clamp(.55*deviation,-.42,.60);
    const steer=T.MathUtils.clamp(.13*deviation,-.155,.155);
    hand.quaternion.multiply(q.setFromAxisAngle(shaft,roll)).multiply(q.setFromAxisAngle(normal,slope+steer));
    turn.makeRotationAxis(normal,-slope);
    if(!changed&&Math.abs(previous-slope)<.001)return;
    previous=slope;
    if(changed){
      // Rebuild shading once per grip, retaining the original wrist seam.
      const surface=new T.BufferGeometry();
      surface.setAttribute('position',new T.Float32BufferAttribute(wrapped,3));
      surface.setIndex(spec.triangles);
      surface.computeVertexNormals();
      normals=surface.attributes.normal.array;
      for(let i=0;i<blend.length;i++){
        const weight=.72*blend[i];
        for(let j=i*3;j<i*3+3;j++)normals[j]=T.MathUtils.lerp(spec.closedNormals[j],normals[j],weight);
      }
      surface.dispose();
    }
    // The fingers and socket turn together around the grip centre. Fade
    // through the palm, leaving the stitched wrist ring exactly at rest.
    q.setFromAxisAngle(axis,-slope);
    for(const [attr,src] of [[attrs.position,wrapped],[attrs.normal,normals]]){
      for(let i=0;i<blend.length;i++){
        point.fromArray(src,i*3);
        if(attr===attrs.position)point.sub(center);
        rotated.copy(point).applyQuaternion(q);
        point.lerp(rotated,blend[i]);
        if(attr===attrs.position)point.add(center);
        point.toArray(attr.array,(first+i)*3);
      }
      // A pose can be sampled repeatedly between draws or off screen.
      if(!attr.updateRanges.some(range=>range.start===first*3&&range.count===blend.length*3))
        attr.addUpdateRange(first*3,blend.length*3);
      attr.needsUpdate=true;
    }
  }
  return {turn,pose,wrap};
}

function makeHand(mesh,rig,spec,first,feixiGripY,diagonalSword=false){
  const {bone,weight}=spec,hand=rig.bones[bone],fore=hand.parent;
  const local=rig.skeleton.boneInverses[bone];
  const anchor=new T.Vector3().fromArray(spec.anchor).applyMatrix4(local);
  const neutral=new T.Quaternion().setFromRotationMatrix(rig.restMatrices[bone-1].clone().invert().multiply(rig.restMatrices[bone]));
  const axis=hand.position.clone().normalize(),twist=new T.Quaternion(),rel=new T.Quaternion();
  const grip=new T.Vector3(),point=new T.Vector3(),offset=new T.Vector3();
  const transform=new T.Matrix4(),nativeInverse=new T.Matrix4();
  const attrs=mesh.geometry.attributes;
  let amount=0,active=false,sliding=false,profile=0;
  let wrapped=spec.closed,wrappedNormals=spec.closedNormals;
  // Fit the fingers to the cross-section of a round staff or a flatter
  // hilt. Work in the grip frame and blend out before the wrist seam.
  const basis=new T.Matrix3().set(...spec.basis),back=basis.clone().transpose();
  const center=new T.Vector3().fromArray(spec.anchor),radial=new T.Vector3();
  const wrist=diagonalSword?createSwordWrist(attrs,first,spec,local,back,center):null;
  let sword=false,hilt;
  const supportSlope=spec.supportSlope??0;
  function setProfile(entry){
    // A relaxed hand must not inherit a previous two-handed weapon's width.
    if(!entry){
      if(profile)amount=-1;
      profile=0;wrapped=spec.closed;wrappedNormals=spec.closedNormals;
      return;
    }
    const stock=!entry.modelId?.startsWith('collection-');
    const profileKey=stock?entry.weapon:entry.modelId;
    const section=spec.handleProfiles&&Object.hasOwn(spec.handleProfiles,profileKey) ? spec.handleProfiles[profileKey] : null;
    const slope=entry.weapon==='blade'?supportSlope:0;
    const next=hilt||section||slope||(entry.weapon==='hammer'&&stock?3:entry.weapon==='spear'&&stock?2:
      (entry.weapon==='dual'||entry.weapon==='sword')&&stock?1:0);
    if(next===profile)return;
    profile=next;amount=-1;
    wrapped=spec.closed;
    wrappedNormals=slope?new Float32Array(spec.closedNormals):spec.closedNormals;
    if(!profile)return;
    wrapped=new Float32Array(spec.closed);
    const wide=profile===3 ? .285 : profile===2 ? .217 : 0;
    for(let i=0;i<wrapped.length;i+=3){
      if((hilt||spec.wrist)&&weight[i/3]===0)continue;
      radial.fromArray(spec.closed,i).sub(center).applyMatrix3(basis);
      const r=Math.max(.15,Math.hypot(radial.x,radial.z));
      const falloff=section ? 1-T.MathUtils.smoothstep(r,.445,1.535) : 1-T.MathUtils.smoothstep(r,.63,1.23);
      if(hilt){
        wrist.wrap(radial,point.fromArray(spec.positions,i).sub(center).applyMatrix3(basis),hilt);
      }else if(section){
        // Swept in the handle frame. A tapered blade grip shifts sideways along Y.
        if(entry.weapon==='dual'){
          // The twin dagger guard passes between the middle and ring fingers.
          const bend=T.MathUtils.smoothstep(radial.x*(bone===25?-1:1),.02,.20);
          radial.y+=bend*T.MathUtils.lerp(-.339-.304*radial.y,.088-.069*radial.y,T.MathUtils.smoothstep(radial.y,-.005,.005));
        }
        const [width,depth,x,z,taper]=section;
        radial.x+=(width*radial.x/r+x+taper*radial.y)*falloff;
        radial.z+=(depth*radial.z/r+z)*falloff;
      }else{
        radial.x*=1+wide*falloff/r;
        radial.z*=1+(wide||(entry.weapon==='dual'?-.101:-.076))*falloff/r;
      }
      if(slope){
        // Counter-rotate the fingers around the handle as the wrist tilts.
        // Fade through the palm so the wrist stays joined to the sleeve.
        const turn=-slope*T.MathUtils.smoothstep(radial.x,-1.6,-.55);
        const x=radial.x,c=Math.cos(turn),s=Math.sin(turn);
        radial.x=x*c-radial.y*s;
        radial.y=x*s+radial.y*c;
        point.fromArray(spec.closedNormals,i).applyMatrix3(basis);
        point.set(point.x*c-point.y*s,point.x*s+point.y*c,point.z).applyMatrix3(back).toArray(wrappedNormals,i);
      }
      radial.applyMatrix3(back).add(center).toArray(wrapped,i);
    }
  }
  function close(t){
    if(amount===t)return;
    amount=t;
    for(const [attr,from,to] of [[attrs.position,spec.positions,wrapped],[attrs.normal,spec.normals,wrappedNormals]]){
      for(let i=0;i<to.length;i++)attr.array[first*3+i]=from[i]+(to[i]-from[i])*t;
      attr.addUpdateRange(first*3,weight.length*3);
      attr.needsUpdate=true;
    }
  }
  function equip(entry,support=null,freeCurl=0){
    const wasSword=sword;
    // The workshop supplies the model id without a combat weapon.
    sword=!!wrist&&!!entry?.modelId&&(entry.weapon==='sword'||(!entry.weapon&&entry.modelId==='w0_0'));
    hilt=sword?swordHilts.get(entry.modelId):null;
    setProfile(entry||support);
    active=!!entry;
    if(wasSword!==sword)amount=-1;
    if(!support&&!sword)close(active?1:freeCurl);
    if(!active)return;
    sliding=entry.weapon==='spear'||entry.weapon==='hammer';
    grip.fromArray(handles[entry.weapon]||handles.sword);
    if(entry.modelId?.startsWith('collection-'))grip.set(0,0,0);
    // The replacement hands close 0.68 units past the centre of Feixi's wrap.
    if(entry.modelId==='collection-meteor-feixi-sword')grip.y=feixiGripY;
    if(entry.modelId==='collection-butterfly-blade')grip.set(-.02,-1.36,-.015);
    if(spec.handleCenters&&Object.hasOwn(spec.handleCenters,entry.modelId))grip.fromArray(spec.handleCenters[entry.modelId]);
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
  function poseSword(entry){
    if(hilt){
      // Unseated proxy grips have no mesh offset. Keep their original
      // socket convention until the game installs the visible weapon.
      if(entry.modelId!=='collection-meteor-feixi-sword')grip.fromArray(hilt.center);
      else if(entry.gripOffsetZ!=null||feixiGripY){
        grip.fromArray(hilt.center);
        grip.y-=entry.gripOffsetZ??-2.48;
      }
    }
    wrist.pose(hand,axis,wrapped,amount!==1);
    amount=1;
    hand.updateMatrixWorld(true);
  }
  function align(target,host,pivot,nativeHand,display=true){
    if(!active||pivot.parent!==nativeHand||!(host===pivot||host.parent===pivot))return;
    // A spear slides along the shaft. Retain only its axial displacement.
    point.copy(grip);
    if(host!==pivot&&sliding)point.y-=host.position.y;
    transform.copy(hand.matrixWorld);
    if(sword&&display)transform.multiply(wrist.turn);
    transform.multiply(nativeInverse.copy(nativeHand.matrixWorld).invert());
    target.multiplyMatrices(transform,host.matrixWorld);
    offset.copy(anchor).applyMatrix4(hand.matrixWorld).sub(point.applyMatrix4(target));
    target.setPosition(point.setFromMatrixPosition(target).add(offset));
  }
  return {bone,hand,close,equip,align,relax,poseSword,get sword(){return sword;}};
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

// The fitted wrists sit inside loose cuffs. Check a few bind-space
// landmarks on the display skeleton, never the skinned triangles.
function createCuffClearance(rig,hands){
  const {bones,restMatrices,skeleton}=rig;
  const V=T.Vector3,frame=new T.Matrix4(),toWorld=new T.Matrix4();
  const segment=new T.Line3(),nearest=new V(),d=new V(),p=new V(),q=new V(),head=new V();
  const move=new V(),from=new V(),to=new V(),pos=new V(),temp=new V();
  const parent=new T.Quaternion(),saved=new T.Quaternion(),axis=new T.Quaternion();
  const local=(n,out)=>out.setFromMatrixPosition(bones[n].matrixWorld).applyMatrix4(frame);
  const anchors=hands.map(h=>new V().fromArray(h.anchor).applyMatrix4(skeleton.boneInverses[h.bone]));
  const tips=hands.map(h=>new V().set(h.bone===25?-18.60:18.60,.48,31.26).applyMatrix4(skeleton.boneInverses[h.bone]));
  function setup(){
    toWorld.copy(bones[11].matrixWorld);
    frame.copy(restMatrices[11]).multiply(toWorld.invert());
    toWorld.copy(frame).invert();
    head.set(0,0,36.24).applyMatrix4(skeleton.boneInverses[13]).applyMatrix4(bones[13].matrixWorld).applyMatrix4(frame);
  }
  function aim(n,point,offset,amount){
    const joint=bones[n];
    from.subVectors(point,local(n,pos));
    to.copy(from).addScaledVector(offset,amount);
    joint.parent.getWorldQuaternion(parent).invert();
    from.transformDirection(toWorld).applyQuaternion(parent);
    to.transformDirection(toWorld).applyQuaternion(parent);
    joint.quaternion.premultiply(axis.setFromUnitVectors(from,to));
    joint.updateMatrixWorld(true);
  }
  // Distribute correction across elbow and shoulder. Restore the weapon
  // hand's world orientation so both its grip and blade direction survive.
  function shift(n,delta,hold){
    if(delta.lengthSq()<.00001)return false;
    if(hold)bones[n].getWorldQuaternion(saved);
    aim(n-1,local(n,temp),delta,.60);
    aim(n-2,local(n,temp),delta,.60);
    if(hold){
      bones[n].quaternion.copy(bones[n-1].getWorldQuaternion(parent).invert()).multiply(saved);
      bones[n].updateMatrixWorld(true);
    }
    return true;
  }
  function avoid(v,center,radius){
    d.subVectors(v,center);
    const dist=d.length();
    if(dist<radius){
      const depth=radius-dist;
      if(depth>move.length())move.copy(d).multiplyScalar(depth/Math.max(.01,dist));
    }
  }
  function arm(n,other,held,weight=1){
    const side=n===25?0:1;
    move.set(0,0,0);
    for(let j=0;j<(held?2:3);j++){
      if(j===0)local(n,p);
      else p.copy(j===1?anchors[side]:tips[side]).applyMatrix4(bones[n].matrixWorld).applyMatrix4(frame);
      const radius=j===1?1.17:.93;
      avoid(p,head,3.19+radius);
      avoid(p,q.set(0,-.6,32.04),3.06+radius);
      local(other-2,segment.start);
      for(let k=other-1;k<=other;k++){
        local(k,segment.end);
        segment.closestPointToPoint(p,true,nearest);
        avoid(p,nearest,1.53+radius);
        segment.start.copy(segment.end);
      }
      q.copy(anchors[1-side]).applyMatrix4(bones[other].matrixWorld).applyMatrix4(frame);
      avoid(p,q,1.16+radius);
    }
    return shift(n,move.multiplyScalar(weight),held);
  }
  return {
    separate(right,left){
      setup();
      // Lift the free forearm over a crossing sword. Keep paired daggers
      // on opposite sides of the head when both arms extend overhead.
      if(right&&!left){
        local(17,p);local(25,q);
        const reach=T.MathUtils.smoothstep(local(16,d).z,34,37)*(1-T.MathUtils.smoothstep(p.distanceTo(q),2,5));
        shift(17,move.set(.82,-.1,2.5).multiplyScalar(reach),false);
      }
      if(right&&left){
        local(17,p);local(25,q);
        const lift=T.MathUtils.smoothstep(Math.min(p.z,q.z),37,41);
        const split=lift*Math.max(0,3.45-(p.x-q.x))*.54;
        shift(17,move.set(split,0,0),true);
        shift(25,move.set(-split,0,0),true);
      }
      for(let pass=0;pass<4;pass++){
        const adjusted=arm(17,25,left);
        if(!arm(25,17,right)&&!adjusted)break;
      }
    },
    release(contact){
      const weight=1-T.MathUtils.smoothstep(contact,.76,1);
      if(weight<=0)return;
      setup();
      for(let pass=0;pass<3;pass++)if(!arm(17,25,false,weight))break;
    },
    // Move the prop before solving its support arm. Only a long shaft
    // lets the off hand slide toward the centre to clear the skirt.
    hem(matrix,other,shaft){
      frame.copy(restMatrices[1]).multiply(toWorld.copy(bones[1].matrixWorld).invert());
      toWorld.copy(frame).invert();
      p.copy(other).applyMatrix4(matrix).applyMatrix4(frame);
      const r=Math.hypot(p.x,p.y-.24);
      const gap=Math.min(shaft?3.6:1.6,(shaft?8.64:7.58)-r)*T.MathUtils.smoothstep(p.z,15,18)*(1-T.MathUtils.smoothstep(p.z,21,24));
      if(gap<=0)return;
      d.set(p.x,p.y-.24,0).normalize();
      if(shaft){
        d.set(d.x*.7,d.y*1.5,-.34).normalize();
        other.y-=T.MathUtils.clamp(other.y*.085,0,1.12)*gap;
      }
      shift(25,d.multiplyScalar(gap),true);
      return true;
    },
    // In blade coordinates keep the primary cuff away from the other grip.
    blade(matrix,other){
      frame.copy(matrix).invert();
      toWorld.copy(matrix);
      local(24,segment.start);local(25,segment.end);
      segment.closestPointToPoint(other,true,nearest);
      d.subVectors(other,nearest);
      const dist=d.length();
      if(dist>3.53)return;
      const offset=(3.53-dist)*1.65;
      bones[25].getWorldQuaternion(saved);
      aim(24,segment.end,d.normalize(),offset);
      bones[25].quaternion.copy(bones[24].getWorldQuaternion(parent).invert()).multiply(saved);
      bones[25].updateMatrixWorld(true);
      return true;
    }
  };
}

export function createFittedGrip(mesh,rig,hands,createSupport,{wideSleeves=false,knit=false,bladeGripY=knit?4.95:4.13,feixiGripY=0,diagonalSword=false}={}){
  const clear=wideSleeves?createSleeveClearance(rig):null;
  const cuff=knit?createCuffClearance(rig,hands):null;
  const [right,left]=hands;
  const start=mesh.geometry.attributes.position.count-right.weight.length-left.weight.length;
  const R=makeHand(mesh,rig,right,start,feixiGripY,diagonalSword),L=makeHand(mesh,rig,left,start+right.weight.length,0);
  const support=createSupport(rig,left,R.hand,knit);
  const other=new T.Vector3(),matrix=new T.Matrix4(),inverse=new T.Matrix4();
  const contactMatrix=diagonalSword?new T.Matrix4():null;
  return {
    get swordContact(){return R.sword?contactMatrix:null;},
    equip(attachments,resolve,bones,freeHandCurl=0){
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
      R.equip(r);
      L.equip(l,paired?r:null,r?.weapon==='sword'?freeHandCurl:0);
      if(!rig.restPose){
        R.relax();L.relax();
        if(cuff&&!paired)cuff.separate(!!r,!!l);
        if(clear&&!l&&r?.weapon==='sword')clear();
        if(R.sword){
          // Capture the old contact pose after sleeve/arm clearance but
          // before adjusting the display. Store it relative to the dummy.
          const host=resolve('d_wpnR');
          R.align(matrix,host,resolve('d_wpnRP'),bones[25],false);
          contactMatrix.multiplyMatrices(inverse.copy(host.matrixWorld).invert(),matrix);
          R.poseSword(r);
        }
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
        else if(left.handleCenters&&Object.hasOwn(left.handleCenters,r.modelId))other.fromArray(left.handleCenters[r.modelId]);
        else other.set(.42,bladeGripY,-.03);
        if(cuff&&!shaft&&cuff.blade(matrix,other))R.align(matrix,host,pivot,bones[25]);
        if(cuff&&cuff.hem(matrix,other,shaft))R.align(matrix,host,pivot,bones[25]);
        if(clear&&!shaft&&clear(matrix,other))R.align(matrix,host,pivot,bones[25]);
        const contact=support(matrix,other,pivot,bones,shaft);
        L.close(contact);
        cuff?.release(contact);
        rig.skeleton.update();
      }
    },
    align(target,name,host,resolve,bones){
      const side=name[5],h=side==='R'?R:L;
      if(name==='d_wpn'+side||name==='d_wpn'+side+'P')h.align(target,host,resolve('d_wpn'+side+'P'),bones[h.bone]);
    }
  };
}
