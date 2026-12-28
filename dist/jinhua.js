import * as T from './vendor/three.module.js';
import {useLiteMapDetails,loadGameTexture} from './mobile-resources.js';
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

// In bridge coordinates u crosses the towpath and v runs along it. Near
// the spring of the arch, a diagonal orbit would put the camera inside
// the player's head. Slide the boom along the vault before reaching it.
// Only the rendered offset changes, never movement yaw or target lock.
function bridgeCamera(arch){
  const previous=new T.Vector3(),motion=new T.Vector3(),arm=new T.Vector3();
  const probe=new T.Raycaster(),hits=[],up=new T.Vector3(0,1,0);
  const lastArm=new T.Vector3();
  let length,slide=0;
  return (target,desired,dt)=>{
    motion.subVectors(target,previous).setY(0);
    previous.copy(target);
    const travel=motion.length(),limit=desired.distanceTo(target);
    const reset=length==null||dt>.2||travel>2;
    const u=(target.x+target.z)*Math.SQRT1_2;
    const v=(target.z-target.x)*Math.SQRT1_2-53.36;
    const near=target.y<0&&Math.abs(v)<34&&u>0&&u<27;
    if(!near&&!slide){
      length=limit;
      return;
    }
    arm.subVectors(desired,target).normalize();
    let offset=0;
    if(near&&u<11.6){
      const across=-(arm.x+arm.z)*Math.SQRT1_2;
      const along=(arm.z-arm.x)*Math.SQRT1_2;
      // At eye height the lower arch slopes 0.27 m per metre of rise.
      // Reserve room for a raised camera and aim for a 4.45 m framing.
      const clearance=Math.max(0,u-7.87-.27*(target.y+10.58));
      const bend=Math.atan2(across,Math.abs(along))-Math.asin(Math.min(1,clearance/4.45));
      const approach=1-T.MathUtils.smoothstep(Math.min(Math.abs(v),Math.abs(v+along*6)),17,27);
      offset=Math.sign(along)*T.MathUtils.clamp(bend,0,.82)*approach*
        T.MathUtils.smoothstep(Math.abs(along),.21,.54)*(1-T.MathUtils.smoothstep(u,10.9,11.6));
    }
    // Hold the correction during a mouse turn and at rest. Limit both
    // angular speed and turn per metre so walking slowly cannot whip the view.
    if(reset)slide=offset;
    else if(arm.distanceToSquared(lastArm)<1e-10){
      const step=Math.min(1.35*dt,.15*travel);
      slide+=T.MathUtils.clamp(offset-slide,-step,step);
    }
    lastArm.copy(arm);
    if(slide)arm.applyAxisAngle(up,slide);
    let cap=limit;
    if(near&&arch){
      if(travel>0)motion.divideScalar(travel);
      probe.ray.direction.copy(arm);
      probe.near=.001;
      // Sweep ahead against the fixed arch only. The full scene collision
      // ray still clamps the final arm, including props and the breakable deck.
      const lead=reset||dt<=0?0:Math.min(8,travel/dt*.91);
      for(let s=0;s<=lead;s+=.5){
        const margin=Math.max(0,s-1)*1.24;
        if(margin>=cap)break;
        probe.ray.origin.copy(target).addScaledVector(motion,s);
        probe.far=cap-margin+1.6;
        hits.length=0;
        probe.intersectObject(arch,false,hits);
        if(hits.length){
          // At a glancing angle a fixed setback along the ray leaves the
          // corners of the near plane inside the stone. Pad along the normal.
          const hit=hits[0],incidence=Math.abs(hit.face.normal.dot(arm));
          const pad=T.MathUtils.clamp(.17/Math.max(.1,incidence),.35,1.6);
          cap=Math.min(cap,Math.max(.3,hit.distance-pad)+margin);
        }
      }
    }
    const damped=reset?cap:T.MathUtils.damp(length,cap,cap<length?18:5,dt);
    length=reset?cap:T.MathUtils.clamp(damped,length-12*dt,length+8*dt);
    desired.copy(target).addScaledVector(arm,Math.min(length,limit));
    // The arch already has padding along its normal. A second rectangular
    // sweep against the same arch would snag on the lip of the curved soffit.
    return near && arch ? arch.geometry : null;
  };
}

export async function enhanceJinhua(model,props){
  const low=useLiteMapDetails(),assets={},clock={value:0};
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
    // Below street level the bank hides the small street shadows. Keep the
    // roofs, walls, bridge, trees and all moving actors in the shadow pass.
    const streetShadows=[];
    let below=false;
    model.traverse(o=>{
      if(o.isMesh&&o.castShadow&&/^(?:榫木大?货箱|封泥陶缸|褶花肉包|紫褶毒肉包|鎏金鸱吻|朱漆榫梁)$| · (?:朱木梁柱|石基铜饰)$/.test(o.name))
        streetShadows.push(o);
      for(const mat of Array.isArray(o.material)?o.material:[o.material])
        for(const v of Object.values(mat||{}))if(v?.isTexture)owned.delete(v);
    });
    return {enhanced:true,sun,exposure:1.025,background:0xceaea1,fog:new T.FogExp2(0x9cabc0,.00453),
      cameraDistance:8,cameraPitch:.235,followArm:bridgeCamera(nodes.find(n=>n.name==='bridge03')),
      openingYaw:({x,z})=>z>60&&x>-30?.7854:x>20?1.48:Math.atan2(x+42,z-10),
      prepareRender(camera,quality,hero){
        river.contact.value.copy(hero?.root?.position??camera.position);
        const lower=camera.position.y<(below?-2:-4);
        if(lower===below)return;
        below=lower;
        for(const detail of streetShadows)detail.castShadow=!below;
      },
      update(dt,camera){clock.value+=dt;sync();river.update(camera);},onDispose:dispose};
  }catch(error){dispose();throw error;}
}
