import * as T from './vendor/three.module.js';
import { Batch,frame } from './snow-city-craft.js';
import { mobileGraphics,mobileTextureQuality,loadGameTexture } from './mobile-resources.js';
import { QIYUN_MAP } from './qiyun-map.js';
import { foliageMaterial } from './autumn-canopy.js';
import { buildHouses } from './lantern-houses.js';
import { buildMill } from './lantern-mill.js';
import { lanternGlow,nightRiver,quayFloor } from './lantern-water.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const art={leaves:'zhaoxuan/leaves',wood:'zhaoxuan/timber',roof:'zhaoxuan/roof',brick:'zhaoxuan/brick',rock:'gorge/schist',
  paper:'snowcity/paper',slate:'bagua/slate',sky:'feipeng/moon',grain:'qiyun/limestone',paving:'zhaoxuan/paving'};
const decks=[[21,7,51,'南埠'],[7,-7,7,'机桥'],[22,-51,-7,'北埠']];
const starts=[[0,43],[-14,31],[14,30],[-13,17],[12,13],[0,-13],[-13,-21],[13,-21],[-11,-42],[11,-42]];
const sides=[-1,1],brass=0xc89c56,ink=0x33222a;

function railings(model,assets,low,lights){
  const wood=new Batch(),trim=new Batch(),brick=new Batch(),paper=new Batch();
  function section(p,len,count,lamps){
    const step=len/count;
    for(let i=0;i<=count;i++){
      const x=i*step-len/2;
      brick.box(p,x,-.44,0,.42,.71,.42,0xb7bdca);
      wood.box(p,x,.19,0,.26,1.01,.26,0xe8bbb0);
      trim.box(p,x,1.15,0,.32,.065,.32,brass);
      trim.box(p,x,1.22,0,.23,.12,.23,ink);
      if(lamps&&i%2===1){
        trim.box(p,x,1.28,0,.68,.13,.68,ink);
        paper.box(p,x,1.41,0,.46,.64,.46,0xffad49);
        for(const a of sides)for(const b of sides)trim.box(p,x+.23*a,1.41,b*.23,.044,.65,.044,ink);
        trim.box(p,x,2.05,0,.73,.075,.73,ink);
        trim.pole(p(x,2.12,0),p(x,2.37,0),.49,.11,0x423236,8);
        trim.pole(p(x,2.37,0),p(x,2.5,0),.09,.013,brass,8);
        lights.push([...p(x,1.81,0).toArray(),1.45]);
      }
      if(i===count)break;
      for(const y of [.25,.95])wood.box(p,x+step/2,y,0,step,.109,.134,0xd78972,2.1);
      if(!low)for(let j=1;j<=7;j++)trim.box(p,x+step*j/8,.35,0,.039,.6,.039,0x492527);
    }
  }
  for(const [r,z0,z1] of decks){
    const z=(z0+z1)/2,span=z1-z0,bridge=!z;
    if(!bridge)brick.box(V,0,-2.5,z,r*2,2.475,span,0xe9e2d3,4.3);
    else wood.box(V,0,-.58,0,14,.57,14,0xa79683,3);
    for(const s of sides){
      const x=s*r;
      section(frame(x,0,z,Math.PI/2),bridge?13.7:40,bridge?4:10,true);
      if(bridge){
        wood.box(V,x,-.87,0,.43,.88,14,0xeab094,2);
        for(const t of sides)wood.box(V,x,-2.1,t*4,.48,2.16,.48,0xecd8c4);
      }else{
        const side=Math.sign(z);
        brick.box(V,x,-.32,z,.63,.43,span,0xe3dbda,1.57);
        section(frame(s*(r+7)/2,0,side*7,0),r-7,4,true);
        section(frame(s*(r+4)/2,0,side*51,0),r-4,4,true);
        brick.box(V,s*(r+7)/2,-.32,side*7,r-7,.43,.49,0xfaf2d9,1.8);
        brick.box(V,s*(r+4)/2,-.32,side*51,r-4,.43,.49,0xfaf2d9,1.8);
      }
    }
  }
  // The ends of both landings are open to the ferries.
  for(const s of sides)for(let i=-7;i<=7;i++)
    wood.box(V,i*.52,-.29,s*51.46,.498,.28,1.38,0xe7c099);
  for(const [b,name,map,gain] of [[wood,'水榭',assets.wood,1.92],[trim,'铜饰',null,1],[brick,'驳岸',assets.brick,1.32],[paper,'岸灯',null,1]]){
    const mat=b===paper?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
      new T.MeshStandardMaterial({vertexColors:true,map,roughness:.68});
    mat.color.setScalar(gain);
    const mesh=b.mesh(name,mat);
    mesh.castShadow=!low&&b===wood;mesh.receiveShadow=!low&&b!==paper;model.add(mesh);
  }
}

// Root trunks in the stone extensions outside the rail, leaving the lane
// clear for fighting. All crowns share one wind-animated cutout material.
function riverside(model,assets,tick,low){
  const trunk=new Batch(),leaves=new Batch(),stone=new Batch();
  const {sin,cos}=Math;
  const sites=[[-22.29,24],[22.32,18],[22.31,45],[-23.29,-16],[23.3,-46],[-23.32,-40],[16,-52.39],[-13,-52.39]];
  for(const [i,[x,z]] of sites.entries()){
    const h=6.83+1.24*cos(i*1.72),bend=.68*sin(i*2.21);
    const p=frame(x,0,z,i*1.96);
    stone.box(V,x,-2.41,z,2.8,2.48,2.8,0xbbc4c1,2.1);
    stone.box(V,x,.07,z,2.96,.29,2.96,0xd2d2c6,2);
    const root=p(0,.33,0),knot=p(bend,2.66,.12),fork=p(-.26,h*.79,-.18);
    trunk.pole(root,knot,.5,.32,0xae8262,8);
    trunk.pole(knot,fork,.33,.2,0xb98d75,7);
    for(let j=0;j<8;j++){
      const a=2.4*j+i,r=2.7+.89*cos(3.76*j+i);
      const branch=p(cos(a)*r*.55,h+.61*sin(j+i),r*.58*sin(a));
      const tip=p(cos(a)*r,h+1.57+1.25*sin(j*2.231),sin(a)*r);
      trunk.pole(j%3?fork:knot,branch,.187,.091,0xbb977d,5);
      trunk.pole(branch,tip,.099,.028,0xd5b295,5);
      for(let k=0;k<(low?6:14);k++){
        const b=k*2.4+j*.43,y=tip.y+sin(k*2.8+j)*.88;
        const c=frame(tip.x+1.23*sin(b),y,tip.z+1.42*cos(b),b+.4);
        const width=1.12+.58*cos(j+k),fall=k%3===0?2.78:1.37;
        const tone=[0x5b9f88,0x89b077,0xcaac60,0x3e836c][(j+k)%4];
        leaves.patch(c(-width,.91,0),c(width,.91,0),c(width,-fall,.67),c(-width,-fall,.67),tone,0,0,.5,1);
        if(k%2)leaves.patch(c(-1.52,-.49,1.81),c(1.52,-.49,1.81),c(1.52,.51,-1.81),c(-1.52,.51,-1.81),tone,0,0,.5,1);
      }
    }
  }
  const canopies=leaves.mesh('水巷 · 垂枝',foliageMaterial(tick,assets.leaves));
  const roots=trunk.mesh('水巷 · 虬枝',new T.MeshStandardMaterial({map:assets.wood,vertexColors:true}));
  const ledge=stone.mesh('护岸',new T.MeshStandardMaterial({map:assets.brick,vertexColors:true}));
  roots.castShadow=canopies.castShadow=!low;
  model.add(roots,canopies,ledge);
}

function paperWorkshop(model,assets,lights){
  const p=frame(18.95,0,-31,-Math.PI/2),wood=new Batch(),metal=new Batch(),paper=new Batch(),lamps=new Batch(),lid=new Batch();
  const beam=(x,y,z,w,h,d)=>wood.box(p,x,y,z,w,h,d,0xe9b192,2.25);
  // Twin lintels, drying rack and a press with the type block hinged at the back.
  for(const s of sides){
    for(const t of sides){
      beam(s*3.51,0,t*1.85,.31,5.2,.31);
      metal.box(p,s*3.51,0,t*1.85,.48,.49,.48,ink);
      metal.box(p,s*3.51,.44,t*1.85,.46,.049,.46,brass);
      beam(1.78*s,0,t*.79+.56,.25,1.09,.25);
    }
    beam(0,4.96,1.85*s,7.88,.35,.38);
    beam(3.51*s,4.88,0,.29,.43,4.87);
    for(let j=0;j<11;j++){
      const u=j*.29;
      metal.box(p,0,6.16-u*.34,s*u,8.94,.22,.32,0x292632);
      metal.box(p,0,6.36-u*.34,s*u,8.93,.05,.065,0x56536a);
    }
    for(const z of [-1.85,1.85]){
      const x=2.92*s;
      lamps.pole(p(x,3.48,z),p(x,4.47,z),.35,.35,0xff8d32,10);
      for(const h of [3.44,4.46])metal.pole(p(x,h,z),p(x,h+.08,z),.37,.37,ink,10);
      metal.pole(p(x,3.09,z),p(x,3.44,z),.039,.057,brass);
      metal.pole(p(x,4.52,z),p(x,5,z),.025,.025,ink);
      lights.push([...p(x,4,z).toArray(),1.89]);
    }
  }
  beam(0,1,.54,4.56,.32,2.32);
  beam(0,.45,.51,3.7,.18,.21);
  beam(0,4.66,-1.61,7.13,.14,.18);
  for(let i=0;i<6;i++){
    const u=(i-2.5)*1.04;
    paper.box(p,u,1.05+.09*(i%3),-1.61,.89,3.61,.024,0xffedc5);
    metal.box(p,u+.26,1.89,-1.58,.19,.21,.024,0x9d2618);
    for(let j=0;j<6;j++)metal.box(p,u-.26+.096*j,2.35+.27*Math.sin(i+j),-1.58,.029,1.56,.03,0x47362d);
  }
  for(let i=0;i<12;i++){
    const x=(i%6-2.5)*.53,z=.25+Math.floor(i/6)*.7;
    paper.box(p,x,1.32,z,.463,.022,.58,0xffeacd);
    metal.box(p,x-.131,1.342,z+.14,.09,.01,.129,0x9a2219);
  }
  lid.box(V,0,0,.88,3.83,.16,1.76,0x96261b);
  for(const s of sides){
    lid.box(V,0,.16,.88+.83*s,3.82,.035,.044,brass);
    lid.box(V,s*1.87,.16,.88,.05,.035,1.68,brass);
  }
  for(let i=-9;i<=9;i++)for(let j=0;j<7;j++)if((j+i)%4)
    lid.box(V,i*.171,.161,.27+.19*j,.078,.035,.127,0xf3cb81);
  const block=lid.mesh('报丧帖 · 印版',new T.MeshStandardMaterial({vertexColors:true,roughness:.41}));
  block.position.copy(p(0,1.36,-.3));block.rotation.order='YXZ';block.rotation.y=-Math.PI/2;
  model.add(block);
  for(const [b,name,map] of [[wood,'印床',assets.wood],[metal,'纸坊 · 梁檐',null],[paper,'晾纸架',assets.paper],[lamps,'纸坊 · 灯',null]]){
    const material=b===lamps?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
      new T.MeshStandardMaterial({vertexColors:true,map});
    if(map)material.color.setScalar(2);
    const mesh=b.mesh(name,material);mesh.castShadow=b!==lamps;mesh.receiveShadow=true;model.add(mesh);
  }
  return (dt,stage)=>{block.rotation.x=stage>=5?Math.max(-1.46,block.rotation.x-dt*1.98):0;};
}

function passages(model,material,mill){
  const colliders=[];
  function obstacle(name,x,y,z,w,h,d){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    m.name=name;m.position.set(x,y+h*.5,z);m.visible=false;m.userData.collisionOnly=true;
    model.add(m);colliders.push(m);return m;
  }
  for(const [r,a,b,name] of decks)obstacle(name,0,-1,(a+b)/2,2*r,1,b-a);
  for(const side of sides)obstacle('闸柱',6.3*side,0,5,1.25,9,1.25);
  obstacle('绞盘',-12,0,8.4,1.86,1.51,1.8);
  obstacle('纸坊',18.95,0,-31,4.14,6.48,7.52);
  const gate=obstacle('升降闸',0,0,5,11.5,7.4,.52);
  function sync(){
    const y=3.7+mill.gateLift;
    if(y!==gate.position.y){gate.position.y=y;gate.updateMatrixWorld(true);}
  }
  // No sky-high perimeter colliders in the orbit camera. The narrowest
  // deck touched by the fighter sets the limit, including during a jump.
  const extent=(z,r)=>Math.abs(z)<7+r?7:z>0?21:22;
  const streetSolids={
    addNearby(){},lift(){},
    release(p,r){
      p.z=T.MathUtils.clamp(p.z,-51+r,51-r);
      const x=extent(p.z,r)-r;
      p.x=T.MathUtils.clamp(p.x,-x,x);
    },
    blocks(p,dx,dz,r){
      const x=Math.abs(p.x+dx),z=p.z+dz;
      if(x+r>extent(z,r)||Math.abs(z)+r>51)return true;
      return Math.abs(z-5)<r+.26&&x<5.75+r&&p.y+2.2>mill.gateLift;
    }
  };
  function crossingTarget(from,to){
    if(Math.min(from.z,to.z)>8||Math.max(from.z,to.z)<-8)return to;
    if(Math.abs(from.x)>4.5&&Math.abs(from.z)>7)return V(0,0,Math.sign(from.z)*10);
    if(Math.abs(from.z-to.z)>3&&Math.abs(to.z)>8)return V(0,0,Math.sign(to.z)*10);
    return to;
  }
  return {colliders,streetSolids,sync,crossingTarget};
}

export async function loadLanternWharf({collisionMaterial}={}){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},tick={value:0};
  const loader=new T.TextureLoader(),model=new T.Group(),sun=new T.DirectionalLight(0xc2dbff,2.45);
  model.name=QIYUN_MAP.name;
  let releaseMirror;
  // The engine disposes material maps. Shader-only textures have no map slot.
  const dispose=()=>{
    releaseMirror?.();sun.shadow.dispose();
    for(const key of ['sky','grain','paving','rock','leaves'])assets[key]?.dispose();
  };
  try{
    const loaded=await Promise.allSettled(Object.entries(art).map(async([id,path])=>{
      const texture=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+path+'.webp',import.meta.url).href,
        id==='sky'?1536:low?512:768);
      texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=low?2:8;
      if(id!=='sky')texture.wrapS=texture.wrapT=T.RepeatWrapping;
      assets[id]=texture;
    }));
    const failed=loaded.find(t=>t.status==='rejected');if(failed)throw failed.reason;
    const lights=buildHouses(model,assets,low);
    const mill=buildMill(model,assets,low);lights.push(...mill.lights);
    const river=nightRiver(model,assets,tick),press=paperWorkshop(model,assets,lights);
    railings(model,assets,low,lights);
    riverside(model,assets,tick,low);
    releaseMirror=quayFloor(model,decks,assets,tick,low);
    const {colliders,streetSolids,sync,crossingTarget}=passages(model,collisionMaterial||new T.MeshBasicMaterial({side:T.DoubleSide}),mill);
    sun.position.set(-43,78,-67);sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-62,right:62,top:62,bottom:-62,near:5,far:205});
    sun.shadow.bias=-.00018;sun.shadow.normalBias=.036;sun.shadow.radius=2;
    model.add(sun,sun.target,new T.HemisphereLight(0xaecaff,0x826277,1.83),lanternGlow(lights,tick));
    for(const [x,y,z,intensity] of [[0,5,7,134],[14.7,3.81,-31,124],[-5,5.4,33,115]]){
      const light=new T.PointLight(0xffa353,intensity,20,2);
      light.position.set(x,y,z);model.add(light);
    }
    let stage=-1;
    function update(dt){
      tick.value+=dt;mill.update(dt);sync();press(dt,stage);river(dt,stage);
    }
    function setStoryStage(next){
      stage=next;mill.setStoryStage(next);update(0);
    }
    const props={instances:new Map(),getCollidersNear:()=>[],getInstancesNear:()=>[],update(){},reset(){setStoryStage(-1);}};
    update(0);model.updateMatrixWorld(true);
    const spawns=starts.map(([x,z],i)=>({name:'水坞 · '+i,position:V(x,0,z),yaw:Math.atan2(-x,-z)}));
    return {id:QIYUN_MAP.id,entry:QIYUN_MAP,enhanced:true,model,colliders,streetSolids,crossingTarget,
      metadata:{level:{integers:{PlayerHP:3000}},landmarks:['南埠','水车','机桥','千灯纸坊','北埠']},
      bounds:new T.Box3(V(-22,-3,-51),V(22,28,51)),spawns,points:[],sceneObjects:props.instances,props,skippedSpawns:[],
      sun,fog:new T.FogExp2(0x475e83,.009),background:0x293c62,exposure:1.02,
      cameraPitch:.106,cameraDistance:9,openingYaw:({x,z})=>Math.atan2(x,z),
      menuCamera:{position:[-6,5,28],target:[0,8,0]},update,setStoryStage,onDispose:dispose};
  }catch(error){
    dispose();
    for(const key of ['wood','roof','brick','paper','slate'])assets[key]?.dispose();
    throw error;
  }
}
