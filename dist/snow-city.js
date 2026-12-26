import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {cityField,snowfall,winterSky} from './snow-city-weather.js';
import {winterSurfaces} from './snow-city-material.js';
import {dressProps} from './snow-city-props.js';
import {marketStalls,fortressDoors,spikedGates,streetSolids} from './snow-city-craft.js';
import {fortress} from './snow-fort.js';
import {buildHomes} from './snow-homes.js';
import {winterPlums} from './snow-plum.js';

const root=new URL('./assets/enhanced/maps/',import.meta.url);
const textures={paving:'snowcity/paving',peaks:'snowcity/peaks',brick:'zhaoxuan/brick',
  grain:'qiyun/limestone',wood:'zhaoxuan/timber',roof:'zhaoxuan/roof',bark:'zhaoxuan/bark',
  slate:'bagua/slate',banner:'snowcity/banner',paper:'snowcity/paper'};

function lightPools(lights){
  const g=new T.BufferGeometry().setFromPoints(lights);
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{scale:{value:810}},
    vertexShader:`
      uniform float scale;varying float power;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        power=smoothstep(.9,4.,-v.z)*(1.-smoothstep(35.,117.,-v.z));
        v.z+=.62;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(scale*5.94/max(.01,-v.z),1.,640.);
      }`,
    fragmentShader:`
      varying float power;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float glow=pow(max(0.,1.-d),3.5);
        gl_FragColor=vec4(1.,.346,.072,power*glow*.57);
      }`
  });
  const o=new T.Points(g,m),wh=new T.Vector2();
  o.name='炽雪城 · 绢灯余晖';o.renderOrder=1;
  o.onBeforeRender=r=>{m.uniforms.scale.value=r.getDrawingBufferSize(wh).y;};
  return o;
}

function winterAir(parent,field,clock){
  const seen=new Set();
  parent.traverse(o=>{
    const m=o.material;
    if(!m||seen.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial))return;
    seen.add(m);
    const key=m.customProgramCacheKey(),patch=m.onBeforeCompile;
    m.customProgramCacheKey=()=>key+'-winter';
    m.onBeforeCompile=(s,r)=>{
      patch.call(m,s,r);
      s.uniforms.snowPlan={value:field};s.uniforms.snowTime=clock;
      const decl='varying vec3 snowSpot;\n';
      s.vertexShader=decl+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nsnowSpot=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader=decl+'uniform sampler2D snowPlan;uniform float snowTime;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        {
          vec3 p=snowSpot;
          vec3 ray=p-cameraPosition;
          float radius=length(ray);
          vec3 lightDir=normalize(vec3(.84,.46,-.28));
          float haze=pow(max(0.,dot(ray/max(.001,radius),lightDir)),9.);
          float spindrift=(1.-smoothstep(0.,10.,p.y))*(1.-exp(-.018*radius));
          vec3 frost=mix(vec3(.51,.66,.826),vec3(.939,.72,.57),haze);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,frost,.27*spindrift);
          float opening=.56+.44*sin(p.z*.41+p.x*.26-p.y*.33+snowTime*.06);
          gl_FragColor.rgb+=haze*vec3(.24,.169,.118)*smoothstep(6.,79.,radius)*(.72+.28*opening);
          float lamplight=texture2D(snowPlan,p.xz/224.+.5).g;
          gl_FragColor.rgb+=vec3(.24,.073,.013)*lamplight*exp(-abs(p.y-4.2)*.57);
        }
      `);
    };
  });
}

function drifts(parent,assets,clock,low){
  const pos=[],indices=[],uv=[];
  // Thin ground fog at the base of the high walls. It fades as the
  // camera approaches the wall and never follows the player's view.
  for(const s of [-1,1]){
    for(let i=-3;i<=3;i++){
      const x=i*23.1+4,z=s*(41+2*Math.sin(i)),k=pos.length/3;
      for(let j=0;j<4;j++){
        const u=j%2,v=Math.floor(j/2);uv.push(u,v);
        pos.push(x+(u-.5)*45,-1.5+v*(5+3*Math.cos(i)),z+s*(u-.5)*3);
      }
      indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  if(low)return;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  const m=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{clock,dust:{value:assets.grain}},
    vertexShader:`
      varying vec2 q;varying vec3 p;varying float alpha;
      void main(){
        q=uv;p=position;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        alpha=smoothstep(3.,25.,-eye.z)*(1.-smoothstep(56.,133.,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 q;varying vec3 p;varying float alpha;
      uniform sampler2D dust;uniform float clock;
      void main(){
        vec2 u=p.xy*vec2(.032,.109)-vec2(.047,.008)*clock;
        float billow=texture2D(dust,u).g*.75+texture2D(dust,u*.525+.012*clock).r;
        float edge=1.-smoothstep(.21,.5,abs(q.x-.5));
        gl_FragColor=vec4(.78,.856,.94,.41*alpha*billow*edge*(1.-smoothstep(.13,.9,q.y)));
      }`
  });
  const veil=new T.Mesh(g,m);veil.name='炽雪城 · 朔风卷雪';parent.add(veil);
}

export async function enhanceSnowCity(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',clock={value:0};
  const loader=new T.TextureLoader(),assets={};
  const field=cityField(low?448:896);
  const sun=new T.DirectionalLight(0xffdfb0,2.67);
  const shaderTextures=new Set();
  const release=()=>{
    sun.shadow.dispose();field.texture.dispose();
    for(const image of shaderTextures)image.dispose();
  };
  try{
    const results=await Promise.allSettled(Object.entries(textures).map(async([key,url])=>{
      const tile=!['peaks','paper','banner'].includes(key);
      const map=await loadGameTexture(loader,new URL(url+'.webp',root).href,key==='peaks'?1536:tile?640:256);
      if(tile)map.wrapS=map.wrapT=T.RepeatWrapping;
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=tile?(low?2:6):1;
      assets[key]=map;
    }));
    const failure=results.find(r=>r.status==='rejected');
    if(failure)throw new Error('炽雪城材质加载失败',{cause:failure.reason});
    const nodes=model.children.filter(m=>m.isMesh);
    const town=new T.Group();town.name='炽雪城 · 风雪长街';
    const tri=new T.Triangle();
    for(const mesh of nodes){
      const guide=mesh.visible;mesh.visible=false;
      if(!guide||['atch01','Plane01'].includes(mesh.name))continue;
      const {index,attributes:{position}}=mesh.geometry;
      for(let i=0;i<index.count;i+=3){
        tri.setFromAttributeAndIndices(position,index.array[i],index.array[i+1],index.array[i+2]);
        field.roof(tri.a,tri.b,tri.c);
      }
    }
    field.bake();
    winterSurfaces(town,nodes,assets,field.texture);
    const keep=fortress(town,assets,clock,low);
    const windows=buildHomes(town,nodes,assets,clock,low);
    marketStalls(town,assets,low,keep.lantern);
    fortressDoors(model,assets,low,keep.arm);
    keep.finish();
    winterPlums(town,assets,clock,low);
    const lights=[...keep.lights,...windows];
    for(const p of lights){
      if(p.y<15)field.light(p.x,p.z,p.y>6?7.13:5.94,p.y>7?.29:.65);
    }
    const updateProps=dressProps(props,assets,low);
    spikedGates(props,assets,low);
    winterAir(town,field.texture,clock);drifts(town,assets,clock,low);
    sun.position.set(104,131,-59);sun.castShadow=true;
    sun.shadow.mapSize.set(low?1024:2048,low?1024:2048);
    Object.assign(sun.shadow.camera,{left:-116,right:116,top:125,bottom:-106,near:1,far:352});
    sun.shadow.bias=-.00024;sun.shadow.normalBias=.048;
    const fill=new T.DirectionalLight(0xb9d6ff,.44);fill.position.set(-42,23,15);
    model.add(town,sun,sun.target,fill,new T.HemisphereLight(0xb4cfff,0x7d98c4,1.53),
      winterSky(assets.peaks,assets.grain,clock),snowfall(field.texture,clock,low),lightPools(lights));
    for(const image of Object.values(assets))shaderTextures.add(image);
    model.traverse(o=>{
      for(const value of Object.values(o.material||{}))if(value?.isTexture)shaderTextures.delete(value);
    });
    return {
      streetSolids:streetSolids(model,props),enhanced:true,fallingSnow:true,sun,
      fog:new T.FogExp2(0x9eb3d3,.00813),background:0xa0b9d2,exposure:1.015,
      cameraPitch:.049,cameraDistance:8.8,
      openingYaw:({x,z})=>Math.abs(z)>39&&x<0?-2.39:x>42?Math.PI/2:-Math.PI/2,
      update(dt){clock.value+=dt;updateProps();},onDispose:release
    };
  }catch(error){
    field.texture.dispose();sun.shadow.dispose();
    for(const t of Object.values(assets))t.dispose();
    throw error;
  }
}
