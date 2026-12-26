import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const {cos,sin,PI}=Math;

const dawn=`
  uniform sampler2D vault;
  vec3 horizon(vec3 d){
    float yaw=atan(d.x,-d.z)-.64;
    float elevation=asin(clamp(d.y,-1.,1.));
    vec2 uv=vec2(.5+.304*asin(sin(yaw)),.27+elevation*1.31);
    vec3 cloud=texture2D(vault,clamp(uv,vec2(.001),vec2(.999))).rgb;
    vec3 cool=cloud*vec3(.15,.39,.84)+vec3(.013,.073,.155);
    float haze=smoothstep(-.07,.11,elevation);
    float sun=pow(max(dot(d,normalize(vec3(.427,.11,-1.))),0.),9.);
    vec3 col=mix(cool,cloud*vec3(1.2,.82,.74),sun);
    col=mix(vec3(.44,.566,.71),col,haze);
    col=mix(col,vec3(.014,.068,.17),smoothstep(.42,.87,elevation));
    return col;
  }`;
function bay(parent,assets,time,low){
  const sky=new T.Mesh(new T.SphereGeometry(620,32,20),new T.ShaderMaterial({
    side:T.BackSide,toneMapped:false,depthWrite:false,
    uniforms:{vault:{value:assets.sky}},
    vertexShader:`varying vec3 d;
      void main(){
        d=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d,1.);
        gl_Position.z=.99999*gl_Position.w;
      }`,
    fragmentShader:dawn+`
      varying vec3 d;
      void main(){
        gl_FragColor=vec4(horizon(normalize(d)),1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='听潮悬寺 · 晨曦';sky.frustumCulled=false;sky.renderOrder=-10;
  const sea=new T.Mesh(new T.PlaneGeometry(1120,1120),new T.ShaderMaterial({
    uniforms:{vault:{value:assets.sky},grain:{value:assets.grain},time},
    vertexShader:`varying vec3 xyz;
      void main(){
        xyz=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(xyz,1.);
      }`,
    fragmentShader:dawn+`
      varying vec3 xyz;
      uniform float time;uniform sampler2D grain;
      void main(){
        vec2 p=xyz.xz;
        vec3 v=normalize(xyz-cameraPosition);
        vec2 uv=p*vec2(.015,.042);
        vec2 wave=texture2D(grain,uv+time*vec2(.003,.009)).rg-.37;
        wave+=texture2D(grain,uv*vec2(-2.,2.6)-time*.017).gb-.36;
        vec3 normal=normalize(vec3(.35*wave.x,1.,wave.y*.54+.049*sin(uv.y*60.+time)));
        vec3 reflected=reflect(v,normal);
        vec3 sky=horizon(reflected);
        float w=pow(max(0.,dot(reflected,normalize(vec3(.427,.11,-1.)))),255.);
        vec3 col=mix(vec3(.009,.107,.132),sky,.17+.6*pow(1.-abs(v.y),4.))+vec3(1.,.66,.24)*w*1.8;
        col=mix(col,vec3(.44,.566,.71),smoothstep(17.,236.,length(xyz-cameraPosition)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  sea.position.y=-3.11;sea.rotation.x=-PI/2;sea.name='听潮悬寺 · 沧海';
  parent.add(sky,sea);
  const spray=new Batch();
  for(let i=0;i<(low?9:18);i++){
    const z=-89+i*9.13,h=-1.3+sin(i*1.43)*3;
    spray.quad(V(-108,h-1,z),V(108,h-1,z),V(108,h+6,z),V(-108,h+6,z));
  }
  const mist=spray.mesh('听潮悬寺 · 海烟',new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{cloud:{value:assets.grain},time},
    vertexShader:`varying vec3 pos;varying vec2 st;
      void main(){
        pos=position;st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`uniform sampler2D cloud;uniform float time;varying vec3 pos;varying vec2 st;
      void main(){
        float n=texture2D(cloud,vec2(pos.x*.014+time*.005,pos.z*.67+pos.y*.052)).r;
        float edge=smoothstep(.02,.42,st.y)*(1.-smoothstep(.51,.96,st.y));
        float far=smoothstep(14.,43.,distance(cameraPosition,pos));
        gl_FragColor=vec4(.61,.78,.93,edge*far*(.062+.124*n));
      }`
  }));
  parent.add(mist);
}

export function backdrop(parent,assets,time,low){
  bay(parent,assets,time,low);
  let seed=9112;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const bank=new Batch(),bough=new Batch(),leaves=new Batch();
  function peak(x,z,r,h){
    const sectors=low?7:14;
    const mask=Array.from({length:sectors},()=>.64+.44*rnd());
    const point=(i,j)=>{
      const t=i*2*PI/sectors;
      const radius=r*mask[i%sectors]*[1.3,1,.85,.77,.48,.28,0][j];
      const rr=radius*(.9+.24*sin(i%sectors*34+j*1.76));
      return V(x+rr*cos(t)+j*r*.044,-6+(h+6)*([0,.18,.34,.69,.87,.98,1][j]+.046*cos(t*3+j)),z+rr*.76*sin(t));
    };
    for(let i=0;i<sectors;i++)for(let j=0;j<6;j++){
      const c=j>3?0x908886:0x646573;
      bank.patch(point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),c,i*r*.052,j*h*.012,(i+1)*r*.052,(j+1)*h*.012);
    }
  }
  function windPine(x,y,z,h){
    const flip=x<0?1:-1;
    const branch=(a,b,r,s)=>bough.pole(a,b,r*h,s*h,0x3a2724,5);
    for(let k=0;k<5;k++){
      const pt=t=>V(x+flip*h*t*t*.32,y+h*t,z+.132*h*sin(4*t));
      branch(pt(k/5),pt(k/5+.2),.048-k*.008,.039-k*.008);
    }
    for(let i=0;i<10;i++){
      const t=i*1.73,r=h*.45*(1-i*.062);
      const a=V(x+.09*flip*h,y+(.29+.068*i)*h,z);
      const b=a.clone().add(V((cos(t)+.44*flip)*r,h*.115,r*sin(t)));
      branch(a,b,.013,.003);
      for(let j=0;j<(low?4:9);j++){
        const ang=rnd()*PI,x=b.x+r*(rnd()-.5),y=b.y+r*.35*rnd(),z=b.z+r*(rnd()-.5),w=r*(.57+rnd()*.31);
        const p=(u,v)=>V(x+w*cos(ang)*u,y+w*.36*v,z+w*sin(ang)*u);
        leaves.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),j%2?0x63676c:0x7ca0ae);
      }
    }
  }
  for(let i=0;i<33;i++){
    const a=i*2*PI/33, r=84+rnd()*82;
    const x=sin(a)*r,z=-cos(a)*r;
    if(z<-20&&Math.abs(x)<46)continue;
    const h=8+rnd()*26;
    peak(x,z,10+rnd()*12,h);
    for(let j=0;j<(low?2:4);j++)peak(x+23*sin(2+j*1.6),z+13*cos(j*1.6),8+rnd()*7,h*(.28+.54*rnd()));
    if(z<-50)for(let j=0;j<(low?2:5);j++)peak(x*.73+12*sin(j),z*.7+9*cos(j),11+rnd()*9,1+h*rnd()*.43);
  }
  for(const a of [-1,1]){
    for(let i=0;i<19;i++){
      const z=i*5.7-53,x=a*(32+rnd()*9),r=6+rnd()*8;
      const h=(a===1?.72:1)*(1+rnd()*23+11*sin(.19*z));
      peak(x,z,r,Math.max(2,h));
      for(let j=0;j<(low?2:4);j++)peak(x-a*(6+2*sin(j)),z+6*cos(j),2+rnd()*2.7,Math.max(2,h*(.45+rnd()*.61)));
    }
    for(const [x,z,h] of [[27,-39,10],[29,-21,8],[30,-13,19],[27,4,8],[25,17,6],[18,30,8],[22,44,12]]){
      peak(x*a,z,5.9,h);
      windPine(a*x,h-.81,z,6+4*rnd());
    }
  }
  for(const a of [-1,1]){
    for(const [x,z,y,r] of [[39,-13,12.5,13],[32,-44,2.4,10],[27,7,.7,13],[27,-21,.7,9.6]]){
      peak(x*a,z,r,y);
      if(y>2)windPine(x*a,z+5,y-.65,5);
    }
    for(let j=0;j<11;j++){
      const z=-62+rnd()*6,x=(17+rnd()*20)*a,h=rnd()*12;
      peak(x,z,2+rnd()*4,h);
      if(j%3===0)windPine(x,h-.4,z,4.7);
    }
  }
  const cliffs=bank.mesh('听潮悬寺 · 海蚀岸壁',new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,map:assets.schist,roughness:.89}));
  cliffs.material.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 cliffPos;\n'+s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncliffPos=position;');
    s.fragmentShader='varying vec3 cliffPos;\n'+s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 st=vec2(dot(cliffPos.xz,vec2(.063,.072))+cliffPos.y*.023,cliffPos.y*.047-cliffPos.x*.028);
        vec3 lichen=texture2D(map,st).rgb;
        vec3 ridges=texture2D(map,st*vec2(3.6,1.87)).rgb;
        diffuseColor.rgb*=lichen*2.4+ridges*.75;
        diffuseColor.rgb+=vec3(.021,.062,.033)*smoothstep(.5,.74,lichen.r+ridges.g);
      `)
      .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
        float high=1.-smoothstep(-2.,12.,cliffPos.y);
        float layer=smoothstep(37.,204.,vFogDepth);
        vec3 mist=mix(vec3(.4,.537,.721),vec3(.73,.794,.87),high);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,min(1.,layer*.87+.33*high));
        #endif
      `);
  };
  const trunks=bough.mesh('听潮悬寺 · 松根',new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
  const crowns=leaves.mesh('听潮悬寺 · 迎客松',new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:assets.leaves,alphaTest:.37}));
  parent.add(cliffs,trunks,crowns);
  // Distant gulls skim the pass in two loose chevrons.
  const flock=new Batch();
  for(let i=0;i<12;i++){
    const y=10+sin(i*19)*2+i*.47,z=-78+sin(i*6.93)*6,x=i*2.28-21;
    for(const a of [-1,1]){
      const p=(u,h,d)=>V(x+a*u,y+h,z+d);
      flock.quad(p(0,0,0),p(.63,.37,.08),p(.63,.37,-.17),p(0,0,-.39));
      flock.quad(p(.63,.37,.08),p(1.18,.21,-.21),p(1.15,.21,-.29),p(.63,.37,-.17));
    }
  }
  const gulls=flock.mesh('听潮悬寺 · 海鸥',new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{time},
    vertexShader:`uniform float time;
      void main(){
        vec3 p=position;
        p.x+=54.*sin(time*.069);
        p.y+=sin(p.x*1.17+time)*.49;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.28,.34,.41,1.);}`
  }));
  gulls.frustumCulled=false;parent.add(gulls);
}

export function flares(points,time){
  const halo=new T.Points(new T.BufferGeometry().setFromPoints(points),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{time},
    vertexShader:`uniform float time;varying float fade;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        fade=(.89+.11*sin(position.x*10.+time*2.))*smoothstep(1.7,4.,-p.z)*(1.-smoothstep(38.,81.,-p.z));
        gl_PointSize=clamp(1840./max(1.,-p.z),1.,232.);
        p.z+=position.y>4.?1.05:.58;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying float fade;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.42,.095,fade*(.31*exp(-d*8.)+.51*exp(-d*21.))*(1.-smoothstep(.27,.5,d)));
      }`
  }));
  halo.name='听潮悬寺 · 隔雾灯晕';return halo;
}
