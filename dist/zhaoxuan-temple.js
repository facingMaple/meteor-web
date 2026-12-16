import { loadGameTexture } from './mobile-resources.js';
import * as THREE from './vendor/three.module.js';
import {decodeCourtyardGeometry} from './qiyun-courtyard.js';
import {installColliderGrids} from './collider-grid.js';
import {ZHAOXUAN_MAP} from './zhaoxuan-map.js';
export {ZHAOXUAN_MAP};
const root=new URL('./assets/enhanced/maps/zhaoxuan/',import.meta.url);
async function read(name){const r=await fetch(new URL(name+'?v=20261206-architecture2',root));if(!r.ok)throw new Error(`照玄禅寺资源读取失败：${name}`);return r;}
function sky(clock){
 const mesh=new THREE.Mesh(new THREE.SphereGeometry(1300,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{time:clock},vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 direction;uniform float time;void main(){vec3 d=normalize(direction);float y=max(0.,d.y);vec3 c=mix(vec3(.72,.72,.61),vec3(.30,.45,.49),pow(y,.65));vec2 p=d.xz/(y+.2);float cloud=sin(p.x*2.+sin(p.y*2.3)+time*.008)*sin(p.y*2.2-time*.006);c=mix(c,vec3(.84,.82,.73),smoothstep(.18,.75,cloud)*.3*smoothstep(.02,.35,y));float sun=max(0.,dot(d,normalize(vec3(-.4,.65,.38))));c+=vec3(.9,.65,.35)*pow(sun,80.)*.18;gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));mesh.name='照玄禅寺 · 山岚天光';mesh.renderOrder=-100;return mesh;
}
function incense(origins){
 const count=origins.length*20,positions=new Float32Array(count*3),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:'varying float fade;void main(){vec4 p=modelViewMatrix*vec4(position,1.);fade=.14;gl_PointSize=clamp(220./max(1.,-p.z),2.,34.);gl_Position=projectionMatrix*p;}',fragmentShader:'varying float fade;void main(){float a=exp(-dot(gl_PointCoord-.5,gl_PointCoord-.5)*14.)*fade;gl_FragColor=vec4(.68,.67,.59,a);}'});
 const points=new THREE.Points(geometry,material);points.name='香炉轻烟';points.frustumCulled=false;
 return {points,update(t){for(let i=0;i<count;i++){const source=origins[Math.floor(i/20)],phase=(i%20)/20,h=((phase+t*.055)%1)*9;positions[i*3]=source[0]+Math.sin(h*.65+t*.2+i)*(.18+h*.12);positions[i*3+1]=source[1]+h;positions[i*3+2]=source[2]+Math.cos(h*.7+t*.12+i)*(.15+h*.1);}geometry.attributes.position.needsUpdate=true;}};
}
export async function loadZhaoxuanTemple({collisionMaterial}={}){
 const manifest=await(await read('manifest.json')).json();if(manifest.format!=='zhaoxuan-temple-v1')throw new Error('照玄禅寺资源版本不匹配');
 const model=new THREE.Group();model.name='照玄禅寺 · 原创山寺';const textures=new Map(),materials=new Map(),colliders=[],geometries=[],detailMeshes=[];let sun;
 try{
  const buffer=await(await read(manifest.geometry)).arrayBuffer();
  const loader=new THREE.TextureLoader();await Promise.all([...new Set(manifest.materials.map(m=>m.texture).filter(Boolean))].map(async name=>{const texture=await loadGameTexture(loader, new URL(name,root).href);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;textures.set(name,texture);}));
  for(const spec of manifest.materials){
   const texture=textures.get(spec.texture),material=new THREE.MeshStandardMaterial({color:texture?0xffffff:spec.color,map:texture||null,vertexColors:true,roughness:spec.roughness,metalness:spec.metalness*.4,...(texture?{emissive:0xffffff,emissiveMap:texture,emissiveIntensity:.12}:{}),alphaTest:spec.alphaTest,side:spec.alphaTest?THREE.DoubleSide:THREE.FrontSide,...(spec.emissive?{emissive:spec.emissive,emissiveIntensity:.45}:{})});if(spec.name==='浅碧池水'){material.color.setHex(0x679586);material.roughness=.25;material.metalness=.12;material.transparent=true;material.opacity=.8;material.depthWrite=false;}material.name=spec.name;materials.set(spec.name,material);
  }
  for(const record of manifest.meshes){
   const geometry=decodeCourtyardGeometry(record,buffer);geometries.push(geometry);const mesh=new THREE.Mesh(geometry,record.collision?collisionMaterial:materials.get(record.material));mesh.name=record.name;
   if(record.collision){mesh.visible=false;mesh.userData.collisionOnly=true;colliders.push(mesh);}else{mesh.castShadow=record.castShadow;mesh.receiveShadow=record.material!=='古柏叶簇';}
   if(record.detailDistance&&!record.collision)detailMeshes.push({mesh,distance:record.detailDistance});model.add(mesh);
  }
  model.updateMatrixWorld(true);installColliderGrids(colliders);
  const clock={value:0};sun=new THREE.DirectionalLight(0xffe5c4,3.0);sun.position.set(-95,140,85);sun.target.position.set(0,0,-30);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-135,right:135,top:150,bottom:-150,near:5,far:440});sun.shadow.normalBias=.08;sun.shadow.bias=-.0001;sun.shadow.radius=2;
  model.add(sun,sun.target,new THREE.HemisphereLight(0xe0ded2,0x77705f,2.6),new THREE.AmbientLight(0xe0d5bc,.65));const fill=new THREE.DirectionalLight(0xc6d4cd,.85);fill.position.set(80,60,-80);model.add(fill,sky(clock));const altarLight=new THREE.DirectionalLight(0xffe0ac,1.4);altarLight.position.set(0,18,-58);altarLight.target.position.set(0,12,-95);model.add(altarLight,altarLight.target);const smoke=incense(manifest.smoke);smoke.update(0);model.add(smoke.points);model.updateMatrixWorld(true);
  const spawns=manifest.spawns.map((p,i)=>({name:'禅寺演武-'+i,position:new THREE.Vector3(...p)}));
  return {id:ZHAOXUAN_MAP.id,entry:ZHAOXUAN_MAP,enhanced:true,model,colliders,metadata:{level:{integers:{PlayerHP:3000}},landmarks:manifest.landmarks},bounds:new THREE.Box3(new THREE.Vector3(...manifest.bounds[0]),new THREE.Vector3(...manifest.bounds[1])),spawns,points:[],sceneObjects:new Map(),props:{instances:new Map(),getCollidersNear:()=>[],getInstancesNear:()=>[],update(){},reset(){}},skippedSpawns:[],fog:new THREE.FogExp2(0xb9bba6,.0018),background:0xb9bba6,exposure:.95,cameraDistance:14,cameraDistanceMin:4.5,cameraDistanceMax:26,cameraPitch:.25,menuCamera:manifest.menuCamera,prepareRender(camera,quality){for(const{mesh,distance}of detailMeshes){const sphere=mesh.geometry.boundingSphere;mesh.visible=camera.position.distanceTo(sphere.center)-sphere.radius<distance*(quality==='low'?.6:1);}},update(dt){clock.value+=dt;smoke.update(clock.value);const surface=textures.get('water.webp');if(surface){surface.offset.x=clock.value*.006;surface.offset.y=clock.value*.004;}},onDispose(){sun.shadow.dispose();}};
 }catch(error){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());sun?.shadow.dispose();throw error;}
}
