import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {dressProps} from './snow-city-props.js';
import {buildImperialHalls} from './imperial-halls.js';
import {buildImperialStone} from './imperial-stone.js';
import {buildGardens} from './imperial-garden.js';
import {buildCraft} from './imperial-craft.js';
import {buildHorizon} from './imperial-horizon.js';

const materials={
  clouds:'jinhua/sunset',peaks:'gorge/dawn',grain:'qiyun/limestone',slate:'bagua/slate',
  paving:'zhaoxuan/paving',brick:'zhaoxuan/brick',door:'zhaoxuan/door',roof:'zhaoxuan/roof',
  beam:'zhaoxuan/beam',wood:'zhaoxuan/timber',relief:'zhaoxuan/relief',paper:'snowcity/paper',
  bark:'zhaoxuan/bark',leaves:'zhaoxuan/leaves',dragons:'karst/dragons',
  lotus:'zhaoxuan/lotus',garden:'zhaoxuan/garden'
};

export async function enhanceImperial(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},clock={value:0};
  const loader=new T.TextureLoader(),sun=new T.DirectionalLight(0xffd39a,3.04);
  const owned=new Set();
  function dispose(){
    sun.shadow.dispose();
    for(const tex of owned)tex.dispose();
  }
  try{
    const loading=await Promise.allSettled(Object.entries(materials).map(async([id,path])=>{
      const sky=id==='clouds'||id==='peaks';
      const tex=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+path+'.webp',import.meta.url).href,sky?1536:640);
      assets[id]=tex;owned.add(tex);
      if(!sky)tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=low?2:6;tex.colorSpace=T.SRGBColorSpace;
    }));
    const failure=loading.find(r=>r.status==='rejected');
    if(failure)throw new Error('皇天城材质加载失败',{cause:failure.reason});
    const nodes=model.children.filter(o=>o.isMesh);
    const court=new T.Group();court.name='皇天城 · 丹阙秋照';
    buildImperialStone(court,nodes,assets,clock,low);
    buildImperialHalls(court,nodes,assets,clock,low);
    const roots=buildGardens(court,nodes,assets,clock,low);
    const sync=dressProps(props,assets,low,{hall:true,snow:false});
    const lights=buildCraft(court,nodes,props,assets,clock,low);
    owned.add(eveningLight(court,roots,lights,low));
    buildHorizon(court,assets,clock,low);
    for(const node of nodes)node.visible=false;
    sun.target.position.set(-9,4,1);sun.position.copy(sun.target.position).add(new T.Vector3(-178,143,-92));
    sun.castShadow=true;sun.shadow.mapSize.set(low?1024:2048,low?1024:2048);
    Object.assign(sun.shadow.camera,{left:-97,right:97,top:78,bottom:-74,near:5,far:375});
    sun.shadow.bias=-.00021;sun.shadow.normalBias=.042;
    const rim=new T.DirectionalLight(0xc6e2ff,.69);rim.position.set(23,17,18);
    model.add(court,sun,sun.target,rim,new T.HemisphereLight(0xc6ddff,0xb89788,1.68));
    // _disposeMap owns ordinary map slots; release only the additional shader samplers here.
    model.traverse(o=>{
      for(const mat of Array.isArray(o.material)?o.material:[o.material])
        for(const v of Object.values(mat||{}))if(v?.isTexture)owned.delete(v);
    });
    return {enhanced:true,sun,exposure:1.01,background:0xceaea1,fog:new T.FogExp2(0xc2adb2,.0059),
      cameraDistance:7.65,cameraPitch:.02,
      openingYaw({x,z}){
        if(Math.abs(x-9.94)<2&&Math.abs(z+7.74)<2)return Math.atan2(x-9.94,z-45);
        return z>42&&x>27?1.12:Math.atan2(x+40,z+8);
      },
      update(dt){clock.value+=dt;sync();},onDispose:dispose};
  }catch(error){dispose();throw error;}
}

// One sample per fragment gives independent light pools on all four levels.
// Outside the palace there is no second floor, so the second channel can
// carry the shadow at the foot of a tree instead.
function eveningLight(court,roots,lights,low){
  const n=low?160:320,scale=n/160,data=new Uint8Array(n*n*4);
  function pool(p,layer,radius){
    const u=n/2+p.x*scale,v=n/2+p.z*scale,r=scale*radius;
    for(let z=Math.max(0,Math.floor(v-r));z<=v+r&&z<n;z++){
      for(let x=Math.max(0,Math.floor(u-r));x<=u+r&&x<n;x++){
        const f=Math.max(0,1.-((x+.5-u)**2+(z+.5-v)**2)/(r*r));
        const k=(z*n+x)*4+layer;
        data[k]=Math.min(255,data[k]+Math.round(255*f*f*f));
      }
    }
  }
  for(const p of roots)pool(p,1,5.4);
  for(const p of lights)pool(p,p.x>=0?0:Math.floor(p.y/7.4),p.x>=0?6.2:9.);
  const mask=new T.DataTexture(data,n,n);
  mask.magFilter=mask.minFilter=T.LinearFilter;mask.needsUpdate=true;
  const seen=new Set();
  court.traverse(o=>{
    const m=o.material;
    if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))return;
    seen.add(m);
    const key=m.customProgramCacheKey(),patch=m.onBeforeCompile;
    m.customProgramCacheKey=()=>key+'-imperial';
    m.onBeforeCompile=(s,r)=>{
      patch.call(m,s,r);s.uniforms.cityGlow={value:mask};
      const vary='varying vec3 eveningP;\n';
      s.vertexShader=vary+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\neveningP=transformed;');
      s.fragmentShader=vary+'uniform sampler2D cityGlow;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        {
          vec3 P=eveningP,ray=P-cameraPosition;
          float d=length(ray);
          float west=pow(max(0.,dot(ray/max(d,.001),normalize(vec3(-.89,.446,-.46)))),6.);
          float courtyard=smoothstep(-22.,-17.,P.x);
          float haze=1.-exp(-.011*d);
          vec3 mist=mix(vec3(.56,.578,.691),vec3(.994,.64,.361),west);
          float level=floor(max(0.,P.y-.13)/7.4);
          float alt=P.y-7.4*level;
          vec4 m=texture2D(cityGlow,P.xz/160.+.5);
          float glow=level<.5?m.r:(level<1.5?m.g:(level<2.5?m.b:m.a));
          glow*=1.-courtyard*step(.5,level);
          gl_FragColor.rgb*=1.-.43*m.g*courtyard*exp(-.8*abs(P.y));
          gl_FragColor.rgb+=vec3(.27,.104,.028)*glow*(.29+.71*exp(-.54*abs(alt-5.)));
          // Project the west-facing lattice along the sunlight onto both
          // upper galleries. Narrow bars soften as they cross the floor.
          if(P.x>-56.5&&P.x<-49.&&P.y>7.42&&P.y<21.8&&P.z>-32.&&P.z<15.){
            float run=P.x+56.5;
            vec2 q=vec2(P.z-.516*run+.7,alt+.805*run-1.73);
            vec2 gap=abs(fract(q/vec2(1.63,.716))-.5);
            float beam=smoothstep(.0,.15,q.y)*(1.-smoothstep(2.7,2.91,q.y));
            float grille=1.-smoothstep(.398,.499,max(gap.x,gap.y));
            gl_FragColor.rgb+=vec3(.49,.281,.101)*(1.-smoothstep(4.75,7.,run))*beam*(.23+.77*grille);
          }
          gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,.30*haze);
          gl_FragColor.rgb+=vec3(.247,.116,.044)*west*smoothstep(4.,71.,d);
        }
      `);
    };
  });
  return mask;
}
