import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
import {SPRING_MAP} from './ferry-maps.js';
import {V,both,craft,finish,makeBattlefield} from './ferry-courts.js';
import {buildLibrary} from './spring-library.js';
import {buildCliffs} from './spring-cliffs.js';

const config={
  entry:SPRING_MAP,art:{sky:'gorge/dawn',shale:'gorge/shale',bark:'zhaoxuan/bark',leaves:'zhaoxuan/leaves'},
  banks:[[22,11,53,'南崖'],[24,-57,-11,'北崖']],paths:[[0,5.6]],
  landmarks:['卷索机','双扇桥','分水轮','藏书楼'],
  starts:[[0,45],[-16,35],[15,31],[-11,17],[9,-15],[-11,-18],[12,-26],[-13,-36],[5,-44],[-9,-49]],
  sun:[-44,68,-115],fog:[0xb9cec9,.0089],
  menuCamera:{position:[11,6,32],target:[-6,11,-24]}
};
const {sin,cos,PI}=Math,tau=PI*2;
const gold=0xdba34e,iron=0x38312c,teal=0x19635d;

function fence(b,p,w,n){
  for(let i=0;i<=n;i++){
    const x=(i/n-.5)*w;
    b.stone.box(p,x,-.12,0,.52,.45,.52,0xb7aa90);
    b.wood.box(p,x,.29,0,.28,1.19,.28,0xd9ba83);
    for(const y of [.42,1.29])b.metal.box(p,x,y,0,.32,.07,.32,gold);
    b.metal.pole(p(x,1.46,0),p(x,1.74,0),.24,.035,iron,6);
    if(i===n)continue;
    for(const y of [.57,1.1]){
      const h=y===.57?.041:.075;
      b.wood.pole(p(x,y,0),p(x+w/n,y,0),h,h,0xebc59a);
    }
    if(i%2===0){
      b.light.box(p,x,1.55,0,.38,.49,.38,0xffc876);
      b.metal.pole(p(x,2.03,0),p(x,2.25,0),.44,.048,teal,6);
      b.metal.pole(p(x,2.22,0),p(x,2.42,0),.115,.013,gold,6);
    }
  }
}

function bank(b,[r,a,c],low){
  const z=(a+c)*.5,len=c-a,s=Math.sign(z);
  b.stone.box(V,0,-8.5,z,r*2,8.47,len,0x777d72,5);
  for(const side of both){
    const x=side*r;
    fence(b,frame(x,0,z,PI/2),len,12);
    fence(b,frame(side*(r+5.6)*.5,0,11*s,0),r-5.6,4);
    fence(b,frame(side*(r+2.7)*.5,0,s===1?53:-57,0),r-2.7,5);
    for(let i=0;i<12;i++){
      const t=a+(i+.5)*len/12;
      b.stone.box(V,x,-.34,t,.72,.46,len/12-.02,0xc1b9a2,1.7);
      b.wood.box(V,x,-7.1,t,.73,6.9,.72,0xb4b09d,3.4);
      if(!low)b.wood.pole(V(x,-4,t),V(x,-.44,t+len/24),.19,.15,0xcd9761,5);
    }
    for(let i=0;i<10;i++){
      const u=(i+.5)*(r-5.6)/10+5.6;
      b.stone.box(V,side*u,-.38,11*s,(r-5.6)/10-.02,.48,.54,0xacb19a);
    }
  }
}

function bridge({model,assets,low},b){
  const hinges=[],cables=[];
  const cord=new T.CylinderGeometry(.077,.077,1,7);
  const bronze=new T.MeshStandardMaterial({color:0x53381b,roughness:.55});
  const up=V(0,1,0),dir=new T.Vector3();
  for(const s of both){
    const hinge=new T.Group(),lane=craft();
    hinge.name=s>0?'南桥扇':'北桥扇';
    hinge.position.z=s*11;
    for(let i=0;i<22;i++){
      const z=-s*(i+.5)*.5;
      lane.wood.box(V,0,-.245,z,11.24,.244,.488,[0xe5b582,0xf0d1b2,0xd9ab7a,0xe1bbe1][i%4],1.85);
      for(const k of both)lane.metal.box(V,k*4.21,-.004,z,.08,.027,.091,iron);
    }
    for(const k of both){
      for(const x of [2.61,5.18])lane.wood.box(V,k*x,-.7,-s*5.5,.36,.52,11,0xaf936d,3.3);
      const x=k*5.59;
      for(let j=0;j<4;j++){
        const z=-s*(.29+j*3.49);
        lane.wood.box(V,x,-.41,z,.245,1.57,.245,0xb77d56);
        lane.metal.box(V,x,1.05,z,.3,.177,.3,gold);
        if(j===3)break;
        for(const y of [.5,1.]){
          const point=f=>V(x,y-.17*sin(PI*f),z-s*f*3.49);
          for(let n=0;n<5;n++)lane.metal.pole(point(n/5),point((n+1)/5),.043,.043,iron,5);
        }
      }
      const cable=new T.Mesh(cord,bronze);
      cable.name='卷索';model.add(cable);
      cables.push({cable,hinge,tip:V(x,1.08,-s*10.78),eye:V(k*6.16,5.85,s*11.6)});
      const p=frame(k*6.32,0,s*11.6,0);
      b.stone.box(p,0,-3.3,0,1.24,4.1,1.24,0x9a9990,2);
      b.wood.box(p,0,.8,0,.59,6.02,.62,0xc0946e,2.7);
      for(const y of [1,4.96,5.39,6.56])b.metal.box(p,0,y,0,.679,.13,.7,gold);
      b.metal.pole(p(0,6.79,0),p(0,7.67,0),.54,.04,teal,7);
      b.metal.pole(p(-.43,5.85,0),p(.43,5.85,0),.466,.466,iron,12);
      b.metal.pole(p(0,5.85,0),p(k*4.85,.23,s*2.04),.074,.074,0x554433);
    }
    // The seal is flush on the walking surface. The twelve spokes align
    // with the rosette in the archive window when the bridge is folded.
    const pos=(a,r,y=.018)=>V(cos(a)*r,y,-s*(5.5+sin(a)*r));
    for(let i=0;i<48;i++){
      const a=i*tau/48,c=(i+1)*tau/48;
      for(const [r,d,tint] of [[3.53,.056,gold],[3.19,.23,teal],[2.99,.09,gold],[1.48,.09,gold],[0,1.45,teal]]){
        lane.metal.quad(pos(a,r),pos(c,r),pos(c,r+d),pos(a,r+d),tint);
      }
      if(i%4===0){
        const p=frame(0,.022,-s*5.5,s*a);
        lane.metal.box(p,2.31,0,0,1.57,.015,.102,gold);
        for(const k of both)lane.metal.quad(p(2.25,0,0),p(2.60,0,k*.24),p(2.79,0,0),p(2.25,0,0),gold);
      }
      if(i%12===0)lane.light.quad(pos(a,1.34,.032),pos(a+PI/4,.34,.032),pos(a,0,.032),pos(a-PI/4,.34,.032),0xffce6e);
    }
    for(const k of both){
      for(const x of [4.5,4.79])lane.metal.box(V,k*x,0,-s*5.5,.098,.032,10.99,0xb18455);
      for(const u of both){
        lane.metal.pole(V(k*.28,.003,-s*(5.5+u*3.51)),V(k*4.57,.003,-s*(5.5+u*4.83)),.064,.064,gold,4);
        lane.metal.pole(V(k*3.51,.003,-s*(5.5+u*.28)),V(k*4.57,.003,-s*(5.5+u*4.83)),.064,.064,gold,4);
      }
    }
    finish(hinge,lane,assets,low);
    model.add(hinge);hinges.push(hinge);
  }
  return t=>{
    for(const h of hinges)h.rotation.x=Math.sign(h.position.z)*(1-t)*1.24;
    for(const {cable,hinge,tip,eye} of cables){
      dir.copy(tip).applyQuaternion(hinge.quaternion).add(hinge.position).sub(eye);
      cable.position.copy(eye).addScaledVector(dir,.5);
      cable.scale.y=dir.length();
      cable.quaternion.setFromUnitVectors(up,dir.normalize());
    }
  };
}

function windingWheel(ctx,b,name,x,z,yaw){
  const {route,model,low,assets}=ctx;
  const axis=frame(x,0,z,yaw),group=new T.Group(),wheel=craft();
  for(const k of both){
    b.wood.box(axis,1.08*k,.29,0,.41,2.38,.5,0xe1ad72);
    b.metal.box(axis,k*1.08,2.49,0,.45,.2,.54,gold);
  }
  b.stone.box(axis,0,0,0,3.3,.44,1.7,0x9f9f8c,2);
  b.metal.pole(axis(0,1.7,-.67),axis(0,1.7,.68),.32,.32,iron,16);
  b.wood.box(axis,0,1.53,0,2.56,.34,.36,0xd1ab90);
  const wheelPt=(i,r)=>V(cos(i*PI/12)*r,sin(i*PI/12)*r,0);
  for(let i=0;i<24;i++){
    wheel.metal.pole(wheelPt(i,1.08),wheelPt(i+1,1.08),.112,.112,i%3===0?gold:teal);
    if(i%3===0){
      wheel.wood.pole(wheelPt(i,0),wheelPt(i,1.37),.079,.067,0xf0c081,8);
      wheel.metal.pole(wheelPt(i,1.32),wheelPt(i,1.45),.1,.085,gold);
    }
  }
  wheel.metal.pole(V(0,0,-.22),V(0,0,.21),.34,.25,gold,12);
  group.name=name;group.position.copy(axis(0,1.7,.62));group.rotation.order='YXZ';group.rotation.y=yaw;
  finish(group,wheel,assets,low);model.add(group);
  route.block(name+'基座',x,0,z,yaw?1.83:3.36,3.01,yaw?3.36:1.83);
  return group;
}

function archive(ctx,b){
  const {model,assets,low,tick,route}=ctx;
  const lid=new T.Group(),trim=craft();
  lid.name='北阁 · 药匣';lid.position.set(0,1.26,-55.86);
  for(const s of both){
    b.wood.box(V,1.6*s,0,-55,.37,.8,1.37,0xe4c591);
    b.metal.box(V,1.6*s,.11,-55,.415,.14,1.42,gold);
    trim.metal.box(V,1.47*s,-.008,.91,.14,.32,1.91,gold);
  }
  b.wood.box(V,0,.79,-55,4.2,.42,2,0xc07639);
  trim.jade.box(V,0,0,.91,4.16,.29,1.8,teal);
  trim.metal.box(V,0,.048,1.78,.39,.15,.19,gold);
  // Gilt wings on the inside of the lid appear as the chest opens.
  for(const s of both){
    const wing=(x,z)=>V(x*s,-.013,z);
    trim.metal.quad(wing(.04,.87),wing(.31,1.34),wing(.83,1.52),wing(.64,1.02),gold);
    trim.metal.quad(wing(.04,.86),wing(.57,.83),wing(.48,.43),wing(.24,.31),gold);
    trim.metal.pole(wing(0,.98),wing(.171,1.31),.022,.012,gold,5);
    trim.metal.box(V,0,-.012,.1+(s+1)*.793,2.74,.012,.029,gold);
  }
  trim.metal.pole(V(0,-.014,.5),V(0,-.014,1.08),.03,.068,gold,8);
  for(let j=0;j<3;j++){
    b.jade.box(V,(j-1)*1.11,1.21,-55,.99,.04,1.39,0xfef3c7);
    for(let i=0;i<7;i++)b.jade.box(V,(j-1)*1.11+(i-3)*.11,1.251,-55,.031,.004,.98,i%3?0x362c2c:0xb53213);
  }
  finish(lid,trim,assets,low);model.add(lid);route.block('藏匣',0,0,-55,4.3,1.78,2.18);
  b.wood.box(V,0,-.41,-58.5,5.33,.407,3.1,0xc79458,2.6);
  // A windblown row of burning book stacks, out of the fighting lane.
  const stacks=new Batch();
  for(const side of both)for(let i=0;i<10;i++){
    const x=side*(4.47+1.16*(i%5)),y=Math.floor(i/5)*.8;
    b.wood.box(V,x,y,-58,1.15,.8,1.05,i%2?0xb59272:0xe6ba99);
    stacks.quad(V(x-1.24,y,-57.2),V(x+1.24,y,-57.2),V(x+1.24,y+4,-57.2),V(x-1.24,y+4,-57.2));
  }
  const fire=stacks.mesh('焚卷',new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{tick,noiseTex:{value:assets.grain},power:{value:1}},
    vertexShader:`varying vec2 q;varying float seed;void main(){q=uv;seed=position.x;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D noiseTex;uniform float tick,power;varying vec2 q;varying float seed;
      void main(){
        float h=q.y/max(.01,power);
        float n=texture2D(noiseTex,vec2(seed*.27,tick*-.82+q.y*.94)).r;
        float flame=1.-length(vec2(2.*q.x-1.+.19*sin(seed*6.+tick*6.)*h,h*.91))-.56*n;
        gl_FragColor=vec4(1.,.16+.55*flame,.02,smoothstep(.03,.59,flame)*power);
      }`
  }));
  model.add(fire);
  let wet=0;
  return (dt,stage)=>{
    wet=stage>=5?Math.min(1,wet+dt*.52):0;
    fire.visible=stage>=0&&wet<1;fire.material.uniforms.power.value=1-wet;
    lid.rotation.x=stage===6?Math.max(-1.57,lid.rotation.x-dt*2.5):0;
  };
}

function build(ctx){
  const {model,assets,tick,low,route}=ctx;
  const cliffs=buildCliffs(model,assets,tick,low);
  buildLibrary(model,assets,tick,low);
  const b=craft();
  for(const bounds of config.banks)bank(b,bounds,low);
  const tilt=bridge(ctx,b),records=archive(ctx,b);
  const winch=windingWheel(ctx,b,'卷索机',11.68,12.46,0);
  const sluice=windingWheel(ctx,b,'分水轮',-20,-27,PI/2);
  finish(model,b,assets,low);
  let extension=1,turn=0;
  return {
    update(dt,stage){
      cliffs.update(dt,stage);
      extension=stage<0?1:stage<2?0:Math.min(1,extension+dt/1.72);
      const t=T.MathUtils.smoothstep(extension,0,1);
      tilt(t);winch.rotation.z=t*tau;
      route.bridge(extension===1);
      turn=stage>=5?Math.min(1,turn+dt/1.47):0;
      sluice.rotation.z=-turn*PI*1.6;
      records(dt,stage);
    },dispose(){cliffs.dispose?.();}
  };
}
export function loadSpringValley({collisionMaterial}={}){
  return makeBattlefield(config,build,collisionMaterial);
}
