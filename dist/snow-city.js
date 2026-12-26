import * as THREE from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {cityField,snowfall,winterSky} from './snow-city-weather.js';
import {winterMaterials} from './snow-city-material.js';
import {dressProps} from './snow-city-props.js';

import {Batch,frame,marketStalls,fortressDoors,spikedGates,streetSolids} from './snow-city-craft.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const {sin,cos,PI}=Math;
const frost=0xf1f6ff, lacquer=0x902c20, bronze=0xb78a4f, char=0x38282a, slate=0x465065;
const root=new URL('./assets/enhanced/maps/',import.meta.url);

function lanternGlows(lights){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(lights.flatMap(p=>p.toArray()),3));
  const mat=new THREE.ShaderMaterial({
    depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
    vertexShader:`varying float gain;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gain=1.-smoothstep(30.,98.,-p.z);
        p.z+=.49;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(2200./max(.1,-p.z),1.,280.);
      }`,
    fragmentShader:`varying float gain;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.31,.071,gain*.52*pow(max(0.,1.-r*2.),3.));
      }`
  });
  const glows=new THREE.Points(g,mat);
  glows.name='灯晕';glows.renderOrder=1;return glows;
}

// The snow mask is rasterised from the visible retail triangles only.
// Hidden collision boxes, distant mountains and the sky never shelter a street.
function roofline(model,field){
  const points=[V(),V(),V()];
  for(const mesh of model.children){
    if(!mesh.isMesh||!mesh.visible)continue;
    if(mesh.name==='atch01'||mesh.name==='Plane01'){
      mesh.visible=false;
      continue;
    }
    mesh.castShadow=mesh.name!=='di';
    const {index,attributes}=mesh.geometry;
    for(let i=0;i<index.count;i+=3){
      for(let j=0;j<3;j++)points[j].fromBufferAttribute(attributes.position,index.getX(i+j)).applyMatrix4(mesh.matrixWorld);
      field.roof(...points);
    }
  }
  field.bake();
}

function trim(model,field,assets,low){
  const joinery=new Batch(),lights=new Batch(),silk=new Batch(),panels=new Batch(),doors=new Batch(),glows=[];
  function lamp(p,x,y,z,r=.34,drop=.56){
    const point=p(x,y,z);
    glows.push(point);
    field.light(point.x,point.z,6.2,point.y>7 ? .22:.68);
    const bead=(a,b,r1,r2,c)=>joinery.pole(p(x,y+a,z),p(x,y+b,z),r1,r2,c);
    bead(r,r+drop,.022,.022,char);
    bead(-r*2.33,-r,.045,.07,lacquer);
    for(const s of [-1,1])bead(s*r*1.05,s*r*1.27,r*.63,r*.52,bronze);
    for(let i=0;i<4;i++){
      const a=i/4,b=(i+1)/4;
      lights.pole(p(x,y+(2*a-1)*r*1.12,z),p(x,y+(2*b-1)*r*1.12,z),r*(.54+.52*sin(PI*a)),r*(.54+.52*sin(PI*b)),0xffffff,low?8:12,[a,b]);
    }
    for(const h of [-.91,.91])bead((h-.029)*r,(h+.029)*r,.759*r,.759*r,bronze);
  }
  // Bolt the lamps to the existing stone arches, just outside the openings.
  function hang(p,x,y,z,r){
    joinery.box(p,x,y+r*2.2,z-.51,.142,.135,1.35,char);
    joinery.pole(p(x,y+r*2.2,z-.29),p(x,y+r*2.2-.61,z-1.05),.07,.071,bronze);
    lamp(p,x,y,z,r,r*1.2);
  }
  for(const x of [-42,49.34])for(const dir of [-1,1]){
    const p=frame(x,0,-.26,dir*PI/2);
    for(const side of [-1,1]){
      hang(p,side*4.33,7.12,1.76,.59);
      const u=side*9.07;
      joinery.box(p,u,10.08,.91,2.12,.15,.15,bronze);
      silk.quad(p(u-.87,3.27,.94),p(u+.87,3.27,.94),p(u+.87,10,.94),p(u-.87,10,.94));
    }
    joinery.box(p,0,9.02,.84,8.97,.21,.38,char);
    joinery.box(p,0,9.21,.86,8.99,.095,.39,bronze);
    joinery.box(p,0,10.34,.92,9.12,.18,.48,char);
  }
  for(const mesh of model.children.filter(m=>/^fang0[1-7]$/.test(m.name))){
    const b=mesh.geometry.boundingBox,size=b.getSize(V()),c=b.getCenter(V());
    const w=Math.max(size.x,size.z),d=Math.min(size.x,size.z);
    const a=size.x>size.z?0:PI/2;
    for(const dir of [0,PI]){
      const p=frame(c.x,0,c.z,a+dir),front=d/2+.065;
      joinery.box(p,0,5.02,front,w+.19,.28,.22,char);
      joinery.box(p,0,5.26,front,w+.21,.075,.26,bronze);
      for(const side of [-1,1]){
        const x=side*(w/2-.29);
        joinery.box(p,x,.12,front,.31,5.06,.26,char);
        joinery.box(p,x,.05,front,.45,.69,.37,slate);
        hang(p,x,4.15,front+1,.394);
      }
      // Shuttered windows sit in front of the plaster on the long facades.
      for(const side of [-1,1]){
        const x=side*w*.319;
        const z=front+.083;
        joinery.box(p,x,1.49,front,2.52,2.34,.125,char);
        panels.quad(p(x-1.1,1.62,z),p(x+1.1,1.62,z),p(x+1.1,3.67,z),p(x-1.1,3.67,z),0xffb65f);
        for(const y of [1.36,3.82])joinery.box(p,x,y,front,2.85,.16,.48,char);
        joinery.box(p,x,1.5,front+.19,2.79,.049,.13,frost);
        joinery.box(p,x,1.58,z,.105,2.19,.11,char);
      }
      if(!low)for(let i=0;i<60;i++){
        const u=w*(i/60-.5),y=5.51+.06*cos(i);
        const z=front+.48;
        joinery.pole(p(u,y,z),p(u,y-.25-.45*(.5+.5*sin(i*17.16)),z),.038,.001,0xadc4d6,4);
      }
    }
  }
  fortressDoors(model,assets,low,hang);
  // Recessed double timber doors on the street-facing shop fronts.
  function entrance(p,z){
    joinery.box(p,0,0,z,3.44,4.44,.16,char);
    for(const sign of [-1,1]){
      doors.box(p,sign*.739,.09,z+.089,1.45,4.04,.089,0xba815e,2.73);
      joinery.box(p,sign*1.614,.04,z+.12,.21,4.28,.26,0x762d1e);
      for(const y of [1.03,3.28])joinery.box(p,sign*.753,y,z+.16,1.44,.164,.081,char);
      joinery.pole(p(sign*.249,1.95,z+.15),p(sign*.249,1.95,z+.25),.185,.14,bronze,8);
      for(let i=0;i<10;i++){
        const ring=j=>p(sign*.249+.118*cos(j*PI/5),1.82+.139*sin(j*PI/5),z+.258);
        joinery.pole(ring(i),ring(i+1),.024,.024,bronze,4);
      }
    }
    joinery.box(p,0,4.21,z+.092,3.76,.25,.46,0x762d1e);
    joinery.box(p,0,4.46,z+.112,3.91,.072,.51,frost);
    joinery.box(p,0,.015,z+.09,3.68,.166,.51,slate);
  }
  // The shop foundations form three L-shaped footprints. Use their actual
  // straight edges rather than filling the missing corner with a box.
  for(const [x,z,a,w] of [
    [-12.66,-11.91,0,14.48],[-5.42,-23.45,PI/2,23.1],
    [35.01,-33.22,PI/2,15.02],[27.77,-40.74,PI,14.49],
    [13.82,18.54,-PI/2,14.47],[21.34,11.3,PI,15.04]
  ]){
    const p=frame(x,0,z,a);
    entrance(p,.185);
    joinery.box(p,0,.07,0,w,.39,.29,slate);
    joinery.box(p,0,.46,.045,w,.082,.34,frost);
    joinery.box(p,0,5.1,0,w,.31,.38,char);
    for(const sign of [-1,1]){
      joinery.box(p,sign*(w/2-.13),0,.05,.33,5.23,.23,char);
      const u=sign*w*.256;
      joinery.box(p,u,1.38,.046,2.79,2.55,.145,char);
      panels.quad(p(u-1.23,1.56,.136),p(u+1.23,1.56,.136),p(u+1.23,3.77,.136),p(u-1.23,3.77,.136),0xd7914d);
      joinery.box(p,u,1.36,.13,3.16,.28,.48,char);
      joinery.box(p,u,1.63,.26,3.13,.067,.24,frost);
      for(let i=-2;i<=2;i++)joinery.box(p,u+i*.48,1.51,.16,.084,2.32,.105,char);
    }
  }
  marketStalls(model,assets,low,lamp);
  // Long inn facades and stone foundations aligned to the original L plans.
  for(const m of model.children.filter(b=>/^Object0[349]$/.test(b.name))){
    const g=m.geometry,wall=g.groups.find(group=>model.userData.shaderTextures[group.materialIndex]==='sn0443.jpg');
    if(!wall)continue;
    const b=new THREE.Box3();
    for(let j=wall.start;j<wall.start+wall.count;j++)b.expandByPoint(V().fromBufferAttribute(g.attributes.position,g.index.getX(j)));
    const c=b.getCenter(V()),s=b.getSize(V());
    for(let side=0;side<4;side++){
      const p=frame(c.x,0,c.z,side*PI/2);
      const w=side%2?s.z:s.x,f=(side%2?s.x:s.z)*.5;
      for(const y of [7.11,7.68,10.28])joinery.box(p,0,y,f,w+.18,.18,.33,char);
      joinery.box(p,0,7.29,f+.066,w+.3,.077,.35,frost);
      const bays=Math.ceil(w/3.5);
      for(let j=0;j<=bays;j++){
        const u=w*(j/bays-.5);
        joinery.box(p,u,7.05,f,.214,3.5,.34,char);
        joinery.box(p,u,10.12,f,.53,.15,.49,bronze);
        joinery.box(p,u,10.25,f,.78,.19,.68,char);
      }
      if(w>9)for(const sign of [-1,1])hang(p,sign*(w/2-.41),9.31,f+1.03,.37);
    }
  }
  const base={side:THREE.DoubleSide,vertexColors:true};
  const bulbs=new THREE.MeshBasicMaterial({...base,toneMapped:false});
  bulbs.onBeforeCompile=s=>{
      s.vertexShader='varying vec2 bulb;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bulb=uv;');
      s.fragmentShader='varying vec2 bulb;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        float hot=sin(3.14159*bulb.y);
        float ribs=smoothstep(.008,.092,min(bulb.x,1.-bulb.x));
        float pleats=.96+.04*sin(bulb.y*152.);
        diffuseColor.rgb=mix(vec3(.49,.009,.002),vec3(1.,.199,.015),hot*hot)
          *(.51+.49*ribs)*pleats;
        diffuseColor.rgb+=vec3(.24,.21,.058)*pow(max(0.,hot),9.)*ribs;
      `);
    };
  const decor=new THREE.Group();decor.name='炽雪城 · 檐下灯火';
  decor.add(doors.mesh('街巷木门',new THREE.MeshStandardMaterial({...base,map:assets.wood})),
    joinery.mesh('木构与铜件',new THREE.MeshStandardMaterial({...base,roughness:.73})),
    lights.mesh('绢灯',bulbs),silk.mesh('雪字旗',new THREE.MeshLambertMaterial({...base,map:assets.banner})),
    panels.mesh('窗纸',new THREE.MeshBasicMaterial({...base,map:assets.paper,toneMapped:false})),lanternGlows(glows));
  model.add(decor);
}
export async function enhanceSnowCity(model,props){
  const loader=new THREE.TextureLoader();
  const low=mobileGraphics&&mobileTextureQuality==='low';
  const field=cityField(low?448:896),clock={value:0};
  const textures=[];
  async function asset(url,size,tile=true){
    const t=await loadGameTexture(loader,new URL(url+'.webp'+(url==='snowcity/peaks'?'?v=chixue-2':''),root).href,size);
    textures.push(t);t.colorSpace=THREE.SRGBColorSpace;
    if(tile)t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.anisotropy=tile?(low?2:8):1;
    return t;
  }
  const sun=new THREE.DirectionalLight(0xffe0b9,2.85);
  try{
    const files={
      paver:['snowcity/paving',768],peaks:['snowcity/peaks',1536,false],
      bricks:['zhaoxuan/brick',512],wood:['zhaoxuan/timber',384],grain:['qiyun/limestone',512],
      slate:['bagua/slate',512],tiles:['zhaoxuan/roof',512],
      banner:['snowcity/banner',192,false],paper:['snowcity/paper',256,false]
    };
    const assets={};
    const loaded=await Promise.allSettled(Object.entries(files).map(async([key,args])=>{assets[key]=await asset(...args);}));
    const failed=loaded.find(t=>t.status==='rejected');
    if(failed){
      console.warn('炽雪城增强材质不可用，保留原场景',failed.reason);
      field.texture.dispose();sun.shadow.dispose();
      for(const t of textures)t.dispose();
      return null;
    }
    roofline(model,field);
    trim(model,field,assets,low);
    winterMaterials(model,assets,field.texture);
    const updateProps=dressProps(props,assets,low);
    spikedGates(props,assets,low);
    sun.position.set(-54,108,-73);sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-121,right:121,top:107,bottom:-107,near:1,far:295});
    sun.shadow.bias=-.00023;sun.shadow.normalBias=.054;
    const fill=new THREE.DirectionalLight(0xbad6ff,.49);fill.position.set(4,20,34);
    model.add(sun,sun.target,fill,new THREE.HemisphereLight(0xbad5ff,0x879dbc,1.6),
      winterSky(assets.peaks,assets.grain,clock),snowfall(field.texture,clock,low));
    return {
      streetSolids:streetSolids(model,props),enhanced:true,fallingSnow:true,sun,fog:new THREE.FogExp2(0x9daec4,.0082),background:0x99b0cc,exposure:1.02,
      update(dt){clock.value+=dt;updateProps();},
      onDispose(){
        sun.shadow.dispose();field.texture.dispose();
        for(const k of ['paver','peaks','bricks','grain','slate','tiles'])assets[k].dispose();
      }
    };
  }catch(error){
    field.texture.dispose();sun.shadow.dispose();
    for(const t of textures)t.dispose();
    throw error;
  }
}
