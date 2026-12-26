import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {dressSurfaces} from './mingsha-material.js';
import {buildPass} from './mingsha-craft.js';

const root=new URL('./assets/enhanced/maps/',import.meta.url);
const sunRay=new T.Vector3(.53,.39,-1).normalize();

function desertSky(dusk,clock){
  // Preserve a single sunset. Wrap through the cool eastern half of the
  // panorama on the return arc, with a continuous horizon at both joins.
  const mat=new T.ShaderMaterial({
    uniforms:{dusk:{value:dusk},clock},side:T.BackSide,depthWrite:false,toneMapped:false,fog:false,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      }`,
    fragmentShader:`uniform sampler2D dusk;
      uniform float clock;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float angle=atan(d.x,-d.z);
        float bearing=mod(angle+.54+6.2831853,6.2831853);
        float altitude=asin(clamp(d.y,-1.,1.));
        float v=.077+.75*altitude;
        // Fold at the dim flanks, blending a second sample on the far
        // side instead of stretching the last column at the azimuth seam.
        float u=.984-abs(bearing-3.33)*.292;
        float back=smoothstep(3.48,4.83,bearing)*(1.-smoothstep(5.6,6.28,bearing));
        float farV=v+back*.032*sin(4.*angle);
        float wind=.003*sin(.06*clock)*smoothstep(.38,.68,v);
        vec3 sky=textureLod(dusk,vec2(u+wind,farV),0.).rgb;
        float west=.01164+(6.2831853-bearing)*.14;
        vec3 fade=textureLod(dusk,vec2(west+wind,farV),0.).rgb;
        sky=mix(sky,fade,smoothstep(4.95,5.96,bearing));
        sky=mix(sky,vec3(.23,.253,.34),back*.32);
        sky=mix(vec3(.728,.452,.275),sky,smoothstep(-.03,.11,v));
        sky=mix(sky,vec3(.024,.115,.202),smoothstep(.782,1.,v));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  });
  const sky=new T.Mesh(new T.SphereGeometry(1100,48,24),mat);
  sky.name='鸣沙 · 落日与远山';sky.frustumCulled=false;sky.renderOrder=-120;
  return sky;
}

// Sparse, wind-borne motes in a wrapping volume. Height follows the actual
// terrain, including below zero in the inn courtyard and across the oasis.
function windDust(field,clock,low){
  const count=low?480:1750;
  const points=new Float32Array(count*3);
  let seed=874;
  for(let i=0;i<points.length;i++){
    seed=Math.imul(1664525,seed)+1013904223|0;
    points[i]=(seed>>>0)/4294967296;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(points,3));
  const mat=new T.ShaderMaterial({
    uniforms:{field:{value:field},clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform sampler2D field;uniform float clock;
      varying float alpha;
      void main(){
        float t=clock*(1.2+position.y*.92);
        vec2 xz=mod(position.xz*58.+vec2(t*1.41,.48*t+sin(t+position.z*63.))-cameraPosition.xz,58.)-29.;
        float dist=length(xz);
        xz+=cameraPosition.xz;
        float floorY=texture2D(field,xz/768.+.5).b*63.75-32.;
        float y=floorY+.56+position.y*position.y*8.+.41*sin(t+position.x*25.);
        vec4 p=viewMatrix*vec4(xz.x,y,xz.y,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((14.+position.y*17.)/max(.1,-p.z),1.,7.);
        alpha=smoothstep(1.,4.,dist)*(1.-smoothstep(14.,28.,dist))*(.16+.12*sin(t+position.z*55.));
      }`,
    fragmentShader:`varying float alpha;
      void main(){
        float intensity=1.-smoothstep(.03,.47,length(gl_PointCoord-.5));
        gl_FragColor=vec4(1.,.72,.33,alpha*intensity);
      }`
  });
  const dust=new T.Points(geo,mat);
  dust.name='鸣沙 · 浮尘';dust.frustumCulled=false;return dust;
}
export async function enhanceMingsha(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low';
  const assets={},loader=new T.TextureLoader(),clock={value:0};
  const sources={
    dusk:['mingsha/dusk',1280],relief:['mingsha/field',1024],sand:['mingsha/sand',640],
    grain:['qiyun/limestone',384],rock:['zhaoxuan/rock',512],oak:['zhaoxuan/timber',384],
    bark:['zhaoxuan/bark',384],tile:['zhaoxuan/roof',384]
  };
  const release=()=>Object.values(assets).forEach(texture=>texture.dispose());
  const loaded=await Promise.allSettled(Object.entries(sources).map(async ([key,[path,limit]])=>{
    const t=await loadGameTexture(loader,new URL(path+'.webp',root).href,limit);
    assets[key]=t;
    if(key!=='relief')t.colorSpace=T.SRGBColorSpace;
    if(key!=='relief'&&key!=='dusk'){
      t.wrapS=t.wrapT=key==='sand'?T.MirroredRepeatWrapping:T.RepeatWrapping;
      t.anisotropy=low?2:8;
    }
  }));
  const failure=loaded.find(t=>t.status==='rejected');
  if(failure){release();console.warn('鸣沙古城材质未能载入，保留原场景',failure.reason);return null;}
  dressSurfaces(model,props,assets,clock,low);
  buildPass(model,props,assets,clock,low);
  const sun=new T.DirectionalLight(0xffd5a2,4.21);
  const fill=new T.DirectionalLight(0xffd7a9,.58);
  fill.position.set(-68,27,48);
  sun.castShadow=true;
  const span=76,size=mobileGraphics?1024:2048;
  sun.shadow.mapSize.set(size,size);
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:2,far:365});
  sun.shadow.bias=-.00017;sun.shadow.normalBias=.06;
  const sky=new T.HemisphereLight(0xb4d7ff,0xe6bb9f,1.51);
  model.add(sun,sun.target,fill,sky,desertSky(assets.dusk,clock),windDust(assets.relief,clock,low));
  // Follow the player in shadow texel increments instead of spreading a
  // single shadow map across 700 metres of desert.
  const pitch=2*span/size;
  const right=new T.Vector3().crossVectors(sun.up,sunRay).normalize();
  const up=new T.Vector3().crossVectors(sunRay,right);
  function follow(p){
    const snap=axis=>pitch*Math.round(p.dot(axis)/pitch);
    sun.target.position.copy(right).multiplyScalar(snap(right)).addScaledVector(up,snap(up))
      .addScaledVector(sunRay,p.dot(sunRay));
    sun.position.copy(sun.target.position).addScaledVector(sunRay,174);
  }
  follow(new T.Vector3(-222,-7,-135));
  return {
    enhanced:true,background:0xf0b483,exposure:1.04,fog:new T.FogExp2(0xe8b282,.0056),sun,
    update(dt,camera){clock.value+=dt;if(camera)follow(camera.position);},
    onDispose(){sun.shadow.dispose();release();}
  };
}
