import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {dressProps} from './snow-city-props.js';
import {buildJinhuaFort} from './jinhua-fort.js';
import {buildJinhuaHomes} from './jinhua-homes.js';
import {buildJinhuaRiver} from './jinhua-river.js';
import {buildHall} from './jinhua-hall.js';
import {goldTrees,eveningSky} from './jinhua-autumn.js';
import {streets} from './jinhua-stone.js';

const materials={peaks:'jinhua/sunset',paving:'zhaoxuan/paving',brick:'zhaoxuan/brick',
  roof:'zhaoxuan/roof',wood:'zhaoxuan/timber',bark:'zhaoxuan/bark',leaves:'zhaoxuan/leaves',
  grain:'qiyun/limestone',slate:'bagua/slate',paper:'snowcity/paper',banner:'snowcity/banner'};

function candlelight(lights,clock){
  const g=new T.BufferGeometry().setFromPoints(lights);
  const size={value:810};
  const mat=new T.ShaderMaterial({
    uniforms:{size,tick:clock},blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`uniform float size,tick;varying float glow;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        glow=(.92+.08*sin(tick*2.+position.x))*smoothstep(.9,3.,-p.z)*(1.-smoothstep(59.,144.,-p.z));
        p.z+=.52;gl_Position=projectionMatrix*p;gl_PointSize=clamp(size*4.7/max(.01,-p.z),1.,490.);
      }`,
    fragmentShader:`varying float glow;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float a=exp(-5.6*r)*(1.-smoothstep(.51,1.,r));
        gl_FragColor=vec4(1.,.317,.057,.62*glow*a);
      }`
  });
  const lamps=new T.Points(g,mat),wh=new T.Vector2();
  lamps.name='金华城 · 绢灯流光';lamps.renderOrder=1;
  lamps.onBeforeRender=r=>{size.value=r.getDrawingBufferSize(wh).y;};return lamps;
}

// Mix late sunlight and distance haze by world position, preserving the
// distinct normal maps and roughness of each structure.
function afterRain(town,plan){
  const seen=new Set();
  town.traverse(o=>{
    const m=o.material;
    if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))return;
    seen.add(m);
    const key=m.customProgramCacheKey(),patch=m.onBeforeCompile;
    m.customProgramCacheKey=()=>key+'-jinhua';
    m.onBeforeCompile=(s,r)=>{
      patch.call(m,s,r);s.uniforms.jinAtlas={value:plan};
      const decl='varying vec3 jinWorld;\n';
      s.vertexShader=decl+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\njinWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader=decl+'uniform sampler2D jinAtlas;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        {
          vec3 P=jinWorld,ray=P-cameraPosition;
          float d=length(ray);
          float west=pow(max(0.,dot(ray/max(d,.001),normalize(vec3(-.82,.39,-.58)))),5.);
          float mist=(1.-exp(-.008*d))*(1.-smoothstep(4.,26.,P.y));
          vec3 air=mix(vec3(.51,.614,.721),vec3(.995,.67,.403),west);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,air,mist*.34);
          gl_FragColor.rgb+=vec3(.35,.181,.077)*west*smoothstep(12.,132.,d);
          vec2 loc=texture2D(jinAtlas,(P.xz+vec2(180.,105.))/336.).rg;
          gl_FragColor.rgb+=vec3(.23,.074,.017)*loc.r*exp(-abs(P.y-4.1)*.46);
          gl_FragColor.rgb*=1.-.21*loc.g*exp(-abs(P.y)*1.32);
        }
      `);
    };
  });
}

// The leading edge of the pier can enter the whole orbit at once when
// strafing. Look ahead only against the fixed arch, never the breakable deck.
function bridgeCamera(arch){
  const previous=new T.Vector3(),motion=new T.Vector3(),arm=new T.Vector3();
  const probe=new T.Raycaster(),hits=[];
  let length;
  return (target,desired,safe,dt)=>{
    motion.subVectors(target,previous).setY(0);
    previous.copy(target);
    const travel=motion.length(),limit=target.distanceTo(safe);
    if(length==null||dt>.2||travel>2)length=limit;
    let cap=limit;
    if(arch&&target.y<0&&travel>.0001&&travel<2&&dt>0&&dt<=.2){
      motion.divideScalar(travel);
      arm.subVectors(desired,target).normalize();
      probe.ray.direction.copy(arm);
      probe.near=.001;
      // Blend the future clearance with the distance left to travel. Start
      // closing a bit early to account for the spring and discrete samples.
      const lead=Math.min(7,travel/dt*.72);
      for(let s=.5;s<=lead;s+=.5){
        const margin=Math.max(0,s-1)*1.45;
        if(margin>=cap)break;
        probe.ray.origin.copy(target).addScaledVector(motion,s);
        probe.far=cap-margin+.35;
        hits.length=0;
        probe.intersectObject(arch,false,hits);
        if(hits.length)cap=Math.min(cap,Math.max(.3,hits[0].distance-.35)+margin);
      }
    }
    // Smooth only the length. Direction always follows the user's input and
    // the current frame's full scene collision ray remains a hard upper bound.
    length=Math.min(limit,T.MathUtils.damp(length,cap,cap<length?19:5,dt));
    return safe.sub(target).setLength(length).add(target);
  };
}

export async function enhanceJinhua(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},clock={value:0};
  const loader=new T.TextureLoader(),sun=new T.DirectionalLight(0xffd7a2,3.08);
  const owned=new Set();let street;
  function dispose(){
    sun.shadow.dispose();street?.dispose();
    for(const tex of owned)tex.dispose();
  }
  try{
    const loading=await Promise.allSettled(Object.entries(materials).map(async([id,path])=>{
      const tex=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+path+'.webp',import.meta.url).href,id==='peaks'?1536:640);
      assets[id]=tex;owned.add(tex);
      if(!['peaks','paper','banner'].includes(id))tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=low?2:6;tex.colorSpace=T.SRGBColorSpace;
    }));
    const failure=loading.find(r=>r.status==='rejected');
    if(failure)throw new Error('金华城材质加载失败',{cause:failure.reason});
    const nodes=model.children.filter(o=>o.isMesh&&o.userData.collidable);
    for(const o of model.children)if(o.isMesh)o.visible=false;
    const town=new T.Group();town.name='金华城 · 婺江灯市';
    const lights=buildJinhuaFort(town,nodes,assets,clock,low);
    lights.push(...buildJinhuaHomes(town,nodes,assets,clock,low),...buildHall(town,assets,low));
    goldTrees(town,nodes,assets,clock,low);
    const reflection={};
    const river=buildJinhuaRiver(town,nodes,assets,clock,low,props,reflection);
    lights.push(...river.lights);
    street=streets(town,nodes,assets,clock,lights,low,reflection);
    afterRain(town,street.plan);
    const sync=dressProps(props,assets,low,{largeCrates:true});
    sun.target.position.set(-13,0,51);sun.position.copy(sun.target.position).add(new T.Vector3(-246,165,-174));
    sun.castShadow=true;sun.shadow.mapSize.set(low?1024:2048,low?1024:2048);
    Object.assign(sun.shadow.camera,{left:-211,right:211,top:143,bottom:-115,near:4,far:559});
    sun.shadow.bias=-.00024;sun.shadow.normalBias=.081;
    const rim=new T.DirectionalLight(0xc6e2ff,.69);rim.position.set(23,17,18);
    model.add(town,eveningSky(assets,clock),sun,sun.target,rim,new T.HemisphereLight(0xc6ddff,0xb89788,1.68),candlelight(lights,clock));
    model.traverse(o=>{
      for(const mat of Array.isArray(o.material)?o.material:[o.material])
        for(const v of Object.values(mat||{}))if(v?.isTexture)owned.delete(v);
    });
    return {enhanced:true,sun,exposure:1.025,background:0xceaea1,fog:new T.FogExp2(0x9cabc0,.00453),
      cameraDistance:8,cameraPitch:.235,followArm:bridgeCamera(nodes.find(n=>n.name==='bridge03')),
      openingYaw:({x,z})=>z>60&&x>-30?.7854:x>20?1.48:Math.atan2(x+42,z-10),
      update(dt,camera){clock.value+=dt;sync();river.update(camera);},onDispose:dispose};
  }catch(error){dispose();throw error;}
}
