import {V,TAU,Surface} from './red-gate-craft.js';

const {sin,cos,PI}=Math;
const gold=0xefac49,blue=0x127e82,teal=0x124557,amber=0xf2b570,ochre=0xd48350,dark=0x452d2a,light=0xffdeb0;

function canopy(b,x,y,z,r,low){
  const {glazed,bronze,plaster}=b;
  const n=low?24:56;
  plaster.surface(x,y,z,[[0,r*.97],[.24*r,r*.97],[.36*r,r*.87]],n,amber);
  glazed.surface(x,y,z,[[.09*r,r*.98],[.23*r,r*.98]],n,teal);
  const curve=[[.27,.88],[.41,.964],[.59,.99],[.76,.95],[.91,.846],[1.06,.65],[1.18,.42],[1.33,.18],[1.51,.045]];
  glazed.surface(x,y,z,curve.map(([h,a])=>[r*h,r*a]),n,0x1b898b,true);
  bronze.surface(x,y,z,[[.24*r,.98*r],[.27*r,1.04*r],[.3*r,1.04*r],[.32*r,.96*r]],n,gold);
  if(!low)for(let i=0;i<n;i++){
    const a=TAU*i/n;
    bronze.box(x+r*.982*sin(a),y+r*.168,z+r*.982*cos(a),r*.045,r*.075,r*.034,gold,a);
  }
  for(let i=0;i<n;i+=2){
    const a=TAU*i/n;
    let p;
    for(const [h,s] of curve){
      const q=V(x+sin(a)*r*s,y+h*r,z+cos(a)*r*s);
      if(p)bronze.beam(p,q,r*.014,r*.013,gold,4);
      p=q;
    }
  }
  bronze.surface(x,y,z,[[1.33,.2],[1.48,.052],[1.55,.089],[1.63,.043],[1.67,.081],[1.74,.034],[1.96,.002]].map(([h,a])=>[r*h,r*a]),10,gold);
}

// The same ogee section is used for the vault, recessed galleries and
// prison facade. Each voussoir has a dark return under its exposed lip.
function arch(b,x,y,z,r,h,depth,angle=0,door=false){
  const {wood,plaster,bronze,glazed}=b;
  const p=(u,v,l=0)=>V(x+cos(angle)*u+sin(angle)*l,y+v,z-sin(angle)*u+cos(angle)*l);
  const step=door?16:6;
  const lift=t=>h+r*(1.31-Math.pow(t,1.45)*1.31)**.68;
  const back=door?wood:plaster;
  for(const side of [-1,1]){
    for(let i=0;i<step;i++){
      const t=i/step,a=side*r*t,c=side*r*(i+1)/step;
      const u=lift(t),v=lift((i+1)/step);
      back.face(p(a,0),p(c,0),p(c,v),p(a,u),door?(i%2?0x8b4833:0x7c4025):0x332125,.61,h,0,0,.5);
      plaster.face(p(a,u),p(c,v),p(c,v,depth),p(a,u,depth),dark,r/step,depth);
      const strip=(wide,d,l,layer,color)=>{
        const point=(s,w)=>p(side*s*(r+w),lift(s)+(1-s*.42)*w*1.2,l);
        const f=(i+.98)/step;
        layer.face(point(t,wide),point(f,wide),point(f,wide+d),point(t,wide+d),color,1,1);
      };
      strip(0,r*.32,depth,plaster,i%2?amber:light);
      if(door){
        strip(.046*r,.18*r,depth+.025,glazed,i%2?teal:blue);
        strip(.025*r,.027*r,depth+.056,bronze,gold);
        strip(.21*r,.022*r,depth+.056,bronze,gold);
      }
    }
    const post=(a,w,d,layer,color)=>{
      const q=p(side*a,h/2,d/2);
      layer.box(q.x,q.y,q.z,w,h,d,color,angle);
    };
    post(r*1.15,.32*r,depth,plaster,amber);
    post(r*1.13,.18*r,depth+.028,glazed,teal);
    post(r*1.03,.027*r,depth+.067,bronze,gold);
    if(door){
      for(const height of [.16,.52,.90,1.31]){
        wood.box(x+side*r*.495,y+h*height,z+.1,r*.97,.27,.18,dark);
        for(let k=1;k<10;k++)bronze.beam(p(side*r*k/10,h*height,.16),p(side*r*k/10,h*height,.295),.099,.063,gold,6,true);
      }
      for(const s of [.022,.96])bronze.box(x+side*r*s,y+h*.92,z+.12,.12,h*(s>.5?1.02:1.79),.18,gold);
    }
  }
}

function sunSeal(b,x,y,z,r){
  const {bronze,glazed}=b;
  const p=(k,t,l)=>V(x+cos(t)*r*k,y+sin(t)*r*k,z+l);
  glazed.beam(V(x,y,z-.1),V(x,y,z),r,r,teal,36,true);
  for(let i=0;i<36;i++){
    const a=i*TAU/36,c=(i+1)*TAU/36;
    for(const q of [1,.87,.55])bronze.beam(p(q,a,.04),p(q,c,.04),.048*r,.048*r,gold,5);
    bronze.face(p(.65,a,.04),p(.9,a+.09,.04),p(.66,c,.04),p(.55,c-.05,.04),gold);
    bronze.face(p(.42,a,.07),p(.54,a+.045,.07),p(.44,c,.07),V(x,y,z+.34),gold);
  }
  // Twin horned serpent reliefs emerge from either side of the sun.
  for(const s of [-1,1]){
    const q=(u,v,d=.05)=>V(x+s*u*r,y+v*r,z+d);
    let prev=q(1.23,-1.71);
    for(let j=1;j<=48;j++){
      const t=j/48;
      const at=q(1.84-.64*cos(t*TAU*1.14),-1.71+t*3.37+.17*sin(t*TAU*2),.08+.06*sin(t*TAU*2));
      const width=r*(.016+.171*Math.sin(t*2.47));
      bronze.beam(prev,at,width,width,gold,8);
      if(j%2===0){
        const bone=prev.clone().add(V(s*.38*r,-.089*r,0));
        bronze.beam(prev,bone,width*.7,.007,amber,5);
        const scale=prev.clone().add(V(0,0,width));
        bronze.beam(scale,scale.clone().add(V(0,0,.04)),width*.57,width*.4,teal,5,true);
      }
      prev=at;
    }
    bronze.beam(prev,q(1.24,1.32),.24*r,.18*r,gold,8,true);
    bronze.beam(q(1.24,1.31),q(.86,1.12),.17*r,.105*r,gold,8,true);
    bronze.beam(q(1.28,1.44,.14),q(1.28,1.44,.5),.094*r,.069*r,dark,8,true);
    for(const d of [0,.21]){
      bronze.beam(prev,q(1.7+d,1.82),.12*r,.05*r,gold,5);
      bronze.beam(q(1.7+d,1.82),q(1.81+d,2.12),.05*r,.003,light,5);
    }
  }
}
function tower(b,x,z,r,h,low){
  const {stone,plaster,bronze,glazed}=b;
  stone.surface(x,0,z,[[0,1.4*r],[3,1.28*r],[3.4,1.16*r]],12,ochre);
  plaster.surface(x,0,z,[[2.9,r*1.18],[h*.66,r],[h*.85,r*.94],[h*.91,r*1.02],[h,r*1.02]],12,amber);
  for(const [level,radius] of [[.48,1.12],[.78,1.025],[.9,1.18],[.985,1.16]]){
    const w=radius*r,y=h*level;
    glazed.surface(x,y,z,[[-.4,w*.93],[-.2,w],[.15,w],[.22,w*.9]],12,level===.9?blue:teal);
    bronze.surface(x,y,z,[[-.08,w*1.012],[.012,w*1.012]],12,gold);
  }
  for(let i=0;i<12;i++){
    const a=TAU*(i+.5)/12;
    const ring=(d,h,w,height,k,color,layer)=>layer.box(x+d*r*sin(a),h,z+d*r*cos(a),w,height,k,color,a);
    ring(1,h*.943,r*.31,h*.062,.11,dark,plaster);
    ring(.989,h*.832,r*.104,h*.056,.088,dark,plaster);
    ring(1.064,h*.705,r*.11,h*.094,.23,light,plaster);
    ring(1.068,h*.705,r*.072,h*.088,.25,blue,glazed);
  }
  canopy(b,x,h,z,r*1.06,low);
}

function marketBlock(b,rand,x,z,angle,w,h,side){
  const {stone,wood,plaster,bronze,glazed,silk}=b;
  const p=(u,y,d)=>V(x+u*cos(angle)+d*sin(angle),y,z-u*sin(angle)+d*cos(angle));
  const box=(s,u,y,d,W,H,D,c,ao)=>{
    const a=p(u,y,d);s.box(a.x,y,a.z,W,H,D,c,angle,ao);
  };
  const color=rand()>.59?0xeb9b61:0xcc7548;
  box(plaster,0,h/2,-4,w,h,8,color,.38);
  box(stone,0,1,-3.91,w+.12,2,8.18,ochre,.6);
  for(const [height,d,tint] of [[2,.14,amber],[5,.22,0x934823],[h-.5,.33,dark],[h,.44,light]])
    box(plaster,0,height,-3.84,w+d,.27,8+d,tint);
  box(glazed,0,h-.78,.044,w,.36,.15,teal);
  const n=Math.max(1,Math.floor(w/3.4));
  for(let i=0;i<n;i++){
    const u=w*(i+.5)/n-w*.5;
    const q=p(u,.07,.24);
    arch(b,q.x,0,q.z,1.01,2.45,.25,angle);
    for(let j=-1;j<=1;j++){
      box(wood,u+.43*j,1.35,.26,.08,2.7,.16,ochre);
      box(wood,u,1.95+.46*j,.31,1.76,.066,.12,amber);
    }
    if(h>8.9){
      box(plaster,u,6.78,.054,1.7,2.5,.1,dark,.34);
      box(wood,u,7.99,.39,2.3,.23,1.06,ochre);
      box(glazed,u,8.16,.4,2.33,.1,1.14,blue);
      for(let j=-2;j<=2;j++)box(wood,u+.325*j,6.74,.24,.098,2.4,.2,amber);
      if(i===n-1)silk.face(p(u-1,3.97,.76),p(u+1,3.97,.76),p(u+1,6.57,.74),p(u-1,6.57,.74),side?0x81394d:0xb74b25);
    }
    box(wood,u,4.79,.8,.26,.31,2.15,amber);
    for(const k of [-.95,.95])box(wood,u+k,h-.29,.37,.25,.39,.64,amber);
  }
  if(h>9.4)for(let i=0;i<w-1;i+=1.51)
    box(plaster,i-w/2+.85,h+.56,.03,.97,1.09,.86,amber);
}

function sluice(b,model,block){
  const {stone,wood,bronze,glazed,water}=b;
  const x=-13.5,z=-36;
  stone.box(x,4,z-.87,7.8,8,1.59,ochre);
  stone.box(x,2.9,z+.01,5.36,5.98,.26,dark);
  for(const side of [-1,1]){
    stone.box(x+side*3.08,3.98,z,.97,7.96,2.7,ochre);
    glazed.box(x+side*3.08,4.1,z+1.38,.64,7.6,.22,blue);
    wood.box(x+side*2.37,3.47,z+.54,.31,6.98,.64,amber);
    for(const h of [.46,5.92,7.8])bronze.box(x+side*3.08,h,z,1.14,.22,3,gold);
  }
  wood.beam(V(x-3.98,6.87,z+1),V(x+3.98,6.87,z+1),.36,.36,amber,12,true);
  for(const s of [-1,1]){
    bronze.beam(V(x+s*1.8,6.87,z+1),V(x+s*1.8,2.54,z+.38),.063,.063,gold);
    bronze.beam(V(x+s*2.1,6.87,z+1),V(x+s*1.61,6.87,z+1),.46,.46,gold,12,true);
  }
  const gate=new Surface('升降闸板',wood.material),bands=new Surface('闸板铜箍',bronze.material);
  for(let i=0;i<9;i++)gate.box(x,1.07+i*.5,z+.31,4.53,.486,.23,amber);
  for(const h of [1,4.97]){
    bands.box(x,h,z+.48,4.7,.14,.13,gold);
    for(const s of [-1,1])bands.box(x+s*1.74,3,z+.48,.14,4.1,.18,gold);
  }
  const panels=[gate.finish(model),bands.finish(model)];
  const spray=new Surface('闸下飞瀑',water.material);
  for(let j=0;j<28;j++){
    const p=(i,t)=>V(x-2.11+4.22*i/28,3.06-3.15*t*t,z+.53+1.78*t+.044*cos(i*4.44));
    for(let i=0;i<8;i++)spray.face(p(j,i/8),p(j+1,i/8),p(j+1,(i+1)/8),p(j,(i+1)/8),0x7fada5,.16,.42,j*.16,i*.42);
    const foamX=x-2+j*.145,foamZ=z+2.34+sin(j*2.2)*.15;
    spray.surface(foamX,.01,foamZ,[[0,.32],[.055,.22],[.12+.057*cos(j),.033]],7,0xb9e9e9,true);
  }
  const spill=spray.finish(model,false);spill.visible=false;
  spill.geometry.translate(0,.1,0);spill.position.y=-.1;
  block(x,3.5,z-.12,7.06,7,2.95,'龙关水闸');
  return t=>{
    for(const m of panels)m.position.y=t*3.1;
    spill.visible=t>.03;
    spill.scale.y=t;
  };
}

export function city(b,model,block,low,rand){
  const {wood,stone,plaster,bronze,glazed,silk}=b;
  // The drum sits on a stepped sandstone plinth above a deeply recessed gate.
  stone.box(0,6,-44.16,62,12,11.8,0xbc6845);
  plaster.box(0,9.85,-44.12,19.2,20,12,ochre,0,.54);
  plaster.box(0,16.8,-44.4,22.9,1.8,13.5,amber);
  for(const h of [15.81,17.67,19.7])glazed.box(0,h,-44,22.95,.28,13.7,teal);
  for(let i=-8;i<=8;i++){
    wood.box(i*1.18,15.42,-37.8,.49,.56,2.09,amber);
    bronze.box(i*1.18,15.4,-36.74,.29,.29,.094,gold,PI/4);
    plaster.box(i*1.16,18.78,-37.9,.46,2,.77,light);
    plaster.box(i*1.16,18.8,-38,.98,1.57,.52,dark);
  }
  arch(b,0,.01,-37.94,5.65,7.94,1.41,0,true);
  sunSeal(b,0,6.44,-37.54,1.91);
  canopy(b,0,19.86,-44,7.01,low);
  for(const s of [-1,1]){
    plaster.box(s*8.37,7.97,-37.77,2.7,15.91,3.2,amber,0,.49);
    stone.box(s*8.39,1.64,-37.76,3.01,3.28,3.42,ochre);
    for(const h of [3.29,14.31,15.87])glazed.box(s*8.39,h,-37.64,3.31,.31,3.5,blue);
    silk.face(V(s*8.38-.93,5.48,-35.81),V(s*8.38+.93,5.48,-35.81),V(s*8.38+.93,14.29,-35.79),V(s*8.38-.93,14.29,-35.79),0xb42822);
    // Counterforts and recessed latticework along the old river wall.
    for(let j=0;j<2;j++){
      const x=s*(11.42+3.28*j);
      if(s>0){
        arch(b,x,.1,-38.012,1.21,5.22,.47);
        for(let i=-2;i<=2;i++)wood.box(x+i*.45,2.83,-37.9,.135,5.72,.14,amber);
        for(const h of [1.16,1.54,4.34,5.38])bronze.box(x,h,-37.84,2.46,.095,.14,gold);
      }
      const d=s*(10.13+3.21*j);
      stone.box(d,5.7,-38.23,.47,11.4,1.16,amber);
      glazed.box(d,8.68,-37.56,.57,.44,.23,blue);
      for(const h of [8.91,9.61,10.21])bronze.box(d,h,-37.56,.54,.062,.22,gold);
    }
    for(let i=0;i<14;i++)plaster.box(s*(10.4+i*1.67),12.68,-38.9,1.13,1.46,1.48,amber);
    glazed.box(s*20.72,11.51,-38.16,21.6,.64,.56,teal);
    tower(b,s*18.98,-39.16,3.28,22.38,low);
    tower(b,s*9.34,-42.25,1.49,19.16,true);
    tower(b,s*29,-35.12,4.43,14.33,low);
    block(s*8.41,8,-37.48,3.19,16,2.94,'关门石础');
    block(s*19,11,-39.16,7.8,22,7.94,'守望塔');
    block(s*28.61,10,-35.7,10.1,20,11.27,'角塔');
    for(let i=0;i<6;i++)marketBlock(b,rand,s*30.37,-25+i*12.4,-s*PI*.5,12.43,7.6+rand()*6.4,i%2);
    for(let i=0;i<3;i++)marketBlock(b,rand,s*(5+10*i),42.38,PI,10.04,7.42+rand()*6.31,i%2);
    for(let i=0;i<5;i++){
      const x=s*(39+rand()*10),z=-32+i*18,r=3+rand()*3,h=10+rand()*12;
      plaster.box(x,h*.5,z,r*4,h,r*3.8,i%2?amber:ochre);
      canopy(b,x,h,z,r,true);
    }
    for(let i=0;i<4;i++)tower(b,s*(24+rand()*10),-68+i*34,1.67+rand(),16+rand()*13,true);
  }
  tower(b,-13,46,3.75,16,low);
  tower(b,13,46,3.29,13,low);
  block(0,16,-39,61,33,2.36,'北关');
  block(0,16,43,61,33,2.31,'南市');
  for(const s of [-1,1])block(s*31,16,2,2.72,33,82,'街墙');
  return sluice(b,model,block);
}
