import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {buildOrbit} from './karst-orbit.js';
import {buildCavern} from './karst-cavern.js';
import {buildHall} from './karst-hall.js';
import {buildCourts} from './karst-courts.js';
import {buildBridges} from './karst-bridge.js';
import {dressKarstProps} from './karst-props.js';
import {makePool} from './karst-pool.js';

const base=new URL('./assets/enhanced/maps/',import.meta.url);
const sources={rock:'zhaoxuan/rock',wood:'zhaoxuan/timber',grain:'qiyun/limestone',
  moss:'zhaoxuan/moss',slate:'bagua/slate',brick:'zhaoxuan/brick',dragons:'karst/dragons',
  shale:'gorge/shale',schist:'gorge/schist',relief:'zhaoxuan/relief'};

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

// Face the light shafts towards the eye around their sloping axis. Both
// the mouth and foot remain fixed as the player crosses the bridges.
function shafts(clock,low){
  const pos=[],uv=[],index=[];
  for(const [x,z,w] of [[-9,-2,2.2],[-6,3,1.2],[-3,-6,4.1],[2,2,3.2],[7,-3,1.9],[10,1,.9]]){
    const i=pos.length/3;
    for(const h of [0,1])for(const side of [-1,1]){
      pos.push(x-6.42*(1-h),11.9+34*h,z+2.72*(1-h));
      uv.push(side*w,h);
    }
    index.push(i,i+1,i+2,i+1,i+3,i+2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`
      varying vec3 v;
      void main(){
        vec3 d=position-cameraPosition;
        vec3 right=cross(normalize(vec3(.189,1.,-.08)),d);
        float span=length(right);
        vec3 p=position+right/max(span,.001)*uv.x*mix(1.72,.74,uv.y);
        v=vec3(sign(uv.x),uv.y,smoothstep(1.,6.,span));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 v;uniform float clock;
      void main(){
        float u=v.x+.012*sin(clock*.37);
        float band=1.-smoothstep(.08,1.,abs(u));
        float dust=.74+.19*sin(u*15.)+.14*cos(u*29.3+1.2);
        float fade=smoothstep(.01,.82,v.y)*(1.-smoothstep(.86,1.,v.y));
        gl_FragColor=vec4(.56,.81,1.,band*dust*fade*v.z*${low?'.117':'.146'});
      }`
  });
  const beams=new T.Mesh(g,material);beams.name='天枢 · 天光';return beams;
}

// Integrate the camera ray through the sloping shaft only up to the
// visible surface. The beam fades continuously when entering the light.
const scatter=`
{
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
  gl_FragColor.rgb+=vec3(.026,.057,.096)*mist;
  float raysOnWater = max(0.,1.-abs(siteWorld.y)*.24);
  float shimmer = sin(siteWorld.x*3.47+sin(siteWorld.z*2.6+lightTime)+lightTime*.72);
  float caveTide = sin(siteWorld.z*3.2+siteWorld.x*1.72+.88*shimmer-lightTime*.43);
  gl_FragColor.rgb+=vec3(.021,.165,.142)*raysOnWater*(.28+.46*pow(.5+.25*(shimmer+caveTide),6.));
  float soul = exp(-.083*length(siteWorld-vec3(-.886,22.,-1.37)));
  gl_FragColor.rgb+=vec3(.023,.177,.17)*soul;
  vec2 relative=abs(siteWorld.xz+vec2(.89,1.27));
  float gate=length(vec3(relative.x-72.8,siteWorld.y-14.,relative.y-5.));
  float torch=length(vec3(relative.x-10.,siteWorld.y-13.35,relative.y-10.03));
  gl_FragColor.rgb+=vec3(.73,.244,.041)*exp(-.41*min(gate,torch))*(.93+.07*sin(lightTime*5.));
  gl_FragColor.rgb+=vec3(.58,.767,1.)*beam*(.055+.27*rays)*(1.-exp(-path*.041));
}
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
    const t=await loadGameTexture(loader,new URL(path+'.webp',base).href,['dragons','rock','shale','slate'].includes(key)?768:512);
    t.colorSpace=T.SRGBColorSpace;
    t.anisotropy=low?2:8;
    if(key!=='dragons')t.wrapS=t.wrapT=['rock','shale','schist'].includes(key)?T.MirroredRepeatWrapping:T.RepeatWrapping;
    assets[key]=t;
  }));
  const missing=loads.find(r=>r.status==='rejected');
  if(missing){release();throw new Error('钟乳洞材质未能载入',{cause:missing.reason});}
  const nodes=model.children.filter(m=>m.isMesh);
  for(const m of nodes)m.visible=false;
  const group=new T.Group();group.name='钟乳洞 · 天枢水宫';model.add(group);
  const lamps=buildBridges(model,assets,low);
  buildCavern(group,nodes,assets,clock,low);
  buildHall(group,nodes,assets,clock,low);
  buildCourts(group,nodes,assets,lamps,low);
  const turn=buildOrbit(group,assets,clock,low);
  turn();
  const sync=dressKarstProps(props,assets,low);
  air(model,clock);
  const pool=makePool(model,assets,clock,low);
  const sun=new T.DirectionalLight(0xffedcc,2.18);
  sun.target.position.set(-1,12,-1.3);sun.position.set(10,55,-12);
  sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-78,right:78,top:59,bottom:-59,near:1,far:124});
  sun.shadow.bias=-.00024;sun.shadow.normalBias=.048;
  const moon=new T.DirectionalLight(0x75caff,1.04);moon.position.set(-34,9,15);
  const bounce=new T.DirectionalLight(0x5af6d3,.79);bounce.position.set(10,-20,9);
  const ambient=new T.HemisphereLight(0xb9d0ee,0x757e8e,1.29);
  const sky=new T.Mesh(new T.SphereGeometry(260,24,12),new T.ShaderMaterial({
    side:T.BackSide,fog:false,depthWrite:false,
    uniforms:{clock,haze:{value:assets.grain}},
    vertexShader:`varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);}`,
    fragmentShader:`varying vec3 d;uniform sampler2D haze;uniform float clock;
      void main(){
        vec3 n=normalize(d);vec2 uv=n.xz/max(.09,n.y);
        float cloud=texture2D(haze,uv*.92+clock*.0021).r;
        float sun=pow(max(0.,dot(n,normalize(vec3(.17,1.,-.08)))),41.);
        vec3 c=mix(vec3(.04,.18,.34),vec3(.39,.76,1.),smoothstep(-.08,.85,n.y));
        gl_FragColor=vec4(c+(.08+cloud*.41)+sun*vec3(1.,.72,.43),1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='天枢 · 洞天';sky.frustumCulled=false;
  model.add(sun,sun.target,ambient,moon,bounce,glows(lamps,clock),motes(clock,low),shafts(clock,low),sky);
  const owned=new Set(Object.values(assets));
  model.traverse(o=>{if(o.material)for(const v of Object.values(o.material))if(v?.isTexture)owned.delete(v);});
  return {
    enhanced:true,sun,exposure:1.02,background:0x133b50,fog:new T.FogExp2(0x193448,.0093),
    // The first bridge spawn is just beyond sight range. Keep training
    // reinforcements out of the small entry room on both sides of the map.
    trainingOpponentWaypoints:[22,0,31,36,6,73],
    openingYaw:({x,z})=>Math.atan2(x+.89,z+1.27),cameraPitch:-.031,cameraDistance:7.3,
    update(dt){clock.value+=dt;turn();sync();},
    onDispose(){sun.shadow.dispose();pool.dispose();owned.forEach(t=>t.dispose());}
  };
}
