import { loadGameTexture, mobileGraphics, mobileTextureQuality } from './mobile-resources.js';
import * as THREE from './vendor/three.module.js';
import { createFloor, projectStone } from './bagua-stone.js';
import { createRim } from './bagua-rim.js';

const root=new URL('./assets/enhanced/maps/',import.meta.url);
const mist=0xc1d3d9;

// Two different mountain vistas meet in open haze on the east/west axis.
// A camera-centred dome keeps the far horizon steady behind the 3D ridges.
function skyDome(dawn,falls,cloud,clock){
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1100,48,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{dawn:{value:dawn},falls:{value:falls},cloud:{value:cloud},clock},
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`uniform sampler2D dawn,falls,cloud;
      uniform float clock;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float a=atan(d.x,-d.z)-.19;
        float h=asin(clamp(d.y,-1.,1.));
        vec2 uv=vec2(asin(sin(a))*.289,h*.94);
        vec3 east=texture2D(dawn,vec2(.5+uv.x,.553+uv.y)).rgb;
        vec3 west=texture2D(falls,vec2(.5-uv.x,.49+uv.y)).rgb;
        float edge=cos(a);
        vec3 sky=mix(west,east,smoothstep(-.165,.165,edge));
        float haze=1.-smoothstep(.0,.24,abs(edge));
        sky=mix(sky,vec3(.64,.734,.80),haze*.34*(1.-smoothstep(.07,.4,abs(h))));
        sky=mix(sky,vec3(.135,.345,.56),smoothstep(.29,.56,h));
        float vapour=texture2D(cloud,d.xz*1.27+vec2(h*.7+clock*.002,h*.49)).r;
        sky=mix(sky,vec3(.58,.689,.741)+vapour*.114,1.-smoothstep(-.52,-.17,h+vapour*.057));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='天际 · 日出与飞瀑';sky.renderOrder=-100;sky.frustumCulled=false;
  return sky;
}

function pillarMaterial(slate,rock,clock){
  const mat=new THREE.MeshStandardMaterial({name:'云海石柱 · 青铜束腰',map:slate,roughness:.81});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{rock:{value:rock},clock});
    shader.fragmentShader='uniform sampler2D rock;uniform float clock;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 p=vMapUv*6.;
        vec3 basalt=texture2D(map,vMapUv*vec2(.65,1.)).rgb;
        float grain=texture2D(rock,vMapUv*.34).r;
        float lip=abs(fract((p.y+.4)/5.)-.5)*5.;
        float band=1.-smoothstep(.09,.14,lip);
        vec3 wall=basalt*vec3(.51,.76,.84)*(.71+grain);
        diffuseColor.rgb=mix(wall,vec3(.45,.238,.06)*(.3+grain),band);
      `)
      .replace('#include <opaque_fragment>',`
        float bank=1.-smoothstep(-24.,-6.,p.y+3.*grain+sin(clock*.25+p.x*.12));
        outgoingLight=mix(outgoingLight,vec3(.58,.70,.76),bank*.98);
        #include <opaque_fragment>
      `);
  };
  return mat;
}

export async function applyBaguaPreset(model){
  const cap=model.userData.shaderTextures.indexOf('sn06mian5.jpg');
  const step=model.userData.shaderTextures.indexOf('sn06zf.jpg');
  const platform=model.getObjectByName('Box02');
  if(!platform||cap<0||step<0)throw new Error('云海晨光 · 玄玉八卦台缺少中央石台或台面分组');
  const low=mobileGraphics&&mobileTextureQuality==='low';
  const loader=new THREE.TextureLoader(),clock={value:0};
  async function load(file,limit,repeat=true){
    const t=await loadGameTexture(loader,new URL(file,root).href,limit);
    t.colorSpace=THREE.SRGBColorSpace;
    if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.anisotropy=repeat?(low?2:8):1;
    return t;
  }
  const [slate,stone,dawn,falls,rock,leaves,mask]=await Promise.all([
    load('bagua/slate.webp',768),load('qiyun/limestone.webp',512),
    load('bagua/dawn.webp',1280,false),load('bagua/falls.webp',1280,false),
    load('zhaoxuan/rock.webp',512),load('zhaoxuan/leaves.webp',256),
    load('bagua/inlay.webp',1024,false)
  ]);
  mask.colorSpace=THREE.NoColorSpace;mask.anisotropy=low?2:8;
  const floor=createFloor(slate,stone,mask,clock);
  const pillar=pillarMaterial(slate,stone,clock);
  const top=new THREE.MeshStandardMaterial({name:'落脚石 · 浅青岩',map:slate,color:0xc4dee0,roughness:.73});
  let remapped=0;
  for(const mesh of model.children){
    // Keep the wall in the physics scene. Its visible outline is replaced by
    // the perimeter and rock spurs. Never mutate positions, indices or normals.
    if(!/^Box\d+$/.test(mesh.name)){mesh.visible=false;continue;}
    const main=mesh===platform,flat=main?cap:step;
    const count=projectStone(mesh,flat);
    if(main)remapped=count;
    mesh.material=mesh.material.map((_,i)=>i===flat?(main?floor:top):pillar);
    mesh.castShadow=mesh.receiveShadow=true;
  }
  const sky=skyDome(dawn,falls,stone,clock);
  const rim=createRim({rock,leaves,slate,clock,low,platform});
  const sun=new THREE.DirectionalLight(0xffdea8,3.34);
  sun.name='破晓 · 斜阳';sun.position.set(102,71,-96);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-103,right:103,top:103,bottom:-103,near:1,far:370});
  sun.shadow.bias=-.00025;sun.shadow.normalBias=.061;sun.shadow.radius=2;
  const fill=new THREE.DirectionalLight(0xb4d8ff,.53);fill.position.set(-50,38,55);
  const hemi=new THREE.HemisphereLight(0xc9e4ff,0x869ba7,1.4);
  model.add(sky,rim,sun,sun.target,fill,hemi);
  return {
    preset:'bagua',enhanced:true,background:mist,fog:new THREE.FogExp2(mist,.00525),
    exposure:1,sun,cameraPitch:.235,
    materialReport:{meshes:model.children.length,remappedVertices:remapped,disc:'玄玉错金'},
    update(dt){clock.value+=dt;},
    onDispose(){
      // The engine traverses and frees all mesh geometry and material slots.
      // Uniform-only textures are invisible to the material-slot traversal.
      sun.shadow.dispose();
      for(const texture of [mask,stone,dawn,falls])texture.dispose();
    },
  };
}
