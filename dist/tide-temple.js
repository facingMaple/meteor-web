import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {Batch,frame} from './snow-city-craft.js';
import {ZHAOXUAN_MAP} from './zhaoxuan-map.js';
import {workshops,finishCraft,bellHouse,greatBell,hall,pagoda,fence,pennant,vessel} from './tide-temple-craft.js';
import {backdrop,flares} from './tide-temple-bay.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const {PI,cos,sin}=Math;
const art={sky:'jinhua/sunset',slate:'bagua/slate',schist:'gorge/schist',grain:'qiyun/limestone',
  relief:'laststand/relief',roof:'zhaoxuan/roof',wood:'zhaoxuan/timber',brick:'zhaoxuan/brick',leaves:'zhaoxuan/leaves'};
const decks=[
  {name:'问潮栈桥',a:23,b:50,r:8,wood:true},
  {name:'晨钟前庭',a:-6,b:23,r:19},
  {name:'钟楼下',a:-14,b:-6,r:7.55,arch:true},
  {name:'无名渡',a:-51,b:-14,r:17,wood:true}
];
const starts=[[0,39],[12,14],[-12,14],[-12,-1],[12,-1],[0,-23],[-11,-29],[11,-29],[-8,-42],[8,-42]];

function landings(parent,w,assets,low,collisionMaterial){
  const colliders=[],paving=new Batch(),planks=new Batch(),wall=new Batch();
  const block=(name,x,y,z,width,height,length)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(width,height,length),collisionMaterial);
    mesh.position.set(x,y+height/2,z);mesh.name=name;mesh.userData.collisionOnly=true;
    mesh.visible=false;parent.add(mesh);colliders.push(mesh);
  };
  // Build the renderer and contact volumes from the same deck edges. The
  // joins between decks are open, with no thin rail crossing the foot probes.
  for(const {name,a,b,r,wood,arch} of decks){
    const z=(a+b)/2,len=b-a,P=frame(0,0,z,0);
    block(name,0,-.84,z,r*2,.84,len);
    if(wood){
      const n=Math.ceil(len/.59);
      for(let i=0;i<n;i++){
        const v=a+len*i/n,u=a+len*(i+1)/n,k=i*.381;
        planks.patch(V(-r,0,v),V(-r,0,u),V(r,0,u),V(r,0,v),[0xf6d3ba,0xffe4c7,0xffeed7,0xdbc2aa][i%4],
          k,.31*i,k+.165,.31*i+r*.225);

      }
      w.wood.box(P,0,-.87,0,r*2,.78,len,0x54311b,3);
      for(let x=-r+1;x<r;x+=4.3){
        w.wood.box(P,x,-.011,0,.081,.018,len,0x604931,3);
        for(let v=1;v<len;v+=4.7){
          w.wood.box(P,x,-6,v-len*.5,.48,5.5,.48,0x53382c,4);
          if(!low)w.iron.box(P,x,.002,v-len*.5,.152,.032,.152,0x9e7638);
        }
      }
    }else{
      paving.patch(V(-r,0,b),V(r,0,b),V(r,0,a),V(-r,0,a),0xf7e6d0,-r/7,-b/7,r/7,-a/7);
      wall.box(P,0,-6,0,r*2,5.91,len,0xbdc6cc,5);
    }
    for(const s of [-1,1]){
      if(!arch){
        fence(w,frame(s*(r-.21),0,z,PI/2),len,wood,low);
        block(name+' · 栏杆',s*(r-.21),0,z,.55,1.5,len);
      }
      for(const x of [3.6,r-.91]){
        w.iron.box(P,x*s,-.01,0,.27,.014,len,0x3d3025);
        for(const k of [-1,1])w.iron.box(P,(x+k*.1)*s,.005,0,.027,.008,len,0xc19153);
      }
    }
  }
  for(const [x,z,len] of [[0,49.78,16],[0,-50.78,34],[13.5,22.77,11],[-13.5,22.77,11]]){
    block('横阑',x,0,z,len,1.52,.53);
    fence(w,frame(x,0,z,0),len,z!==22.77,low);
  }
  for(const a of [-1,1]){
    block('钟楼翼殿',a*13.53,-.5,-10,12,13.94,8);
    for(const z of [-13.2,-6.8])block('钟楼抱柱',a*8.56,0,z,2.3,13,2.3);
  }
  block('吊钟',0,6,-10,5.14,6.4,5.14);
  block('斗拱',0,12.4,-10,20,2.3,8);
  const floor=new T.MeshStandardMaterial({map:assets.slate,vertexColors:true,roughness:.54,
    bumpMap:low?null:assets.slate,bumpScale:.093});
  const boards=new T.MeshStandardMaterial({map:assets.wood,vertexColors:true,roughness:.52,
    bumpMap:low?null:assets.wood,bumpScale:.064});
  // Reflected warm lantern pools on the rain-polished planks.
  boards.onBeforeCompile=s=>{
    s.uniforms.noiseMap={value:assets.grain};
    s.vertexShader='varying vec3 deck;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndeck=position;');
    s.fragmentShader='varying vec3 deck;uniform sampler2D noiseMap;\n'+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
      `
        vec2 uv=deck.xz*vec2(.04,.18);
        float mottling=texture2D(noiseMap,uv).r+texture2D(noiseMap,uv*2.17).g;
        vec3 color=texture2D(map,vMapUv.yx).rgb;
        float seam=abs(fract((deck.z-(deck.z>0.?23.:-51.))*(deck.z>0.?46./27.:63./37.))-.5);
        float groove=1.-smoothstep(.443,.5,seam);
        diffuseColor.rgb*=(color*1.34+vec3(.024,.019,.018))*(.41+.81*mottling)*(.43+.57*groove);
        float rail=deck.z>0.?8.:17.;
        vec2 v=vec2(abs(deck.x)-rail,mod(deck.z+4.5,9.)-4.5);
        diffuseColor.rgb+=vec3(.38,.126,.034)*exp(-dot(v,v)*.114)*(.36+mottling);
      `);
  };
  for(const obj of [paving.mesh('听潮悬寺 · 石庭',floor),planks.mesh('听潮悬寺 · 船板',boards),
    wall.mesh('听潮悬寺 · 潮脚',new T.MeshStandardMaterial({map:assets.brick,vertexColors:true}))]){
    obj.receiveShadow=true;parent.add(obj);
  }
  // Keep jumping fighters on the suspended decks without putting a tall
  // invisible wall in the orbit camera's or a projectile's sight line.
  const streetSolids={
    addNearby(){},lift(){},
    release(p,r){
      p.z=T.MathUtils.clamp(p.z,-51+r,50-r);
      const deck=decks.find(d=>p.z>=d.a&&p.z<=d.b);
      if(deck)p.x=T.MathUtils.clamp(p.x,-deck.r+r,deck.r-r);
    },
    blocks(p,dx,dz,r){
      const x=Math.abs(p.x+dx)+r,z=p.z+dz;
      return z+r>50||z-r< -51||decks.some(d=>z+r>d.a&&z-r<d.b&&x>d.r);
    }
  };
  return {colliders,streetSolids};
}

function adorn(w,low){
  const P=frame(0,0,0,0);
  for(const a of [-1,1]){
    for(const z of [27,36,45])pennant(w,8.32*a,z,a,z===36?8.9:7.6);
    for(const z of [-46,-30,-17,20,3])pennant(w,(z<0?17.24:19.3)*a,z,a,9.52);
    hall(w,frame(24.8*a,0,8,-a*PI/2),12.89,5.78,7.21,!low);
    hall(w,frame(23*a,0,-21.7,-a*PI/2),7.37,5.9,5.17,!low);
    hall(w,frame(16.5*a,0,29,-a*PI/2),6.7,5.4,6.2,false);
    pagoda(w,39*a,12,-13,7.21,low?4:6,a*.48);
    pagoda(w,32*a,2,-44,5.6,3,a*.25);

  }
  // Tide compass in flush brass. The narrow outer indices point to the pier.
  for(const radius of [2.6,2.83,6.3,6.64,7.06]){
    const pt=(i,r)=>P(r*cos(i*PI/64),.019,9+r*sin(i*PI/64));
    for(let i=0;i<128;i++){
      const r=radius+(i%4===0&&radius===6.3?.26:.073);
      w.iron.quad(pt(i,radius),pt(i+1,radius),pt(i+1,r),pt(i,r),0xb78448);
    }
  }
  for(let j=0;j<16;j++){
    const compass=frame(0,.023,9,j*PI/8);
    for(const a of [-1,1]){
      const r=j%2===0?6.1:5.15;
      w.iron.quad(compass(.059,0,3.02),compass(.59*a,0,4.16),compass(.459*a,0,4.16),compass(.005,0,3.12),0xba8542);
      w.iron.quad(compass(.59*a,0,4.16),compass(0,0,r),compass(0,0,r-.21),compass(.459*a,0,4.16),0xc08f47);
    }
  }
}

export async function loadTideTemple({collisionMaterial}={}){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},time={value:0};
  const loader=new T.TextureLoader(),model=new T.Group(),sun=new T.DirectionalLight(0xffd19f,3.17);
  model.name='听潮悬寺';
  const dispose=()=>{sun.shadow.dispose();for(const t of Object.values(assets))t.dispose();};
  try{
    const textures=await Promise.allSettled(Object.entries(art).map(async([id,path])=>{
      const tex=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+path+'.webp',import.meta.url).href,
        id==='sky'?1536:id==='leaves'?256:640);
      assets[id]=tex;tex.colorSpace=T.SRGBColorSpace;
      if(id!=='sky')tex.wrapS=tex.wrapT=id==='schist'?T.MirroredRepeatWrapping:T.RepeatWrapping;
      tex.anisotropy=low?2:8;
    }));
    const failed=textures.find(t=>t.status==='rejected');if(failed)throw failed.reason;
    const w=workshops();
    const {colliders,streetSolids}=landings(model,w,assets,low,collisionMaterial||new T.MeshBasicMaterial({side:T.DoubleSide}));
    bellHouse(w,low);adorn(w,low);
    const bell=greatBell(assets,low),boat=new T.Group(),hull=workshops();
    boat.name='无名渡 · 接引船';
    vessel(hull,frame(0,0,0,.12),1.04,2);
    finishCraft(boat,hull,assets,time);
    finishCraft(model,w,assets,time);
    backdrop(model,assets,time,low);
    sun.position.set(61,64,-96);sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-53,right:53,top:53,bottom:-48,near:7,far:238});
    sun.shadow.bias=-.00024;sun.shadow.normalBias=.042;sun.shadow.radius=2;
    const bounce=new T.DirectionalLight(0xb2dbff,.83);bounce.position.set(12,46,53);
    const warm=new T.PointLight(0xffac55,92,19,2);warm.position.set(0,6.31,-5.61);
    model.add(sun,sun.target,bounce,new T.HemisphereLight(0xbaccf4,0x928385,1.65),warm,boat,bell,flares(w.lights,time));
    let stage=0,swing=10,arrival=0;
    function update(dt){
      time.value+=dt;
      swing+=dt;
      if(stage===2)arrival=Math.min(1,arrival+dt/6);
      bell.rotation.x=swing<7 ? .154*sin(swing*5.91)*Math.exp(-swing*.91) : 0;
      const tide=time.value*.75,far=(1-arrival)**2*(1+2*arrival);
      boat.position.set(-3+far*16,-3.03+.13*sin(tide),-55.78-29*far);
      boat.rotation.z=.019*sin(tide*.79);
    }
    function setStoryStage(next){
      if(next===2&&stage<2){swing=0;arrival=0;}
      if(next<2){swing=10;arrival=0;}
      if(next>=3)arrival=1;
      stage=next;update(0);
    }
    const props={instances:new Map(),getCollidersNear:()=>[],getInstancesNear:()=>[],update(){},reset(){setStoryStage(0);}};
    update(0);model.updateMatrixWorld(true);
    const spawns=starts.map(([x,z],i)=>({name:'听潮 · '+i,position:V(x,0,z),yaw:Math.atan2(-x,-z)}));
    return {id:ZHAOXUAN_MAP.id,entry:ZHAOXUAN_MAP,enhanced:true,model,colliders,streetSolids,
      metadata:{level:{integers:{PlayerHP:3000}},landmarks:decks.map(d=>d.name)},
      bounds:new T.Box3(V(-19,-4,-51),V(19,25,50)),spawns,points:[],sceneObjects:props.instances,props,skippedSpawns:[],
      sun,fog:new T.FogExp2(0xa3bed7,.00889),background:0xb2cde0,exposure:1.02,
      cameraPitch:.066,cameraDistance:9.2,openingYaw:({x,z})=>Math.atan2(x,z+8),
      menuCamera:{position:[-7.8,4.7,23],target:[0,9,-10]},update,setStoryStage,onDispose:dispose};
  }catch(error){dispose();throw error;}
}
