// Three independent styles, sharing the existing light batch and POS clocks.
import {Vector3} from './vendor/three.module.js';
import {sampleLimbs,clamp,ease,pulse,noise,glint,flash,embers,flareHit,bevel,trail,seal,shards,plume,reflection} from './light-brush.js';

const {sin,cos,PI}=Math,tau=2*PI;
const gold=0xffb036,fire=0xff480e,red=0xff1532,rose=0xff4575,ice=0x2ecfff,
  iris=0x8451ff,pearl=0xfff5dc,bronze=0xef7221;
const hammer=new Set([315,316,317,318,319,320,321,322,323,372,373,325,326,327,328,338,339,566,567]);
const landings=new Set([339,344,345,346,347,483,484]);
const limbs={
  230:'R',231:'L',232:'R',228:'l',229:'l',182:'l',241:'l',315:'r',338:'r',
  465:'lr',449:'lr',325:'RH',566:'RH',567:'RH'
};
export function forgeWeapon(e,pose){
  if(!pose)return null;
  const a=e.actor,weapon=a.weaponSelection??a.combat?.data?.profile??a.weapon??a.combat?.weapon;
  if(weapon==='dual-sword'&&e.id.startsWith('suchou-dual-pos'))return weapon;
  if(weapon==='taidao'&&(e.id==='taidao-draw'||e.id.startsWith('suchou-taidao-pos')))return weapon;
  if(weapon==='hammer'&&hammer.has(pose.id)&&e.id==='pos'+({372:324,567:489}[pose.id]??pose.id))return weapon;
  return null;
}
export function sampleForge(e,state,socket){
  const id=state.pose.id;
  e.forgeFrame=state.frame;
  if(landings.has(id)){
    if(state.frame>state.pose.start)e.landedAt??=e.time;
    return;
  }
  const twin=e.forgeLight==='dual-sword';
  sampleLimbs(e,state,socket,limbs[id]??(twin?'RL':'R'),[0,twin?-15.43:e.forgeLight==='hammer'?-16.8:-22.29,0]);
  // Freeze the flash at the contact sample, even if the fighter dashes on.
  for(const limb of e.limbs??[]){
    const q=limb.path.at(-1);
    if(q)state.pose.attacks.forEach(({start},i)=>{
      if(state.frame>=start)(limb.hits??=[])[i]??=q.point;
    });
  }
}
function tip(fx,e,index=0){
  const point=e.limbs?.[index]?.path.at(-1)?.point;
  return point?point.clone().applyMatrix4(fx.inverse):new Vector3(0,1.28,1);
}
function cuts(fx,e,t,c,alt,width){
  const id=e.brushPose.id;
  for(const limb of e.limbs??[]){
    const {path,left}=limb;
    if(!path.length||limb.key==='H')continue;
    const p=fx.focus.copy(path.at(-1).point).applyMatrix4(fx.inverse);
    e.brushPose.attacks.forEach(({start,end},i)=>{
      const f=e.forgeFrame,age=t-(e.brushHits[i]??Infinity);
      if(f<start-5||f>end+9)return;
      const color=left?alt:c;
      const a=clamp((f-start+5)/4)*clamp((end+8-f)/7);
      const hot=flash(f,start+.5,1.7);
      trail(fx,e,start-6,end+3,color,a*(.69+.4*hot),width,path);
      glint(fx,p.x,p.y,p.z,color,a*(.44+hot),.52+.32*hot,.64);
      const hit=limb.hits?.[i];
      if(hit&&age<.48){
        const v=hit.clone().applyMatrix4(fx.inverse);
        flareHit(fx,v.x,v.y,v.z,color,age,id===487 ? .36:width*2.8+.36);
      }
    });
  }
}
// Light falls in towards the moving weapon. Offset the hot core from the
// body and stagger the sparks so the wielder stays visible through the cast.
function gather(fx,p,t,u,c,size){
  if(!(u>0&&u<=1))return;
  const a=ease(u*4)*(.42+.58*u),beat=.5+.5*cos(t*21);
  for(let i=0;i<(fx.detail?34:14);i++){
    const k=(noise(i+21)+t*(.83+noise(i)*.83))%1,q=i*2.4+k*1.95;
    const d=size*(1-k)**1.32*(.45+noise(i+3));
    glint(fx,p.x+d*cos(q),p.y+d*(noise(i+7)*1.7-.85),p.z+d*sin(q),
      i%3?c:pearl,a*sin(PI*k),.07+.19*k,1.35);
  }
  glint(fx,p.x,p.y,p.z,c,1.36*a,size*(.36+.34*u+.065*beat),1,12);
  glint(fx,p.x,p.y,p.z,pearl,a*(.42+.46*beat),.4+.57*u,.58);
  fx.glow(p.x,p.y,p.z,c,a*(.76+.32*beat),size*1.29);
}
function stamp(fx,x,y,z,r,angle,channel,c,a){
  if(!(a>.01)||fx.count+4>fx.xyz.count)return;
  const dx=r*cos(angle),dz=r*sin(angle);
  for(const v of [-1,1])for(const u of [-1,1])
    fx.vertex(x+u*dx-v*dz,y,z+u*dz+v*dx,u,v-channel,c,a);
  fx.join();
}
function impact(fx,x,y,z,age,r,c,gain=1){
  const a=pulse(age/.67)*gain;
  if(!a)return;
  const k=ease(age*5.2);
  stamp(fx,x,y+.048,z,r*k,.42,40,c,a);
  fx.pool(x,y+.069,z,r*.71,c,a*.57);
  glint(fx,x,y+.12,z,c,a*flash(age,.1,.14),r*.72,.66,16);
  embers(fx,x,y+.16,z,gold,age/.67,r*.62,26);
  fx.glow(x,y+.3,z,c,a*.84,r);
}
function hammerArt(fx,e,t,id){
  const head=tip(fx,e),age=t-(e.brushHits[0]??Infinity);
  if(id===325||id===566||id===567){
    const u=t/(id===325?2:id===566 ? .78:.67);
    gather(fx,head,t,u,gold,id===325?2.52:1.83);
    if(u<1){
      const hand=tip(fx,e,1);
      glint(fx,hand.x,hand.y,hand.z,fire,sin(PI*u)*.87,1.03,1,12);
      fx.pool(0,.08,0,2.8-1.8*u,bronze,.53*sin(PI*u));
    }
    if(id===567&&e.live){
      // Flecks of reflected gold rise like chimes. No solid plate on the
      // guard sphere, and the crown fades before the stance changes.
      const life=clamp(t*5)*clamp((1.09-t)*4);
      for(let i=0;i<(fx.detail?18:8);i++){
        const k=(t*1.17+noise(i+51))%1,q=i*2.4+.61*t;
        const r=1.73*(.64+.36*sin(k*PI));
        const x=r*cos(q),y=.18+k*2.74,z=r*sin(q);
        glint(fx,x,y,z,i%3?gold:pearl,life*pulse(k),.16+.14*noise(i+18),2.6,12);
      }
      stamp(fx,0,.079,0,2.39*ease(t*3.5),.51*t,100,gold,life*.72);
    }
    if(id===325&&t>=2){
      // A short updraft of incandescent dust on each ground pulse.
      const keys=e.names.get('attackwave')?.source.keys??[];
      for(let i=0;i<keys.length;i+=3){
        const d=t-keys[i][0];
        if(d<0||d>.43||(!e.live&&e.retiredAt<keys[i][0]))continue;
        embers(fx,0,.16,0,i%2?gold:fire,d/.43,1.51,15);
        const power=pulse(d/.43);
        for(let j=0;j<4;j++){
          const q=j*PI/2+i*.62,distance=1.35+1.43*ease(d*3);
          const x=distance*cos(q),z=distance*sin(q);
          const p=new Vector3(x,.14,z);
          plume(fx,p,-.24*x,.74+.38*noise(j+i),-.24*z,.52,
            i%2?gold:fire,power*.81,q+d*13);
        }
        glint(fx,head.x,head.y,head.z,gold,.68*flash(d,.045,.055),1.18,.69);
      }
      if(t>3.8)gather(fx,head,t,(t-3.8)/1.5,fire,1.96);
    }
    if(id===566){
      // Three contacts, three silhouettes: a floor brand, a rising fan
      // of cinders, then leaping bolts at the edge of the last pulse.
      for(let j=0;j<3;j++){
        const key='attackball0'+(j+1),node=e.names.get(key);
        if(!node)continue;
        const start=node.source.keys[0][0];
        if(t<start||!e.live&&e.retiredAt<start)continue;
        const h=fx.anchor(e,key);
        if(!h)continue;
        const v=(t-start)/(node.source.keys.at(-1)[0]-start),a=pulse(v);
        const r=Math.min(6.8,node.source.dimensions[0]*.08*node.key[8]);
        if(j===0){
          stamp(fx,h.x,.082,h.z,r,.35,100,bronze,a);
          impact(fx,h.x,.04,h.z,t-start,3.44,fire,.59);
        }else for(let k=0;k<(fx.detail?8:5);k++){
          const q=tau*k/(fx.detail?8:5)+j*.36,dx=cos(q),dz=sin(q);
          const p=new Vector3(h.x+r*dx*.77,.12,h.z+r*dz*.77);
          if(j===1){
            plume(fx,p,dx*.81,1.51+1.45*noise(k),dz*.81,.74,
              k%2?gold:fire,a*1.28,q+v*8);
          }else{
            const span=1.65+noise(k+37)*2;
            const seed=k*31+Math.floor(v*14);
            const bolt=(w,s)=>{
              const bend=.67*sin(PI*s)*(noise(seed+Math.floor(13*s))-.5);
              w.set(p.x+dx*.4*s+dz*bend,p.y+span*s,p.z+dz*.4*s-dx*bend);
            };
            fx.line(iris,a,.41,13,bolt,92);
            fx.line(pearl,a*.95,.082,13,bolt);
            glint(fx,p.x,p.y,p.z,ice,a*.93,1.14,.43,12);
          }
        }
      }
    }
    return;
  }
  if(id===328){
    impact(fx,0,.03,0,t,5.25,fire,.42);
    shards(fx,new Vector3(0,.14,0),t/.91,4.47,gold,32);
    return;
  }
  if(id===326||id===327){
    if(id===326&&e.live&&t>.73&&t<1.103){
      // The shell collapses onto this same sampled hammer head. Gather
      // its last facets inwards, then flare just before the ground pulse.
      const pull=(t-.73)/.373,shine=flash(pull,.93,.11);
      shards(fx,head,pull,2.61,ice,32,true);
      glint(fx,head.x,head.y,head.z,gold,shine*1.53,2.36,.52,12);
      glint(fx,head.x,head.y,head.z,pearl,shine,1.08,1.65);
    }
    if(id===327||t<1.04){
      const a=pulse(t/(id===326?1.04:.58));
      reflection(fx,head,gold,t/(id===326?1.04:.58),1.53);
      plume(fx,head,0,2.22,-.64,.92,fire,a*.87,t*15);
    }
    return;
  }
  const c=id===320?ice:id===321||id===323?fire:gold;
  cuts(fx,e,t,c,gold,id===315||id===338 ? .18:.34);
  // Spin off hot fragments from the sampled head, not the actor's root.
  for(const [i,spot] of (e.limbs?.[0]?.hits??[]).entries()){
    const life=t-e.brushHits[i];
    if(!spot||!(life>=0&&life<.4))continue;
    const h=spot.clone().applyMatrix4(fx.inverse);
    if(id!==338&&id!==315)shards(fx,h,life/.4,1.59,c,18);
    reflection(fx,h,c,life/.4,id===338||id===315 ? .81 : 1.32);
  }
  const strike=e.brushPose.attacks[0];
  if(strike&&strike.start-e.brushPose.start>12&&e.forgeFrame<strike.start){
    const u=1-(strike.start-e.forgeFrame)/Math.min(25,strike.start-e.brushPose.start);
    gather(fx,head,t,u,c,1.45);
  }
  const wave=e.names.get('attackwave'),center=fx.anchor(e,'attackwave');
  if(wave&&center){
    const {keys,dimensions}=wave.source;
    const u=(t-keys[0][0])/(keys.at(-1)[0]-keys[0][0]);
    const {x,z}=center,r=dimensions[0]*.08*wave.key[8];
    impact(fx,x,.03,z,t-keys[0][0],Math.min(4.8,r+.6),c,.62);
    fx.pressure(e,x,.08,z,r,u,pulse(u),c,id%7);
  }
  if(id===322||id===323){
    // Stagger the pressure echoes from a single contact point.
    const point=e.limbs?.[0]?.hits?.[0]?.clone().applyMatrix4(fx.inverse)??head;
    for(let j=0;j<(id===322?2:3);j++){
      const u=(age-j*.096)/.46,a=pulse(u),r=ease(u)*(2.14-.27*j);
      if(!a)continue;
      const z=point.z+.82*u;
      fx.pressure(e,point.x,point.y,z,r,u,a*.83,j%2?0xffd286:c,j+2,true);
      glint(fx,point.x,point.y,z,c,a*.64,1.24,.87,12);
    }
  }
  if(id===320||id===319||id===372){
    e.brushHits.forEach((hit,i)=>{
      const u=(t-hit)/(id===372 ? .77:.42),a=pulse(u);
      if(!a)return;
      bevel(fx,(p,s)=>{
        const q=(i?-1:1)*(s*4.7+u*3.4-3.8),r=2.22+.83*sin(s*PI);
        p.set(sin(q)*r,.65+s*(id===320?2.9:1.41),cos(q)*r);
      },i?fire:c,.77*a,.83,40);
    });
  }
}

// Vermilion lacquer, a white cutting edge, and a scattering of red leaves.
function leaves(fx,x,y,z,u,c,r){
  if(!pulse(u))return;
  for(let i=0;i<(fx.detail?17:7);i++){
    if(fx.count+4>fx.xyz.count)return;
    const q=i*2.4+u*1.7,d=r*(.35+noise(i+31))*ease(u);
    const a=q+5*u,w=.16*(.49+noise(i)),h=.073*sin(9*u+i);
    const px=x+d*cos(q),py=y+r*(u*(1.34*noise(i+4)-u)),pz=z+d*sin(q);
    for(const v of [-1,1])for(const s of [-1,1]){
      fx.vertex(px+s*w*cos(a),py+h*v+s*w*sin(a),pz+v*h,s,v-28,i%4?c:pearl,pulse(u));
    }
  }
}
function drawCut(fx,age,tilt,r,c,z){
  const a=pulse(age/.37);
  if(!a)return;
  const k=ease(age*9);
  const stroke=(p,s)=>{
    const x=r*(2*s-1)*k;
    p.set(x,1.31+tilt*x+.41*sin(s*PI),z+.54*sin(s*PI)+.52*age);
  };
  bevel(fx,stroke,c,a,.81,30,1.02,z-.93);
  fx.line(c,.54*a,.094,24,stroke);
  glint(fx,0,1.61,z+.55,pearl,a*flash(age,.053,.055),r*.82,.17);
}
function taidao(fx,e,t,id){
  const head=tip(fx,e),age=t-(e.brushHits[0]??Infinity);
  if(id>=516&&id<=519||id>=475&&id<=477){
    flareHit(fx,head.x,head.y,head.z,pearl,t,.79);
    embers(fx,head.x,head.y,head.z,red,t/.36,.84,13);
    return;
  }
  if(id>=526&&id<=533){
    const dir=(id-526)%4,x=[0,-1,1,0][dir],z=[1,0,0,-1][dir],u=t/.47;
    const k=ease(u);
    bevel(fx,(p,s)=>{
      const d=(s-1)*2.88*k;
      p.set(x*d+z*.68,.27+1.84*s,z*d-x*.68);
    },rose,.88*pulse(u),.78,26);
    leaves(fx,-x,1.55,-z,u,red,1.77);
    glint(fx,head.x,head.y,head.z,pearl,flash(t,.074,.055),1.46,.46);
    return;
  }
  if(id===540){
    const a=clamp(t*10);
    glint(fx,head.x,head.y,head.z,pearl,.78*a,1.19,.29);
    glint(fx,head.x,head.y,head.z,red,.56*a,.74,1,12);
    return;
  }
  if(id===535||id===536){
    const u=id===535?t/1.2:.78+t/.77;
    if(id===535)gather(fx,head,t,u,red,1.55);
    const a=pulse(u/1.6);
    for(let j=0;j<2;j++)bevel(fx,(p,s)=>{
      const q=(s+u)*4.6+j*PI,d=.98+.22*sin(PI*s);
      p.set(d*cos(q),.1+2.34*s,d*sin(q));
    },j?rose:gold,.68*a,.36,32);
    embers(fx,0,.7,0,gold,u/1.6,1.44,21);
    return;
  }
  if(id===473){
    gather(fx,head,t,t/.51,red,1.98);
    const node=e.names.get('attackdonut'),center=fx.anchor(e,'attackdonut');
    if(node&&center){
      const {x,y,z}=center,r=node.key[8]*.08*node.source.dimensions[1];
      // The donut centre is chest-high. Only the ground front should
      // query terrain. Keep the corona and sparks at the attack altitude.
      const u=(t-.505)/.51,a=pulse(u);
      fx.shockwave(e,x,.08,z,r,t*5,a,.72,red);
      fx.ring(x,y,z,r,rose,.8*a,t*6,.07,.44);
      glint(fx,x,y,z,red,.82*a,2.2,.75,16);
      embers(fx,x,y,z,rose,u,r*.62,27);
      leaves(fx,x,y+.74,z,(t-.505)/.69,rose,r*.82);
    }
    return;
  }
  if(id===469){leaves(fx,0,1.37,1,t/.75,rose,2);return;}
  cuts(fx,e,t,id===462||id===479?rose:red,pearl,.23);
  if(id===487){
    e.brushHits.forEach((hit,i)=>drawCut(fx,t-hit,(i%2?-1:1)*(.14+.13*i),1.91+i*.22,i%2?rose:red,1.31+i*.18));
    return;
  }
  if(id===474||id===468||id===542){
    if(id===474&&t<.32)gather(fx,head,t,t/.32,rose,1.7);
    drawCut(fx,age,id===542 ? .09:-.34,id===474?3.44:2.52,red,1.7);
    leaves(fx,0,1.66,1.75,age/.6,red,2.55);
  }else if(id===466||id===467||id===465){
    e.brushHits.forEach((hit,i)=>{
      const p=e.limbs?.[0]?.hits?.[i]?.clone().applyMatrix4(fx.inverse)??head;
      impact(fx,p.x,Math.max(.03,p.y-.25),p.z,t-hit,2.04,red);
      leaves(fx,p.x,p.y+.35,p.z,(t-hit)/.55,rose,1.53);
    });
  }else if(id===471||id===463||id===470){
    const u=age/.42;
    if(pulse(u))bevel(fx,(p,s)=>{
      const q=(s-.49)*2.65+(u-.2)*.84;
      p.set(.6*sin(q),1.31+(id===463?-1:1)*2.12*sin(q),2.68*cos(q));
    },rose,.78*pulse(u),.81,34);
  }else if(id===461||id===462||id===464||id===449){
    leaves(fx,0,1.52,1.73,age/.56,red,1.1);
  }
}

// Crossed silver and violet blades. 合太极 uses the ten authored moving
// sword anchors, with procedural light blades in place of the opaque copies.
function formation(fx,e,t){
  const a=pulse(t/2.52);
  if(!a)return;
  for(let i=0;i<10;i++){
    const p=fx.anchor(e,'attacksssmodel_'+i);
    if(!p||fx.count+4>fx.xyz.count)continue;
    const {x,y,z}=p,q=PI*.2*i+t*2.5;
    const c=i%2?iris:ice;
    // Slightly splayed upright swords. Turn each flat against the eye
    // around its long axis so an orbit never collapses into a dot.
    const dx=.38*cos(q),dz=.38*sin(q);
    const side=fx.side.set(fx.eye.x-x,fx.eye.y-y,fx.eye.z-z)
      .cross(fx.tangent.set(dx,1,dz)).normalize().multiplyScalar(.61);
    for(const v of [0,1])for(const s of [-1,1]){
      const d=(v-.48)*2.58;
      fx.vertex(x+d*dx+s*side.x,y+d+s*side.y,z+d*dz+s*side.z,s,v-3,c,a);
    }
    fx.join();
    glint(fx,x+dx*1.22,y+1.22,z+dz*1.22,c,a*(.65+.34*sin(q*3)),.55);
  }
  stamp(fx,0,.073,0,3.12*ease(t*3),-t,24,ice,.74*a);
}
function phoenix(fx,e,t,id){
  const u=id===557?clamp(t/.88):id===584?1:1+clamp(t/.53);
  const open=ease(u)*(1-.46*ease(u-1)),a=clamp(u*5)*clamp(2-u);
  if(!a)return;
  const clock=id===557?t:id===584?t+.94:t+1.9;
  // Two layered fans of feather-shaped blades unfurl behind the shoulders.
  const count=fx.detail?8:5;
  for(const side of [-1,1])for(let i=0;i<count;i++){
    const v=i/(count-1),q=1.1-.96*v+.19*sin(clock*6+v*2);
    const r=open*(3.48-.72*v),k=ease(u-1);
    const x=side*(.32+r*cos(q)),y=1.28+r*sin(q),z=-.67+4*k+v*.53;
    // Each vane has a curved shaft and a tapered translucent edge.
    const n=fx.detail?16:9;
    if(fx.count+2*(n+1)>fx.xyz.count)return;
    for(let j=0;j<=n;j++){
      const s=j/n,h=sin(PI*s),px=x*(.09+.91*s),py=1.19+(y-1.19)*s-.69*h,pz=z*s-.38;
      const w=.41*h*open;
      for(const b of [-1,1]){
        fx.vertex(px+b*w*sin(q)*side,py-b*w*cos(q),pz+b*w*.52,b,s-32,
          i%2?gold:fire,a*.88*Math.sqrt(Math.max(0,h)));
      }
      if(j)fx.join();
    }
    glint(fx,x,y,z-.38,pearl,a*flash(sin(clock*8+v*4),.78,.31),.37);
  }
  embers(fx,0,.21,0,gold,(clock*1.25)%1,2.24,27);
  if(id===585)impact(fx,0,.05,2,t,3.85,fire);
}
function twin(fx,e,t,id){
  if(id===244){formation(fx,e,t);return;}
  if(id===587){
    const a=pulse(t/.62);
    stamp(fx,0,.086,0,3.1+1.3*ease(t),-t-2.5,24,iris,a*.68);
    embers(fx,0,.35,0,ice,t/.62,3.39,31);return;
  }
  if([557,584,585].includes(id)){phoenix(fx,e,t,id);return;}
  cuts(fx,e,t,ice,iris,.195);
  if(id===237||id===238){
    leaves(fx,id===237?1:-1,1.21,0,t/.45,id===237?ice:iris,1.58);
  }
  if(id===556||id===589||id===239||id===242){
    const large=id===556||id===589;
    for(const node of e.nodes){
      if(!/^attack(sphere|wave|slash)/i.test(node.source.name))continue;
      const keys=node.source.keys,u=(t-keys[0][0])/(keys.at(-1)[0]-keys[0][0]);
      if(!pulse(u))continue;
      const b=fx.waveBounds(e,node);
      if(b)glint(fx,b.center.x,b.center.y,b.center.z,ice,pulse(u),Math.max(.66,b.width),.66,12);
    }
    const a=pulse((t-(e.brushHits[0]??Infinity))/(large?1.17:.72));
    for(const side of [-1,1]){
      const c=side>0?ice:iris;
      const arc=(p,s)=>{
        const q=4.2*(s-1)+t*7,r=(large?3.58:2.56)*(.71+.33*s);
        p.set(side*r*sin(q),1.43+.91*sin(q*1.61+side),side*r*cos(q)+.58);
      };
      bevel(fx,arc,c,a,.73,39);
      const p=fx.focus;arc(p,1);
      glint(fx,p.x,p.y,p.z,c,a,1.48,.73,12);
      glint(fx,p.x,p.y,p.z,pearl,a,.87);
    }
  }else if([233,234,240,243,235,236].includes(id)){
    e.brushHits.forEach((hit,i)=>{
      for(const side of [-1,1]){
        const age=t-hit,tilt=id===243 ? .78:id===234 ? .16:.49;
        drawCut(fx,age,tilt*side,1.82,side>0?ice:iris,1.46+.38*i);
      }
    });
  }else if([228,229,182,241].includes(id)){
    const age=t-(e.brushHits[0]??Infinity);
    embers(fx,0,.45,1.1,iris,age/.49,1.21,17);
  }
}
export function paintForge(fx,e,t){
  const id=e.brushPose.id;
  if(landings.has(id)){
    const u=(t-e.landedAt)/.43;
    if(pulse(u)){
      const c=e.forgeLight==='hammer'?gold:e.forgeLight==='taidao'?rose:ice;
      fx.ring(0,.09,0,1.94*ease(u),c,.67*pulse(u),t*4,.04,.29);
      embers(fx,0,.13,0,c,u,1.51,14);
    }
  }else if(e.forgeLight==='taidao')taidao(fx,e,t,id);
  else if(e.forgeLight==='dual-sword')twin(fx,e,t,id);
  else{
    hammerArt(fx,e,t,id);
    // Keep the existing hand-painted pressure fronts and ground collision.
    if([325,326,327,328,566,567].includes(id))return false;
  }
  return true;
}
