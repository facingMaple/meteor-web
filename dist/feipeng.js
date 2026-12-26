import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {dressProps} from './snow-city-props.js';
import {buildFeipengHall} from './feipeng-hall.js';
import {buildFeipengRavine} from './feipeng-ravine.js';
import {buildFeipengBastion} from './feipeng-bastion.js';
import {buildCourt} from './feipeng-court.js';

const materials={peaks:'feipeng/moon',wood:'zhaoxuan/timber',brick:'zhaoxuan/brick',slate:'bagua/slate',
  roof:'zhaoxuan/roof',paper:'snowcity/paper',
  grain:'qiyun/limestone',paving:'zhaoxuan/paving',schist:'gorge/schist',shale:'gorge/shale'};

function moonrise(assets,clock){
  const sky=new T.Mesh(new T.SphereGeometry(680,32,20),new T.ShaderMaterial({
    toneMapped:false,depthWrite:false,side:T.BackSide,
    uniforms:{panorama:{value:assets.peaks},vapor:{value:assets.grain},tick:clock},
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position.z=gl_Position.w*.999999;
      }`,
    fragmentShader:`uniform sampler2D panorama,vapor;uniform float tick;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec2 az=d.xz/max(.0001,length(d.xz)),L=normalize(vec2(-.43,-1.));
        float theta=atan(dot(vec2(-L.y,L.x),az),dot(L,az));
        float h=asin(clamp(d.y,-1.,1.));
        float u=.4863+theta*.236;
        float v=.085+h*.832;
        float n=texture2D(vapor,az*.9+vec2(h*2.9+tick*.003,tick*.001)).r;
        float mist=smoothstep(.1,.45,n)*(.5+.5*sin(14.*h+1.7*d.z+tick*.043));
        vec3 sky=texture2D(panorama,vec2(1.-abs(1.-abs(u)),clamp(v+.008*n,.003,.997))).rgb;
        sky=mix(sky,texture2D(panorama,vec2(.742,clamp(v,.003,.997))).rgb,smoothstep(2.89,3.142,abs(theta)));
        sky=mix(vec3(.04,.083,.137),sky,smoothstep(-.13,.22,v));
        sky=mix(sky,vec3(.003,.013,.033),smoothstep(.9,1.12,v));
        sky+=vec3(.021,.046,.053)*mist*smoothstep(.07,.45,v);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='飞鹏堡 · 月出千山';sky.frustumCulled=false;sky.renderOrder=-100;return sky;
}

// Four by four height slices keep light in the passages separate from the
// courtyard above. Sampling costs two texture reads regardless of lamp count.
function lampVolume(lights){
  const w=160,h=240,field=new Uint8Array(w*h*16);
  for(const p of lights){
    const x=p.x+74,z=p.z+153;
    for(let k=0;k<16;k++){
      const dy=p.y+24-k*4;
      if(Math.abs(dy)>7)continue;
      for(let i=Math.floor(x-7);i<=x+7;i++)for(let j=Math.floor(z-7);j<=z+7;j++){
        if(i<0||i>=w||j<0||j>=h)continue;
        const d2=(i-x)**2+(j-z)**2+dy*dy*.83;
        const index=i+(k%4)*w+(j+Math.floor(k/4)*h)*w*4;
        field[index]=Math.min(255,field[index]+380*Math.exp(-d2*.146));
      }
    }
  }
  const tex=new T.DataTexture(field,w*4,h*4,T.RedFormat);
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

function lightStone(root,volume,clock){
  const seen=new Set();
  root.traverse(o=>{
    const m=o.material;
    if(!m||seen.has(m)||m.userData?.skipLamp||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))return;
    seen.add(m);
    const patch=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-feipeng';
    m.onBeforeCompile=(s,r)=>{
      patch.call(m,s,r);
      s.uniforms.fpVol={value:volume};s.uniforms.fpTime=clock;
      const decl='varying vec3 fpWorld;\n';
      s.vertexShader=decl+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nfpWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader=decl+`uniform sampler2D fpVol;uniform float fpTime;
        float fpRadiance(vec2 uv,float k){
          return texture2D(fpVol,(uv+vec2(mod(k,4.),floor(k*.25)))*.25).r;
        }
        `+s.fragmentShader.replace('#include <opaque_fragment>',`
          {
            vec3 p=fpWorld;
            vec2 st=clamp((p.xz+vec2(74.5,153.5))/vec2(160.,240.),.004,.996);
            float k=clamp(6.+p.y*.25,0.,15.);
            float lit=mix(fpRadiance(st,floor(k)),fpRadiance(st,ceil(k)),fract(k));
            lit*=.96+.04*sin(fpTime*3.1+p.x*.5);
            outgoingLight+=vec3(1.,.345,.068)*lit*(.108+diffuseColor.rgb*3.);
          }
          #include <opaque_fragment>
        `).replace('#include <fog_fragment>',`
          #include <fog_fragment>
          {
            vec3 ray=fpWorld-cameraPosition;
            float d=length(ray);
            float angle=pow(max(0.,dot(ray/max(d,.01),normalize(vec3(-.43,.79,-1.)))),6.);
            float air=(1.-exp(-.013*d))*smoothstep(-6.,2.,fpWorld.y);
            gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.28,.48,.64)+.39*angle,air*(.31+.29*angle));
          }`);
    };
  });
}

function sparks(points,clock,fireflies=false){
  const size={value:810},wh=new T.Vector2();
  const m=new T.ShaderMaterial({
    uniforms:{size,tick:clock},blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`uniform float size,tick;varying float light;
      void main(){
        vec3 l=position;
        ${fireflies?`
        float a=position.x*3.+tick;
        l+=vec3(sin(a*.49),sin(position.z+tick*.31)*1.6,cos(a*.73));
        light=pow(max(0.,sin(a)),3.)*.86;
        `:'light=.78+.07*sin(tick*2.1+position.x);'}
        vec4 p=modelViewMatrix*vec4(l,1.);
        light*=smoothstep(.8,3.,-p.z)*(1.-smoothstep(52.,123.,-p.z));
        p.z+=${fireflies?'0.':'0.56'};gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(size*${fireflies?'.118':'4.9'}/max(.01,-p.z),1.5,490.);
      }`,
    fragmentShader:`varying float light;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        gl_FragColor=vec4(${fireflies?'1.,.78,.31':'1.,.322,.048'},light*exp(-${fireflies?'3.':'5.2'}*r)*(1.-smoothstep(.56,1.,r)));
      }`
  });
  const o=new T.Points(new T.BufferGeometry().setFromPoints(points),m);
  o.name=fireflies?'飞鹏堡 · 浮萤':'飞鹏堡 · 灯晕';o.renderOrder=2;
  o.onBeforeRender=r=>{size.value=r.getDrawingBufferSize(wh).y;};return o;
}

export async function enhanceFeipeng(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},clock={value:0};
  const loader=new T.TextureLoader(),sun=new T.DirectionalLight(0xb1d9ff,2.35);
  const owned=new Set();
  function dispose(){sun.shadow.dispose();for(const t of owned)t.dispose();}
  try{
    const results=await Promise.allSettled(Object.entries(materials).map(async([id,path])=>{
      const tex=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+path+'.webp',import.meta.url).href,id==='peaks'?1536:768);
      assets[id]=tex;owned.add(tex);
      if(id!=='peaks')tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=low?2:6;tex.colorSpace=T.SRGBColorSpace;
    }));
    const failure=results.find(r=>r.status==='rejected');
    if(failure)throw new Error('飞鹏堡材质加载失败',{cause:failure.reason});
    const nodes=model.children.filter(o=>o.isMesh&&o.userData.collidable);
    for(const o of nodes)o.visible=false;
    const fort=new T.Group();fort.name='飞鹏堡 · 金鹏夜堡';
    const lights=[buildCourt,buildFeipengBastion,buildFeipengRavine,buildFeipengHall]
      .flatMap(build=>build(fort,nodes,assets,clock,low));
    const vol=lampVolume(lights);owned.add(vol);
    const sync=dressProps(props,assets,low,{largeCrates:true,hall:true,snow:false});
    lightStone(fort,vol,clock);lightStone(props.group,vol,clock);
    sun.target.position.set(1,3,-9);sun.position.copy(sun.target.position).add(new T.Vector3(-83,169,-201));
    sun.castShadow=true;sun.shadow.mapSize.set(low?1024:2048,low?1024:2048);
    Object.assign(sun.shadow.camera,{left:-92,right:92,top:72,bottom:-75,near:8,far:470});
    sun.shadow.bias=-.00015;sun.shadow.normalBias=.046;
    const rim=new T.DirectionalLight(0xedd4bd,.48);rim.position.set(28,11,23);
    const motes=Array.from({length:low?86:267},(_,i)=>new T.Vector3(
      23*Math.sin(i*45.732),1.6+(i*.7353)%6,36*Math.cos(i*21.9984)+7));
    model.add(fort,moonrise(assets,clock),sun,sun.target,rim,new T.HemisphereLight(0xabcaf5,0x89829a,1.28),
      sparks(lights,clock),sparks(motes,clock,true));
    model.traverse(o=>{
      for(const m of Array.isArray(o.material)?o.material:[o.material])
        for(const v of Object.values(m||{}))if(v?.isTexture)owned.delete(v);
    });
    return {enhanced:true,sun,exposure:1.045,background:0x193652,fog:new T.FogExp2(0x3c6685,.006),
      // Keep practice on the same floor. In plan view the crypt spawns
      // lie directly beneath the court. Let sentries watch different exits.
      trainingSpawnName:'D_user03',trainingOpponentWaypoints:[5,108,1,72,53,107],
      trainingOpponentYaws:{5:.46,108:1.14,1:2.72,72:-1.12,53:0,107:Math.PI},
      cameraDistance:7.8,cameraPitch:-.036,
      openingYaw:({x,z})=>z<-80?0:z>31&&x>20?.57:Math.atan2(x-5,z+31),
      update(dt){clock.value+=dt;sync();},onDispose:dispose};
  }catch(error){dispose();throw error;}
}
