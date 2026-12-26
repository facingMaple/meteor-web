// 乾坤刀 · 日月 / 指虎 · 虎魄. Local metres, sampled from the combat clocks.
import {Vector3} from './vendor/three.module.js';
import {sampleLimbs,clamp,ease,pulse,noise,glint,flash,embers,flareHit,bevel,trail,focus,crescent,seal,shards,plume} from './light-brush.js';

const {sin,cos,PI}=Math,tau=PI*2;
const moon=0x46ccff,indigo=0x7754ff,sun=0xffad39,pearl=0xfff6d5;
const tiger=0xff6619,blood=0xff1934,amber=0xffc052;
const landings=new Set([427,428,429,459]);
const tracks={
  405:'r',406:'r',407:'L',408:'R',409:'L',410:'LR',411:'LR',412:'L',413:'R',
  414:'r',415:'LR',416:'LR',417:'L',418:'R',419:'L',420:'RL',421:'Lr',422:'l',
  423:'LR',424:'L',425:'LR',426:'LR',489:'LR',
  430:'Rr',431:'RL',438:'r',439:'r',440:'Rr',441:'RL',444:'RL',445:'RL',
  447:'RL',448:'RL',458:'r',520:'L',521:'RL',523:'RL',568:'r',570:'R',
  485:'RL',486:'RL',524:'RL'
};
export function stanceWeapon(e,pose){
  const id=pose?.id;
  // Namespaced styles borrow POS numbers, never their parent's artwork.
  if(!id||e.id!=='pos'+id)return null;
  if((id>=405&&id<=429)||id===488||id===489)return 'knuckle';
  if((id>=430&&id<=434)||(id>=438&&id<=456)||id===458||id===459||(id>=520&&id<=524)||id===485||id===486||id===487||(id>=568&&id<=570))return 'qiankun';
  return null;
}

export function sampleStance(e,state,socket){
  const id=state.pose.id;
  e.stanceFrame=state.frame;
  if(landings.has(id)){
    if(state.frame>state.pose.start)e.landedAt??=e.time;
    return;
  }
  if(e.stageId!==id){e.stageId=id;e.stageStart=e.time-(state.effectTime??0);}
  const fist=e.stanceLight==='knuckle';
  sampleLimbs(e,state,socket,tracks[id]??'R',fist?[0,0,0]:[0,-22.29,0]);
  for(const limb of e.limbs??[]){
    const point=limb.path.at(-1)?.point;
    if(!point)continue;
    state.pose.attacks.forEach(({start},i)=>{
      if(state.frame>=start)(limb.contacts??=[])[i]??=point;
    });
  }
}
function local(fx,world){
  return world?world.clone().applyMatrix4(fx.inverse):new Vector3(0,1.45,1.1);
}
function end(fx,e,i=0){return local(fx,e.limbs?.[i]?.path.at(-1)?.point);}
function active(fx,e,name){
  const node=e.names.get(name);
  if(!node)return null;
  const keys=node.source.keys,start=keys[0][0],last=keys.at(-1)[0];
  if(e.time<start||e.time>last||(!e.live&&e.retiredAt<start))return null;
  const bounds=fx.waveBounds(e,node);
  return bounds&&{...bounds,u:(e.time-start)/(last-start)};
}
function spirit(fx,p,r,c,a,t){
  if(!(a>.01))return;
  const side=fx.focus.set(fx.eye.z-p.z,0,p.x-fx.eye.x).normalize();
  const pivot=new Vector3();
  const n=fx.detail?6:3;
  for(const sign of [-1,1])for(let i=0;i<n;i++){
    const v=i/n,q=t*9+i*2.4+sign;
    const d=sign*r*(.62-.22*v);
    pivot.copy(p).addScaledVector(side,d);pivot.y+=r*(.31-.79*v);
    const dx=sign*r*(.59+.49*sin(PI*v)+.12*cos(q));
    plume(fx,pivot,dx*side.x,r*(.94-1.38*v+.16*sin(q)),dx*side.z,
      r*.39,i%2?c:c===blood?0xdb044d:0xff3211,a*.71,q);
  }
  glint(fx,p.x,p.y,p.z,c,a*1.24,r,1,44);
  for(const sign of [-1,1]){
    pivot.copy(p).addScaledVector(side,sign*r*.34);
    glint(fx,pivot.x,p.y+.17*r,pivot.z,pearl,a,.36*r,.27);
  }
}
function eclipse(fx,e,t){
  const gather=clamp((t-.42)/1.04),release=clamp((t-1.5)/1.15);
  const a=gather*clamp((2.65-t)*4);
  if(!a)return;
  const r=1.44+1.65*ease(gather)+release*.78;
  const p=new Vector3(0,2.03,3.48);
  const angle=t*1.85+release*3;
  seal(fx,p,r,angle,.21,0x3e56ff,a*.99);
  seal(fx,new Vector3(0,.082,2.3),r*1.27,-angle*.39,PI/2,indigo,a*.57,24);
  if(t<1.5)shards(fx,p,gather,4.28,moon,42,true);
  if(release>0)shards(fx,p,release,4.57,sun,44);
  // Six faceted blades extinguish successively on their own impact keys.
  for(let i=0;i<6;i++){
    const keys=e.names.get('slash0'+(i+1))?.source.keys;
    if(!keys)continue;
    const age=t-keys[0][0],u=clamp(age/.16),q=i*PI/3+gather*1.2;
    const d=r*.88*(1-ease(u));
    const x=p.x+cos(q)*d,y=p.y+sin(q)*d,c=i%2?sun:moon;
    const gain=a*(1-u);
    if(gain>.005&&fx.count+4<=fx.xyz.count){
      for(const v of [-1,1])for(const h of [-1,1]){
        const length=v*(.45+.42*gather);
        fx.vertex(x+cos(q+.86)*length-.19*h*sin(q+.86),y+sin(q+.86)*length+.19*h*cos(q+.86),
          p.z+v*.42,h,v-52,c,gain*1.43);
      }
      fx.join();
    }
    glint(fx,x,y,p.z,c,gain,.96,.58);
  }
}
function fall(fx,e,t){
  const p=new Vector3(0,.09,2.13);
  const u=t/1.18;
  seal(fx,p,1.4+2.1*ease(u),3.5*u,PI/2,moon,pulse(u)*.79,24);
  seal(fx,p,2+2.87*ease(u),-4.8*u,PI/2,indigo,pulse(u));
  shards(fx,p,t/.55,3.18,moon,27,true);
  const down=clamp((t-.14)/.41);
  const a=clamp(t*4)*clamp((.78-t)*5);
  if(a){
    const h=5.37*(1-down*down);
    const center=new Vector3(0,h+.47,p.z);
    seal(fx,center,1.74,6*t,.19,moon,a);
    plume(fx,center,0,3.3,-.47,1.56,moon,.96*a,t*15);
  }
  e.brushHits.forEach((hit,i)=>{
    const k=(t-hit)/.43;
    if(!pulse(k))return;
    const base=new Vector3((i-1)*1.08,.11,p.z);
    const c=i===1?sun:moon;
    plume(fx,base,(i-1)*1.7,(i===1?5.2:3.71)*ease(k*3),.56,1.51,c,pulse(k)*1.5,t*13);
    shards(fx,base,k,2.81,c,22);
    fx.glow(base.x,base.y,base.z,c,pulse(k),3.2);
  });
}
function bladeTrails(fx,e,id,t){
  const spear=id>=442&&id<=445;
  const finisher=id>=451&&id<=456;
  for(const [index,limb] of (e.limbs??[]).entries()){
    const {key,path}=limb;
    if(!path.length)continue;
    const c=key==='L'?sun:key==='r'?pearl:spear?moon:finisher?indigo:0x42ebe1;
    const p=end(fx,e,index);
    const f=e.stanceFrame;
    for(const [i,hit] of e.brushPose.attacks.entries()){
      const {start,end:last}=hit;
      const a=clamp((f-start+5)/4)*clamp((last+8-f)/7);
      if(!a)continue;
      const strength=key==='L'&&spear ? .55:1;
      trail(fx,e,start-5,last+3,c,strength*a,spear ? .32:.22,path);
      glint(fx,p.x,p.y,p.z,c,a*strength,.59,.64);
      const age=t-e.brushHits[i],point=limb.contacts?.[i];
      if(point&&age<.48){
        const h=local(fx,point);
        flareHit(fx,h.x,h.y,h.z,c,age,key==='L'?.52:.81);
        if(!finisher&&key==='R')shards(fx,h,age/.37,1.67,sun,11);
      }
    }
  }
}

// 死斗. Six broad cuts and six glancing reflections have independent
// animation keys. They continue at the cast site after the blade is seated.
function finale(fx,e,t){
  if(e.live||e.finishingCuts)eclipse(fx,e,t);
  for(const node of e.nodes){
    const name=node.source.name;
    if(!name.startsWith('SLASH'))continue;
    const keys=node.source.keys,start=keys[0][0],last=keys.at(-1)[0];
    if(t<start||t>last||(!e.live&&!e.finishingCuts))continue;
    const u=(t-start)/(last-start),i=Number(name.slice(-1))-1;
    const broad=!name.includes('_'),c=i%2?sun:moon;
    const origin=fx.anchor(e,name);
    if(!origin)continue;
    const p=origin.clone(),sign=i%2?1:-1;
    const tilt=[.56,-.63,-.12,1.12,-.95,.08][i];
    if(broad){
      crescent(fx,p,u,c,3.36+.47*ease(u),tilt,sign,1.16);
      embers(fx,p.x,p.y,p.z,c,u,2.23,19);
      shards(fx,p,u,i===5?4.17:2.78,c,i===5?33:17);
      if(i===5){
        const a=pulse(u);
        for(const side of [-1,1])plume(fx,p,side*5.2,1.13,.4,1.67,side<0?moon:sun,a,12*u);
        fx.glow(p.x,p.y,p.z,moon,a,4.6);
      }
      glint(fx,p.x,p.y,p.z,c,.75*pulse(u),2.4,.55,12);
    }else{
      crescent(fx,p,u,i%2?indigo:moon,2.65,tilt-.17,sign,.55);
      glint(fx,p.x,p.y,p.z,pearl,flash(u,.22,.082),1.64,.17);
    }
  }
}
// The detached right dummy can swing below the floor. Travel to the
// crossing contact planes on the blade clock, then reel back to the grip.
function hook(fx,e,t){
  const box=active(fx,e,'attackblade'),blade=end(fx,e);
  focus(fx,blade,t/.34,moon,1.54);
  const target=e.names.get('attacklight01');
  if(box&&target){
    const {keys}=target.source,link=e.names.get('attackblade').source.keys;
    const reach=fx.waveBounds(e,target)?.center;
    if(!reach)return;
    const out=ease((t-link[0][0])/(keys[0][0]-link[0][0]));
    const home=clamp((t-keys.at(-1)[0])/(link.at(-1)[0]-keys.at(-1)[0]));
    const travel=out*(1-home*home);
    const p=blade.clone().lerp(reach,travel);
    p.x+=sin(travel*PI)*(home?-1.83:.66);p.y+=sin(travel*PI)*.71;
    const a=pulse(box.u),length=p.distanceTo(blade);
    if(length>.35){
      const curve=(v,s)=>{
        const q=PI*s;
        v.lerpVectors(blade,p,s);v.y-=sin(q)*Math.min(.98,length*.074);
        v.x+=.29*sin(q)*sin(4*q-t*13);
      };
      fx.line(moon,a*.71,.26,38,curve);
      const links=Math.min(fx.detail?32:15,Math.ceil(length/.52));
      for(let j=0;j<links;j++){
        const s=(j+.5)/links;
        fx.line(j%2?moon:sun,a*.95,.068,12,(q,h)=>{
          curve(q,s+.57*cos(h*tau)/links);
          const angle=j*PI/2+3*t;
          q.x+=.134*cos(angle)*sin(h*tau);q.y+=.134*sin(angle)*sin(h*tau);
        });
      }
      const n=fx.detail?30:14;
      for(let i=0;i<n;i++){
        const v=fx.focus,s=(i+((t*7)%1))/n;curve(v,s);
        glint(fx,v.x,v.y,v.z,i%4?moon:sun,a*sin(PI*s),.29,.71);
      }
    }
    seal(fx,p,1.32+.92*travel,12*t,.54*sin(7*t),moon,a*1.35);
    plume(fx,p,0,.46,home?3.36:-3.36,1.21,moon,a,t*16);
    if(t>=keys[0][0]){
      const u=(t-keys[0][0])/.64;
      seal(fx,reach,1.63+1.41*ease(u),-4*u,.06,indigo,pulse(u),24);
      shards(fx,reach,u,3.48,sun,32);
    }
    glint(fx,p.x,p.y,p.z,moon,a,1.59,.86,12);
    glint(fx,p.x,p.y,p.z,pearl,a,1.23,.48);
    fx.glow(p.x,p.y,p.z,moon,a,2.2);
  }
  for(let i=1;i<=2;i++){
    const wing=active(fx,e,'attacklight0'+i);
    if(wing)crescent(fx,wing.center,wing.u,i===1?moon:sun,wing.width,i===1 ? .64:-.64);
  }
}
function qiankun(fx,e,id,t){
  const age=t-(e.brushHits[0]??Infinity),tip=end(fx,e);
  if(id===570)return hook(fx,e,t);
  if(id===456||id===487)finale(fx,e,t);
  if(id===487)return;
  if(id===485||id===486||id===524){
    const u=(t-e.stageStart)/.28;
    glint(fx,tip.x,tip.y,tip.z,sun,pulse(u),1.21,.26);
    embers(fx,tip.x,tip.y,tip.z,moon,u,.69,9);return;
  }
  bladeTrails(fx,e,id,t);
  if([430,440,431,441,447,448,521].includes(id)){
    const p=tip.lerp(end(fx,e,1),.5),u=(t-e.stageStart)/.54;
    focus(fx,p,u,moon,1.37);
    glint(fx,p.x,p.y,p.z,sun,flash(u,.62,.19),1.29,.24);
    return;
  }
  if(id===523){
    const hand=end(fx,e,1),u=age/1.09;
    crescent(fx,hand,u,sun,1.59,-.18,-1);
    glint(fx,hand.x,hand.y,hand.z,moon,pulse(u),1.28,.75,12);
    return;
  }
  if(id===568){
    const p=new Vector3(0,.1,0);
    seal(fx,p,1.1+2.31*ease(t/.65),-t*6,PI/2,moon,pulse(t/.75));
    shards(fx,p,t/.68,2.64,sun,28,true);
  }
  if(id===569){
    fall(fx,e,t);
    for(let i=1;i<=5;i++){
      const v=active(fx,e,'attackwave0'+i);
      if(!v)continue;
      const p=v.center;
      glint(fx,p.x,p.y,p.z,i%2?moon:sun,pulse(v.u),1.26,1.34,16);
      embers(fx,p.x,p.y,p.z,sun,v.u,1.03,9);
    }
    e.brushHits.forEach((hit,i)=>crescent(fx,new Vector3(0,1.31,2.27),(t-hit)/.31,
      i%2?moon:sun,2.7,(i-1)*.49,i%2?1:-1));
    return;
  }
  if(id===438||id===439||id===568||id===458){
    const p=local(fx,e.limbs?.at(-1)?.contacts?.[0]);
    if(id===438||id===439)fx.pressure(e,p.x,.074,p.z,2.12*ease(age/.42),age/.42,pulse(age/.42),sun);
    embers(fx,p.x,p.y,p.z,sun,age/.47,1.21,16);return;
  }
  if(id===449||id===450){
    const v=active(fx,e,'attackbox');
    if(v)e.drawPoint??=v.center.clone().applyMatrix4(fx.world);
    const p=local(fx,e.drawPoint??e.limbs?.[0]?.contacts?.[0]);
    const u=age/.56;
    crescent(fx,p,u,id===449?moon:indigo,3.65,id===449 ? .09:1.23,id===449?1:-1);
    glint(fx,p.x,p.y,p.z,sun,flash(age,.068,.06),2.47,.18);
    if(pulse(u)){
      const vertical=id===450;
      const base=p.clone();
      base[vertical?'y':'x']-=vertical?1.16:2.29;
      plume(fx,base,vertical?.48:5.3,vertical?4.28:.54,.38,1.03,
        vertical?indigo:moon,.84*pulse(u),t*15);
      shards(fx,p,u,2.84,vertical?sun:moon,21);
    }
    return;
  }
  if(id>=451&&id<=456){
    if(id===451){
      focus(fx,tip,t/.41,indigo,1.88);
      seal(fx,new Vector3(0,1.84,-.73),2.86*ease(t/.6),t*4,.28,moon,pulse(t/.98));
    }
    const box=active(fx,e,id===451||id===456?'attackbox01':'attackbox');
    if(box)e.cutCenter??=box.center;
    e.brushHits.forEach((hit,i)=>{
      const sign=(id+i)%2?1:-1;
      const impact=e.cutCenter??new Vector3(0,1.28,1.95);
      shards(fx,impact,(t-hit)/.47,2.76,sign===1?moon:sun,19);
      seal(fx,impact,2.82,sign*(t-hit)*6,sign*.71,indigo,.7*pulse((t-hit)/.48));
      crescent(fx,e.cutCenter??new Vector3(0,1.28,1.95),(t-hit)/.43,
        sign===1?moon:sun,id===456?3.1:2.14,sign*(.27+.23*(id%4)),sign);
    });
    return;
  }
  if(id===444||id===445){
    const u=age/.56,a=pulse(u);
    if(!a)return;
    bevel(fx,(p,s)=>{
      const q=(id===444?1:-1)*(4.81*s+u*4.3);
      p.set(2.72*cos(q),1.32+.46*sin(q*2),2.72*sin(q));
    },id===444?moon:sun,.73*a,.66,42);
  }
  if(id===520||id===522||id===446||id===434){
    const p=local(fx,e.limbs?.[0]?.contacts?.[0]);
    crescent(fx,p,age/.38,id===522?moon:sun,id===434?2.31:1.5,id===446?1.32:-.26);
  }
}

// Tiger stripes flare open on a short, curved plane through the contact.
// Each claw has a different length and a separate ignition time.
function rake(fx,p,age,sign,scale,c){
  for(let i=-1;i<=1;i++){
    const u=(age-.019*(i+1))/.33,a=pulse(u);
    if(!a)continue;
    const curve=(v,s)=>{
      const q=(s*ease(u*3.8)-.5)*(i===0?2.37:1.92);
      v.set(p.x+scale*(sign*(q*.71+.21*q*q)+i*.23),p.y+scale*(q*.79-sign*i*.14),
        p.z+.28*scale*(1-q*q));
    };
    bevel(fx,curve,c,a,.46*scale,19,p.y+.7,p.z-.81);
    fx.line(i?c:pearl,a*.61,.055*scale,16,curve);
  }
}
const fistOrder={420:'RLLLL',423:'RLLRL',425:'RL'};
function punches(fx,e,t,id){
  const heavy=[409,417,418,419,424,425].includes(id);
  const fast=id===420||id===423;
  const order=fistOrder[id];
  for(const [i,{start,end:last}] of e.brushPose.attacks.entries()){
    const age=t-(e.brushHits[i]??Infinity),frame=e.stanceFrame;
    if(frame<start-4||age>.49)continue;
    for(const limb of e.limbs??[]){
      if(fast&&limb.key!==order[i])continue;
      const a=clamp((frame-start+4)/4)*clamp((last+6-frame)/6);
      const c=limb.left?amber:tiger;
      const p=local(fx,limb.path.at(-1)?.point);
      trail(fx,e,start-4,last+2,c,a,heavy ? .28:.17,limb.path);
      glint(fx,p.x,p.y,p.z,c,.86*a,heavy?1.04:.68,.81,12);
      if(!limb.contacts?.[i])continue;
      const h=local(fx,limb.contacts[i]);
      flareHit(fx,h.x,h.y,h.z,c,age,fast ? .55:heavy?1.03:.72);
      if([407,409,411,425].includes(id))rake(fx,h,age,limb.left?1:-1,id===411 ? .81:1,c);
      if(!fast&&id<421)shards(fx,h,age/.32,heavy?2.18:1.21,heavy?tiger:amber,heavy?16:9);
      if(heavy||fast){
        const hot=flash(age,.054,.075);
        glint(fx,h.x,h.y-.08,h.z,c,hot,heavy?1.45:.77,1,16);
        if(fast)glint(fx,h.x,h.y,h.z,pearl,hot,.68,.24);
      }
    }
  }
}
// A luminous tiger mask and a wake of orange vapour, bounded by the
// moving box. The wave never advances on an independent speed estimate.
function roar(fx,e,t){
  const paw=end(fx,e).lerp(end(fx,e,1),.5),node=e.names.get('attackbox');
  if(!node)return;
  const start=node.source.keys[0][0];
  focus(fx,paw,t/start,amber,1.9);
  const charge=clamp(t/start),aura=charge*clamp((start-.005-t)*6.3);
  spirit(fx,new Vector3(0,2.25+.68*charge,.78),1.1+1.26*charge,tiger,.83*aura,t);
  shards(fx,paw,charge,3.28,amber,34,true);
  seal(fx,new Vector3(0,.09,0),2.79*ease(charge),2.87*t,PI/2,blood,aura*.68);
  const v=active(fx,e,'attackbox');
  if(!v)return;
  const {center:p,width:r,front,u}=v,a=clamp(u*13)*clamp((1-u)*6);
  const back=Math.max(.4,front-5.7*r);
  glint(fx,p.x,p.y,p.z,tiger,a*.32,r*1.74,.88,12);
  spirit(fx,p,r*1.48,tiger,a,t);
  for(const sign of [-1,1]){
    const h=new Vector3(p.x+sign*r*.58,p.y-.34*r,p.z-.49*r);
    plume(fx,h,sign*.87*r,.72*r,back-h.z,1.22*r,sign<0?blood:tiger,a*.83,t*22);
    rake(fx,h,.095+.073*u,sign,.65*r,amber);
  }
  for(const sign of [-1,1]){
    bevel(fx,(q,s)=>{
      const d=(1-s)*r;
      q.set(p.x+sign*(.67*r+.51*d)*sin(s*PI),p.y+d*.45*sin(s*6+u*12),
        back+(front-back)*s);
    },sign===1?amber:tiger,a*.92,.86*r,28,p.y-.52,back);
  }
  for(let j=0;j<(fx.detail?28:12);j++){
    const k=(noise(j+32)+u*1.6)%1,q=j*2.4+u*2;
    glint(fx,p.x+r*k*cos(q),p.y+r*k*sin(q),p.z-k*(p.z-back),
      j%3?amber:tiger,a*sin(PI*k),.23+.22*noise(j+7));
  }
  fx.glow(p.x,p.y,p.z,amber,a,2*r);
}
function skyStrike(fx,e,t){
  const v=active(fx,e,'attackbox');
  const hands=end(fx,e).lerp(end(fx,e,1),.5);
  if(t<1.1){
    focus(fx,hands,t/1.1,tiger,2.21);
    shards(fx,hands,t/1.1,3.16,tiger,27,true);
  }
  // As the tiger rises, draw its landing mark under the actual impact.
  const impact=e.names.get('attackball02');
  if(impact&&t>.49&&t<1.83){
    const hit=fx.waveBounds(e,impact);
    if(hit){
      const ground=hit.center.clone().applyMatrix4(fx.world);
      const y=fx.groundHeight?.(ground.x,ground.z,ground.y+2);
      if(Number.isFinite(y)&&Math.abs(y-ground.y)<4.5)ground.y=y;
      const center=local(fx,ground);center.y+=.1;
      const u=clamp((t-.49)/1.08),gain=u*clamp((1.83-t)*4);
      seal(fx,center,4.91-1.86*u,t*4.1,PI/2,blood,gain*.96);
      shards(fx,center,u,4.13,amber,29,true);
    }
  }
  if(v&&t<1.58){
    const p=v.center,a=clamp((t-.55)*3.5)*clamp((1.58-t)*6);
    const drop=clamp((t-1.1)*2.4);
    glint(fx,p.x,p.y,p.z,tiger,a*(.14+.5*drop),2.98,.95,12);
    // The box waits above the camera before the plunge. Keep the crown
    // close to the fists until the descending box reaches it.
    const crest=p.clone();
    crest.y=Math.min(crest.y,3.14);
    const dive=clamp((3.14-p.y)*.46);
    spirit(fx,crest,1.91+1.17*dive,0xff3b09,a*(.61+.32*dive),t);
    plume(fx,crest,0,2.2+6.9*drop,0,2.21,blood,a*(.43+.57*dive),t*22);
    for(let i=0;i<3;i++){
      const q=tau*i/3+t*6;
      bevel(fx,(b,s)=>{
        const w=q+2.79*s,d=(.44+.93*s)*v.width;
        b.set(p.x+cos(w)*d,p.y+s*(.81+drop*5.1),p.z+sin(w)*d);
      },i===1?amber:tiger,(.34+.41*drop)*a,1,29,p.y,p.z);
    }
  }
  for(const name of ['attackball02','attackball03']){
    const ball=active(fx,e,name);
    if(!ball)continue;
    if(!e.tigerGround){
      const world=ball.center.clone().applyMatrix4(fx.world);
      const floor=fx.groundHeight?.(world.x,world.z,world.y+2);
      if(Number.isFinite(floor)&&floor>world.y-4.5)world.y=floor;
      e.tigerGround=world;
    }
    const p=local(fx,e.tigerGround),u=ball.u,first=name==='attackball02';
    fx.pressure(e,p.x,p.y+.12,p.z,ball.width,u,pulse(u),first?blood:amber,first?2:5);
    if(first){
      glint(fx,p.x,p.y+.1,p.z,tiger,pulse(u),4.8,.76,16);
      embers(fx,p.x,p.y+.1,p.z,amber,u,4.1,37);
      seal(fx,p.clone().add(new Vector3(0,.12,0)),Math.min(ball.width,6.4),.2,PI/2,tiger,pulse(u)*1.26,40);
      shards(fx,p,u,6.42,amber,52);
      for(let j=0;j<(fx.detail?12:6);j++){
        const q=j*2.4,r=ball.width*.66;
        const d=new Vector3(p.x+r*cos(q),p.y+.08,p.z+r*sin(q));
        plume(fx,d,1.76*cos(q),(.86+noise(j))*2.43,1.76*sin(q),1.44,
          j%2?tiger:blood,pulse(u)*1.23,16*t+j);
      }
    }
  }
}
function knuckle(fx,e,id,t){
  if(id===416)return roar(fx,e,t);
  if(id===426)return skyStrike(fx,e,t);
  if(id===489){
    const u=t/.88;
    for(const [i,limb] of (e.limbs??[]).entries()){
      const p=local(fx,limb.path.at(-1)?.point);
      focus(fx,p,t/.41,blood,1.14);
      glint(fx,p.x,p.y,p.z,blood,pulse(u),1.34,.92,12);
      if(t>.22)rake(fx,p,t-.22,i?1:-1,.94,blood);
    }
    const awaken=ease(t/.37);
    // Two currents draw towards the gauntlets before the red crest fades.
    for(let i=0;i<2;i++){
      const hand=end(fx,e,i),side=i?1:-1;
      bevel(fx,(v,s)=>{
        const q=side*(1-s)*3.8+t*5.4+i*PI,d=(1-s)*(3.28-1.6*awaken);
        v.set(hand.x*s+d*cos(q),hand.y*s+3.42*(1-s)**2,hand.z*s+d*sin(q));
      },i?blood:0xef125a,pulse(u)*.94,.72,31);
    }
    const brow=new Vector3(0,2.38+awaken*.77,.39+.55*awaken);
    spirit(fx,brow,1.04+1.52*awaken,blood,pulse(u)*.94,t);
    seal(fx,new Vector3(0,.1,0),3.08*awaken,-t*4,PI/2,blood,pulse(u)*.93);
    shards(fx,brow,u,3.65,blood,36,true);
    for(const side of [-1,1]){
      const q=new Vector3(side*1.06,.13,.19);
      plume(fx,q,side*1.08,3.16*awaken,-.73,1.34,blood,pulse(u),17*t);
    }
    embers(fx,0,.22,0,blood,u,1.81,26);return;
  }
  if(id===488){
    embers(fx,0,.14,0,amber,t/.84,2.51,26);
    glint(fx,0,.2,0,tiger,pulse(t/.74),2.55,.49,12);return;
  }
  punches(fx,e,t,id);
  const age=t-(e.brushHits[0]??Infinity),p=end(fx,e);
  switch(id){
    case 411:{
      const u=age/.51;
      if(!pulse(u))return;
      for(const side of [-1,1]){
        bevel(fx,(q,s)=>{
          const angle=5*u+3.9*s,r=1.43+1.19*s;
          q.set(side*r*cos(angle),.51+1.44*s,side*r*sin(angle));
        },side>0?tiger:amber,pulse(u),1.12,34);
      }
      break;
    }
    case 412: case 413: case 415: {
      const side=id===412?-1:id===413?1:0;
      const u=age/.38;
      if(pulse(u))bevel(fx,(v,s)=>{
        const d=(1-s)*2.14;
        v.set(p.x+side*d,p.y-.55*sin(PI*s),p.z-(side ? .48:1.16)*d);
      },tiger,pulse(u),.76,26);
      break;
    }
    case 405: case 406: case 414: case 422: {
      const point=local(fx,e.limbs?.[0]?.contacts?.[0]);
      crescent(fx,point,age/.36,id===406?tiger:amber,1.27,id===414 ? .11:.56,id===405?-1:1);
      break;
    }
    case 410: case 417: case 424: {
      if(id===424){
        const u=clamp(t/.57);
        focus(fx,p,u,tiger,1.71);
        seal(fx,new Vector3(0,.1,.84),1.34+1.81*u,3*t,PI/2,tiger,pulse(u));
      }
      const box=active(fx,e,id===424?'attackupwave':'attackbox');
      const hit=box?.center??local(fx,e.limbs?.[0]?.contacts?.[0]);
      rake(fx,hit,age,id===410?-1:1,1.32,amber);
      if(box)glint(fx,hit.x,hit.y,hit.z,tiger,pulse(box.u),1.16,1.46,16);
      break;
    }
    case 418: case 419:{
      focus(fx,p,t/.34,tiger,1.25);
      const u=age/.42,h=local(fx,e.limbs?.[0]?.contacts?.[0]);
      fx.pressure(e,h.x,h.y,h.z+.68*ease(u),2.46*ease(u),u,pulse(u),tiger,1,true);
      break;
    }
    case 421:
      spirit(fx,new Vector3(0,2.36,.73),2.11*ease(t/.36),tiger,pulse(t/.66),t);
      for(let i=1;i<=2;i++){
        const wave=active(fx,e,'attackwave0'+i);
        if(wave)fx.pressure(e,wave.center.x,.085,wave.center.z,wave.width,wave.u,pulse(wave.u),i===1?tiger:amber,i);
      }
      break;
    case 425: case 423: case 420:
      if(id===425){
        const u=clamp(t/1.02);
        for(const side of [-1,1]){
          bevel(fx,(q,s)=>{
            const angle=s*4.8+u*7,r=.57+1.42*s;
            q.set(side*r*cos(angle),2.2-s*4.6,side*r*sin(angle));
          },side>0?blood:amber,pulse(u)*.98,1.96,35);
        }
      }
      e.brushHits.forEach((hit,i)=>{
        const u=(t-hit)/.32;
        if(!pulse(u))return;
        const contact=e.limbs?.find(l=>l.key===fistOrder[id][i])?.contacts?.[i];
        const h=local(fx,contact);
        plume(fx,h,(i%2?1:-1)*.64,.59,1.53,.74,i%2?tiger:amber,pulse(u),t*13);
        shards(fx,h,u,1.74,tiger,13);
      });
      if(e.brushHits[4]!=null){
        const hand=e.limbs?.find(l=>l.key==='L');
        rake(fx,local(fx,hand?.contacts?.[4]),t-e.brushHits[4],1,1.12,tiger);
      }
      break;
  }
}
export function paintStance(fx,e,t){
  const id=e.brushPose.id;
  if(landings.has(id)){
    const u=(t-e.landedAt)/.38;
    if(pulse(u)){
      const c=id===459?moon:amber;
      fx.pressure(e,0,.08,0,1.81*ease(u),u,.72*pulse(u),c);
      embers(fx,0,.11,0,c,u,1.19,13);
    }
    return;
  }
  if(e.stanceLight==='qiankun')qiankun(fx,e,id,t);
  else knuckle(fx,e,id,t);
}
