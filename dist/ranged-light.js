// Combat clocks, world-space projectiles and cast-local light share one batch.
import { Vector3 } from './vendor/three.module.js';
import { nativeIsInvisible } from './native-items.js';
import { sampleLimbs,clamp,ease,pulse,noise,glint,flash,embers,flareHit,bevel,trail,
  focus,crescent,seal,shards,plume } from './light-brush.js';

const {PI,cos,sin}=Math, tau=2*PI, flat=PI/2;
const frost=0x54beff, jade=0x00ffc3, blue=0x3052ff, violet=0x8927ff, lilac=0xc89fff;
const gold=0xffbc32, fire=0xff4207, red=0xff102e, pink=0xff3992, pearl=0xfffbea;
const aliases={211:332,214:338,219:223};
const families=new Map();
for(const [name,ids] of Object.entries({
  ninja:[461,462,463,464,465,466,467,468,469,470,471,472,473,474,478,479,483,484,
    526,527,528,529,530,531,532,533,535,536,540,541,542,543],
  dart:[200,201,202,203,204,209,210,211,214,329,551],
  wheel:[218,219,220,222,224,552,554,555],
  musket:[206,207,208,212,215,216,217]
}))for(const id of ids)families.set(id,name);

export function rangedWeapon(e,pose){
  const id=pose?.id,weapon=families.get(id);
  // Other styles borrow ninja motion numbers but own different effect graphs.
  if(!weapon||e.id!=='pos'+(aliases[id]??id))return null;
  return weapon;
}
const track={461:'l',462:'r',465:'r',471:'rl',472:'lr',214:'r',470:'RH'};
const origin=(y=0,z=0)=>new Vector3(0,y,z);
function local(fx,v){return v?v.clone().applyMatrix4(fx.inverse):origin(1.48,1);}
function hand(fx,e){return local(fx,e.limbs?.[0]?.path.at(-1)?.point);}
function elapsed(e,i=0){return e.time-(e.brushHits[i]??Infinity);}
const landing=new Set([211,329,483,484,555]);

export function sampleRanged(e,state,socket){
  const id=state.pose.id;
  e.motionFrame=state.frame;
  if(landing.has(id)){
    if(state.frame>state.pose.start)e.landedAt??=e.time;
    return;
  }
  e.castOrigin??=new Vector3().setFromMatrixPosition(e.brushTransform);
  sampleLimbs(e,state,socket,track[id]??'R',e.rangedLight==='musket'?[.83,-14.61,0]:[0,0,0]);
  for(const limb of e.limbs??[]){
    const point=limb.path.at(-1)?.point;
    if(!point)continue;
    for(const [i,hit] of e.brushHits.entries())if(Number.isFinite(hit))(limb.contacts??=[])[i]??=point;
  }
  const trace=e.actor.musketTrace;
  if(e.rangedLight==='musket'&&trace?.serial===state.serial)e.rayEnd=trace.end;
}
// Sample each node, including repeated names on 落樱雪. The graph contains
// helper shapes and audio cues as well as the actual moving contact volumes.
function volume(fx,e,node){
  if(!node)return;
  const keys=node.source.keys,first=keys[0][0],last=keys.at(-1)[0];
  if(e.time<first||e.time>last||(!e.live&&first>e.retiredAt))return;
  const b=fx.waveBounds(e,node);
  if(b)b.u=clamp((e.time-first)/Math.max(.001,last-first));
  return b;
}
function arc(fx,p,r,q,length,tilt,c,a,w=.6){
  if(!(a>.005))return;
  const curve=(v,s)=>{
    const theta=q-length*(1-s),d=r*(.76+.24*s);
    v.set(p.x+d*cos(theta),p.y+tilt*sin(theta),p.z+d*sin(theta));
  };
  bevel(fx,curve,c,a,w,29,p.y-.27,p.z);
  fx.line(c,a*.56,w*.29,24,curve);
}
function bolt(fx,p,end,t,c,a,w){
  if(!(a>.01))return;
  const seed=Math.floor(t*23);
  const curve=(v,s)=>{
    const d=w*sin(s*PI);
    v.lerpVectors(p,end,s);
    v.x+=d*(noise(seed+Math.floor(s*19))*2-1);
    v.z+=d*(noise(seed+33+Math.floor(s*15))*2-1);
    v.y+=d*(noise(seed+Math.floor(s*13)+24)-.5);
  };
  fx.line(c,a,w*.66,29,curve);
  fx.line(pearl,a*.93,w*.13,29,curve);
}
function detonate(fx,e,p,u,r,c){
  const a=pulse(u);
  if(!a)return;
  const k=ease(u*1.53);
  fx.pressure(e,p.x,p.y+.115,p.z,r*k,u,a,c,2);
  seal(fx,p,r*.93*k,.48,flat,c,a,40);
  glint(fx,p.x,p.y+.24,p.z,c,a,r*.89,.67,16);
  fx.glow(p.x,p.y,p.z,c,a*1.6,r*.9);
  shards(fx,p,u,r,c,33);
  const n=fx.detail?11:6;
  for(let j=0;j<n;j++){
    const angle=tau*(j+u*.56)/n,d=r*(.2+.36*noise(j+4))*k;
    const h=p.clone();h.x+=d*cos(angle);h.z+=d*sin(angle);
    plume(fx,h,cos(angle)*r*.44,r*(.45+.67*noise(j+7))*k,sin(angle)*r*.44,
      .27*r,j%2?fire:c,a*.91,j+u*15);
  }
}
// 忍刀 — paper seals, vanishing steps and the eight perimeter fires.
function blink(fx,e,t,id){
  const u=t/.61,a=pulse(u),start=local(fx,e.castOrigin);
  if(!a)return;
  const cold=id>=530?frost:lilac;
  for(const side of [-1,1]){
    const p=side<0?start:origin();
    const v=side<0?u:clamp((u-.25)*1.38);
    seal(fx,p.clone().add(origin(.11)),1.71,side*4*v,flat,violet,pulse(v),68);
    shards(fx,p,v,1.96,cold,18,side>0);
  }
  for(let i=0;i<5;i++){
    const p=start.clone().multiplyScalar(.21*i);
    p.y+=1.28;
    const q=sin(u*PI+i*.57);
    glint(fx,p.x,p.y,p.z,i%2?violet:blue,a*.72,1.19,1.61,12);
    plume(fx,p,(i-2)*.39,q*.73+1.2,.21,.5,cold,a*.68,t*14+i);
  }
}
function ninja(fx,e,id,t){
  if(id>=526&&id<=533)return blink(fx,e,t,id);
  const p=hand(fx,e),heart=origin(1.44,.16);
  if(id===535||id===536){
    const u=id===535?t/1.44:t/.72;
    const a=pulse(u);
    seal(fx,origin(.09),2.75*ease(u*2),4*u,flat,violet,a*.88,68);
    for(let k=0;k<3;k++)arc(fx,origin(.17+u*2.56),2.22*(1-u)+.23,k*tau/3+u*7,2.25,.64,k===1?frost:violet,a,.86);
    shards(fx,heart,u,2.86,lilac,36,id===535);
    glint(fx,0,1.42,0,violet,a,2.31,1.47,12);
    return;
  }
  if(id===468||id===469){
    const age=id===469?t:t-1.04;
    if(age<0){
      focus(fx,heart,t/1.04,red,2.31);
      seal(fx,heart,2.37-t,t*6,.07,red,pulse(t/1.17),68);
      shards(fx,heart,t/1.04,3.25,gold,35,true);
    }else if(e.live||e.persistAfterDeath){
      detonate(fx,e,origin(.085,.78),age/1.2,4.35,red);
      const a=pulse(age/.96);
      glint(fx,0,1.52,.78,gold,a,3.6,.94,12);
      for(let j=0;j<5;j++)arc(fx,origin(.58+age*2),2.8*ease(age*4),j*1.26+age*4,1.61,1.28,fire,a,.88);
    }
    return;
  }
  if(id===473){
    focus(fx,heart,t/.51,fire,2.61);
    const b=volume(fx,e,e.names.get('attackdonut'));
    if(b){
      const u=b.u,a=pulse(u);
      fx.pressure(e,0,.14,0,b.width,u,a,fire,2);
      for(let j=0;j<5;j++)arc(fx,b.center,b.width,j*tau/5+u*2,1.39,.47,j%2?gold:red,a,1.46);
    }
    detonate(fx,e,origin(.09),(t-.51)/.72,4.36,fire);
    return;
  }
  if(id===474){
    const u=t/1.86,a=pulse(u);
    seal(fx,origin(.08),5.7*ease(u*3),u*4,flat,red,a*.91,68);
    for(let j=0;j<3;j++)arc(fx,heart,3.8*ease(u*5),j*tau/3+t*6,2.52,1.68,j?red:violet,a,1.16);
    for(let j=1;j<=8;j++){
      const b=volume(fx,e,e.names.get('attackfire0'+j));
      if(!b)continue;
      const h=b.center.clone();h.y=.11;
      const gain=pulse(b.u);
      seal(fx,h,2.25,j+t*3,flat,fire,gain,68);
      plume(fx,h,0,Math.min(9,3+b.center.y),0,2.12,j%2?fire:red,gain*1.64,j+t*14);
      embers(fx,h.x,h.y,h.z,gold,b.u,3.12,21);
    }
    const core=e.names.get('attackfire09');
    if(core){
      const ignition=core.source.keys.find(k=>k[8]>=100)?.[0];
      if(ignition!=null)detonate(fx,e,origin(.11),(t-ignition)/.91,7.93,fire);
    }
    return;
  }
  const bind=id>=540&&id<=543;
  if(bind||id===466||id===467)focus(fx,p,t/((e.brushPose.attacks[0].start-e.brushPose.start)/30),violet,1.71);
  for(const [i,hit] of e.brushPose.attacks.entries()){
    const age=elapsed(e,i),c=i%2?pink:violet;
    if(e.motionFrame<hit.start-6||age>.64)continue;
    const gain=clamp((e.motionFrame-hit.start+6)/5)*clamp((hit.end+7-e.motionFrame)/7);
    for(const limb of e.limbs??[]){
      trail(fx,e,hit.start-6,hit.end+3,limb.left?frost:c,gain,.35,limb.path);
      const h=local(fx,limb.path.at(-1)?.point);
      glint(fx,h.x,h.y,h.z,c,gain,.91,.73);
      const contact=limb.contacts?.[i];
      if(!contact)continue;
      const v=local(fx,contact);
      flareHit(fx,v.x,v.y,v.z,limb.left?frost:lilac,age,.91);
      if(id===465||id===466)detonate(fx,e,origin(.09,v.z),age/.59,2.47,violet);
      else if(!limb.left||e.limbs.length===1) crescent(fx,v,age/.39,c,bind?2.46:1.43,id===464?.13:id===471?1.28:.65,i%2?-1:1);
    }
    if(bind){
      const b=volume(fx,e,e.names.get('attackbox01'));
      if(b)e.bindPoint??=b.center.clone().applyMatrix4(fx.world);
      const target=local(fx,e.bindPoint),u=age/.61;
      seal(fx,target,2.71*ease(u*4),u*5,.39,violet,pulse(u),68);
      shards(fx,target,u,2.81,lilac,25);
      if(id===543)detonate(fx,e,origin(.1,target.z),u,3.17,violet);
    }
  }
}

// A short world-space history stays with the shot, even after the thrower
// moves, changes weapons or recovers. Never extrapolate past a collision.
const histories=new WeakMap();
function wake(fx,source,p,c,width,a,reach){
  if(!source)return;
  let points=histories.get(source);
  if(!points){points=[];histories.set(source,points);}
  const last=points.at(-1);
  if(last&&last.distanceTo(p)>9)points.length=0;
  if(!points.length||last.distanceToSquared(p)>.0025)points.push(p.clone());
  while(points.length>16||points.length>2&&points[0].distanceTo(p)>reach)points.shift();
  if(points.length<2)return;
  const curve=(v,s)=>{
    const f=s*(points.length-1),i=Math.min(points.length-2,Math.floor(f));
    v.lerpVectors(points[i],points[i+1],f-i).applyMatrix4(fx.inverse);
  };
  fx.line(c,a,width,Math.min(32,points.length*3),curve);
}
function disc(fx,p,r,t,c,a,tilt){
  seal(fx,p,r,t,tilt,c,a*.95,60);
  glint(fx,p.x,p.y,p.z,c,.56*a,r*1.13,.6,12);
  for(let i=0;i<3;i++){
    const q=t+tau*i/3;
    glint(fx,p.x+.88*r*cos(q),p.y+.88*r*cos(tilt)*sin(q),p.z+.88*r*sin(tilt)*sin(q),
      i?c:pearl,a,.31*r,.78);
  }
}
function airborne(fx,shot,kind,hero){
  if(shot.removed||!shot.root?.visible||shot.visual?.userData?.butterflyBlade)return;
  const p=shot.root.position;
  if(!hero&&fx.eye.distanceToSquared(p)>55*55)return;
  const id=shot.context?.state?.poseId,spin=shot.spin??shot.age*16;
  fx.gain=hero?1:.72;
  if(kind==='wheel'){
    const c=shot.phase==='return'?gold:id===222?blue:jade;
    disc(fx,p,.94,spin,c,.96,1.12+sin(spin*.23)*.51);
    wake(fx,shot,p,c,.48,.91,6.8);
  }else{
    const c=id===210?red:id===209?frost:gold;
    glint(fx,p.x,p.y,p.z,c,1.51,.52,.58);
    wake(fx,shot,p,c,.19,1.35,4.5);
    if(id===209&&shot.previous)bolt(fx,shot.previous,p,shot.age,c,1,.16);
  }
}
export function paintFlights(fx,game,camera){
  const replicas=game.replicaProjectiles;
  fx.world.identity();fx.inverse.identity();camera.getWorldPosition(fx.eye);
  fx.detail=!fx.low;
  for(const s of game.projectiles?.active??[])airborne(fx,s,'dart',s.owner?.hero);
  for(const s of game.wheels?.active??[])airborne(fx,s,'wheel',s.owner?.hero);
  if(replicas?.samples)for(const s of replicas.samples.values())
    airborne(fx,s,s.kind,replicas.actors.get(s.ownerId)?.hero);
}
// 千刀万刮: a short rising squall splits into two counter-spinning blades.
// The cutting edges remain centred on the two moving attack volumes.
function twinGale(fx,e,t,p){
  const u=t/.57,charge=pulse(u);
  focus(fx,p,u,jade,1.86);
  const lift=volume(fx,e,e.names.get('attackwind01'));
  if(lift){
    const a=pulse(lift.u);
    for(let i=0;i<3;i++){
      const s=(lift.u+i/3)%1;
      const h=origin(.14+3.45*s);
      seal(fx,h,lift.width*(.85+.36*s),-t*12+i,.99+.4*s,i===1?frost:jade,
        a*sin(PI*s)*.92,76);
    }
    shards(fx,origin(.15),lift.u,3.35,jade,29);
  }
  seal(fx,p,1.43,t*14,.63,jade,charge,76);
  for(const j of [3,4]){
    const node=e.names.get('attackwind0'+j),b=volume(fx,e,node);
    if(!b)continue;
    const side=j===3?-1:1,ink=side>0?jade:frost;
    const a=clamp(b.u*14)*clamp((1-b.u)*5),turn=side*t*9;
    const h=b.center,r=b.width*1.36;
    wake(fx,node,h.clone().applyMatrix4(fx.world),ink,.79,a*1.19,8);
    seal(fx,h,r,turn,.52+side*.48*sin(t*7),ink,a*1.03,76);
    seal(fx,h,r*.72,-turn,.97,jade,a*.67,76);
    glint(fx,h.x,h.y,h.z,ink,a*.55,r*.77,.62,12);
    // Flecks break off each spinning edge and rise into the wake.
    for(let k=0;k<(fx.detail?15:6);k++){
      const v=(noise(k+5)+t*2.2)%1,q=turn*.48+2.4*k;
      const d=r*(.23+v*.73);
      glint(fx,h.x+cos(q)*d,h.y+r*(v-.41),h.z+d*sin(q),
        k%3?ink:pearl,a*pulse(v),.07+.15*noise(k),1.71);
    }
    const cut=((t-.57)/.26)%1;
    crescent(fx,h,cut,ink,r*.93,side*(.55+.27*sin(t*11)),side,.72*a);
  }
}

// 万劫千秋: a single rising sun splits into four burning satellites.
// The last sparks contract to the hand as the caster regains control.
function solarWheel(fx,e,t,p){
  const warm=0xff1303,amber=0xff770e;
  const u=clamp(t/.67),charge=clamp(t*5)*clamp((.79-t)*6.8);
  const sun=origin(1.61+1.45*ease(u),.79);
  const r=.72+3.65*u;
  if(charge){
    focus(fx,p,u,amber,2.22);
    seal(fx,sun,r,t*1.86,.11,warm,charge*.88,80);
    seal(fx,sun,r*.79,-t*2.2,.11,gold,charge*.35,80);
    shards(fx,sun,u,4.51,amber,39,true);
    glint(fx,0,sun.y,sun.z,amber,charge*flash(t,.6,.08),2.94,.26,12);
  }
  const burst=(t-.64)/.86,a=pulse(burst);
  if(a){
    const base=origin(.11);
    seal(fx,base,6.7*ease(burst*2),t*1.5,flat,warm,a*.68,80);
    embers(fx,0,.2,0,amber,burst,5.7,49);
    const ring=volume(fx,e,e.names.get('attackcy04'));
    if(ring)seal(fx,ring.center,ring.width*1.62,-t*4,.47+ring.u*2,gold,a*.63,80);
    for(let j=0;j<4;j++){
      const q=j*flat+t*5;
      plume(fx,base,cos(q)*2.75,4.8-2*burst,sin(q)*2.75,1.17,
        j%2?amber:warm,a*.58,j+burst*9);
    }
  }
  for(let j=1;j<=4;j++){
    const node=e.names.get('attackwind0'+j),b=volume(fx,e,node);
    if(!b)continue;
    const h=b.center,gain=clamp(b.u*6)*clamp((1-b.u)*6);
    const turn=j*flat+5*t,c=j%2?warm:amber;
    const radius=b.width*1.89;
    wake(fx,node,h.clone().applyMatrix4(fx.world),c,1.49,gain*1.47,12);
    seal(fx,h,radius,turn,.48+.36*sin(turn),c,gain*.92,80);
    glint(fx,h.x,h.y,h.z,gold,gain*.79,radius*.77,.73,12);
    const d=Math.max(1,Math.hypot(h.x,h.z));
    plume(fx,h,-3.8*h.z/d,.72,3.8*h.x/d,1.03,c,gain*1.23,turn*5);
    glint(fx,h.x,.1,h.z,c,gain*.83,1.91,.29,12);
  }
  if(t>1.46&&e.live){
    const close=(t-1.46)/.31;
    shards(fx,p,close,3.78,gold,32,true);
    seal(fx,p,1.56*(1-clamp(close))+.51,t*7,.64,amber,pulse(close),80);
    glint(fx,p.x,p.y,p.z,gold,flash(t,1.7,.045),1.37,.36,12);
  }
}
function wheel(fx,e,id,t){
  const p=hand(fx,e);
  if(id===219){
    if(e.actor.weaponModel?.visible!==false)glint(fx,p.x,p.y,p.z,jade,pulse(t/.36),.86,.52);
    return;
  }
  if(id===554){
    focus(fx,p,t/.4,frost,2.49);
    const node=e.names.get('attackball'),b=volume(fx,e,node);
    if(b){
      const a=pulse(b.u);
      if(t<.54){
        // Show the descent even when a low frame rate skips the release.
        e.launchHand??=p.clone().applyMatrix4(fx.world);
        const start=local(fx,e.launchHand);
        fx.line(frost,.97*a*clamp((.54-t)*15),.39,20,(v,s)=>v.lerpVectors(start,b.center,s));
      }
      disc(fx,b.center,b.width*1.16,t*10,blue,a,.25);
      disc(fx,b.center,b.width*.72,-t*14,jade,a,.29);
      wake(fx,node,b.center.clone().applyMatrix4(fx.world),frost,1.12,a,7);
      shards(fx,b.center,b.u,b.width*1.57,frost,29);
    }
    return;
  }
  if(id===552)return twinGale(fx,e,t,p);
  if(id===224)return solarWheel(fx,e,t,p);
  const age=elapsed(e),c=id===218?jade:id===220?gold:blue;
  const u=t/((e.brushPose.attacks[0].start-e.brushPose.start)/30);
  focus(fx,p,u,c,1.36);
  disc(fx,p,.76+.44*ease(u),t*9,c,pulse(u),id===220?.25:1.1);
  const h=local(fx,e.limbs?.[0]?.contacts?.[0]);
  flareHit(fx,h.x,h.y,h.z,c,age,.84);
  shards(fx,h,age/.35,1.22,c,14);
}
// 落樱雪 — each falling petal rolls around a separate axis. The flower
// opens under the initial leap, followed by the descending poisoned rain.
function blossom(fx,p,u,r,n){
  if(!pulse(u))return;
  for(let i=0;i<(fx.detail?n:n*.44);i++){
    const v=clamp(u*1.32-.31*noise(i+31)),q=i*2.4+v*2.54;
    const k=ease(v)*(.25+.76*noise(i+9))*r;
    const h=p.clone();
    h.x+=k*cos(q);h.z+=k*sin(q);h.y+=r*v*(1.72+.84*noise(i)-2.38*v);
    seal(fx,h,.13+.27*noise(i+28),q+v*5,cos(q*2)*1.27,
      i%5===0?pearl:pink,pulse(v)*1.27,i%4?28:64);
  }
}
function dart(fx,e,id,t){
  const p=hand(fx,e);
  if(id===203||id===204){
    const first=id===203,u=t/(first?1.02:1.14);
    const b=volume(fx,e,e.names.get('attackball'));
    const core=b?.center??origin(1.43),r=b?.width??2.4;
    const a=pulse(u);
    if(first){
      seal(fx,origin(.11),3.14*ease(u*2),-u*2,flat,pink,a,64);
      focus(fx,core,u,pink,2.55);
      for(let j=0;j<5;j++)arc(fx,core,r*(1.16-.52*u),tau*j/5+3*u,1.28,1.3,j%2?lilac:pink,a,.81);
    }else{
      seal(fx,core,r*1.14,t*2.15,.49,pink,a*.76,64);
      seal(fx,core,r*.76,-t*2.51,.77,lilac,a*.56,64);
      for(const node of e.nodes){
        if(!node.source.name.startsWith('AttackWave'))continue;
        const wave=volume(fx,e,node);if(!wave||wave.width<.15)continue;
        const h=wave.center,gain=pulse(wave.u);
        seal(fx,h,Math.min(1.61,.48+wave.width*.39),t*5,.4,pink,gain,64);
        wake(fx,node,h.clone().applyMatrix4(fx.world),lilac,.69,gain,5);
        plume(fx,h,.21,2.39,-.37,1.11,pink,gain,t*9);
      }
    }
    blossom(fx,core,u,first?3.2:5.24,first?54:86);
    return;
  }
  if(id===201||id===551){
    const launch=id===201?.34:.41;
    focus(fx,p,t/launch,frost,1.71);
    const u=t/(launch+.33);
    seal(fx,p,1.46*ease(u*3),t*7,.11,blue,pulse(u),68);
    for(const node of e.nodes){
      if(!/^Attack\d/.test(node.source.name))continue;
      const b=volume(fx,e,node);if(!b)continue;
      const h=b.center,c=[null,jade,pink,gold][Number(node.source.name[6])];
      const a=clamp(b.u*14)*clamp((1-b.u)*9);
      wake(fx,node,h.clone().applyMatrix4(fx.world),c,.29,a*1.13,5.35);
      glint(fx,h.x,h.y,h.z,c,a*1.07,.72,.51);
      seal(fx,h,.33,.24+2*b.u,.41,c,a,52);
      const tail=h.clone().multiplyScalar(.84);tail.y+=.18;
      fx.line(c,a,.13,5,(q,v)=>q.lerpVectors(tail,h,v));
    }
    return;
  }
  if(id===214)return ninja(fx,e,id,t);
  const c=id===209?frost:id===210?red:gold,age=elapsed(e);
  focus(fx,p,t/((e.brushPose.attacks[0].start-e.brushPose.start)/30),c,1.21);
  const h=local(fx,e.limbs?.[0]?.contacts?.[0]);
  flareHit(fx,h.x,h.y,h.z,c,age,.93);
  shards(fx,h,age/.4,1.28,c,14);
}

// 火铳 — the three normal shots use the resolved hitscan, not a second ray.
// 炎狱 uses a very long narrow cylinder plus a short, broad fire front.
function musket(fx,e,id,t){
  const p=hand(fx,e);
  if(id===212){
    glint(fx,p.x,p.y,p.z,fire,pulse(t/.46),.52,.61);
    return;
  }
  if(id===215){
    focus(fx,p,t/.47,blue,2.36);
    const turn=t*3.4;
    const a=clamp(t*4)*clamp((2.04-t)*3.6);
    seal(fx,origin(.11),2.62*ease(t*2),turn,flat,blue,a,72);
    for(let j=0;j<2;j++)arc(fx,origin(1.17),2.16,j*PI+turn,2.88,.67,j?gold:frost,a,.77);
    for(const node of e.nodes){
      if(!node.source.name.startsWith('AGunWave_'))continue;
      const b=volume(fx,e,node);if(!b)continue;
      const h=b.center,c=b.u<.42?frost:gold;
      const top=h.clone();top.y+=7.7;top.x+=sin(h.z)*1.87;
      const gain=pulse(b.u);
      bolt(fx,h,top,t,blue,gain*1.42,.68);
      const root=h.clone().lerp(top,.54);
      const branch=root.clone().add(new Vector3(1.4*cos(h.x+turn),-2.1,1.6*sin(h.z+turn)));
      bolt(fx,root,branch,t*1.51,lilac,gain*.87,.31);
      const fork=h.clone().lerp(top,.56);fork.x-=1.36;
      bolt(fx,h,fork,t,frost,gain,.38);
      h.y+=.12;
      seal(fx,h,1.5*b.width,.78,flat,c,gain,40);
      plume(fx,h,.31,2.9,.26,1.55,fire,gain*1.73,t*19);
      glint(fx,h.x,h.y,h.z,gold,gain*1.38,2.09,.72,16);
      embers(fx,h.x,h.y,h.z,c,b.u,1.57,15);
    }
    detonate(fx,e,origin(.1),(t-1.64)/.46,3.37,gold);
    return;
  }
  if(id===216){
    const u=t/.64;
    focus(fx,p,u,fire,2.16);
    seal(fx,p,1.34*ease(u*2),u*4,.08,fire,pulse(u),72);
    shards(fx,p,u,2.71,gold,23,true);
    return;
  }
  if(id===217){
    const ray=volume(fx,e,e.names.get('attackwave01'));
    const surge=volume(fx,e,e.names.get('attackwave02'));
    if(ray){
      const h=ray.center.clone();h.z=ray.front;
      const a=clamp((1-ray.u)*2);
      fx.line(fire,a*1.42,.46,42,(v,s)=>v.lerpVectors(p,h,s*s));
      fx.line(pearl,a,.14,37,(v,s)=>v.lerpVectors(p,h,s*s));
      if(surge){
        for(let j=0;j<3;j++){
          const q=j*tau/3;
          fx.line(j===1?gold:fire,a,.43,55,(v,s)=>{
            const k=q+21*s-t*16,d=surge.width*sin(PI*s)*.67;
            v.lerpVectors(p,h,s*surge.front/ray.front);
            v.x+=cos(k)*d;v.y+=sin(k)*d;
          });
        }
      }
      for(let i=0;i<4;i++){
        const k=ray.u*1.6-.17*i;
        if(!pulse(k))continue;
        const v=p.clone().lerp(h,.22*k*k);
        seal(fx,v,1.1+2.13*k,k*5,.05,fire,pulse(k),72);
      }
      // White core and a red-gold exhaust that opens around the ray.
      if(surge)for(let j=0;j<5;j++){
        const q=j*tau/5+t*8;
        plume(fx,p,1.5*cos(q),1.5*sin(q),Math.min(9,surge.front),1.25,
          j%2?gold:fire,a*.82,q);
      }
      glint(fx,p.x,p.y,p.z,gold,a,1.72,.64);
      embers(fx,p.x,p.y,p.z,fire,ray.u,2.4,31);
    }
    return;
  }
  const age=elapsed(e),heavy=id===208;
  if(age<0||age>.7)return;
  const h=local(fx,e.limbs?.[0]?.contacts?.[0]);
  const target=e.rayEnd?local(fx,e.rayEnd):h.clone().add(origin(0,3.4));
  const c=id===206?gold:id===207?fire:red;
  const a=clamp(1-age/(heavy?.34:.145));
  const direction=target.clone().sub(h),distance=direction.length();
  direction.normalize();
  if(a&&distance>.01){
    const len=Math.min(distance,heavy?5.72:2.41);
    fx.line(c,a*1.33,heavy?.29:.108,39,(v,s)=>v.lerpVectors(h,target,s*s));
    plume(fx,h,direction.x*len,direction.y*len,direction.z*len,heavy?1.01:.57,c,a*1.87,t*18);
    if(heavy){
      const tip=h.clone().addScaledVector(direction,len);
      bolt(fx,h,tip,t,gold,a,.33);
      const u=age/.34;
      seal(fx,h.clone().lerp(tip,u),1.08+u,u*6,.18,fire,pulse(u),72);
    }
  }
  flareHit(fx,h.x,h.y,h.z,c,age,heavy?1.67:1);
  glint(fx,h.x,h.y+age,h.z,0xcfa585,pulse(age/.66)*.63,1.27,1,12);
}

export function paintRanged(fx,e,t){
  const id=e.brushPose.id;
  if(landing.has(id)){
    const u=(t-e.landedAt)/.57;
    if(!pulse(u))return;
    if(id===329)blossom(fx,origin(.08),u,3.18,39);
    else shards(fx,origin(.09),u,1.39,id===555?jade:frost,15);
    return;
  }
  if(e.rangedLight==='ninja'){
    if(!e.actor.hero&&nativeIsInvisible(e.actor)&&!e.persistAfterDeath)return;
    ninja(fx,e,id,t);
  }else if(e.rangedLight==='dart')dart(fx,e,id,t);
  else if(e.rangedLight==='wheel')wheel(fx,e,id,t);
  else musket(fx,e,id,t);
}
