import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {MINGSHA_MAP} from './mingsha-map.js';
import {V,TAU,atelier,contactAtlas} from './red-gate-craft.js';
import {city} from './red-gate-city.js';
import {bazaar} from './red-gate-market.js';

const {sin,cos}=Math;
const sources={grain:'qiyun/limestone',rock:'gorge/shale',slab:'bagua/slate',timber:'zhaoxuan/timber',clouds:'gorge/dawn'};

function atmosphere(stage,{grain,clouds},windTime,rand,low){
  const sky=new T.Mesh(new T.SphereGeometry(530,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{grain:{value:grain},clouds:{value:clouds},windTime},
    vertexShader:`varying vec3 eye;
      void main(){eye=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*eye,1.);
        gl_Position.z=gl_Position.w*.99998;
      }`,
    fragmentShader:`varying vec3 eye;
      uniform sampler2D grain,clouds;uniform float windTime;
      void main(){
        vec3 d=normalize(eye);
        float h=clamp(d.y,0.,1.);
        float s=clamp(dot(d,normalize(vec3(.88,.61,-.32))),0.,1.);
        vec3 blue=mix(vec3(.24,.58,.81),vec3(.033,.197,.437),smoothstep(.05,.74,h));
        vec2 at=d.xz*vec2(.083,.122)/max(.1,d.y+.036)+vec2(windTime*.0018,0.);
        float n=.61*texture2D(grain,at).r+.25*texture2D(grain,at*2.43).r+.14*texture2D(grain,at*5.71).r;
        vec3 haze=texture2D(clouds,vec2(.601+d.x*.256+sin(windTime*.013)*.016,clamp(.715+h*.417,.742,.998))).rgb;
        blue=mix(blue,haze,.86*(1.-smoothstep(.4,.71,h)));
        blue=mix(blue,vec3(1.,.905,.74),.28*smoothstep(.551,.692,n));
        vec3 sky=mix(vec3(1.,.745,.47),blue,smoothstep(-.03,.25,d.y));
        sky+=vec3(1.,.82,.58)*(.223*pow(s,8.)+.74*pow(s,167.)+.8*pow(s,1930.));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;sky.renderOrder=-10;sky.name='赤沙龙关 · 长空行云';stage.add(sky);
  const g=new T.BufferGeometry(),positions=[];
  for(let i=0;i<(low?240:960);i++)positions.push(rand()*60,Math.pow(rand(),2)*7,rand()*83-40);
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const motes=new T.Points(g,new T.ShaderMaterial({
    uniforms:{windTime},transparent:true,depthWrite:false,
    vertexShader:`uniform float windTime;varying float opacity;
      void main(){
        vec3 p=position;
        p.x=mod(p.x+windTime*(1.49+sin(p.z)),60.)-30.;
        p.y+=.29*sin(p.x*.7+p.z*.6+windTime);
        p.z+=sin(p.x*.16+windTime*.59);
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(33./(-v.z),1.,5.);
        opacity=.53*smoothstep(1.,3.,-v.z)*(1.-smoothstep(9.,39.,-v.z));
      }`,
    fragmentShader:`varying float opacity;
      void main(){gl_FragColor=vec4(1.,.8,.45,opacity*(1.-smoothstep(.14,.5,distance(gl_PointCoord,vec2(.5)))));
      #include <colorspace_fragment>
      }`
  }));
  motes.name='赤沙龙关 · 浮金';motes.frustumCulled=false;stage.add(motes);
}

function mesas(b,rand,low){
  const n=low?15:30;
  for(let j=0;j<48;j++){
    const t=j*TAU/48,dist=91+rand()*63;
    const x=sin(t)*dist,z=cos(t)*dist;
    const h=14+rand()*11+Math.abs(sin(t*4))*20+Math.abs(sin(t))*14;
    const r=8+rand()*13;
    const tilt=rand()-.48;
    const rim=Array.from({length:n},()=>.75+rand()*.42);
    const strata=[[-3,1.29],[h*.31,1.08],[h*.45,.86],[h*.48,.94],[h*.55,.87],[h*.63,.83],[h*.67,.92],[h*.71,.77],[h*.91,.71],[h*.93,.72],[h,.65],[h*1.03,.52]];
    let prev;
    for(let k=0;k<strata.length;k++){
      const [y,scale]=strata[k];
      const edge=rim.map((f,i)=>{
        const a=i*TAU/n;
        const radius=r*f*scale*(.93+rand()*.14);
        return V(x+cos(a)*radius+y*tilt*.37,y+cos(a)*r*.087+rand()*.9,z+sin(a)*radius+y*tilt*.15);
      });
      if(prev)for(let i=0;i<n;i++){
        const next=(i+1)%n;
        b.rock.face(prev[i],prev[next],edge[next],edge[i],k===4||k===7?0xff9b6a:0xe88251,TAU*r/n,y-strata[k-1][0],TAU*r*i/n,y,.78);
      }
      prev=edge;
    }
  }
}

export async function loadRedGate({collisionMaterial}={}){
  const model=new T.Group(),colliders=[],assets={},windTime={value:0};
  const low=mobileGraphics&&mobileTextureQuality==='low',loader=new T.TextureLoader();
  model.name='赤沙龙关 · 丝路水市';
  const sun=new T.DirectionalLight(0xffe8c5,3.94);
  let seed=798303;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const hull=collisionMaterial||new T.MeshBasicMaterial({side:T.DoubleSide});
  function block(x,y,z,w,h,d,name){
    const g=new T.BoxGeometry(w,h,d);
    g.translate(x,y,z);g.computeBoundingBox();
    const obstacle=new T.Mesh(g,hull);
    obstacle.name='龙关 · '+name;obstacle.visible=false;obstacle.userData.collisionOnly=true;
    colliders.push(obstacle);model.add(obstacle);return obstacle;
  }
  try{
    const loads=await Promise.allSettled(Object.entries(sources).map(async([id,key])=>{
      const url=new URL('./assets/enhanced/maps/'+key+'.webp',import.meta.url);
      const t=await loadGameTexture(loader,url.href,640);
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=low?2:8;t.colorSpace=T.SRGBColorSpace;
      assets[id]=t;
    }));
    const failed=loads.find(l=>l.status==='rejected');
    if(failed)throw new Error('赤沙龙关材质加载失败',{cause:failed.reason});
    assets.contact={value:null};assets.charge={value:0};
    const b=atelier(assets,windTime,low);
    block(0,-.52,2,61,1.04,82,'商道');
    b.ground.face(V(-32,0,43),V(32,0,43),V(32,0,-40),V(-32,0,-40),0xffffff,16,20.75);
    mesas(b,rand,low);
    const flood=city(b,model,block,low,rand);
    const release=bazaar(b,model,block,low,rand);
    // Irregular chips collect on the shoulders of the road.
    for(let i=0;i<(low?340:1170);i++){
      const x=(rand()<.5?-1:1)*(3.64+rand()*10.2),z=rand()*76-37;
      if(x<-11.2&&z<-28)continue;
      const r=.025+rand()**4*.076;
      b.rock.surface(x,-.015,z,[[0,r],[r*.45,.82*r],[r*.63,.26*r]],4,0xf8bd91);
    }
    assets.contact.value=contactAtlas(assets,colliders);
    for(const [key,layer] of Object.entries(b)){
      const cast=!['ground','rock','water','fronds'].includes(key);
      layer.finish(model,cast,key!=='rock');
      if(layer.pos)layer.material.dispose();
    }
    atmosphere(model,assets,windTime,rand,low);
    sun.position.set(88,68,-36);
    sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-54,right:54,top:61,bottom:-52,near:12,far:213});
    sun.shadow.normalBias=.037;sun.shadow.bias=-.00014;sun.shadow.radius=2.3;
    const bounce=new T.DirectionalLight(0xffdaa9,1.16);bounce.position.set(-18,24,64);
    model.add(sun,sun.target,bounce,new T.HemisphereLight(0xb0cdfa,0xc39477,1.68));
    model.updateMatrixWorld(true);
    let stage=0,open=0,rise=0;
    function setStoryStage(next){
      stage=next;
      if(stage<2)release(open=0);
      if(stage<4){flood(rise=0);assets.charge.value=0;}
    }
    const spawns=[[0,34],[-10,21],[10,19],[-8,5],[9,0],[-9,-12],[9,-19],[0,-30],[21,22],[-22,-18],[21,-8]]
      .map(([x,z],i)=>({name:'龙关商道'+i,position:V(x,0,z),yaw:i?Math.atan2(-x,34-z):Math.PI}));
    const instances=new Map();
    return {id:MINGSHA_MAP.id,entry:MINGSHA_MAP,enhanced:true,model,colliders,spawns,points:[],sceneObjects:instances,
      props:{instances,getCollidersNear:()=>[],getInstancesNear:()=>[],update(){},reset:()=>setStoryStage(0)},
      metadata:{level:{integers:{PlayerHP:3000}},landmarks:['丝路车市','囚车','铜龙门','龙关水闸']},
      bounds:new T.Box3(V(-30,-1,-38),V(30,34,42)),skippedSpawns:[],
      sun,fog:new T.FogExp2(0xf3d8b6,.0069),background:0xf2cb9d,exposure:1,
      cameraDistance:9.4,cameraDistanceMin:4.5,cameraDistanceMax:23,cameraPitch:.168,
      menuCamera:{position:[-7,6.3,23],target:[0,8,-28]},
      setStoryStage,
      update(dt){
        windTime.value+=dt;
        if(stage>=2&&open<1){open=Math.min(1,open+dt*1.17);release(open*(2-open));}
        if(stage>=4){
          if(rise<1){rise=Math.min(1,rise+dt*.73);flood(rise*(2-rise));}
          assets.charge.value=Math.min(1,assets.charge.value+dt*.235);
        }
      },
      onDispose(){sun.shadow.dispose();assets.occlusion.dispose();assets.clouds.dispose();}
    };
  }catch(error){
    sun.shadow.dispose();
    for(const t of Object.values(assets))t.dispose?.();
    model.traverse(o=>{o.geometry?.dispose();if(o.material!==collisionMaterial)o.material?.dispose();});
    throw error;
  }
}
