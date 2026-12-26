import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {cos,sin,PI}=Math;
const V=(...a)=>new T.Vector3(...a);
const tau=2*PI;
const brass=0xc89853,gilt=0xe5b568,iron=0x394041,jade=0x2e655d;

function install(group,batch,name,mat){
  const mesh=batch.mesh(name,mat);mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);return mesh;
}

// Seed the formations on the actual cave roof. They stop well above the
// playable ledges and leave the original opening over the stone dais clear.
function flowstone(model,low,rand){
  const roof=model.getObjectByName('L19').geometry;
  const pos=roof.attributes.position,idx=roof.index.array;
  const xyz=[],faces=[];
  const tri=new T.Triangle(),normal=V();
  const n=low?5:8,rings=low?3:5;
  function growth(x,y,z,h,r){
    const lean=(rand()-.5)*r*.83,phase=rand()*tau;
    for(let j=0;j<=rings;j++){
      const v=j/rings;
      const profile=r*(.018+.51*(1-v)+.61*(1-v)**5);
      for(let k=0;k<n;k++){
        const a=k*tau/n;
        const rad=profile*(1+.124*sin(4*a+phase)+.119*cos(7*a+v*3)+rand()*.12);
        const i=xyz.length/3;
        xyz.push(x+lean*v+rad*cos(a),y-v*h,z+rad*sin(a)+sin(phase+v*4)*profile*.081);
        if(j){
          const next=k===n-1?i-n+1:i+1;
          faces.push(i-n,next-n,next,i-n,next,i);
        }
      }
    }
  }
  for(let i=0;i<idx.length;i+=3){
    tri.setFromAttributeAndIndices(pos,idx[i],idx[i+1],idx[i+2]);
    if(tri.getNormal(normal).y>-.25)continue;
    const area=tri.getArea();
    for(let j=0,count=Math.floor(rand()+area/(low?85:44));j<count;j++){
      const a=rand(),b=(1-a)*rand();
      const p=tri.a.clone().multiplyScalar(a).addScaledVector(tri.b,b).addScaledVector(tri.c,1-a-b);
      if(p.y<23||Math.hypot(p.x+1,p.z+1.3)<13.5)continue;
      const h=Math.min(p.y-21,1.7+rand()**2*9),r=.28+h*(.09+.07*rand());
      growth(p.x,p.y+r*.8,p.z,h,r);
      if(!low)for(let k=0;k<2;k++){
        const t=tau*rand(),d=r*(.31+.63*rand());
        growth(p.x+cos(t)*d,p.y+.93*r,p.z+sin(t)*d,h*(.26+rand()*.55),r*(.2+.28*rand()));
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setIndex(faces);
  geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(xyz.length/3*2),2));
  geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,model.getObjectByName('L19').material[3]);
  mesh.name='钟乳洞 · 方解石垂帘';mesh.receiveShadow=true;
  model.add(mesh);
}

export function carveVault(model,assets,lamps,low){
  let state=87;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const trim=new Batch(),carving=new Batch(),leaves=new Batch(),glass=new Batch(),filament=new Batch();
  const vault=new T.Group();vault.name='钟乳洞 · 四方守剑台';
  function lamp(x,y,z,r=.42){
    const p=h=>V(x,y+h*r,z);
    const stack=(a,b,u,v,tint)=>trim.pole(p(a),p(b),u*r,v*r,tint,8);
    stack(0,.38,1.26,1.12,iron);stack(.38,.55,1.16,1.16,brass);
    stack(.55,1.89,.81,.55,jade);stack(1.89,2.18,.76,1.18,iron);stack(2.18,2.41,1.23,1.19,gilt);
    glass.pole(p(2.41),p(3.96),.84*r,.78*r,0xffc078,8);
    for(let k=0;k<8;k++){
      const d=V(r*.841*cos(k*PI/4),0,r*.841*sin(k*PI/4));
      trim.pole(p(2.41).add(d),p(3.97).add(d),r*.068,r*.063,iron,4);
    }
    stack(3.96,4.07,1.05,1.32,brass);stack(4.07,4.58,1.41,.45,jade);
    stack(4.58,4.98,.46,.033,gilt);
    lamps.push(p(3.19));
  }
  function strand(a,length,radius){
    const n=Math.ceil(length*6);
    let base=a;
    for(let j=0;j<n;j++){
      const u=(j+1)/n,t=u*length;
      const b=V(a.x+.063*sin(a.z+2*t),a.y-t,a.z+.068*sin(a.x+t));
      leaves.pole(base,b,.016,.012,0x4d5127,3);
      const width=radius*(1-u*.63)*(.65+rand()*.67);
      const phi=2.4*j+a.x+a.z;
      const side=V(-sin(phi),0,cos(phi)).multiplyScalar(width*.64);
      const mid=b.clone().add(V(cos(phi),-.39,sin(phi)).multiplyScalar(width));
      const tip=mid.clone().add(V(cos(phi)*.42,-1.27,sin(phi)*.42).multiplyScalar(width));
      const tint=[0x658151,0x9e9f51,0x407256,0x92b465][j%4];
      leaves.quad(b,mid.clone().sub(side),tip,mid.clone().add(side),tint);
      base=b;
    }
  }
  const anchors=[[-17.11,-18.5],[-18.04,15.67],[17.09,-18.5],[16.17,15.67]];
  for(const [x,z] of anchors){
    const p=frame(x,0,z,0);
    for(const y of [0,3.93,12.02,15.59]){
      const d=y===15.59?8.36:8.11;
      carving.box(p,0,y,0,d,.38,d,0x818882,2.3);
      trim.box(p,0,y+.12,0,d+.033,.054,d+.033,brass);
    }
    const sx=Math.sign(x),sz=Math.sign(z);
    lamp(x+sx*3.28,16,z-sz*3.24,.51);
    lamp(x-sx*3.28,16,z+sz*3.24,.51);
    for(let j=0;j<(low?12:38);j++){
      const f=rand()*7.97-3.985;
      const a=j%2===0?V(x+f,15.93,z+4.21*(j%4<2?-1:1)):V(x+4.21*(j%4<2?-1:1),15.93,z+f);
      strand(a,.44+rand()**2*3.6,.19);
    }
    // Verdigris and worn-gold mandorlas, behind the four carved guardians.
    const back=frame(x+1.55*sx,26.55,z+1.55*sz,Math.atan2(-sx,-sz));
    const ring=(a,r,d)=>back(cos(a)*r,sin(a)*r,d);
    for(let j=0,n=low?36:72;j<n;j++){
      const a=tau*j/n,b=tau*(j+1)/n;
      trim.quad(ring(a,2.58,0),ring(a,2.89,0),ring(b,2.89,0),ring(b,2.58,0),jade);
      for(const r of [2.55,2.91])trim.pole(ring(a,r,.03),ring(b,r,.03),.058,.058,brass,5);
      filament.quad(ring(a,2.7,.05),ring(a,2.75,.05),ring(b,2.75,.05),ring(b,2.7,.05),0xdaa863);
      if(j%(low?2:4)===0)trim.quad(ring(a-.039,2.89,0),ring(a,3.32,.06),ring(a+.039,2.89,0),ring(a,2.79,.12),gilt);
    }
    trim.pole(back(0,-2.57,0),back(0,-10.69,0),.121,.22,iron);
  }
  for(const x of [-27.88,24.88])for(const z of [-28.09,25.05]){
    const pillar=y=>V(x,y,z);
    for(const y of [2.32,3.78,4.15,17.85,24.51,25.2]){
      const radius=y<4?2.45:y>24?2.37:1.86;
      trim.pole(pillar(y),pillar(y+.125),radius,radius,brass,8);
    }
    for(let i=0;i<(low?4:16);i++){
      const a=rand()*tau;
      strand(V(x+2.56*cos(a),25.51,z+2.56*sin(a)),1.31+rand()*5,.22);
    }
  }
  for(const x of [-10.8,9])for(const z of [-11.3,8.7])lamp(x,11.78,z,.42);
  for(const x of [-69,67.15])for(const z of [-36.41,33.91])lamp(x,6,z,.53);
  for(const x of [-75.4,73.55])for(const z of [-6.7,4.18])lamp(x,12.24,z,.53);
  for(const x of [-5.5,3.65])for(const z of [-20.55,18.]){
    lamp(x,4.4,z,.33);
  }
  // Lichen and roots follow the rim of the opening, above the jump envelope.
  for(let i=0;i<(low?17:58);i++){
    const phi=rand()*tau,r=18.85+rand()*1.18;
    const p=V(-.8+cos(phi)*r,46,-1.2+sin(phi)*r);
    strand(p,2+rand()**2*9,.42);
  }
  const base={side:T.DoubleSide,vertexColors:true};
  install(vault,carving,'须弥石座',new T.MeshStandardMaterial({...base,map:assets.grain,roughness:.59}));
  install(vault,trim,'铜绿背光与束金',new T.MeshStandardMaterial({...base,metalness:.31,roughness:.46}));
  install(vault,leaves,'垂藤',new T.MeshStandardMaterial({...base,roughness:.68})).castShadow=false;
  install(vault,glass,'长明灯',new T.MeshBasicMaterial({...base,toneMapped:false})).castShadow=false;
  install(vault,filament,'背光金线',new T.MeshBasicMaterial(base)).castShadow=false;
  model.add(vault);
  return ()=>flowstone(model,low,rand);
}

// Rebuild only the rock skin. Weld at UV seams and split long faces before
// displacing them. The original meshes remain available to the collision grid.
export function weatherRock(model,low){
  const skinNames=/^(L19|s34|Object0[4-9]|Object10|Box02|Box23)$/;
  const pos=[],faces=[],joined=new Map();
  const v=V();
  function point(x,y,z){
    const key=Math.round(x*1000)+','+Math.round(y*1000)+','+Math.round(z*1000);
    if(!joined.has(key)){
      joined.set(key,pos.length/3);
      pos.push(x,y,z);
    }
    return joined.get(key);
  }
  const mid=(i,j)=>point((pos[3*i]+pos[3*j])/2,(pos[3*i+1]+pos[3*j+1])/2,(pos[3*i+2]+pos[3*j+2])/2);
  function split(a,b,c,n){
    if(!n){faces.push(a,b,c);return;}
    const d=mid(a,b),e=mid(b,c),f=mid(c,a);
    split(a,d,f,n-1);split(d,b,e,n-1);split(f,e,c,n-1);split(d,e,f,n-1);
  }
  for(const mesh of model.children){
    if(!mesh.visible||!skinNames.test(mesh.name))continue;
    const g=mesh.geometry,idx=g.index.array;
    const ids=Array.from({length:g.attributes.position.count},(_,i)=>{
      v.fromBufferAttribute(g.attributes.position,i);
      return point(v.x,v.y,v.z);
    });
    for(let i=0;i<idx.length;i+=3)split(ids[idx[i]],ids[idx[i+1]],ids[idx[i+2]],low?1:2);
    mesh.visible=false;
  }
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i],y=pos[i+1],z=pos[i+2];
    const h=T.MathUtils.smoothstep(y,4,27);
    const a=.064+h*.53;
    const ridge=sin(x*3.13+z*1.71+.5*cos(y*.65))*.36+sin(z*2.13+x*.56+y*.142);
    const bed=sin(y*1.36+cos(x*.6)+sin(z*.9));
    pos[i]+=a*(ridge*.74+.53*bed)*sin(x*.67+z*.1);
    pos[i+1]+=h*.54*sin(x*1.21+z*.713+y*.32);
    pos[i+2]+=a*(ridge*.7+.46*bed)*cos(z*1.6+x*.1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2),2));
  g.setIndex(faces);g.computeVertexNormals();
  const shell=new T.Mesh(g,model.getObjectByName('L19').material[3]);
  shell.name='钟乳洞 · 石灰岩洞壁';shell.receiveShadow=true;
  model.add(shell);
}
