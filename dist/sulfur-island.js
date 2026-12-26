import * as T from './vendor/three.module.js';
import {loadGameTexture,mobileGraphics,mobileTextureQuality} from './mobile-resources.js';
import {dressProps} from './snow-city-props.js';
import {buildTerrain} from './sulfur-terrain.js';
import {buildCourt} from './sulfur-court.js';
import {buildMagma} from './sulfur-magma.js';
import {buildVault} from './sulfur-vault.js';
import {engrave} from './sulfur-seal.js';

const root=new URL('./assets/enhanced/maps/',import.meta.url);
const library={basalt:'sulfur/basalt',current:'sulfur/current',caldera:'sulfur/caldera',ridge:'sulfur/ridge',
  grain:'qiyun/limestone',wood:'zhaoxuan/timber',brick:'zhaoxuan/brick',roof:'zhaoxuan/roof',
  slate:'bagua/slate',schist:'gorge/schist',shale:'gorge/shale',banner:'snowcity/banner',paper:'snowcity/paper'};

function firmament(assets,clock){
  // The northern caldera is visible above the roof line even from the
  // lower western spawn. Align the thermal shimmer with the summit.
  const m=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{caldera:{value:assets.caldera},ridge:{value:assets.ridge},wind:{value:assets.grain},clock},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
      }`,
    fragmentShader:`
      uniform sampler2D caldera,ridge,wind;uniform float clock;varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float h=asin(clamp(d.y,-1.,1.));
        float a=atan(d.x,-d.z)-1.003;
        float u=asin(sin(a))*.29;
        float day=smoothstep(-.21,.21,cos(a));
        float seam=1.-smoothstep(.0,.51,abs(cos(a)));
        vec2 p=.78*d.xz-.52*d.y+clock*vec2(-.003,-.001);
        float n=texture2D(wind,p*.74).g;
        float c=texture2D(wind,p*1.54+vec2(-clock*.003,n*.054)).g;
        vec2 st=vec2(.5+u,.434+.94*h);
        float r=length((st-vec2(.259,.699))*vec2(2.97,1.));
        float smoke=smoothstep(.65,.86,st.y);
        st.x+=.0019*sin(clock*.31+9.*n)*smoke;
        st.y+=.005*(n-.3)*smoke;
        vec3 color=mix(texture2D(ridge,vec2(.5-u,.325+.913*h)).rgb,texture2D(caldera,st).rgb,day);
        color+=day*vec3(1.,.209,.013)*exp(-r*r*52.)*(.27+.112*sin(clock*1.4)+.088*sin(clock*3.7));
        color=mix(color,vec3(.214,.123,.108)+n*.05,seam*.51*(1.-smoothstep(.08,.59,h)));
        color=mix(color,vec3(.038,.043,.072)*(.45+.93*n+.74*c),smoothstep(.473,.722,h));
        color=mix(vec3(.36,.098,.051),color,smoothstep(-.37,-.04,h+n*.052));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(1060,56,29),m);
  dome.name='火山口 · 暮云';dome.renderOrder=-110;dome.frustumCulled=false;
  return dome;
}

// Shafts and the red reflection from the river are evaluated at the first
// solid surface. No full-screen bloom or tint on characters or the HUD.
function atmosphere(group,clock){
  const seen=new Set();
  group.traverse(o=>{
    const m=o.material;
    if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))return;
    seen.add(m);
    const patch=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-firelight';
    m.onBeforeCompile=(s,r)=>{
      patch.call(m,s,r);
      s.uniforms.sunSeconds=clock;
      s.vertexShader='varying vec3 ashPos;\n'+s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nashPos=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader='varying vec3 ashPos;uniform float sunSeconds;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        {
          vec3 path=ashPos-cameraPosition;
          float farFog=1.-exp(-.016*max(0.,length(path)-5.));
          vec3 eye=normalize(path);
          float grad=clamp(dot(eye,normalize(vec3(.55,.35,-.8))),0.,1.);
          vec3 samplePos=cameraPosition+.5*path;
          float shadow=samplePos.x*.43-samplePos.y*.35+samplePos.z*.28;
          float ray=pow(.5+.5*sin(shadow+.7*sin(.62*shadow+.11*sunSeconds)),3.);
          vec3 haze=mix(vec3(.455,.337,.385),vec3(.97,.684,.352),grad*grad);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,farFog*.33);
          gl_FragColor.rgb+=farFog*pow(grad,6.)*vec3(.27,.154,.047)*(.51+.49*ray);
          gl_FragColor.rgb+=vec3(.231,.055,.009)*farFog*(1.-smoothstep(-12.,1.8,ashPos.y));
        }
      `);
    };
  });
}

function sparks(clock,low){
  let seed=837;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const origin=[],params=[];
  for(let i=0;i<(low?940:3350);i++){
    const a=rand()*Math.PI*2,f=rand(),r=i%3===0?rand()*57:54+rand()*31;
    origin.push(Math.cos(a)*r,i%3===0?-3:-11,Math.sin(a)*r);
    params.push(f,rand(),rand());
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(origin,3));g.setAttribute('phase',new T.Float32BufferAttribute(params,3));
  const m=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{clock},
    vertexShader:`
      attribute vec3 phase;uniform float clock;varying vec2 light;
      void main(){
        float t=fract(phase.x+clock*(.035+.096*phase.y));
        float s=clock*1.67+phase.x*382.;
        vec3 p=position+vec3(12.*t+sin(s)*.68,t*(14.+27.*phase.z)+.49*cos(s),4.*t+.84*cos(s*.76));
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((61.+123.*phase.y)/max(.1,-v.z),1.,14.);
        light=vec2(sin(3.14159*t)*(.54+.35*cos(s*1.53))*smoothstep(1.,7.,-v.z)*(1.-smoothstep(44.,119.,-v.z)),phase.z);
      }`,
    fragmentShader:`
      varying vec2 light;
      void main(){
        vec2 p=gl_PointCoord-.5;p.x+=p.y*(.36+.46*light.y);
        float w=max(0.,1.-length(p*vec2(3.7,1.91)));
        gl_FragColor=vec4(1.,.29+.43*w,.129*w,light.x*w);
      }`
  });
  const mesh=new T.Points(g,m);mesh.name='浮烬';mesh.renderOrder=3;return mesh;
}

// Wind shears the hot air above the river. Keep the playable island free of
// the large soft particles. Their opacity rises and falls with their age.
function fumaroles(clock,noise,low){
  const seeds=[[-66,-65],[-36,-74],[-4,-68],[39,-68],[69,-21],[86,33],[73,59],
    [21,87],[-14,68],[-34,45],[-52,15],[-65,-25],[-85,-63],[4,81]];
  const pos=[],uv=[],data=[],ix=[];
  for(const [x,z] of seeds)for(let i=0;i<(low?2:4);i++){
    const k=pos.length/3;
    for(let j=0;j<4;j++){
      pos.push(x,-10.7,z);
      uv.push(j%2,Math.floor(j/2));
      data.push(k*.1667+Math.abs(z)*.018,13+i*3.4,15+i*3.2);
    }
    ix.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('plume',new T.Float32BufferAttribute(data,3));
  g.setIndex(ix);
  const mat=new T.ShaderMaterial({
    uniforms:{clock,noise:{value:noise}},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 plume;uniform float clock;varying vec2 q;varying vec3 billow;
      void main(){
        float t=fract(.084*clock+plume.x);
        vec4 eye=modelViewMatrix*vec4(position+vec3(7.4*t+2.5*sin(plume.x*32.),t*plume.z,.72*t),1.);
        q=uv-.5;
        eye.xy+=q*plume.yz*(.67+.73*t);
        billow=vec3(t,plume.x,smoothstep(7.,21.,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform sampler2D noise;varying vec2 q;varying vec3 billow;
      void main(){
        vec2 st=q*.33+billow.y-vec2(.13,.29)*billow.x;
        float grain=texture2D(noise,st).r;
        float d=texture2D(noise,st*1.57+.084*grain).r;
        float falloff=1.-smoothstep(.012,.25,dot(q,q));
        vec3 ash=mix(vec3(1.,.43,.109),vec3(.398,.328,.377),smoothstep(.03,.72,billow.x));
        gl_FragColor=vec4(ash,falloff*billow.z*sin(3.14159*billow.x)*smoothstep(.216,.96,grain+d)*.385);
      }`
  });
  const m=new T.Mesh(g,mat);m.renderOrder=1;m.name='炎硫 · 火山烟柱';return m;
}

function provisions(props,assets,low){
  const sync=dressProps(props,assets,low);
  const box=props.group.getObjectByName('榫木货箱')?.material;
  if(box){
    const patch=box.onBeforeCompile;
    box.customProgramCacheKey=()=>'island-copper-crates';
    box.onBeforeCompile=(s,r)=>{
      patch.call(box,s,r);
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float iron=1.-smoothstep(.084,.24,vColor.r);
        float charring=.23+.29*smoothstep(-1.,10.,localBoard.y);
        diffuseColor.rgb*=mix(vec3(.73,.89,.84)*charring,vec3(.32,.44,.54),iron);
        vec2 lockSite=vec2(abs(grainAxis.x)>.55?localBoard.z:localBoard.x,localBoard.y-13.);
        float boss=length(lockSite);
        float stamp=step(.5,max(abs(grainAxis.x),abs(grainAxis.z)))*(1.-smoothstep(2.8,2.91,boss));
        float ring=smoothstep(2.27,2.4,boss)+1.-smoothstep(.87,1.,boss);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.07,.039,.029),vec3(.59,.315,.064),ring),stamp);
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=.42*max(stamp,iron);
      `);
    };
  }
  const pot=props.group.getObjectByName('封泥陶缸')?.material;
  if(pot)pot.color.setRGB(.74,.62,.51);
  sync();return sync;
}

export async function applySulfurIsland(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',clock={value:0},assets={};
  const loader=new T.TextureLoader();
  const loaded=await Promise.allSettled(Object.entries(library).map(async ([k,path])=>{
    const sky=k==='caldera'||k==='ridge';
    const t=await loadGameTexture(loader,new URL(path+'.webp',root).href,sky?1536:['current','basalt','slate'].includes(k)?768:512);
    t.colorSpace=T.SRGBColorSpace;
    if(!sky)t.wrapS=t.wrapT=['current','schist','basalt','shale'].includes(k)?T.MirroredRepeatWrapping:T.RepeatWrapping;
    t.anisotropy=low?2:6;assets[k]=t;
  }));
  const failure=loaded.find(r=>r.status==='rejected');
  if(failure){
    Object.values(assets).forEach(t=>t.dispose());
    throw new Error('炎硫岛材质加载失败',{cause:failure.reason});
  }
  const nodes=model.children.filter(o=>o.isMesh);
  const group=new T.Group();group.name='炎硫 · 金乌镇火';model.add(group);
  buildTerrain(group,nodes,assets,clock,low);
  const mask=engrave(group,assets,low);
  buildMagma(group,nodes,assets,clock,low);
  const sword=buildVault(group,assets,clock,low);
  buildCourt(group,assets,clock,low);
  for(const node of nodes)node.visible=false;
  const sync=provisions(props,assets,low);
  atmosphere(group,clock);
  const sun=new T.DirectionalLight(0xffd8ac,3.28);
  sun.position.set(54,78,-89);sun.target.position.set(0,0,0);sun.castShadow=true;
  sun.shadow.mapSize.set(low?1024:2048,low?1024:2048);
  Object.assign(sun.shadow.camera,{near:1,far:336,left:-115,right:115,top:96,bottom:-102});
  sun.shadow.bias=-.00031;sun.shadow.normalBias=.069;
  const hemi=new T.HemisphereLight(0xc2dcff,0xfd956d,1.78);
  const rim=new T.DirectionalLight(0xd2deff,.68);rim.position.set(-35,21,68);
  group.add(hemi,sun,sun.target,rim,firmament(assets,clock),fumaroles(clock,assets.grain,low),sparks(clock,low));
  // The engine owns textures in standard material slots. Release only
  // shader uniforms here; a texture can be shared by many districts.
  const owned=new Set([...Object.values(assets),mask]);
  model.traverse(obj=>{
    if(obj.material)for(const slot of Object.values(obj.material))if(slot?.isTexture)owned.delete(slot);
  });
  return {enhanced:true,preset:'sulfur',sun,background:0x875f60,
    fog:new T.FogExp2(0x86616c,.0058),exposure:1.055,cameraPitch:.045,cameraDistance:8.4,
    openingYaw:({x,z})=>x<-32&&z<-32?-.039:Math.atan2(x-sword.x,z-sword.z),
    update(dt){clock.value+=dt;sync();},
    onDispose(){sun.shadow.dispose();owned.forEach(t=>t.dispose());}};
}
