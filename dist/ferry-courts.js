import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';

export const V=(x,y,z)=>new T.Vector3(x,y,z);
export const both=[-1,1];
const shared={wood:'zhaoxuan/timber',roof:'zhaoxuan/roof',brick:'zhaoxuan/brick',rock:'gorge/schist',
  paper:'snowcity/paper',slate:'bagua/slate',grain:'qiyun/limestone',paving:'zhaoxuan/paving',
  relief:'zhaoxuan/relief',banner:'snowcity/banner'};

// Builders use world metres. Keep shared materials batched even when they
// are used by a hundred different rail posts, drums or bridge chains.
export function craft(){
  return {wood:new Batch(),stone:new Batch(),metal:new Batch(),jade:new Batch(),light:new Batch()};
}
export function finish(group,b,assets,low){
  for(const [key,batch] of Object.entries(b)){
    if(!batch.pos.length)continue;
    const mat=key==='light'?new T.MeshBasicMaterial({toneMapped:false,vertexColors:true,side:T.DoubleSide}):
      new T.MeshStandardMaterial({map:key==='wood'?assets.wood:key==='stone'?assets.grain:null,
        vertexColors:true,side:T.DoubleSide,roughness:key==='metal'?.35:.62,metalness:key==='metal'?.44:.015});
    if(key==='wood'||key==='stone')mat.color.setScalar(key==='wood'?2.04:2.25);
    const mesh=batch.mesh(group.name+' · '+key,mat);
    mesh.castShadow=!low&&key!=='light';mesh.receiveShadow=key!=='light';
    group.add(mesh);
  }
}

// Uneven, staggered stone slabs with broad wet seams in the gorge, and a
// straight, slightly polished ceremonial axis inside the palace.
function pavement(parent,banks,assets,palace){
  const b=new Batch();
  for(const [r,a,c] of banks)b.quad(V(-r,0,c),V(r,0,c),V(r,0,a),V(-r,0,a));
  const mat=new T.MeshStandardMaterial({roughness:.63,defines:{COURT:palace?1:0}});
  mat.onBeforeCompile=s=>{
    for(const name of ['paving','slate','grain','relief'])s.uniforms['flag_'+name]={value:assets[name]};
    s.vertexShader='varying vec2 site;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsite=position.xz;');
    s.fragmentShader=`varying vec2 site;
      uniform sampler2D flag_paving,flag_slate,flag_grain,flag_relief;
      float randTile(vec2 uv){vec3 p=fract(uv.xyx*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    `+s.fragmentShader.replace('#include <map_fragment>',`
      float lane=abs(site.x),z=abs(site.y);
      float dust=texture2D(flag_grain,site*.119).r;
      float grit=texture2D(flag_grain,site*.69).g;
      vec2 q=site/vec2(2.5,1.24);
      q.x+=.5*mod(floor(q.y),2.);
      float w=lane-4.3;
      bool verge=abs(w)<.52;
      if(verge)q=vec2(w+.5,site.y*.623);
      vec2 uv=fract(q);
      float edge=min(.5-abs(uv.x-.5),.5-abs(uv.y-.5));
      float px=min(.075,length(fwidth(q)));
      float joint=smoothstep(-.19*px,.014+.41*px,edge+.006*(grit-.45));
      float shade=randTile(floor(q));
      vec3 slab=texture2D(flag_slate,site*.17+shade*.264).rgb;
      vec3 stone=texture2D(flag_paving,site*.131).rgb;
      float print=texture2D(flag_relief,vec2(w+.5,site.y*.54)).r;
      float rim=1.-smoothstep(.013,.038+px,abs(abs(w)-.47));
      float wet=clamp(dust*.96+grit*.21,.06,1.);
      float disc=length(vec2(lane,z-33.));
      float ring=(1.-smoothstep(.013,.05,abs(disc-6.56)))+.6*(1.-smoothstep(.07,.11,abs(disc-6.84)));
      vec3 tile;
      #if COURT
        tile=mix(slab*.74,stone*1.23,.44);
        if(w<-.52)tile=mix(tile,vec3(.48,.404,.29),.31);
        if(verge)tile=vec3(.295,.173,.05)*(.47+print*1.84);
        wet*=.63;
      #else
        tile=mix(slab*1.02,stone,.32)*vec3(.78,.97,1.);
        if(verge)tile=vec3(.035,.101,.086)*(.66+print*2.3);
        float moss=smoothstep(.42,.7,dust+grit*.21)*smoothstep(8.,21.,lane);
        tile=mix(tile,vec3(.08,.13,.038),moss*.86);
      #endif
      tile=mix(tile,vec3(.64,.38,.082),min(1.,rim+ring)*.91);
      diffuseColor.rgb=tile*(.75+shade*.42)*(.46+.54*joint)*(.68+grit*.74)*(1.-wet*.23);
      float height=.013*joint+.027*grit+.014*dust+(verge?.062*print:0.);
    `).replace('#include <normal_fragment_maps>',`
      vec2 d=vec2(dFdx(height),dFdy(height));
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 rx=cross(dy,normal),ry=cross(normal,dx);
      float det=dot(dx,rx);
      normal=normalize(max(abs(det),.000001)*normal-sign(det)*(d.x*rx+d.y*ry));
      roughnessFactor=mix(.79,.32,wet);
    `);
  };
  const surface=b.mesh('御路石板',mat);surface.receiveShadow=true;parent.add(surface);
}

// The same bank edges and spans drive foot rays, jumping, companion
// navigation and camera collision. A raised bridge has no ghost floor.
function passage(model,config,material){
  const {banks,paths}=config,colliders=[],spans=[];
  const south=banks[0][1],north=banks[1][2],limitS=banks[0][2],limitN=banks[1][1];
  const box=(name,x,y,z,w,h,d)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    mesh.name=name;mesh.visible=false;mesh.userData.collisionOnly=true;
    mesh.position.set(x,y+h*.5,z);model.add(mesh);return mesh;
  };
  function block(...args){const o=box(...args);colliders.push(o);return o;}
  for(const [r,a,b,name] of banks)block(name,0,-1,(a+b)*.5,2*r,1,b-a);
  for(const [x,r] of paths)spans.push(box('桥面',x,-.83,(south+north)*.5,2*r,.83,south-north));
  let open=true;
  const nearPath=x=>paths.reduce((p,q)=>Math.abs(x-p[0])<=Math.abs(x-q[0])?p:q);
  const streetSolids={
    addNearby(){},lift(){},
    blocks(p,dx,dz,r){
      const x=p.x+dx,z=p.z+dz;
      if(z+r>limitS||z-r<limitN)return true;
      if(z-r>=south)return Math.abs(x)+r>banks[0][0];
      if(z+r<=north)return Math.abs(x)+r>banks[1][0];
      return !open||!paths.some(([center,half])=>Math.abs(x-center)+r<=half);
    },
    release(p,r){
      p.z=T.MathUtils.clamp(p.z,limitN+r,limitS-r);
      if(!open&&p.z-r<south&&p.z+r>north)p.z=p.z<0?north-r:south+r;
      const [x,w]=p.z-r>=south?[0,banks[0][0]]:p.z+r<=north?[0,banks[1][0]]:nearPath(p.x);
      p.x=T.MathUtils.clamp(p.x,x-w+r,x+w-r);
    }
  };
  function crossingTarget(from,to){
    const bank=z=>z>south+.6?1:z<north-.6?-1:0;
    const a=bank(from.z),b=bank(to.z);
    // Approach the drums from the plaza, even when the leader has
    // already reached the opposite bank. Going straight pins the ally
    // against a drum or the pillars flanking the bridge.
    if(config.palace&&a===1&&from.z<15.5&&Math.abs(from.x)>8&&
       (b!==1||Math.sign(to.x)!==Math.sign(from.x)||Math.abs(to.x)<12))
      return V(from.x,0,17);
    if(a===b&&a)return to;
    const [x,w]=a ? (b ? paths[0] : nearPath(to.x)) : nearPath(from.x);
    const approach=side=>V(x,0,side>0?south+8:north-6);
    if(a&&Math.abs(from.x-x)>w-1.1)return approach(a);
    if(b&&Math.abs(to.x-x)>w-1.1)return approach(b);
    return to;
  }
  return {block,colliders,streetSolids,crossingTarget,bridge(v){open=v;},active:()=>open?spans:[]};
}

export async function makeBattlefield(config,build,collisionMaterial){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},tick={value:0};
  const {entry,banks,starts,palace}=config;
  const loader=new T.TextureLoader(),model=new T.Group(),sun=new T.DirectionalLight(0xffdfab,palace?2.87:2.6);
  model.name=entry.name;
  const owned=new Set();
  const dispose=()=>{sun.shadow.dispose();for(const t of owned)t.dispose();};
  try{
    const loaded=await Promise.allSettled(Object.entries({...shared,...config.art}).map(async([key,file])=>{
      const t=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+file+'.webp',import.meta.url).href,key==='sky'?1536:low?512:768);
      owned.add(t);assets[key]=t;t.colorSpace=T.SRGBColorSpace;t.anisotropy=low?2:8;
      if(key!=='sky')t.wrapS=t.wrapT=T.RepeatWrapping;
    }));
    const failed=loaded.find(t=>t.status==='rejected');if(failed)throw failed.reason;
    const route=passage(model,config,collisionMaterial||new T.MeshBasicMaterial({side:T.DoubleSide}));
    pavement(model,banks,assets,palace);
    const scenery=build({model,assets,low,tick,route,config});
    sun.position.set(...config.sun);sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-73,right:73,top:67,bottom:-67,near:3,far:270});
    sun.shadow.bias=-.00018;sun.shadow.normalBias=.042;
    const rim=new T.DirectionalLight(0xc2dffe,palace?.47:.81);rim.position.set(44,35,palace?-68:48);
    model.add(sun,sun.target,rim,new T.HemisphereLight(0xc3dffe,palace?0xc9997b:0x829c8c,1.81));
    let stage=-1;
    function update(dt){tick.value+=dt;scenery.update(dt,stage);}
    function setStoryStage(s){stage=s;update(0);}
    const props={instances:new Map(),getCollidersNear:route.active,getInstancesNear:()=>[],update(){},reset(){setStoryStage(-1);}};
    update(0);model.updateMatrixWorld(true);
    // Ordinary texture slots are disposed by the engine. Uniform-only samplers are ours.
    model.traverse(o=>{if(o.material)for(const t of Object.values(o.material))owned.delete(t);});
    const r=Math.max(banks[0][0],banks[1][0]);
    const spawns=starts.map(([x,z],i)=>({name:entry.name+' · '+i,position:V(x,0,z),yaw:Math.atan2(-x,-z)}));
    return {id:entry.id,entry,enhanced:true,model,colliders:route.colliders,streetSolids:route.streetSolids,crossingTarget:route.crossingTarget,
      metadata:{level:{integers:{PlayerHP:3000}},landmarks:config.landmarks},
      bounds:new T.Box3(V(-r,-6,banks[1][1]),V(r,34,banks[0][2])),spawns,points:[],sceneObjects:props.instances,props,skippedSpawns:[],
      sun,fog:new T.FogExp2(...config.fog),background:config.fog[0],exposure:1,
      cameraPitch:.088,cameraDistance:9.5,openingYaw:({x,z})=>Math.atan2(x,z),
      menuCamera:config.menuCamera,update,setStoryStage,onDispose(){scenery.dispose?.();dispose();}};
  }catch(error){dispose();throw error;}
}
