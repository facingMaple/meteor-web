import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
import {VERMILION_MAP} from './ferry-maps.js';
import {makeBattlefield,V,both,craft,finish} from './ferry-courts.js';
import {buildHalls} from './vermilion-halls.js';

const config={
  entry:VERMILION_MAP,palace:true,art:{sky:'jinhua/sunset',dragons:'karst/dragons'},
  banks:[[29,8,60,'午门前庭'],[29,-66,-8,'丹陛广场']],paths:[[0,7.4],[-20.4,4.2],[20.4,4.2]],
  landmarks:['午门','东鼓台','西鼓台','金水桥','丹陛'],
  starts:[[0,51],[-19,43],[18,38],[-13,25],[8,20],[10,-16],[-13,-22],[21,-35],[-19,-45],[4,-50]],
  sun:[-64,90,82],fog:[0xffddbb,.0049],menuCamera:{position:[-8,5.4,30],target:[2,13,-57]}
};
const {cos,sin,PI}=Math,tau=2*PI;
const brass=0xffc052,ox=0x712013,red=0xc33921,white=0xf8efd9,shadow=0x857974;

function sunrise({model,assets,tick}){
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{tick,panorama:{value:assets.sky},vapor:{value:assets.grain}},
    vertexShader:`varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w*.999998;}`,
    fragmentShader:`varying vec3 direction;uniform sampler2D panorama,vapor;uniform float tick;
      void main(){
        vec3 v=normalize(direction);
        float h=asin(clamp(v.y,-1.,1.));
        vec2 az=normalize(v.xz+vec2(.00001));
        vec2 uv=vec2(.48+.43*dot(az,vec2(.94,-.342)),.102+h*.803);
        float a=texture2D(vapor,v.xz*1.4+tick*vec2(.002,-.0009)).r;
        uv+=vec2(.025*sin(tick*.015),.024*a);
        uv.y=clamp(uv.y,.01,.99);
        vec3 c=texture2D(panorama,uv).rgb;
        float d=max(dot(v,normalize(vec3(-.71,.48,1.))),0.);
        c=mix(c,vec3(.084,.29,.54),smoothstep(.22,1.05,h)*.52);
        c=mix(c,vec3(.019,.063,.16),smoothstep(.88,1.45,h));
        c=mix(vec3(.98,.64,.37),c,smoothstep(-.11,.36,h));
        c+=vec3(1.,.59,.19)*(pow(d,18.)*.64+pow(d,284.)*1.17+pow(d,1500.)*2.);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(640,40,24),material);
  dome.name='晨曦';dome.frustumCulled=false;model.add(dome);
  const water=new T.Mesh(new T.PlaneGeometry(69,17),new T.ShaderMaterial({
    uniforms:material.uniforms,vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform sampler2D vapor;uniform float tick;
      void main(){
        float n=texture2D(vapor,p*vec2(.14,.61)+vec2(.042*tick,.088*tick)).r;
        float b=texture2D(vapor,p*.42-vec2(.013,.057)*tick).r;
        vec3 c=mix(vec3(.015,.098,.117),vec3(.18,.35,.39),n*b);
        c+=vec3(.98,.65,.24)*smoothstep(.96,1.44,n+b);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  water.position.y=-2.08;water.rotation.x=-PI/2;water.name='金水河';model.add(water);
}

function rail(b,p,w,count,low){
  const step=w/count;
  b.stone.box(p,0,-.23,0,w,.51,.42,0xe6d7bf,2.6);
  b.stone.box(p,0,.96,0,w,.16,.257,white,2.1);
  for(let i=0;i<=count;i++){
    const x=-w/2+i*step;
    b.stone.box(p,x,.071,0,.38,1.277,.38,white);
    b.jade.box(p,x,1.25,0,.43,.108,.43,0xe4dfcf);
    b.stone.pole(p(x,1.35,0),p(x,1.58,0),.18,.24,0xede5da,7);
    b.stone.pole(p(x,1.58,0),p(x,1.77,0),.24,.06,0xfffceb,7);
    if(i===count)break;
    b.stone.box(p,x+step/2,.28,0,step-.28,.48,.19,0xc1b5a3);
    if(!low){
      for(const k of [.24,.76])b.jade.box(p,x+step*k,.75,0,.092,.24,.092,white);
      for(const k of both){
        b.stone.box(p,x+step/2,.34,.097*k,step-.67,.323,.046,white);
        b.metal.pole(p(x+step/2,.51,.109*k),p(x+step/2,.51,.138*k),.143,.092,0xb38c50,8);
      }
    }
  }
}

function bridges({model,assets,low,config},b){
  const stone=new Batch(),dragons=new Batch();
  for(const [r,a,c] of config.banks){
    const s=Math.sign(a);
    b.stone.box(V,0,-3.5,(a+c)/2,2*r,3.465,c-a,0xa9a199,3.7);
    for(const k of both){
      rail(b,frame(k*11.8,0,8*s,0),8.8,4,low);
      rail(b,frame(k*26.8,0,8*s,0),4.4,2,low);
      rail(b,frame(k*29,0,(a+c)/2,PI/2),c-a,18,low);
    }
  }
  for(const [x,w] of config.paths){
    const p=frame(x,0,0,0);
    for(const k of both){
      rail(b,frame(x+k*w,0,0,PI/2),16,7,low);
      for(let i=0;i<28;i++){
        const arch=(j,h)=>p(w*k,-.52-2.61*(1-cos((j/28-.5)*PI))+h,(j/28-.5)*15.99);
        const cap=j=>p(w*k,-.02,(j/28-.5)*15.99);
        stone.quad(cap(i),cap(i+1),arch(i+1,0),arch(i,0),0xaca59d);
        stone.quad(arch(i,0),arch(i+1,0),arch(i+1,-.31),arch(i,-.31),white);
      }
    }
    for(let i=0;i<12;i++){
      const z=(i-5.5)*16/12;
      for(const k of both)b.stone.box(p,k*w*.5,-.29,z,w-.016,.287,1.32,i%3?0xe4d8bc:0xd1c9b8,3.39);
    }
    if(!x){
      for(let i=-1;i<2;i++){
        const z=i*5.28;
        dragons.quad(p(-2.61,.016,z+2.61),p(2.61,.016,z+2.61),p(2.61,.016,z-2.61),p(-2.61,.016,z-2.61));
      }
      for(const k of both)b.metal.box(p,k*2.69,0,0,.092,.018,16,brass);
    }
  }
  const spans=stone.mesh('金水三桥 · 石券',new T.MeshStandardMaterial({map:assets.grain,side:T.DoubleSide,vertexColors:true}));
  const scales=dragons.mesh('云龙御道',new T.MeshStandardMaterial({map:assets.dragons,bumpMap:assets.dragons,bumpScale:.095,roughness:.55}));
  scales.receiveShadow=spans.receiveShadow=true;model.add(spans,scales);
}

// Marble columns with helical relief, openwork cloud wings and gilded peaks.
function pillar(b,x,z,low){
  const p=frame(x,0,z,0),n=low?25:64;
  b.stone.box(p,0,0,0,2.48,.34,2.48,white);
  for(const [y,h,r,t,color] of [[.34,.47,1.18,.89,white],[.81,.15,1,1,shadow],[.96,.46,.93,.68,white],
    [1.42,10.69,.65,.57,0xeee4d4],[12.11,.33,.7,1.17,white],[12.44,.26,1.34,1.31,white]])
    b.stone.pole(p(0,y,0),p(0,y+h,0),r,t,color,12);
  const point=i=>p(.606*cos(i*5*PI/n),1.5+8.4*i/n,.606*sin(i*5*PI/n));
  for(let i=0;i<n;i++)b.jade.pole(point(i),point(i+1),.151,.16,0xd8cbb6,6);
  for(const y of [1.06,2.07,9.72,11.71,12.55])b.metal.pole(p(0,y,0),p(0,y+.11,0),.73,.73,brass,10);
  for(const s of both){
    const cloud=j=>p(s*(.32+j*.146),10.46+.062*j+.4*cos(j*.53),0);
    for(let j=0;j<15;j++)b.jade.pole(cloud(j),cloud(j+1),.42-j*.018,.402-j*.018,white,7);
    b.stone.pole(p(1.15*s,10.31,0),p(1.15*s,11.24,0),.5,.31,white,8);
  }
  b.metal.pole(p(0,12.7,0),p(0,13.53,0),.35,.583,brass,10);
  b.metal.pole(p(0,13.53,0),p(0,14.73,0),.583,.011,brass,10);
}

// Paint at a fixed design resolution so the strokes survive texture downsampling.
function silk(low,paint){
  if(typeof document==='undefined'||!document.createElement)return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=low?512:1024;
  const c=canvas.getContext?.('2d');
  if(!c)return null;
  c.scale(canvas.width/1024,canvas.height/1024);
  const dye=c.createRadialGradient(440,405,30,512,512,584);
  dye.addColorStop(0,'#fceac3');dye.addColorStop(.71,'#eed8a8');dye.addColorStop(1,'#c79961');
  c.fillStyle=dye;c.fillRect(0,0,1024,1024);
  for(let i=0;i<8200;i++){
    c.fillStyle=i%3?'#53200b0a':'#ffffff25';
    c.fillRect((i*43)%1024,(i*317+(i>>4))%1024,3+i%24,1+i%2);
  }
  paint(c);
  const t=new T.CanvasTexture(canvas);
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=low?2:6;
  return t;
}

function drumSkin(c){
  c.translate(512,512);
  const cinnabar='#952818',gold='#e9b557',ink='#3c2220';
  function circle(r,color,width=0){
    c.beginPath();c.arc(0,0,r,0,tau);
    if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke();}
    else{c.fillStyle=color;c.fill();}
  }
  circle(491,ink,37);circle(505,gold,5);circle(477,gold,3);
  circle(451,cinnabar,11);circle(437,cinnabar,3);
  // Eight flame-shaped clouds circle the central brass sun.
  for(let i=0;i<8;i++){
    c.rotate(PI/4);
    c.beginPath();c.moveTo(-35,-179);
    c.bezierCurveTo(-253,-338,25,-447,136,-370);
    c.bezierCurveTo(24,-372,-17,-297,81,-278);
    c.bezierCurveTo(-22,-216,-131,-332,9,-356);
    c.bezierCurveTo(-127,-333,-85,-246,-35,-179);
    c.fillStyle=cinnabar;c.fill();
    c.lineWidth=4;c.strokeStyle='#b2813b';c.stroke();
    c.beginPath();c.arc(37,-221,17,0,tau);c.fill();
    for(let j=0;j<8;j++){
      c.rotate(tau/64);c.fillStyle=gold;c.fillRect(-5,-498,10,13);
    }
    c.rotate(-PI/4);
  }
  circle(166,ink);circle(154,gold);circle(147,cinnabar);circle(128,gold,3);c.fillStyle=gold;
  for(let i=0;i<12;i++){
    c.rotate(PI/6);c.beginPath();c.moveTo(0,-113);
    c.quadraticCurveTo(35,-81,0,-24);c.quadraticCurveTo(-35,-81,0,-113);c.fill();
  }
  circle(22,gold);
}

// The same boat number and signature appear in each column of both scrolls.
const boatMarks='子丑寅卯辰巳午未申酉戌亥';
const suppliers=['鲁七','吴三','赵成','沈阿福','周平','罗青','夏九','何安','曹德','韩百舟','纪云生','陈二'];
function docket(c,title,treasury){
  const ink=treasury?'#81291d':'#1d4048';
  c.strokeStyle=ink;c.lineWidth=15;c.strokeRect(19,12,986,1000);
  c.lineWidth=3;c.strokeRect(35,26,954,972);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;
  c.font='bold 110px "STKaiti","Kaiti SC","KaiTi",serif';
  [...title].forEach((a,i)=>c.fillText(a,278+156*i,106));
  c.fillRect(59,177,906,5);c.fillRect(59,189,906,2);
  c.font='bold 53px "Songti SC",serif';
  c.fillText(treasury?'解药十二船尽扣内库':'龙关起运解药十二船',512,240);
  for(const [i,name] of suppliers.entries()){
    const x=930-i*76;
    c.strokeStyle='#8a663a95';c.lineWidth=2;c.strokeRect(x-38,288,76,666);
    c.fillStyle=ink;c.fillRect(x-38,288,76,65);
    c.font='bold 33px "Songti SC",serif';c.fillStyle='#fce4b1';
    c.fillText(boatMarks[i]+'号',x,322);
    c.font='bold 47px "STKaiti","Kaiti SC","KaiTi",serif';c.fillStyle='#311e17';
    [...name].forEach((ch,j)=>c.fillText(ch,x,406+j*56));
    c.font='42px "Songti SC",serif';
    [...(treasury?'全数封存':'解药一船')].forEach((ch,j)=>c.fillText(ch,x,602+j*52));
    c.save();c.translate(x,868);c.rotate(.1*sin(i*4));
    c.fillStyle=ink;c.fillRect(-31,-39,62,78);
    c.lineWidth=2;c.strokeStyle='#fce4b1';c.strokeRect(-27,-35,54,70);
    c.fillStyle='#fce4b1';c.font='bold 42px serif';c.fillText(treasury?'封':'运',0,0);c.restore();
  }
}

function drum({model,assets,low,route},b,side,skin){
  const x=side*16,z=12,p=frame(x,0,z,0),name=side===1?'东登闻鼓':'西登闻鼓';
  b.jade.box(p,0,5.31,0,5.63,.27,.32,red);
  for(const k of both){
    b.jade.box(p,2.56*k,.32,0,.336,5.31,.39,ox);
    b.metal.box(p,2.56*k,5.62,0,.49,.31,.61,brass);
    b.wood.box(p,2.44*k,2.52,0,.62,.43,.54,ox);
    for(const y of [.45,2.35,2.94,5.15])b.metal.box(p,k*2.56,y,0,.39,.11,.46,brass);
    const grip=p(2.67*k,1.57,.82),tip=p(2.17*k,3.07,1.09);
    b.wood.pole(grip,tip,.047,.057,0xffd09b,8);
    b.jade.pole(tip,p(2.05*k,3.39,1.14),.18,.15,red,10);
    b.metal.pole(tip,p(2.14*k,3.15,1.1),.183,.176,brass,10);
    b.metal.pole(p(2.56*k,5.9,0),p(2.56*k,6.62,0),.23,.02,brass);
    b.wood.pole(p(2.56*k,.48,1.14),p(2.56*k,2.41,0),.13,.13,red,6);
  }
  b.stone.box(p,0,0,0,6.16,.42,2.74,0xeee1cc,2.33);
  const shells=new T.Group(),drum=craft(),n=low?24:40;
  shells.position.set(x,2.79,z);shells.name=name;
  const point=(i,r,d)=>V(r*cos(i*tau/n),r*sin(i*tau/n),d);
  for(const k of both){
    for(let i=0;i<n;i++){
      const band=(r,u,a,c,tint)=>drum.jade.quad(point(i,r,a*k),point(i+1,r,a*k),point(i+1,u,c*k),point(i,u,c*k),tint);
      band(2.26,1.98,0,.99,i%2?red:0xa31609);
      band(1.98,1.81,.99,1.03,ox);
      band(1.81,0,1.03,1.03,0xfae3b4);
      band(1.81,1.77,1.044,1.044,brass);
      drum.metal.pole(point(i,1.893,1.02*k),point(i,1.893,1.134*k),.075,.05,brass,6);
    }
  }
  if(skin)for(const k of both){
    const face=new T.Mesh(new T.CircleGeometry(1.786,n),new T.MeshStandardMaterial({map:skin,roughness:.84}));
    face.rotation.y=k>0?0:PI;face.position.z=1.042*k;face.receiveShadow=true;shells.add(face);
  }
  finish(shells,drum,assets,low);model.add(shells);
  route.block(name+'台',x,0,z,5.91,5.77,2.44);
  const light=new T.PointLight(0xff982d,0,10);light.position.set(x,2.8,z+2.64);model.add(light);
  const threshold=side>0?2:3;
  let age=0;
  return (dt,stage)=>{
    age=stage>=threshold?age+dt:0;
    shells.rotation.x=-.32*sin(age*10)*Math.exp(-age*2.4);
    light.intensity=stage<threshold?0:14+124*Math.exp(-age*3.1);
  };
}

// The shipping manifest and the palace register unroll together at the last marker.
function memorial({model,assets,low,route},b){
  const scrolls=[];
  for(const k of both){
    const x=2.07*k,p=frame(x,0,-63.3,0);
    b.wood.box(p,0,0,0,4.11,1.07,1.93,0xdcbc97,1.5);
    b.jade.box(p,0,1.05,0,4.13,.22,2.1,ox);
    b.metal.box(p,0,1.21,0,4.15,.06,2.15,brass);
    for(const side of both)b.jade.box(p,1.66*side,1.22,-.76,.134,4.36,.134,ox);
    b.metal.pole(p(-1.96,5.53,-.75),p(1.96,5.53,-.75),.128,.128,brass,8);
    const g=new T.Group(),page=craft();
    g.name=k===1?'内库药簿':'龙关运单';g.position.copy(p(0,5.47,-.74));
    const paper=new T.Mesh(new T.PlaneGeometry(3.15,3.84),new T.MeshStandardMaterial({
      map:silk(low,c=>docket(c,g.name,k>0)),side:T.DoubleSide,roughness:.93
    }));
    paper.position.y=-1.92;g.add(paper);
    for(const side of both)page.metal.box(V,side*1.593,-3.84,0,.044,3.84,.035,brass);
    finish(g,page,assets,low);model.add(g);
    const roller=new T.Mesh(new T.CylinderGeometry(.138,.138,3.67,12),new T.MeshStandardMaterial({color:brass,metalness:.4}));
    roller.rotation.z=PI/2;roller.position.copy(g.position);model.add(roller);
    scrolls.push({g,roller,k});
  }
  route.block('呈文案',0,0,-63.3,8.18,1.34,2.16);
  let age=0;
  return (dt,stage)=>{
    age=stage===6?age+dt:0;
    for(const {g,roller,k} of scrolls){
      g.scale.y=T.MathUtils.smoothstep(age,k>0?.45:0,1.61);
      g.visible=g.scale.y>0;roller.position.y=g.position.y-3.84*g.scale.y;
    }
  };
}


function build(ctx){
  const {model,assets,tick,low,route}=ctx;
  sunrise(ctx);buildHalls(model,assets,tick,low);
  const b=craft();
  bridges(ctx,b);
  for(const k of both)for(const s of both){
    pillar(b,10.47*k,s*9.32,low);
    route.block('白玉华表',10.47*k,0,s*9.32,2.25,13.37,2.25);
  }
  const skin=silk(low,drumSkin);
  const east=drum(ctx,b,1,skin),west=drum(ctx,b,-1,skin),display=memorial(ctx,b);
  finish(model,b,assets,low);
  return {update(dt,stage){east(dt,stage);west(dt,stage);display(dt,stage);}};
}

export function loadVermilionCourt({collisionMaterial}={}){
  return makeBattlefield(config,build,collisionMaterial);
}
