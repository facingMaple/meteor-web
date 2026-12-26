import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
import {dressProps} from './snow-city-props.js';

const V=(...p)=>new T.Vector3(...p);
const {cos,sin,PI}=Math;
const iron=0x41434a,edge=0x85868a,gold=0xe6ad56,brass=0xb27a36,red=0xea3119;
const local=frame(0,0,0,0);

// Joinery, spikes and lever fittings share a material. Only the vertex tints
// of the brass and grey iron have metallic highlights. No snow on the crates.
function joinery(assets){
  const mat=new T.MeshStandardMaterial({map:assets.wood,side:T.DoubleSide,vertexColors:true,roughness:.72});
  mat.name='一线天 · 丹漆、旧木与锻铁';
  mat.onBeforeCompile=s=>{
    s.uniforms.grit={value:assets.grain};
    s.vertexShader='varying vec3 timberP,timberN;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      timberP=position;
      timberN=normal;
    `);
    s.fragmentShader='uniform sampler2D grit; varying vec3 timberP,timberN;\n'+s.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <color_fragment>',`
        vec3 sideN=abs(timberN);
        vec2 board=sideN.y>.63?timberP.xz:vec2(timberP.y,sideN.x>.63?timberP.z:timberP.x);
        vec3 tint=vColor.rgb;
        float dust=texture2D(grit,board*.025).r;
        float pits=texture2D(grit,board*.131).g;
        vec3 fibre=texture2D(map,board*vec2(.016,.071)+vec2(.37,.02*dust)).rgb;
        float rings=sin(board.y*4.7+dust*4.+pits*1.42);
        float bronze=step(.37,tint.r)*step(.18,tint.g)*step(tint.b,.109);
        float forge=max(bronze,step(tint.r,tint.b+.005));
        float vermilion=step(.72,tint.r)*step(tint.g,.05);
        vec3 worn=tint*(.48+.47*pits+.08*rings+fibre*2.31);
        vec3 metal=tint*(.59+.73*dust+.47*pits);
        vec3 paint=mix(worn,metal,forge);
        float wear=smoothstep(.71,1.,dust+.28*pits);
        diffuseColor.rgb=mix(paint,mix(vec3(.365,.178,.061),vec3(.084,.128,.112),forge),wear*.28);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=mix(.74,.36,forge)+.17*(pits-.46);
      `)
      .replace('#include <metalnessmap_fragment>',`
        float metalnessFactor=.43*forge;
        totalEmissiveRadiance+=vec3(.45,.043,.009)*vermilion;
      `);
  };
  return mat;
}

// A moulded boss, solid to the tip. The same section is used on door nails,
// the lever pivot, and the latch of the mission treasure.
function boss(batch,a,b,r,n){
  const end=t=>a.clone().lerp(b,t);
  batch.pole(a,end(.22),r*1.17,r*1.17,iron,n);
  batch.pole(end(.22),end(.43),r,r*.94,brass,n);
  batch.pole(end(.43),end(.86),r*.94,r*.61,gold,n);
  batch.pole(end(.86),b,r*.61,0,gold,n);
}

function gate(part,low){
  const b=new Batch(),side=part.geometry.boundingBox.max.x>0?1:-1;
  for(let i=0;i<8;i++){
    const x=side*(i+.5)*12.5;
    b.box(local,x,0,-2.26,12.48,200,4.24,0x52231b);
    b.box(local,x,.36,-2.26,12.22,199.28,5.08,[0xab3926,0x963026,0xa43b26,0x913025][i%4]);
  }
  for(const sign of [-1,1]){
    const p=(x,y,z)=>V(side*x,y,-2.26+sign*z);
    for(const x of [2.2,97.8]){
      b.box(p,x,0,2.94,4.4,200,1,iron);
      b.box(p,x,0,3.48,.58,200,.23,brass);
    }
    for(const y of [4.9,52.4,100,147.6,195.1]){
      b.box(p,50,y-3.45,3.16,99.8,6.9,1.12,iron);
      for(const d of [-2.61,2.61])b.box(p,50,y+d-.23,3.8,99.8,.46,.23,brass);
      for(const x of [6,94])boss(b,p(x,y,3.76),p(x,y,6.21),2.42,low?5:9);
    }
    for(let i=0;i<7;i++)for(let j=0;j<6;j++){
      const x=12.5+i*12.5,y=19.5+j*32.2;
      if(Math.abs(y-91)<17&&i<2)continue;
      const base=p(x,y,2.54),tip=p(x,y,4.81);
      if(low)b.pole(base,tip,2.36,0,gold,6);
      else boss(b,base,tip,2.08,8);
    }
    // Escutcheon and a hinged bronze ring, split at the two opening leaves.
    const cen=(y,z)=>p(17,y,z);
    b.pole(cen(92,2.56),cen(92,4.26),11.2,10.8,iron,8);
    b.pole(cen(92,4.26),cen(92,4.48),10.8,8.9,brass,8);
    b.pole(cen(92,4.48),cen(92,4.61),8.9,0,iron,8);
    boss(b,cen(92,4.55),cen(92,9),4,8);
    const ring=a=>p(17+7.54*cos(a),84.8+7.54*sin(a),7.6);
    for(let j=0,n=low?12:24;j<n;j++)b.pole(ring(2*PI*j/n),ring(2*PI*(j+1)/n),1.1,1.1,gold,6);
  }
  return b;
}

function lever(part,low){
  const b=new Batch();
  if(part.name==='objon'){
    // Native lever at frame zero, rotated about its foot by the FMC.
    const p=h=>V(-.264*h,h,-.07);
    b.pole(p(-.35),p(26),1.55,1.18,iron,8);
    b.pole(p(12.4),p(26.5),1.82,1.67,red,10);
    for(const h of [11.66,12.4,24.72,25.48])b.pole(p(h),p(h+.58),1.98,1.98,gold,10);
    if(!low)for(let i=0;i<8;i++)b.pole(p(13.36+i*1.32),p(13.6+i*1.32),1.9,1.88,0x641d14,10);
    b.pole(p(26),p(28.16),2.19,1.38,red,10);
    b.pole(p(28.16),p(28.48),1.4,0,gold,10);
  }else{
    b.box(local,0,-.8,0,15,4.04,5.87,iron);
    b.box(local,0,.54,0,15.24,.67,6.13,brass);
    for(const s of [-1,1]){
      b.box(local,0,3.24,s*2.34,12.7,3.8,1.31,iron);
      b.box(local,0,7.04,s*2.34,10.1,1.75,1.31,brass);
      boss(b,V(0,4.72,s*2.87),V(0,4.72,s*4.6),3.13,10);
      b.pole(V(0,4.72,s*4.31),V(0,4.72,s*4.71),1.71,0,red,8);
    }
  }
  return b;
}

function stake(b,a,c,low,r=3){
  const p=t=>a.clone().lerp(c,t);
  const n=low?6:9;
  b.pole(a,p(.74),r*1.13,r*.93,0xaa744a,n);
  b.pole(p(.74),p(.82),r,r*.94,iron,n);
  b.pole(p(.82),c,r*.94,0,edge,n);
  for(const t of [.65,.71])b.pole(p(t),p(t+.035),r*1.03,r*1.01,brass,n);
  if(!low)for(let i=0;i<4;i++){
    const t=.3+i*.037;
    b.pole(p(t),p(t+.031),r*1.15,r*1.15,i===1?0x744332:0xc59155,8);
  }
}

function traps(part,low){
  const b=new Batch(),g=part.geometry,pos=g.attributes.position;
  // Each pentagonal shaft has five side quads followed by a five-face point.
  // Read each base independently, preserving the irregular lengths and slants.
  for(let k=0;k<g.index.count;k+=45){
    const base=V(),vertex=i=>V().fromBufferAttribute(pos,g.index.getX(k+i));
    for(const i of [0,6,12,18,24])base.add(vertex(i));
    stake(b,base.multiplyScalar(.2),vertex(30),low);
  }
  return b;
}

function barricade(part,low){
  const b=new Batch(),g=part.geometry,box=g.boundingBox;
  if(box.max.x-box.min.x>44){
    const p=x=>V(x,(box.max.y+box.min.y)/2,(box.max.z+box.min.z)/2);
    b.pole(p(box.min.x),p(box.max.x),4.71,4.71,0x965c38,8);
    for(const x of [box.min.x+5,box.max.x-5])b.pole(p(x-2.6),p(x+2.6),5.04,5.04,iron,8);
  }else{
    const pos=g.attributes.position;
    let lo=0,hi=0;
    for(let i=1;i<pos.count;i++){
      if(pos.getY(i)>pos.getY(hi))hi=i;
      if(pos.getY(i)<pos.getY(lo))lo=i;
    }
    const a=V().fromBufferAttribute(pos,lo),c=V().fromBufferAttribute(pos,hi);
    stake(b,a,c,low,4.08);
    const p=t=>a.clone().lerp(c,t);
    b.pole(p(.49),p(.6),4.79,4.71,iron,8);
    b.pole(p(.53),p(.55),4.93,4.92,gold,8);
  }
  return b;
}

// A lacquered dispatch case within the IPItem02 footprint. Its lock and
// shell share one batch so the carrier's cloned root always has both.
function treasure(part,low){
  const b=new Batch();
  const mid=part.geometry.boundingBox.getCenter(V());
  const p=frame(mid.x,0,mid.z,0);
  b.box(p,0,0,0,10,.69,10,iron);
  b.box(p,0,.62,0,9.92,.21,9.92,gold);
  b.box(p,0,.81,0,9.08,5.72,9.08,0x832518);
  b.box(p,0,5.31,0,9.41,.36,9.41,brass);
  b.box(p,0,5.68,0,9.53,.94,9.53,0xa13820);
  b.box(p,0,6.6,0,9.75,.28,9.75,gold);
  b.box(p,0,6.88,0,8.92,.34,8.92,0x631f1c);
  b.box(frame(mid.x,0,mid.z,PI/4),0,7.22,0,4.28,.13,4.28,brass);
  b.box(frame(mid.x,0,mid.z,PI/4),0,7.35,0,3.55,.13,3.55,red);
  for(let i=0;i<4;i++){
    const side=frame(mid.x,0,mid.z,i*PI/2);
    b.box(side,-4.41,.82,4.41,.81,4.6,.81,brass);
    for(const y of [1.31,4.86])b.box(side,0,y,4.55,8.29,.15,.09,gold);
    for(const x of [-3.57,3.57]){
      b.box(side,x,1.37,4.55,.15,3.61,.09,gold);
      if(!low)for(const y of [1.39,4.95])boss(b,side(x,y,4.58),side(x,y,4.93),.26,6);
    }
    if(i%2===0){
      b.box(side,0,3.54,4.69,1.08,2.98,.39,iron);
      boss(b,side(0,3.45,4.55),side(0,3.45,5),1.58,8);
    }else{
      const handle=t=>side(1.42*cos(t),3.39+1.22*sin(t),4.78);
      for(let j=0;j<8;j++)b.pole(handle(j*PI/4),handle((j+1)*PI/4),.21,.21,gold,5);
      boss(b,side(0,4.55,4.52),side(0,4.55,4.99),.58,8);
    }
  }
  return b;
}

// Continuous displacement in the rest frame keeps the pieces of a boulder
// aligned until its own fall animation starts. The colliders remain untouched.
function boulder(part,low,stone){
  const {attributes:{position},index}=part.geometry;
  const vertices=[],faces=[],uv=[],colors=[],steps=low?2:5;
  const v=i=>V().fromBufferAttribute(position,index.getX(i));
  const p=V();
  for(let k=0;k<index.count;k+=3){
    const a=v(k),b=v(k+1),c=v(k+2);
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const rows=[];
    for(let i=0;i<=steps;i++){
      const row=[];
      for(let j=0;j<=steps-i;j++){
        const s=i/steps,t=j/steps;
        p.copy(a).multiplyScalar(1-s-t).addScaledVector(b,s).addScaledVector(c,t);
        const {x,y,z}=p;
        const ledge=sin(.25*y+.13*x+.06*z)+.5*cos(.21*x-.09*z);
        const split=cos(x*.15+y*.04)*sin(z*.21+.06*y);
        row.push(vertices.length/3);
        vertices.push(x+2.21*ledge,y+1.83*split,z-2.8*split);
        const light=.76+.19*split+.11*ledge;
        colors.push(light,light,light);
        if(Math.abs(normal.y)>.7)uv.push(x/94,z/94);
        else uv.push((Math.abs(normal.z)>.65?x:z)/98,y/157);
      }
      rows.push(row);
    }
    for(let i=0;i<steps;i++)for(let j=0;j<steps-i;j++){
      faces.push(rows[i][j],rows[i+1][j],rows[i][j+1]);
      if(j<steps-i-1)faces.push(rows[i+1][j],rows[i+1][j+1],rows[i][j+1]);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);geometry.computeVertexNormals();geometry.computeBoundingBox();
  const mesh=new T.Mesh(geometry,stone);mesh.name='危岩';return mesh;
}

export function dressGorgeProps(props,assets,low){
  // The same crate and pot types, including their contents and break tracks,
  // also occur in the snow city. Replace just the wood finish on this map.
  const sync=dressProps(props,assets,low);
  const metal=joinery(assets);
  const stone=new T.MeshStandardMaterial({
    map:assets.schist,vertexColors:true,side:T.DoubleSide,roughness:.82,
    bumpMap:low?null:assets.schist,bumpScale:.095
  });
  stone.color.setRGB(1.24,1.31,1.39);
  const templates=new Map();
  const parts={
    sn03door:['朱漆关门',gate],button01:['通关机括',lever],
    pdoor02:['铁箍拒马',barricade],sn03t01:['地刺',traps],sn03t02:['横刺',traps],
    ipitem02:['信物铜锁',treasure],sn03st01:['危岩',boulder],sn03st02:['危岩',boulder]
  };
  for(const obj of props.instances.values()){
    const id=obj.model.name;
    if(id==='bbox01'||id==='bbox02'){
      const shell=obj.root.getObjectByName('榫木货箱');
      const oak=shell.material;
      obj.root.traverse(m=>{if(m.material===oak)m.material=metal;});
      continue;
    }
    if(!Object.hasOwn(parts,id))continue;
    const [label,build]=parts[id];
    for(const part of obj.model.children){
      if(!part.isMesh||!part.visible)continue;
      const key=id+'/'+part.name;
      if(!templates.has(key)){
        const mesh=build===boulder?build(part,low,stone):build(part,low).mesh(label,metal);
        mesh.castShadow=mesh.receiveShadow=true;
        templates.set(key,mesh);
      }
      // Hazards inspect every mesh under obj.model. Keep the decorative
      // shell outside it and share the rigid track through playback/reset.
      for(const m of part.material)m.visible=false;
      const visual=templates.get(key).clone();
      visual.matrixAutoUpdate=false;
      visual.matrix=part.matrix;
      obj.root.add(visual);
    }
  }
  return sync;
}
