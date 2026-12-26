import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,PI,pow}=Math, TAU=PI*2;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const ink=0x27191b, timber=0x774130, red=0x882f23, lacquer=0x521b19;
const gilt=0xe6b267, aged=0xb17634, dark=0x402d26, green=0x285457;
const stone=0x84909a, black=0x142028, lamp=0xffb456;
const signs=[-1,1];

export function workshops(){
  return {wood:new Batch(),iron:new Batch(),tile:new Batch(),stone:new Batch(),
    light:new Batch(),fabric:new Batch(),cloth:new Batch(),carving:new Batch(),lights:[]};
}

// Separate ridge, canted hips and individually curved eaves. Roof bays are
// assembled in local coordinates so that a hall can also face the sea.
function eave(w,P,y,W,D,H,detail){
  const {tile,iron,wood}=w;
  const neck=Math.max(.17,W-D), ribs=detail?9:4, steps=detail?5:3;
  const ridge=(x,f)=>P(x,y+f,0);
  wood.box(P,0,y-.19,0,W*1.51,.41,D*1.57,lacquer);
  iron.box(P,0,y-.25,0,W*1.55,.105,D*1.61,aged);
  for(let j=0;j<4;j++){
    const end=(j%2)===1,sgn=j<2?1:-1;
    const p=(u,t,h=0)=>{
      const edge=pow(Math.abs(u),4)*(.065+.23*t*t);
      const a=(1-t)*(1-t)+edge;
      return end ? P(sgn*(neck+D*t),y+H*a+h,-sgn*u*D*t)
        : P(sgn*u*(neck+D*t),y+H*a+h,sgn*t*D);
    };
    const span=end?D:W;
    const n=detail?Math.ceil(span*2/.53):ribs;
    for(let i=0;i<n;i++){
      const a=i*2/n-1,b=(i+1)*2/n-1;
      for(let k=0;k<steps;k++){
        const r=k/steps,s=(k+1)/steps;
        tile.patch(p(a,r),p(b,r),p(b,s),p(a,s),0xa5c7d2,i*.18,r*D*.23,(i+1)*.18,s*D*.23);
        if(detail&&(!end||k>2)&&i%2===0)iron.pole(p(a,r),p(a,s),.052,.059,0x435158,4);
      }
      for(const [lo,hi,color] of [[-.38,-.16,lacquer],[-.16,-.10,aged],[-.10,0,green]])
        wood.quad(p(a,1,lo),p(b,1,lo),p(b,1,hi),p(a,1,hi),color);
      if(detail)iron.pole(p(a,.73,-.31),p(a,1.013,-.24),.115,.093,i%4?0x40251b:gilt,5);
      for(const k of [0,1])iron.pole(p(a,1.001,k?-.31:.013),p(b,1.001,k?-.31:.013),.048,.048,k?aged:gilt,4);
    }
    const path=t=>p(1,t,.17+H*.24*pow(t,9));
    for(let k=0;k<ribs;k++)iron.pole(path(k/ribs),path((k+1)/ribs),.19,.16,aged,6);
    iron.pole(path(1),p(1.028,1.05,H*.41+.1),.17,.01,gilt,6);
  }
  iron.pole(ridge(-neck,H+.22),ridge(neck,H+.22),.27,.27,aged,8);
  for(const a of signs)for(let i=0;i<4;i++){
    const tip=t=>ridge(a*(neck+.37*t),H+.09+.91*t*t);
    iron.pole(tip(i/4),tip((i+1)/4),.33-i*.072,.23-i*.064,gilt,6);
  }
}

function light(w,P,x,y,z,r,height){
  const {iron,light,wood}=w;
  const p=(i,h,d)=>P(x+r*d*cos(i*PI/4),y+r*h,z+r*d*sin(i*PI/4));
  iron.pole(P(x,y+r,z),P(x,y+height,z),.024,.024,dark,4);
  for(let i=0;i<8;i++){
    for(const a of signs){
      light.quad(p(i,0,1),p(i+1,0,1),p(i+1,a*.89,.79),p(i,a*.89,.79),lamp);
      light.quad(p(i,a*.89,.79),p(i+1,a*.89,.79),p(i+1,a*1.14,.49),p(i,a*1.14,.49),0xff7028);
      iron.quad(p(i,a*1.13,.58),p(i+1,a*1.13,.58),p(i+1,a*1.28,.47),p(i,a*1.28,.47),aged);
      iron.pole(p(i,0,1.01),p(i,a*.93,.79),r*.031,r*.028,dark,3);
    }
  }
  wood.pole(p(0,-1.15,0),p(0,-2.22,0),.052,.11,red,5);
  w.lights.push(P(x,y,z));
}

// Brocade strips are split into horizontal bands for the wind shader. The
// top row is pinned to a brass staff, the lower corners are free to twist.
function silk(w,P,x,y,z,width,h,sgn){
  const {fabric,iron}=w;
  iron.pole(P(x-width*.69,y,z),P(x+width*.69,y,z),.051,.051,gilt);
  const bands=[[-1,-.944,red],[-.944,-.909,gilt],[-.909,-.86,red],[-.86,-.842,aged],
    [-.842,.842,red],[.842,.86,aged],[.86,.909,red],[.909,.944,gilt],[.944,1,red]];
  const pt=(u,v,offset=0)=>P(x+width*u*.5+v*v*.63*sgn,y-h*v,z+v*.15*sin(4*u)+offset);
  for(let i=0;i<16;i++){
    const a=i/16,b=a+1/16;
    for(const [l,r,c] of bands){
      fabric.patch(pt(l,a),pt(r,a),pt(r,b),pt(l,b),i===1||i===14?aged:c,l,a,r,b);
    }
  }

}

function post(w,P,x,z,h,r,detail){
  const {wood,iron,stone:base}=w,p=y=>P(x,y,z);
  base.box(P,x,0,z,r*2.83,.34,r*2.83,stone,3);
  base.pole(p(.34),p(.67),1.49*r,1.21*r,0xacafaf,8);
  wood.pole(p(.56),p(h),r,r*.91,red,detail?12:7,[0,h/4]);
  for(const y of [.64,1.33,h-.82,h-1.43]){
    iron.pole(p(y),p(y+.182),r*1.043,r*1.043,aged,9);
    if(detail)iron.pole(p(y+.058),p(y+.129),r*1.059,r*1.059,gilt,9);
  }
  for(let i=0;i<3;i++){
    const l=r*(2.7+i*1.27),t=r*1.8,y=h-.62+i*.3;
    wood.box(P,x,y,z,l,.31,t,i===1?green:red);
    wood.box(P,x,y+.14,z,t,.19,l,lacquer);
    if(detail)iron.box(P,x,y+.11,z,l+.01,.046,t+.04,aged);
  }
}

function lattice(w,P,x,y,z,width,h,detail){
  const {light,wood,iron}=w;
  const bar=(u,v,b,t,c)=>wood.box(P,x+u,y+v,z+.09,b,t,.22,c);
  const paper=(u,v)=>P(x+u,y+v,z);
  light.quad(paper(-width/2,0),paper(width/2,0),paper(width/2,h),paper(-width/2,h),0xd6814b);
  for(let i=-3;i<=3;i++)bar(width*i/6,0,.11,h,ink);
  for(const s of signs)bar(width*.49*s,0,.19,h,lacquer);
  for(const t of [0,.17,.8,.985])bar(0,t*h,width,.105,ink);
  if(detail)for(let i=0;i<6;i++){
    const c=width*(i-2.5)/6;
    const p=k=>P(x+c+width/12*cos(k*PI/2),y+h*(.49+.31*sin(k*PI/2)),z+.04);
    for(let k=0;k<4;k++)iron.pole(p(k),p(k+1),.063,.063,black,4);
  }
}

export function hall(w,P,W,D,h,detail){
  const {wood,iron,stone:base}=w;
  base.box(P,0,-6,0,W*2-.92,6.39,D*2-.92,stone,3.2);
  wood.box(P,0,.39,0,1.56*W,h-.31,D*1.42,lacquer,6.3);
  const n=Math.max(2,Math.round(W/3.9)),span=W*1.55/n;
  for(let i=0;i<=n;i++){
    const x=(i-n*.5)*span;
    post(w,P,x,D*.851,h,.29,false);
    if(i<n){
      lattice(w,P,x+span/2,h*.23,D*.715,span*.89,h*.57,detail);
      if(detail||i%2===0)light(w,P,x+span*.5,h*.738,D*.94,.38,h*.245);
    }
  }
  for(const y of [h*.17,h*.84,h-.6]){
    wood.box(P,0,y,D*.71,1.6*W,.32,.48,red);
    iron.box(P,0,y+.097,D*.71,1.61*W,.045,.5,aged);
  }
  eave(w,P,h+.4,W,D,h*.414,detail);
}

export function pagoda(w,x,y,z,width,floors,rotation){
  for(let i=0;i<floors;i++){
    const P=frame(x,y,z,rotation),r=width-i*.54,h=i===0?6.2:3.95;
    w.wood.box(P,0,-1,0,r*1.22,h+1,r*1.22,lacquer,5);
    for(let k=0;k<4;k++){
      const face=frame(x,y,z,rotation+PI*k/2);
      const panel=(u,v)=>face(u*r,v,r*.613);
      w.light.quad(panel(-.58,h*.33),panel(.58,h*.33),panel(.58,h*.67),panel(-.58,h*.67),0xff9941);
      for(let j=-3;j<=3;j++)w.wood.box(face,r*j*.177,h*.29,r*.618,.13,h*.42,.11,ink);
      w.iron.box(face,0,h*.17,r*.62,r*1.27,.12,.2,aged);
    }
    eave(w,P,h,r,r,1.5,false);y+=h+1;
  }
  w.iron.pole(V(x,y,z),V(x,y+6,z),.42,.04,gilt,7);
  for(let k=0;k<5;k++)w.iron.pole(V(x,y+1+k*.72,z),V(x,y+1.5+k*.72,z),1.21-.18*k,.23,aged);
}

export function bellHouse(w,low){
  const P=frame(0,0,-10,0);
  const {wood,iron,carving}=w;
  for(const s of signs){
    const F=frame(0,0,-10,s<0?PI:0);
    for(const a of signs){
      post(w,F,a*8.56,3.2,13.1,.814,true);
      wood.pole(F(8.56*a,8.86,3.2),F(a*4.19,12.77,3.2),.37,.41,lacquer,7);
      iron.pole(F(8.56*a,8.5,3.26),F(a*3.54,12.81,3.26),.085,.099,gilt,5);
      silk(w,F,a*10.13,13.66,5.08,1.94,9.68,a);
      light(w,F,a*7.28,9.22,3.9,.67,4.43);
      light(w,F,a*5.05,11,3.91,.47,2.65);
      light(w,F,a*12.31,11.37,5.01,.61,2.56);
      for(let i=0;i<3;i++){
        const length=2.74+i*.61;
        wood.box(F,a*8.56,11.25+i*.54,3.21,length,.49,1.83,i===1?green:lacquer);
        iron.box(F,a*8.56,11.33+i*.54,3.21,length,.12,1.95,aged);
      }
    }
    wood.box(F,0,12.3,3.21,22,1.63,.78,lacquer);
    for(const y of [12.31,12.53,13.68,13.87])iron.box(F,0,y,3.61,22,.083,.11,gilt);
    for(const x of [-8.5,-5.1,-1.7,1.7,5.1,8.5]){
      const q=(a,b)=>F(x+a,12.62+b,3.629);
      carving.quad(q(-1.67,0),q(1.67,0),q(1.67,.99),q(-1.67,.99));
    }
  }
  wood.box(P,0,12.54,0,1.1,1.12,8,lacquer);
  iron.pole(P(0,12.66,0),P(0,11.5,0),.19,.29,aged);
  // A carved frieze runs beneath the outer edge of the eave.
  for(const a of signs){
    const frameZ=a*6.175;
    for(let k=-9;k<=9;k++){
      const y=14.14+.51*(k/9)**4;
      wood.box(P,k*1.19,y-.59,frameZ,1.23,.6,.44,lacquer);
      iron.box(P,k*1.19,y-.59,frameZ,1.24,.064,.49,gilt);
      carving.quad(P(k*1.19-.51,y-.5,frameZ+.228*a),P(k*1.19+.51,y-.5,frameZ+.228*a),
        P(k*1.19+.51,y-.056,frameZ+.228*a),P(k*1.19-.51,y-.056,frameZ+.228*a));
    }
  }
  for(const a of signs){
    iron.pole(P(a*3.24,13,0),P(a*.57,11.06,0),.096,.096,aged);
    iron.pole(P(a*3.24,12.45,0),P(a*3.24,13.21,0),.32,.32,gilt);
  }
  eave(w,P,14.3,13.93,6.84,3.23,!low);
  const tower=frame(0,15.67,-10,0);
  w.wood.box(tower,0,0,0,13.21,4.9,6.42,lacquer);
  for(const a of signs){
    const F=frame(0,15.67,-10,a===1?0:PI);
    for(let i=-2;i<=2;i++)lattice(w,F,i*2.52,.52,3.25,2.42,3.24,true);
    for(const s of signs){
      post(w,F,s*6.47,3.41,4.76,.34,true);
      light(w,F,s*6.85,2.47,3.84,.428,2.36);
    }
  }
  eave(w,tower,5.27,10.14,5.94,3.61,!low);
  for(const a of signs){
    hall(w,frame(a*15.35,0,-10,0),5.67,4,7.31,!low);
    for(let k=-1;k<=1;k++)lattice(w,frame(a*15.35,0,-10,PI),k*2.8,1.56,2.864,2.5,4.3,true);
  }
}

// A hollow flared bronze bell. The lip is scalloped around eight bosses.
// Keep the pivot above the body so the impact moves the rim the furthest.
export function greatBell(assets,low){
  const drum=new Batch(),rims=new Batch(),faces=new Batch(),n=low?32:64;
  const sample=(i,h,r,cut=0)=>{
    const a=TAU*i/n;
    return V(r*sin(a),h+cut*cos(8*a),r*cos(a));
  };
  const section=(obj,h1,r1,h2,r2,c,cut=0)=>{
    for(let j=0;j<n;j++)obj.quad(sample(j,h1,r1,cut),sample(j+1,h1,r1,cut),
      sample(j+1,h2,r2,cut),sample(j,h2,r2,cut),c);
  };
  const profile=[[-.24,.09],[-.58,.78],[-.94,.5],[-1.16,1.59],[-1.62,2.02],[-4.8,2.19],[-5.21,2.4],[-5.64,2.66],[-6.26,2.88]];
  for(let i=1;i<profile.length;i++)section(drum,...profile[i-1],...profile[i],0x967244);
  section(rims,-6.26,2.88,-6.37,2.68,gilt,.073);
  section(drum,-6.37,2.68,-1.88,1.81,0x151b1a);
  section(drum,-1.88,1.81,-1.68,0,0x24180c);
  for(const [h,r] of [[-.32,.74],[-1.13,1.73],[-1.36,1.98],[-1.69,2.21],[-1.84,2.16],
    [-4.42,2.3],[-4.56,2.27],[-4.81,2.35],[-5.26,2.54],[-5.59,2.71],[-6.12,2.96]]){
    section(rims,h,r,h-.115,r,gilt);
    section(rims,h-.115,r,h-.188,r-.14,aged);
  }
  for(let i=0;i<n;i++){
    faces.patch(sample(i,-4.4,2.224),sample(i+1,-4.4,2.224),sample(i+1,-1.91,2.071),sample(i,-1.91,2.071),
      0xffd481,i*4/n+.5,0,(i+1)*4/n+.5,1);
  }
  for(let i=0;i<n;i+=n/16){
    for(const h of [-2.2,-4.14]){
      rims.pole(sample(i,h,2.03),sample(i,h,2.34),.15,.058,gilt,8);
    }
    rims.pole(sample(i,-5.04,2.29),sample(i,-5.04,2.53),.151,.104,gilt,7);
    for(const j of [-1,1])rims.pole(sample(i,-5.86,2.76),sample(i+j,-5.61,2.71),.048,.053,gilt,4);
  }
  const bell=new T.Group();
  bell.position.set(0,12.47,-10);bell.name='听潮悬寺 · 潮音钟';
  const finish={side:T.DoubleSide,vertexColors:true,roughness:.5,metalness:.21};
  bell.add(drum.mesh('错金钟身',new T.MeshStandardMaterial({...finish,emissive:0x210e03})),
    rims.mesh('鎏金钟唇',new T.MeshStandardMaterial({...finish,emissive:0x371900})),
    faces.mesh('云雷兽纹',new T.MeshStandardMaterial({...finish,map:assets.relief,emissive:0x361400})));
  for(const mesh of bell.children)mesh.castShadow=mesh.receiveShadow=true;
  return bell;
}

// Rope barriers along the wet landings, dressed stone along the sanctuary.
export function fence(w,P,len,pier,low){
  const count=Math.ceil(len/5.66),span=len/count;
  const out=pier?w.wood:w.stone;
  for(let i=0;i<=count;i++){
    const x=-len/2+i*span;
    out.box(P,x,0,0,.49,1.41,.49,pier?timber:stone,1.4);
    w.iron.box(P,x,1.29,0,.56,.12,.56,pier?aged:green);
    w.iron.pole(P(x,1.41,0),P(x,1.65,0),.36,.08,gilt,6);
    if(i<count)for(const h of [.45,1.17]){
      if(pier){
        const q=t=>P(x+span*t,h-t*(1-t)*1.04,0);
        for(let j=0;j<5;j++)out.pole(q(j/5),q((j+1)/5),.061,.061,0xb48655,4);
      }else out.box(P,x+span/2,h,0,span,.185,.23,stone,2);
    }
    if(i%2===0){
      out.box(P,x,1.36,0,.64,.22,.64,pier?red:stone);
      w.light.box(P,x,1.58,0,.56,.6,.56,0xffac47);
      for(const a of signs)for(const b of signs)w.iron.box(P,x+.28*a,1.58,.28*b,.08,.6,.08,ink);
      w.iron.box(P,x,2.14,0,.89,.09,.89,green);
      w.iron.pole(P(x,2.2,0),P(x,2.57,0),.52,.05,green,8);
      w.iron.pole(P(x,2.48,0),P(x,2.71,0),.103,.034,gilt);
      w.lights.push(P(x,1.91,0));
    }
    if(i<count&&!pier&&!low)for(let j=1;j<6;j++){
      const u=x+span*j/6;
      out.box(P,u,.61,0,.124,.56,.124,stone);
    }
  }
}

export function pennant(w,x,z,s,h){
  const P=frame(x,0,z,0);
  w.wood.pole(P(0,0,0),P(0,h,0),.132,.089,red);
  w.iron.pole(P(0,h,0),P(0,h+.61,0),.21,.01,gilt);
  w.wood.pole(P(0,h-.6,0),P(1.54*s,h-.6,0),.083,.066,timber);
  silk(w,P,s*.91,h-.6,0,1.2,5.13,s);
}

// A moored junk on the outside of the landing. Two battened sails, ribs,
// a curved freeboard and a lit canopy remain legible against the water.
export function vessel(w,P,size,sails){
  const p=(x,y,z)=>P(x*size,y*size,z*size);
  const {wood,iron,cloth}=w;
  for(const a of signs){
    const hull=(t,y,r)=>p(t*9.5,y+t*t*1.79,a*r*(1-.82*t*t));
    for(let j=-8;j<8;j++){
      const u=j/8,v=(j+1)/8;
      for(const [y,r,h,s,c] of [[-.93,1.18,1.81,2.35,timber],[1.81,2.35,2.13,2.44,lacquer],[2.13,2.44,2.27,2.45,aged]])
        wood.quad(hull(u,y,r),hull(v,y,r),hull(v,h,s),hull(u,h,s),c);
      wood.quad(hull(u,2.18,2.44),hull(v,2.18,2.44),hull(v,2.18,0),hull(u,2.18,0),dark);
    }
  }
  for(let k=0;k<sails;k++){
    const x=k?5:-2,h=k?10.8:16.5;
    wood.pole(p(x,2,0),p(x,h,0),.19*size,.11*size,timber);
    // Stay on the seaward side of the sail to avoid a line through its belly.
    iron.pole(p(k?8:-8,3.42,-.82),p(x,h-.7,-.49),.028*size,.028*size,dark,4);
    iron.pole(p(x,h-.26,0),p(x,h+.66,0),.07,.07,aged);
    for(let j=0;j<8;j++){
      const edge=(t,v)=>p(x-t*2.79,h+.41-v*.68*(1-t)+sin(7*t)*.087,.29*sin(3*t));
      cloth.quad(edge(j/8,0),edge((j+1)/8,0),edge((j+1)/8,1),edge(j/8,1),red);
    }
    const sail=(t,u)=>p(x+u*(1.37+.51*sin(t*PI))*(k?1.22:1.91)-.76*t,3.87+(h-4.55)*t+(u-.5)*t*.72,-.9*(1-u*u)+u*.74);
    for(let j=0;j<7;j++){
      const t=j/7;
      for(let i=-2;i<2;i++){
        const a=i/2,b=(i+1)/2;
        cloth.quad(sail(t,a),sail(t,b),sail(t+1/7,b),sail(t+1/7,a),k?0xcd4820:0xf5ac53);
        iron.pole(sail(t,a),sail(t,b),.06*size,.06*size,ink,4);
      }
    }
  }
  for(const x of [1,3]){
    wood.pole(p(x,2,1.65),p(x,5.03,1.65),.12,.12,lacquer,5);
    light(w,p,x,4.14,1.65,.4,.87);
  }
  wood.box(p,2,4.88,0,3.23,.27,3.74,ink);
  for(const x of [-6,6]){
    const anchor=p(x,2.91,1.59);
    wood.pole(anchor,p(x,4.02,1.59),.082,.082,lacquer);
    light(w,p,x,3.8,1.59,.34,.45);
  }
}

export function finishCraft(parent,w,assets,time){
  const shared={side:T.DoubleSide,vertexColors:true};
  const material=(props)=>new T.MeshStandardMaterial({...shared,...props});
  const glow=new T.MeshBasicMaterial({...shared,map:assets.grain,toneMapped:false});
  glow.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=vMapUv*2.-1.;
      float glow=exp(-1.92*dot(q,q));
      float edge=1.-.34*pow(max(abs(q.x),abs(q.y)),7.);
      float grain=texture2D(map,vMapUv*.54).r;
      diffuseColor.rgb*=vec3(.46,.22,.115)*edge*(.67+.97*grain);
      diffuseColor.rgb+=vec3(.76,.348,.09)*glow;
    `);
  };
  const paint=material({roughness:.6,map:assets.wood});
  paint.onBeforeCompile=s=>{
    s.uniforms.grainMap={value:assets.grain};
    s.vertexShader='varying vec3 beam;\n'+s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbeam=position;');
    s.fragmentShader='varying vec3 beam;uniform sampler2D grainMap;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 coord=vec2(beam.y*.21+(beam.x-beam.z)*.027,(beam.x+beam.z)*.44+beam.y*.017);
      float grain=texture2D(grainMap,coord*2.17).r;
      float wood=texture2D(map,coord).r;
      float ao=.77+.23*smoothstep(.01,1.2,beam.y);
      diffuseColor.rgb*=(.51+min(.81,wood*7.))*(.61+.77*grain)*ao;
    `);
  };
  const flutter=mat=>{
    mat.onBeforeCompile=s=>{
      s.uniforms.tideTime=time;
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        vec2 st=vMapUv;
        float fiber=texture2D(map,st*vec2(.28,1.99)).r;
        diffuseColor.rgb*=.57+.72*fiber;
        vec2 q=vec2(st.x,fract(st.y*4.+.5)*2.-1.);
        float radius=length(q);
        float a=atan(q.y,q.x);
        float sigil=min(abs(length(q)-.534),abs(radius-.39-.068*cos(a*8.)));
        sigil=min(sigil,abs(radius-.126));
        float gold=(1.-smoothstep(.018,.047,sigil))*step(.18,st.y)*step(st.y,.82);
        diffuseColor.rgb+=vec3(.67,.33,.08)*gold;
      `);
      s.vertexShader='uniform float tideTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        vec3 transformed=position;
        float t=tideTime*1.97-position.y*.78+position.x;
        transformed.x+=.21*uv.y*sin(t);
        transformed.z+=uv.y*(.55*sin(t*.74)+.31*sin(t*1.63));
      `);
    };
    return mat;
  };
  const stone=material({map:assets.grain,roughness:.88});
  const kits=[
    ['wood','丹漆榫卯',paint],
    ['tile','乌瓦飞檐',material({map:assets.roof,roughness:.64})],
    ['iron','漆铜缀金',material({map:assets.grain,roughness:.46,metalness:.14})],
    ['stone','石阑',stone],
    ['light','琉璃窗火',glow],
    ['fabric','风幡',flutter(material({map:assets.grain,emissive:0x170300}))],
    ['cloth','船帆',material({emissive:0x210b03,map:assets.grain})],
    ['carving','兽纹',material({map:assets.relief,emissive:0x271000})]
  ];
  for(const [key,name,mat] of kits){
    if(!w[key].pos.length){mat.dispose();continue;}
    const mesh=w[key].mesh('听潮悬寺 · '+name,mat);
    mesh.castShadow=mesh.receiveShadow=!['light','iron','fabric'].includes(key);
    parent.add(mesh);
  }
}
