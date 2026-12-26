import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {stoneMaterials} from './karst-stone.js';
import {carveVault,weatherRock} from './karst-vault.js';
import {buildBridges} from './karst-bridge.js';
import {dressKarstProps} from './karst-props.js';
import {makePool} from './karst-pool.js';

const V=(...args)=>new T.Vector3(...args);
const base=new URL('./assets/enhanced/maps/',import.meta.url);
const sources={rock:'zhaoxuan/rock',wood:'zhaoxuan/timber',grain:'qiyun/limestone',
  moss:'zhaoxuan/moss',slate:'bagua/slate',brick:'zhaoxuan/brick',dragons:'karst/dragons'};

function motes(clock,low){
  const points=[];
  let seed=44;
  const next=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
  for(let i=0;i<(low?670:2950);i++)points.push((next()-.5)*140-1,next()*42,(next()-.5)*76-1.3);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const dust=new T.Points(g,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`uniform float clock;
      varying vec3 lightTint;
      void main(){
        vec3 point=position;
        float t=clock*.43+position.x;
        point.y=mod(point.y-.27*clock,42.);
        point.x+=.49*sin(t+point.y);point.z+=.62*cos(t*1.21);
        vec4 v=modelViewMatrix*vec4(point,1.);
        float d=-v.z;
        float gain=smoothstep(.8,5.,d)*(1.-smoothstep(23.,75.,d))*(.31+.3*sin(t*3.));
        float bright=1.-smoothstep(8.,23.,length(point.xz));
        lightTint=mix(vec3(.28,.68,.76),vec3(.86,.97,1.),bright)*gain;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((42.+bright*60.)/max(1.,d),1.,8.);
      }`,
    fragmentShader:`varying vec3 lightTint;
      void main(){
        float f=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(lightTint,f*f);
      }`
  }));
  dust.name='钟乳洞 · 浮尘';return dust;
}

function glows(lamps,clock){
  const points=new T.Points(new T.BufferGeometry().setFromPoints(lamps),new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float clock;
      varying float gain;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float d=-v.z;
        gain=smoothstep(.65,3.,d)*(1.-smoothstep(42.,102.,d))*(.86+.1*sin(clock*5.+position.x));
        v.z+=.55;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(3110./max(.1,d),1.,335.);
      }`,
    fragmentShader:`varying float gain;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(1.,.327,.064,gain*pow(max(0.,1.-r),3.));
      }`
  }));
  points.name='钟乳洞 · 灯影';return points;
}

// Integrate the camera ray through the sloping shaft only up to the
// visible surface. The beam fades continuously when entering the light.
const scatter=`
  vec3 eye=siteWorld-cameraPosition;
  vec2 startRay=cameraPosition.xz+vec2(.89,1.36)-vec2(.17,-.08)*(cameraPosition.y-12.);
  vec2 travel=eye.xz-vec2(.17,-.08)*eye.y;
  float len2=dot(travel,travel)+.001;
  float nearest=clamp(-dot(startRay,travel)/len2,0.,1.);
  float heightAt=cameraPosition.y+eye.y*nearest;
  vec2 cut=startRay+nearest*travel;
  float offset=length(cut);
  float path=length(eye);
  float rays=.53+.19*sin(cut.x*1.31+cut.y*.84+.18*sin(.61*lightTime))+.12*cos(cut.x*3.05+cut.y*2.36+.28*cos(.43*lightTime))+.04*sin(cut.x*9.1-cut.y*6.3);
  float beam=(1.-smoothstep(5.,15.,offset))*smoothstep(7.,32.,heightAt);
  float mist=exp(-.097*max(0.,min(cameraPosition.y,siteWorld.y)))*(1.-exp(-path*.014));
  gl_FragColor.rgb+=vec3(.025,.098,.116)*mist;
  gl_FragColor.rgb+=vec3(.525,.764,.89)*beam*(.21+.67*rays)*(1.-exp(-path*.041));
`;
function air(model,clock){
  const mats=new Set();
  model.traverse(m=>{
    if(!m.isMesh)return;
    for(const mat of Array.isArray(m.material)?m.material:[m.material]){
      if(!mat?.isMeshStandardMaterial||mats.has(mat)||!mat.visible)continue;
      mats.add(mat);
      const patch=mat.onBeforeCompile,signature=mat.customProgramCacheKey();
      mat.customProgramCacheKey=()=>signature+'-karst';
      mat.onBeforeCompile=(s,renderer)=>{
        patch.call(mat,s,renderer);
        s.uniforms.lightTime=clock;
        s.vertexShader='varying vec3 siteWorld;\n'+s.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\nsiteWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
        s.fragmentShader='uniform float lightTime; varying vec3 siteWorld;\n'+s.fragmentShader.replace('#include <fog_fragment>','#include <fog_fragment>\n'+scatter);
      };
    }
  });
}

export async function enhanceKarst(model,props){
  const clock={value:0},low=mobileGraphics&&mobileTextureQuality==='low';
  const loader=new T.TextureLoader(),assets={};
  const release=()=>Object.values(assets).forEach(t=>t.dispose());
  const loads=await Promise.allSettled(Object.entries(sources).map(async([key,path])=>{
    const t=await loadGameTexture(loader,new URL(path+'.webp',base).href,key==='dragons'?768:448);
    t.colorSpace=T.SRGBColorSpace;
    t.anisotropy=low?2:8;
    if(key!=='dragons')t.wrapS=t.wrapT=key==='rock'?T.MirroredRepeatWrapping:T.RepeatWrapping;
    assets[key]=t;
  }));
  const missing=loads.find(r=>r.status==='rejected');
  if(missing){release();throw new Error('钟乳洞材质未能载入',{cause:missing.reason});}
  const sky=model.getObjectByName('Sphere01');
  // Only the eye of the vault sees the sky. Keep the seam at water level dark.
  sky.material=new T.MeshBasicMaterial({color:0xc9f4ff,side:T.DoubleSide,fog:false});
  sky.visible=true;
  for(const m of model.children){
    if(!m.isMesh||!m.visible)continue;
    m.receiveShadow=true;
    m.castShadow=!['Sphere01','L19','di01','Box10','T'].includes(m.name);
  }
  const lamps=buildBridges(model,assets,low);
  const formations=carveVault(model,assets,lamps,low);
  stoneMaterials(model,assets,lamps,clock,low);
  formations();
  weatherRock(model,low);
  const sync=dressKarstProps(props,assets,low);
  air(model,clock);
  const pool=makePool(model,assets,clock,low);
  const sun=new T.DirectionalLight(0xd4efff,1.87);
  sun.target.position.set(-1,12,-1.3);sun.position.set(5,50,-4.2);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-78,right:78,top:55,bottom:-55,near:1,far:108});
  sun.shadow.bias=-.00026;sun.shadow.normalBias=.046;
  const bounce=new T.DirectionalLight(0x69c3d3,.4);bounce.position.set(2,-7,-12);
  const ambient=new T.HemisphereLight(0xa4c1db,0x486575,.95);
  model.add(sun,sun.target,ambient,bounce,glows(lamps,clock),motes(clock,low));
  return {
    enhanced:true,sun,exposure:1.02,background:0x091e27,fog:new T.FogExp2(0x142939,.0132),
    update(dt){clock.value+=dt;sync();},
    onDispose(){sun.shadow.dispose();pool.dispose();release();}
  };
}
