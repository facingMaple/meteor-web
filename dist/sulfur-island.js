import * as THREE from './vendor/three.module.js';
import { loadGameTexture, mobileGraphics, mobileTextureQuality } from './mobile-resources.js';
import { createRim } from './sulfur-rim.js';

const root = new URL('./assets/enhanced/maps/sulfur/', import.meta.url);
const haze = 0x805052;

// The panoramas cover opposite horizons. Fade their overlapping ends behind
// the ridges and advect wind-blown ash only in the high cloud layer.
function sky(near, far, cloud, clock) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1080,48,24), new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, toneMapped:false,
    uniforms:{caldera:{value:near}, ridge:{value:far}, cloud:{value:cloud}, clock},
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D caldera,ridge,cloud;
      uniform float clock;
      void main(){
        vec3 d=normalize(ray);
        float az=atan(d.x,-d.z)-1.16;
        float h=asin(clamp(d.y,-1.,1.));
        float u=asin(sin(az))*.284;
        vec3 a=texture2D(caldera,vec2(.5+u,.252+.95*h)).rgb;
        vec3 b=texture2D(ridge,vec2(.5-u,.25+.85*h)).rgb;
        vec3 c=mix(b,a,smoothstep(-.15,.15,cos(az)));
        float vent=length(vec2((u+.226)*2.84,h*.95-.484));
        float pulse=.63+.22*sin(1.74*clock)+.15*sin(3.81*clock);
        c+=vec3(.43,.082,.009)*pulse*(1.-smoothstep(.0,.13,vent))*smoothstep(.05,.34,cos(az));
        float overcast=smoothstep(.65,1.,h);
        vec2 smoke=d.xz*1.13+vec2(.0019,-.003)*clock;
        float n=texture2D(cloud,smoke).r;
        c=mix(c,vec3(.018,.021,.034)*(.6+2.*n),overcast);
        c=mix(vec3(.38,.08,.028),c,smoothstep(-.275,.032,h));
        c+=smoothstep(.07,.64,h)*n*.028;
        float sun=max(0.,dot(d,normalize(vec3(1.,.29,-.046))));
        c+=vec3(.84,.32,.047)*pow(sun,71.)*.36;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.name='火山口 · 暮云';dome.renderOrder=-100;dome.frustumCulled=false;
  return dome;
}

// Use metre-space projections, independent of the original low-resolution
// UV islands. Weight them by the unperturbed surface normal to avoid stretching.
function stone(basalt,clock,low){
  const mat=new THREE.MeshStandardMaterial({
    name:'层岩 · 玄武岩',map:basalt,roughness:.86,side:THREE.DoubleSide
  });
  mat.customProgramCacheKey=()=>low?'sulfur-mobile':'sulfur-full';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='varying vec3 rockPosition,rockNormal;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        rockPosition=position;
        rockNormal=normal;`);
    shader.fragmentShader='uniform float clock; varying vec3 rockPosition,rockNormal;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 p=rockPosition;
        vec3 w=pow(abs(rockNormal),vec3(4.));
        w/=max(.0001,w.x+w.y+w.z);
        vec2 slope=vec2(p.x+p.z*.47,p.z-p.y*.61);
        float patchTone=texture2D(map,slope*.036).g;
        float slab=texture2D(map,vec2(p.x+p.z,p.y)*vec2(.046,.093)).r;
        vec2 grain=vec2(slab,patchTone)*.072;
        vec3 edge=texture2D(map,p.zy*vec2(.12,.072)+grain).rgb*w.x
                 +texture2D(map,p.xy*vec2(.12,.072)+grain).rgb*w.z;
        vec3 plate=texture2D(map,p.xz*.155+grain).rgb;
        vec3 rock=edge+plate*w.y;
        float facets=dot(rock,vec3(.3,.6,.1));
        float ash=smoothstep(.025,.28,patchTone);
        float lip=1.-smoothstep(-11.,-4.,p.y);
        float facing=smoothstep(.35,.94,rockNormal.y);
        float heat=lip*(.72+.28*sin(clock*1.84+p.x*.48+3.5*slab))+.006*(1.-facing);
        vec3 sediment=mix(vec3(.43,.47,.56),vec3(.92,.91,.89),facing);
        diffuseColor.rgb=rock*sediment*(.57+1.02*ash+.95*slab);
        // Vary the cooled plates with powdery sulphur and graphite seams.
        float mineral=smoothstep(.04,.23,patchTone*.7+slab*.59);
        diffuseColor.rgb*=mix(vec3(.54,.65,.89),vec3(1.07,1.,.85),mineral);
        diffuseColor.rgb+=vec3(.047,.041,.034)*ash*facing;
        diffuseColor.rgb+=vec3(.13,.082,.032)*smoothstep(.162,.23,patchTone)*slab;
        float bump=.035*facets+.041*slab+.026*patchTone;
        ${low?'':`float dust=texture2D(map,slope*.82).g;
        diffuseColor.rgb*=.84+.96*dust;
        bump+=.006*dust;`}
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 rx=cross(dy,normal),ry=cross(normal,dx);
        float det=dot(dx,rx);
        vec3 grad=dFdx(bump)*rx+dFdy(bump)*ry;
        normal=normalize(max(1.e-7,abs(det))*normal-sign(det)*grad);
        roughnessFactor=clamp(.78-.32*ash+.22*facets,.46,.94);
      `)
      .replace('#include <opaque_fragment>',`
        // Broad reflected glow plus narrow fissures confined to the hot bank.
        float crack=(1.-smoothstep(.015,.058,facets))*lip*lip;
        outgoingLight+=vec3(1.,.116,.013)*(heat*(.092+1.48*facets)+crack*.86);
        #include <opaque_fragment>
      `);
  };
  return mat;
}

// The falling lava sheets have a longitudinal U coordinate along their
// centreline. Horizontal flow uses world XZ, including at shared UV seams.
function magma(current,basalt,clock,waterfall,low){
  return new THREE.ShaderMaterial({
    name:waterfall?'岩浆瀑布':'熔岩河',side:THREE.DoubleSide,fog:true,toneMapped:false,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      lava:{value:current},noiseMap:{value:basalt},clock},
    defines:{...(waterfall?{FALL:1}:{}),...(low?{LOW:1}:{})},
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 point;
      varying vec2 flow;
      void main(){
        point=position;flow=uv;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      uniform sampler2D lava,noiseMap;
      uniform float clock;
      varying vec3 point;
      varying vec2 flow;
      void main(){
        #ifdef FALL
          vec2 p=vec2(flow.y*2.5,flow.x*2.2);
          vec2 velocity=vec2(.0,-.37);
        #else
          vec2 p=mat2(.91,.41,-.41,.91)*point.xz*.042;
          vec2 velocity=vec2(.006,.019);
        #endif
        vec2 v=clock*velocity;
        vec2 currents=texture2D(noiseMap,p*.39+v*.37).rg;
        vec2 warp=vec2(sin(4.7*p.y+1.2*sin(p.x*3.)+.32*clock),sin(3.8*p.x+clock*.28));
        vec2 uv=p+v+.046*warp+currents*.112;
        vec3 crust=texture2D(lava,uv).rgb;
        vec3 river=texture2D(lava,vec2(uv.y,-uv.x)*1.67+v*.48).rgb;
        float heat=clamp(.76*crust.r+.24*river.r,0.,1.);
        float hot=crust.g*.73+river.g*.24;
        #ifdef FALL
          heat=min(1.,heat*1.12+.12);hot+=.085;
        #endif
        float flicker=.9+.1*sin(2.53*clock+dot(point,vec3(.45,.34,.97))+currents.x*7.);
        vec3 color=vec3(.015,.007,.008)+vec3(1.27,.081,.002)*heat*heat
                  +vec3(1.,.67,.042)*hot*1.46;
        #ifndef LOW
          color+=vec3(.071,.013,.003)*texture2D(lava,p*3.7+v*.89).r;
        #endif
        color*=flicker;
        color.r=min(color.r,1.);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}

export async function applySulfurIsland(model){
  const low=mobileGraphics&&mobileTextureQuality==='low',clock={value:0};
  const loader=new THREE.TextureLoader();
  async function load(file,limit,repeat=false){
    const texture=await loadGameTexture(loader,new URL(file,root).href,limit);
    texture.colorSpace=THREE.SRGBColorSpace;
    if(repeat){
      // Mirrored edges keep the scan's boundary out of the paving and current.
      texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping;
      texture.anisotropy=low?2:8;
    }
    return texture;
  }
  const [basalt,current,caldera,ridge]=await Promise.all([
    load('basalt.webp',768,true),load('current.webp',768,true),
    load('caldera.webp',1280),load('ridge.webp',1280)
  ]);
  const rock=stone(basalt,clock,low);
  const river=magma(current,basalt,clock,false,low), cascade=magma(current,basalt,clock,true,low);
  // Do not change the imported vertex data, DES bindings, or collidable flags.
  // Plane23 and HBox remain invisible and accessible to the hazard detector.
  for(const mesh of model.children){
    if(!mesh.visible)continue;
    if(mesh.name==='Sphere02'||mesh.name==='Box01'){mesh.visible=false;continue;}
    const falling=/^Object0[145]$/.test(mesh.name);
    mesh.material=falling?cascade:mesh.name==='Plane17'?river:rock;
    mesh.receiveShadow=mesh.material===rock;
    mesh.castShadow=mesh.material===rock;
  }
  const sun=new THREE.DirectionalLight(0xffcb86,3.22);
  sun.position.set(120,80,-52);sun.castShadow=true;
  sun.shadow.mapSize.set(low?1024:2048,low?1024:2048);
  Object.assign(sun.shadow.camera,{near:1,far:350,left:-97,right:97,top:97,bottom:-97});
  sun.shadow.normalBias=.076;sun.shadow.bias=-.00031;
  const ambient=new THREE.HemisphereLight(0xb7cef9,0xff915a,1.64);
  const rim=new THREE.DirectionalLight(0xffbd95,.53);rim.position.set(-30,8,67);
  model.add(sky(caldera,ridge,basalt,clock),sun,sun.target,ambient,rim,createRim(model,rock,current,clock,low));
  return {
    enhanced:true,preset:'sulfur',sun,background:haze,
    fog:new THREE.FogExp2(haze,.00605),exposure:1.08,cameraPitch:.19,
    update(dt){clock.value+=dt;},
    onDispose(){
      // Engine frees mesh slots and rock.map. Shader-only maps are owned here.
      sun.shadow.dispose();current.dispose();caldera.dispose();ridge.dispose();
    }
  };
}
