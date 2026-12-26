import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {growGorge} from './gorge-grove.js';
import {dressGorgeProps} from './gorge-props.js';
import {dressGorgeStone} from './gorge-stone.js';
import {raiseGates} from './gorge-gates.js';
import {dressHeights} from './gorge-heights.js';
import {livingRavine} from './gorge-air.js';
import {guardPosts} from './gorge-pass.js';

const art={rock:'zhaoxuan/rock',wood:'zhaoxuan/timber',moss:'zhaoxuan/moss',grain:'qiyun/limestone',
  slate:'bagua/slate',brick:'zhaoxuan/brick',roof:'zhaoxuan/roof',leaves:'zhaoxuan/leaves',
  bark:'zhaoxuan/bark',banner:'snowcity/banner',paper:'snowcity/paper',
  shale:'gorge/shale',horizon:'gorge/dawn',schist:'gorge/schist',
  back:'bagua/falls'};
const base=new URL('./assets/enhanced/maps/',import.meta.url);

function panorama(sky,back,noise,clock){
  const dome=new T.Mesh(new T.SphereGeometry(950,48,24),new T.ShaderMaterial({
    uniforms:{sky:{value:sky},fallSky:{value:back},noiseTex:{value:noise},clock},side:T.BackSide,depthWrite:false,toneMapped:false,fog:false,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);}`,
    fragmentShader:`varying vec3 ray;uniform sampler2D sky,fallSky,noiseTex;uniform float clock;
      void main(){
        vec3 d=normalize(ray);
        float a=atan(d.x,-d.z)-.23;
        float h=asin(clamp(d.y,-1.,1.));
        float u=asin(sin(a))*.289;
        float breeze=.003*sin(clock*.052)*smoothstep(.23,.58,h);
        vec3 north=texture2D(sky,vec2(.5+u+breeze,.345+.876*h)).rgb;
        vec3 south=texture2D(fallSky,vec2(.5-u,.367+h*.867)).rgb;
        float fade=1.-smoothstep(0.,.33,abs(cos(a)));
        vec3 col=mix(south,north,smoothstep(-.12,.12,cos(a)));
        col=mix(col,vec3(.618,.744,.805),.56*fade*(1.-smoothstep(.08,.45,abs(h))));
        float vapour=texture2D(noiseTex,vec2(d.x+d.y,d.z+d.y)*1.31+clock*vec2(.003,.001)).g;
        col=mix(col,vec3(.152,.397,.622)+.103*vapour,smoothstep(.39,.72,h));
        col=mix(vec3(.54,.681,.734)+.08*vapour,col,smoothstep(-.41,-.09,h+.065*vapour));
        float light=clamp(dot(d,normalize(vec3(.62,.38,-.83))),0.,1.);
        col+=vec3(.43,.226,.085)*pow(light,36.);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.name='一线天 · 晓雾开山';dome.frustumCulled=false;dome.renderOrder=-120;return dome;
}

// Haze in the lower ravine catches the warm highlights. Work in view rays,
// so effects stop on the first surface and never obscure nearby opponents.
function lightThroughPass(model,clock){
  const seen=new Set();
  model.traverse(o=>{
    if(!o.visible||!o.isMesh||o.parent!==model&&!o.parent?.visible)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(!m||seen.has(m)||!m.visible||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))continue;
      seen.add(m);
      const patch=m.onBeforeCompile,signature=m.customProgramCacheKey();
      m.customProgramCacheKey=()=>signature+'-pass';
      m.onBeforeCompile=(s,r)=>{
        patch.call(m,s,r);s.uniforms.passTime=clock;
        s.vertexShader='varying vec3 gorgeSite;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ngorgeSite=(modelMatrix*vec4(transformed,1.)).xyz;');
        s.fragmentShader='varying vec3 gorgeSite;uniform float passTime;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
          #include <fog_fragment>
          vec3 eyeRay=gorgeSite-cameraPosition;
          float pathLength=length(eyeRay);
          vec3 sight=eyeRay/max(.01,pathLength);
          float gold=pow(max(0.,dot(sight,normalize(vec3(.62,.38,-.83)))),6.);
          vec3 sampleAt=cameraPosition+.46*eyeRay;
          float baseMist=(1.-smoothstep(1.,38.,sampleAt.y))*(1.-exp(-.017*pathLength));
          float slit=sampleAt.x-.32*sampleAt.y+.23*sampleAt.z;
          float shafts=pow(.5+.5*sin(slit*.71+sin(.17*slit+passTime*.08)*2.2),3.);
          float open=smoothstep(0.,12.,sampleAt.y);
          float depth=1.-exp(-.011*max(0.,pathLength-4.));
          vec3 gorgeVeil=mix(vec3(.42,.52,.62),vec3(.85,.78,.68),gold);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,gorgeVeil,.59*depth);
          gl_FragColor.rgb+=baseMist*vec3(.058,.089,.101);
          gl_FragColor.rgb+=vec3(.26,.184,.087)*gold*(.29+.71*open)*(.36+.64*shafts)*smoothstep(2.,44.,pathLength);
        `);
      };
    }
  });
}

function drift(clock,low){
  const pos=[],seeds=[];
  let seed=58;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let i=0;i<(low?750:3400);i++){
    pos.push(rand()*270-140,rand()*45,rand()*221-142);seeds.push(rand());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
  const particles=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,
    vertexShader:`attribute float seed; uniform float clock; varying float phase,alpha,leaf;
      void main(){
        vec3 p=position;
        phase=seed*68.+clock*(1.+seed);
        leaf=step(.78,seed);
        p.y=mod(p.y-clock*(.15+.91*leaf)+.34*sin(phase),45.);
        p.x+=sin(phase)*.82+cos(.29*phase)*3.;
        p.z+=cos(phase*.7)*1.3;
        vec4 v=modelViewMatrix*vec4(p,1.);
        float d=-v.z;
        alpha=smoothstep(1.45,5.,d)*(1.-smoothstep(26.,66.,d))*(.47+.25*cos(phase)+leaf*.22);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((39.+leaf*113.)/max(.1,d),1.,25.);
      }`,
    fragmentShader:`varying float phase,alpha,leaf;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float a=sin(phase),b=cos(phase);
        vec2 q=mat2(a,b,-b,a)*p;
        float k=mix(length(p),abs(q.x)*2.2+abs(q.y),leaf);
        gl_FragColor=vec4(mix(vec3(1.,.86,.52),vec3(.9,.27,.033),leaf),alpha*(1.-smoothstep(.16,.48,k)));
      }`
  }));
  particles.name='一线天 · 落枫';return particles;
}

export async function enhanceGorge(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',clock={value:0};
  const loader=new T.TextureLoader(),assets={};
  const release=()=>Object.values(assets).forEach(tex=>tex.dispose());
  const results=await Promise.allSettled(Object.entries(art).map(async ([name,path])=>{
    const size=name==='horizon'||name==='back'?1536:['shale','schist','leaves','slate'].includes(name)?768:512;
    const t=await loadGameTexture(loader,new URL(path+'.webp',base).href,size);
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=low?2:6;
    if(name!=='horizon'&&name!=='back')t.wrapS=t.wrapT=['rock','shale','schist','moss'].includes(name)?T.MirroredRepeatWrapping:T.RepeatWrapping;
    assets[name]=t;
  }));
  const error=results.find(r=>r.status==='rejected');
  if(error){release();throw new Error('一线天材质加载失败',{cause:error.reason});}
  const nodes=model.children.filter(o=>o.isMesh);
  growGorge(model,assets,low,clock);
  const disposeField=dressGorgeStone(model,nodes,assets,low,clock);
  const sync=dressGorgeProps(props,assets,low);
  raiseGates(model,assets,low,clock);
  guardPosts(model,assets,low,clock);
  dressHeights(model,assets,low,clock);
  lightThroughPass(model,clock);
  livingRavine(model,assets,low,clock);
  const sun=new T.DirectionalLight(0xffdda9,3.46);
  sun.position.set(155,207,-183);sun.target.position.set(-4,8,-31);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-159,right:159,top:136,bottom:-117,near:3,far:578});
  sun.shadow.normalBias=.065;sun.shadow.bias=-.00022;
  const ambient=new T.HemisphereLight(0xd4eaff,0xb5a599,1.84);
  const rim=new T.DirectionalLight(0xcbe2ff,.74);rim.position.set(-19,7,27);
  model.add(panorama(assets.horizon,assets.back,assets.grain,clock),sun,sun.target,rim,ambient,drift(clock,low));
  return {enhanced:true,exposure:1.04,sun,fog:new T.FogExp2(0xb2cbd4,.0065),background:0xd5e0dd,
    cameraPitch:.097,cameraDistance:8.4,
    // Both outer forts face the ravine. Never rotate the player, only the initial view.
    openingYaw:({x,z})=>z>0&&Math.abs(x)>74 ? (x<0?-.508:.508) : 0,
    update(dt){clock.value+=dt;sync();},
    onDispose(){sun.shadow.dispose();disposeField();release();}};
}
