// 龙吟 · 沧海. Draw into SkillLight's shared batch in caster-local metres.
// Pose frames drive the shaft and feet. Only travelling waves use the EF clock.
import { SPEAR_PIERCE_ARRIVAL } from './native-effect-contacts.js';
import { glint, reflection, seal, plume, shards, focus, flash } from './light-brush.js';
import { Vector3 } from './vendor/three.module.js';
import { SPEAR_PILLAR_TIP, SPEAR_PILLAR_PLANT_FRAME, SPEAR_PILLAR_POSE_ID } from './spear-pillar-smash.js';

const {sin,cos,PI}=Math;
const pearl=0xdffaff, water=0x28eada, azure=0x46acff, gold=0xffce6c, amber=0xff8b26, red=0xff3746;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=x=>x<=0||x>=1?0:Math.min(1,10*x)*(1-x*x);
const noise=i=>{const n=sin(78.233*i+3.41)*43758.55;return n-Math.floor(n);};

export function isSpearPose(id,actor){
  if(id===338||id===339)return (actor.weapon??actor.combat?.weapon)==='spear';
  return (id>=279&&id<=294)||id===562||id===563||id===571||id===SPEAR_PILLAR_POSE_ID;
}

function track(e,path,name,offset,socket){
  const character=e.actor.character;
  let matrix=character.getVisualAttachmentMatrix?.(name,socket);
  if(!matrix){
    const bone=character.getAttachment?.(name);
    if(!bone)return;
    bone.updateWorldMatrix(true,false);
    matrix=bone.matrixWorld;
  }
  const point=new Vector3(0,offset,0).applyMatrix4(matrix);
  const last=path.at(-1);
  if(last&&(last.point.distanceToSquared(point)>25||e.time-last.time>.12))path.length=0;
  while(path.length&&e.time-path[0].time>.42)path.shift();
  path.push({time:e.time,frame:e.spearFrame,point});
}

export function sampleSpear(e,state,socket){
  const pose=state.pose,id=pose.id;
  e.spearFrame=state.frame-pose.start;
  if(id===339){
    if(state.frame>pose.start)e.landedAt??=e.time;
    return;
  }
  if(id===293||id===562)return;
  if(e.lastSample!=null&&e.time-e.lastSample<1/100)return;
  e.lastSample=e.time;
  if(id!==338)track(e,e.tipPath,'d_wpnR',SPEAR_PILLAR_TIP,socket);
  if(id===283||id===292||id===338||id===SPEAR_PILLAR_POSE_ID){
    const feet=e.footPaths??=[[],[]];
    if(id!==SPEAR_PILLAR_POSE_ID)track(e,feet[0],'bad_R_Foot',0,socket);
    if(id!==338)track(e,feet[1],'bad_L_Foot',0,socket);
  }
}

// World history keeps an arc planted when the root translates or turns.
// Smooth the sampled tip with a quadratic spline, pinning both endpoints.
function sweep(fx,path,start,c,a,w,low=false){
  if(!path?.length||a<=.005)return;
  const first=path.findIndex(v=>v.frame>=start),n=path.length-first;
  if(first<0||n<2)return;
  const at=i=>path[first+Math.max(0,Math.min(n-1,i))].point;
  function curve(p,s){
    const u=s*n,i=Math.floor(u),v=u-i;
    const back=.5*(1-v)**2,front=.5*v*v;
    p.copy(at(i)).multiplyScalar(1-back-front).addScaledVector(at(i-1),back)
      .addScaledVector(at(i+1),front).applyMatrix4(fx.inverse);
    if(low)p.y=.1+Math.max(0,p.y)*.52;
  }
  const steps=Math.min(56,n*3);
  fx.line(c,a*1.02,w*2.37,steps,curve,c===gold||c===amber||c===red?96:92);
  fx.line(pearl,a*.92,w*.17,steps,curve);
  if(fx.detail)fx.line(c,a*.85,.044,steps,(p,s)=>{
    curve(p,.91*s);p.x*=.94;p.z*=.94;p.y+=w*.46*sin(PI*s);
  });
}

function needle(fx,v,c,a,double){
  for(const side of double?[-1,1]:[0]){
    const line=(p,s)=>p.set(v.x*(.32+s*.76)+side*.093,v.y+(.91-v.y)*.45*(1-s),v.z*(.32+s*.76));
    fx.line(c,a*1.04,.37,15,line,92);
    fx.line(pearl,a,.032,12,line);
  }
  fx.flare(v.x,v.y,v.z,c,a,.48);
  glint(fx,v.x,v.y,v.z,c,a,.93,.5,12);
}

function impact(fx,v,u,c,heavy=false){
  const a=pulse(u);
  if(!a)return;
  const {x,z}=v,r=heavy?2.15:1.12;
  fx.glow(x,.38,z,c,a*.86,r*1.2);
  fx.flare(x,.15,z,pearl,a*.95,r*.32);
  fx.ring(x,.088,z,r*ease(u),c,a*.76,u*2,0,.092);
  fx.sparks(x,.07,z,u,c,a,r,heavy?34:15);
  if(!heavy)return;
  shards(fx,new Vector3(x,.13,z),u,r*1.37,c,24);
  for(let i=0;i<6;i++){
    const angle=i*PI/3+u;
    const p=new Vector3(x+.6*r*cos(angle),.1,z+.6*r*sin(angle));
    plume(fx,p,cos(angle)*.74,(.7+noise(i))*a,sin(angle)*.74,.43,c,.81*a,angle+u*9);
  }
  for(let i=-2;i<=2;i++){
    const angle=i*.52,extent=(3.65-.6*Math.abs(i))*ease(u*2.1);
    for(let j=0;j<(fx.detail?2:1);j++)fx.line(j?gold:c,a*(j ? .64:1),j ? .037:.096,12,(p,s)=>{
      const t=s*extent,offset=.14*sin(i*17+s*27)*s+j*.32*Math.max(0,s-.44)*3;
      p.set(x+sin(angle)*t+cos(angle)*offset,.083,z+cos(angle)*t-sin(angle)*offset);
    });
  }
}

// Remember the ground contact once. Movement in recovery must not tow it.
function plant(fx,e,key,v){
  e[key]??=v.clone().applyMatrix4(fx.world);
  return e[key].clone().applyMatrix4(fx.inverse);
}
function ripple(fx,e,v,u,c){
  if(u<0||u>=1)return;
  const p=plant(fx,e,'polePoint',v),a=pulse(u);
  fx.ring(p.x,p.y,p.z,.2+ease(u)*1.08,c,a,2*u,0,.08);
  fx.sparks(p.x,p.y,p.z,u,c,a,.83,12);
}

function kick(fx,e,start,a,c){
  for(const path of e.footPaths||[]){
    if(!path.length)continue;
    sweep(fx,path,start-3,c,a,.126);
    const v=path.at(-1).point.clone().applyMatrix4(fx.inverse);
    fx.flare(v.x,v.y,v.z,c,a*.74,.235);
  }
}

// 蛟龙海覆波 follows one low, broken crest. Spray is shed from its rim.
function surf(fx,e,start,a){
  sweep(fx,e.tipPath,start-3,water,a,.34,true);
  for(let i=0;i<e.tipPath.length;i+=fx.detail?1:3){
    const sample=e.tipPath[i];
    if(sample.frame<start-2)continue;
    const u=(e.time-sample.time)/.43;
    const v=sample.point.clone().applyMatrix4(fx.inverse);
    fx.line(i%3?pearl:water,a*pulse(u),.044,3,(p,s)=>{
      const d=1+.11*u+.015*s;
      p.set(v.x*d,.09+Math.max(0,v.y)*.52+(.12+.56*noise(i))*4*u*(1-u)+s*.094,v.z*d);
    });
  }
}

const cuts={
  281:[gold],284:[amber],285:[water],286:[amber,0xffebba],
  287:[red],288:[0x19d9a4],289:[gold,amber],291:[amber]
};
// The final chop spans nearly ten metres in a single POS frame. Interpolate
// the missing overhead arc, rather than drawing a chord through the fighter.
function chop(fx,point,age,c){
  const a=pulse((age+.025)/.28);
  if(!a)return;
  const {x,y,z}=point;
  const angle=Math.atan2(x,z),reach=Math.hypot(x,z);
  for(let i=0;i<(fx.detail?3:2);i++){
    fx.line(i===1?pearl:c,a*(i===2 ? .66:1),[.42,.069,.044][i],38,(p,s)=>{
      const q=(1-s)*(2.68-i*.17),d=reach*(.21+.79*cos(q));
      p.set(d*sin(angle),Math.max(.13,y)+(.64*reach-i*.145)*sin(q),d*cos(angle));
    });
  }
}

function technique(fx,e,t,v){
  const {brushPose:pose,spearFrame:f}=e,id=pose.id;
  if(id===339){
    if(e.landedAt==null)return;
    const u=(t-e.landedAt)/.26;
    if(pulse(u))seal(fx,new Vector3(0,.12,0),1.29*ease(u),-u*3,PI/2,water,pulse(u)*.72,76);
    return;
  }
  if(id===SPEAR_PILLAR_POSE_ID)ripple(fx,e,v,(f-SPEAR_PILLAR_PLANT_FRAME)/17,gold);
  pose.attacks.forEach((hit,i)=>{
    const start=hit.start-pose.start,end=hit.end-pose.start;
    // Fade by the animation frame, including variable-speed phases and pauses.
    const a=clamp((f-start+4)/4)*clamp((end+5-f)/5);
    const u=e.brushHits[i]==null?-1:t-e.brushHits[i];
    const foot=id===283||id===292||id===338||id===SPEAR_PILLAR_POSE_ID&&i===0;
    const hue=cuts[id]?.[i]??(id===282?azure:water);
    // Charge on the tip, then keep the spray at the original contact even
    // when the actor has taken a step or pivoted during recovery.
    if(!foot&&e.live&&f<start&&start>12&&i===0)focus(fx,v,1-(start-f)/12,hue,1.23);
    if(!foot&&u>=0&&u<.38){
      const contacts=e.spearContacts??=[];
      const point=contacts[i]??=e.tipPath.find(s=>s.time>=e.brushHits[i])?.point??v.clone().applyMatrix4(fx.world);
      const pos=point.clone().applyMatrix4(fx.inverse);
      reflection(fx,pos,hue,u/.38,id<=281 ? .93 : 1.34);
      if(id!==284&&id!==291)shards(fx,pos,u/.38,id<=281 ? .88 : 1.35,hue,13);
    }
    if((id===291||id===284||id===SPEAR_PILLAR_POSE_ID&&i===1)&&u>=0){
      const contact=id===291?start+4:id===284?start+3:start;
      if(f>=contact){
        e.contactTime??=t-(f-contact)/(e.actor.combat?.fps||30);
        const point=plant(fx,e,'strikePoint',v),age=t-e.contactTime;
        if(id===SPEAR_PILLAR_POSE_ID)chop(fx,point,age,gold);
        impact(fx,point,age/.51,amber,id!==284);
      }
    }
    if(!a||id===SPEAR_PILLAR_POSE_ID&&i===1&&f>=start)return;
    if(foot){
      kick(fx,e,start,a,id===338?azure:id===SPEAR_PILLAR_POSE_ID?pearl:water);
      if(id===292||id===SPEAR_PILLAR_POSE_ID){
        const footPoint=e.footPaths?.[1]?.at(-1)?.point;
        if(footPoint){
          const pos=footPoint.clone().applyMatrix4(fx.inverse);
          seal(fx,pos,1.17,t*13,.51,id===292?water:gold,a*.94,76);
        }
      }
      if(id===283||id===292)ripple(fx,e,v,(f-start+2)/16,water);
      return;
    }
    if(id===290)return surf(fx,e,start,a);
    if(id===279||id===280||id===282||(id===287||id===288)&&i===1){
      const c=id===279?pearl:id===287?gold:id===282?azure:water;
      needle(fx,v,c,a,id===280);
      if(id===282)fx.sparks(v.x,v.y,v.z,u/.35,c,a,.55,9);
      return;
    }
    const c=cuts[id]?.[i]??gold;
    sweep(fx,e.tipPath,Math.max(start-4,f-10),c,a,id===291||id===SPEAR_PILLAR_POSE_ID ? .32:.215);
    fx.flare(v.x,v.y,v.z,c,a,.31);
    if(id===285||id===289)fx.sparks(0,.16,2.25,u/.38,c,a,1.24,14);
  });
}

function bounds(fx,e,name){
  const node=e.names.get(name),keys=node?.source.keys;
  if(!keys?.length||e.time<keys[0][0]||e.time>keys.at(-1)[0])return null;
  return fx.waveBounds(e,node);
}

// 伏龙翔天破. Leave the upper body clear on ascent, then drop the blade.
function whirlwind(fx,e,t,v){
  if(e.brushPose.id===563){
    // The lifted current folds into the tip before the falling strike.
    const dive=clamp(t/.69);
    if(e.live&&dive<1){
      focus(fx,v,dive,water,2.55);
      for(const sign of [-1,1]){
        const tip=v.clone();
        fx.line(sign>0?azure:water,.88*(1-dive*dive),.61,31,(p,s)=>{
          const q=5.1*s+t*9,d=sign*(1-s)*2.25;
          p.set(cos(q)*d,1.06-3.14*(1-s),sin(q)*d).lerp(tip,s*s);
        },92);
      }
    }
    const a=pulse((t-.28)/.52);
    sweep(fx,e.tipPath,e.spearFrame-8,gold,a,.29);
    const box=bounds(fx,e,'attackbox');
    if(box){
      const b=box.center;
      fx.line(water,.9,.26,30,(p,s)=>p.set(b.x,b.y+(1-s)*2.6,b.z-2.55+2.9*sin(1.72*s)));
      fx.flare(v.x,v.y,v.z,pearl,a,.42);
    }
    if(t>=.69&&(e.live||e.retiredAt>=.69)){
      const point=plant(fx,e,'strikePoint',v);
      chop(fx,point,t-.69,water);
      impact(fx,point,(t-.69)/.53,water,true);
    }
    return;
  }
  const a=pulse((t-.11)/.89),r=bounds(fx,e,'attackwind')?.width??2;
  const y0=e.windBase??=fx.origin.y;
  const base=y0-fx.origin.y;
  for(let i=0;i<3;i++){
    const curve=(p,s)=>{
      const angle=i*2.094+7*s-11*t,d=r*(.26+.59*s+.08*sin(6*s));
      p.set(d*cos(angle),base+.07+s*(1.08+1.12*ease(t)-base),d*sin(angle));
    };
    fx.line(i===1?azure:water,.96*a,.71,38,curve,92);
    if(fx.detail)for(let j=0;j<8;j++){
      const v=(t*1.46+j/8)%1,pt=new Vector3();
      curve(pt,v);
      glint(fx,pt.x,pt.y,pt.z,water,a*pulse(v),.28,.68);
    }
    fx.line(pearl,a,.033,38,curve);
  }
  seal(fx,new Vector3(0,base+.13,0),r*1.14,-t*6,PI/2,water,a*.75,76);
  fx.ring(0,base+.1,0,r*.75,water,a*.72,t*5,0,.093);
  fx.sparks(0,base+.1,0,(t*2)%1,water,a,r,22);
}

// Release one crest per sustained contact beat, alternating a high short
// gust with a broad low one. These waves do not expand the damage field.
function surge(fx,clock,r,a){
  const beat=(clock-.085)/.45;
  for(let i=Math.floor(beat);i>=Math.max(0,Math.floor(beat)-1);i--){
    const u=(beat-i)/1.82;
    if(u>=1)continue;
    const high=i%2===1,phase=i*2.4+u*1.08;
    const radius=r*(.28+(high ? .88:1.24)*(1-(1-u)**2));
    const gain=a*sin(PI*u)**.77*(high ? .76:1);
    const tint=high?0x90bcff:i>=4?gold:water;
    const height=.1+(high ? .87:.35)*(1-u)+.18*sin(u*PI);
    for(let j=0;j<3;j++){
      const arc=(p,s)=>{
        const q=phase+2.0944*j+s*1.98;
        const d=radius+.078*sin(q*4+clock*6);
        p.set(d*cos(q),height+.12*sin(q*3+phase)+.06*cos(q*7),d*sin(q));
      };
      fx.line(tint,gain*.93,.47,24,arc,92);
      fx.line(pearl,gain*.71,.045,24,arc);
      if(fx.detail)fx.line(tint,gain*.68,.062,21,(p,s)=>{
        arc(p,s*.81);p.x*=.94;p.z*=.94;p.y+=.095+.085*sin(s*PI);
      });
    }
    if(fx.detail&&!high){
      for(let j=0;j<15;j++){
        const q=j*2.4+phase;
        fx.line(j%4?tint:pearl,gain*.85,.043,4,(p,s)=>{
          const d=radius+.38*s+.26*noise(j);
          p.set(d*cos(q),height+s*s*(.13+.36*noise(j+4)),d*sin(q));
        });
      }
    }
  }
}

// 龙鳞罩. Two inclined great circles counter-rotate on the same surface
// as the opal film. On release their loose ends pull into the moving tip.
function mantle(fx,e,t,v,release){
  const r=e.spearRadius;
  if(!e.live||!r||release&&t>=.34)return;
  const clock=release?t+3.47:t;
  const a=release?1-(t/.34)**2:ease(t/.29);
  const pull=release?clamp(t/.265):0;
  const breath=.5-.5*cos(2*PI*clock/.45);
  surge(fx,clock,r,a*(1-pull));
  const orbit=r*(.87+.13*breath);
  const silk=a*(.49+.27*breath+.23*pull);
  // Two broken rows of scales catch the passing crest. Rectangles sit
  // tangent to the moving shell, so their edges disappear at grazing angles.
  const rows=fx.detail?2:1,n=fx.detail?19:12;
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
    const q=2*PI*(i+.5*j)/n+clock*.76;
    const rise=clock*4-3*q-j*.63;
    const light=a*(1-pull)*Math.max(0,cos(rise))**3;
    if(light<.018||fx.count+4>fx.xyz.count)continue;
    const tilt=.23+j*.28+.2*sin(rise),dx=cos(q),dz=sin(q);
    const c=clock<1.5?water:clock<2.7?0xb499ff:gold;
    for(const y of [-1,1])for(const x of [-1,1]){
      const h=tilt+y*.16,d=orbit*cos(h),w=x*orbit*.19;
      fx.vertex(dx*d-dz*w,1.06+orbit*sin(h),dz*d+dx*w,x,y-104,c,light);
    }
    fx.join();
  }
  for(const side of [-1,1]){
    const c=side===1?water:clock<1.5?pearl:clock<2.7?0xb499ff:gold;
    const angle=side*clock*2.34,tilt=.66+.17*cos(clock*3);
    const curve=(p,s)=>{
      const phase=PI*(1.26*s+.13)+side*clock*3.15;
      const x=cos(phase)*orbit,z=sin(phase)*orbit;
      p.set(x*cos(angle)-z*sin(angle)*cos(tilt),1.06+z*sin(tilt),x*sin(angle)+z*cos(angle)*cos(tilt));
      if(pull)p.lerp(v,ease(pull*s));
    };
    fx.line(c,silk*.94,.49,44,curve,92);
    // Highlights race around the alternating crests. Keep the hollow centre
    // and let them collapse into the thrust with the existing shell.
    for(let j=0;j<(fx.detail?12:5);j++){
      const s=(clock*1.23+noise(j+45))%1,h=new Vector3();
      curve(h,s);
      glint(fx,h.x,h.y,h.z,c,silk*pulse(s),.18+.44*noise(j),.72,12);
    }
    fx.line(pearl,silk*.7,.036,44,curve);
    if(fx.detail)fx.line(c,silk*.61,.033,36,(p,s)=>{
      curve(p,s*.78);p.x*=1.035;p.z*=1.035;p.y+=.082;
    });
  }
  const floor=Math.sqrt(Math.max(0,r*r-1.06**2));

  fx.glow(0,1,0,water,(.16+.21*breath)*a,r);
  for(let i=0;i<(fx.detail?26:10);i++){
    const u=(t*1.6+noise(i))%1,angle=i*2.4+t*1.63;
    fx.line(i%2?gold:water,a*pulse(u),.034,3,(p,s)=>{
      const d=floor*(1+.09*sin(u*PI)),q=angle+s*.042;
      p.set(cos(q)*d,.067+.52*u+.074*s,sin(q)*d);
      if(pull)p.lerp(v,pull);
    });
  }
}

// A pair of swept antlers, a long snout and trailing whiskers. All strokes
// share the spear batch. The nose sits at the contact plane, facing +Z.
function dragonHead(fx,x,y,z,size,t,a){
  const stroke=(side,c,gain,w,points)=>{
    const n=points.length/3-1;
    fx.line(c,a*gain,w*size,n*3,(p,s)=>{
      const i=Math.min(n-1,Math.floor(s*n)),k=i*3,u=s*n-i;
      const at=j=>points[k+j]*(1-u)+points[k+j+3]*u;
      p.set(x+side*size*at(0),y+size*at(1),z+size*at(2));
    });
  };
  for(const side of [-1,1]){
    // Forehead, nose bridge and open lower jaw
    stroke(side,amber,1.1,.25,[.57,.39,-2.15, .44,.52,-1.52, .33,.17,-.93, .23,.14,-.32, .17,.21,-.12, .07,.04,0]);
    stroke(side,gold,1.15,.15,[.49,.15,-1.82, .38,-.16,-1.32, .28,-.52,-.48, .15,-.46,-.12]);
    stroke(side,amber,.97,.13,[.1,.08,0, .22,-.05,-.16, .31,-.02,-.37, .27,-.24,-.43, .34,-.04,-.48, .45,.06,-1.06]);
    stroke(side,red,.92,.16,[.14,-.47,-.12, .19,-.71,-.39, .16,-.75,-.96, .13,-.98,-1.46]);
    stroke(side,red,.9,.33,[.28,-.27,-.42, .51,-.18,-1.26, .66,.06,-1.72, .96,-.08,-2.85]);
    stroke(side,red,1.05,.23,[.29,.21,-.72, .52,.36,-1.29, .95,.66,-1.97]);
    stroke(side,pearl,1.2,.083,[.42,.15,-.89, .57,.215,-1.15, .69,.34,-1.42]);
    stroke(side,amber,.91,.18,[.45,.12,-1.07, .71,-.09,-1.67, 1.19,-.47,-2.62]);
    fx.flare(x+side*size*.46,y+.2*size,z-1.13*size,0x58eeff,a,.33*size);
    stroke(side,gold,1.13,.14,[.3,.34,-1.28, .48,.88,-1.95, .81,.91,-2.49, 1.05,1.46,-3.24]);
    stroke(side,amber,.97,.095,[.68,.91,-2.27, .76,1.25,-2.41, .74,1.57,-2.78]);
    fx.line(gold,a,.098*size,24,(p,s)=>{
      const q=7.5*s-12*t+side*.6;
      p.set(x+side*size*(.16+1.46*s+.48*sin(5*s)),y+size*(.1+.69*sin(q)*s),z-size*(.38+4.7*s));
    });
    if(!fx.detail)continue;
    for(let i=0;i<6;i++)fx.line(i%2?amber:red,a*.94,.26*size,14,(p,s)=>{
      const q=i*1.06+.53*sin(6*s-15*t);
      p.set(x+side*size*(.48+s*(.66+.38*cos(q))),y+size*(.1+s*1.13*sin(q)),z-size*(1.31+(2.67+.43*i)*s));
    });
  }
}

function pierce(fx,e,t,v){
  const node=e.names.get('attackwave02');
  if(!node)return;
  const start=node.source.keys[0][0];
  if(t<start){
    const a=ease(t/start);
    for(const side of [-1,1])fx.line(red,a,.112,26,(p,s)=>{
      const q=side*PI*.5+s*10-15*t,d=(1-s)*(.53-.34*a);
      p.set(v.x*s+d*cos(q),1.26+(v.y-1.26)*s+d*sin(q),v.z*s);
    });
    focus(fx,v,clamp(t/start),red,1.77);
    fx.flare(v.x,v.y,v.z,amber,a,.46);
    return;
  }
  if(!e.live&&e.retiredAt<start)return;
  // Draw the penetrating flash over the same span used by collision. The
  // luminous spine then streams into the head, leaving no second hit window.
  const age=t-start;
  if(age>.51)return;
  const wave=e.pierceBounds||fx.waveBounds(e,node);
  if(!wave)return;
  // Freeze the afterimage at impact, even if the fighter steps or pivots.
  if(t>=SPEAR_PIERCE_ARRIVAL&&!e.pierceBounds){
    e.pierceBounds=wave;
    e.pierceTransform=fx.world.clone();
  }
  const {x,y}=wave.center,z=wave.front;
  const tail=clamp((age-.15)/.36),a=1-tail*tail;
  const back=wave.center.z-wave.depth;
  const span=(z-back)*(1-.85*tail**2);
  const size=Math.min(1,(z-back)/11)*(1.04+.05*sin(age*16));
  const axis=(p,s)=>p.set(x,y,back+s*(z-back));
  const flash=clamp(1-age/.23);
  fx.line(red,flash,.31,28,axis);
  fx.line(pearl,flash,.053,28,axis);
  fx.glow(x,y,back+1,amber,flash*.78,2.7);
  fx.sparks(x,y,back,age/.42,amber,a,1.55,23);
  // Define every stroke in distance behind the nose so the scales move
  // forward with the dragon as the tail thins into sparks.
  function spine(p,s){
    const d=(1-s)*Math.max(.1,span-1.62*size);
    const envelope=Math.min(1,d*.41)*Math.sin(PI*(.03+.79*s));
    p.set(x+.68*envelope*sin(.62*d+age*13),y+.89*envelope*sin(.69*d+age*16+.4*sin(d*.41)),z-d-1.62*size);
  }
  fx.line(0xff310e,a*1.17,1.37*size,60,spine,96);
  // Rake light along the existing dragon spine, always behind the nose.
  for(let i=0;i<(fx.detail?16:7);i++){
    const u=(age*1.79+noise(i+18))%1;
    const p=new Vector3();spine(p,u);
    const q=i*2.4+age*17;
    glint(fx,p.x+.62*size*cos(q),p.y+.65*size*sin(q),p.z,gold,a*pulse(u),.57*size,.59,12);
  }
  fx.line(amber,a*.91,.42*size,60,spine);
  for(const side of [-1,1]){
    fx.line(side===1?gold:red,a,.193*size,58,(p,s)=>{
      spine(p,s);
      p.x+=side*.36*size*s;p.y+=side*size*Math.sqrt(s)*(.42+.13*sin(13*s-age*17));
    });
    if(fx.detail)fx.line(red,a*.83,.11,52,(p,s)=>{
      spine(p,s);p.y+=side*size*(.44+.36*sin(12*s-age*26));p.x+=side*.54;
    });
  }
  const count=Math.floor(span/(fx.detail?1.08:2.1));
  for(let i=1;i<count-1;i++){
    const f=i/count;
    fx.line(i%3?gold:amber,a*f,.088,8,(p,s)=>{
      spine(p,f);
      p.x+=(2*s-1)*size*.53*f;p.y+=size*f*(.32+.26*sin(PI*s));
      p.z+=size*(.68*sin(PI*s)-.37);
    });
    if(fx.detail)fx.line(red,a*Math.sqrt(f),.23,5,(p,s)=>{
      spine(p,f);p.y+=size*f*(.28+s*.82);p.z-=s*.95;
    });
  }
  dragonHead(fx,x,y,z,1.33*size,t,a);
}

function royalThrust(fx,e,t){
  const key='attackshock',keys=e.names.get(key)?.source.keys;
  if(!keys?.length)return;
  const start=keys[0][0],end=keys.at(-1)[0];
  if(!e.live&&e.retiredAt<start)return;
  const b=bounds(fx,e,key);
  if(!b)return;
  const u=clamp((t-start)/(end-start)),a=Math.min(1,(1-u)*3);
  const z0=Math.max(.7,b.center.z-b.depth),span=b.front-z0;
  const {x,y}=b.center,r=b.width;
  const c=gold;
  const axis=(p,s)=>p.set(x,y,z0+s*span);
  fx.line(c,a*.91,1.08,40,axis,96);
  // The last blow sheds opalescent scales in a double helix. Each rank
  // breaks up before reaching the collision front.
  const ranks=fx.detail?19:9;
  for(let i=0;i<ranks;i++){
    const s=(i/ranks+t*1.64)%1,q=16*s-11*t;
    const k=r*(.25+.68*sin(PI*s)),z=z0+span*s;
    for(const sign of [-1,1]){
      const hue=sign>0?gold:water;
      const p=new Vector3(x+sign*k*cos(q),y+sign*k*sin(q)*.79,z);
      const gain=a*pulse(s)*(.31+.8*flash(s,.44,.25));
      glint(fx,p.x,p.y,p.z,hue,gain,.84,.69,12);
      plume(fx,p,sign*.41*cos(q),sign*.41*sin(q),-Math.min(2.8,s*span),.52,hue,gain,i+9*t);
    }
  }
  fx.line(gold,a*.85,.27,32,(p,s)=>p.set(x,y,z0+span*s*.71));
  fx.line(pearl,a,.084,28,axis);
  fx.flare(x,y,b.front,c,a,1.36);
  fx.flare(x,y,z0+1.8,pearl,a*(1-u),.86);
  fx.glow(x,y,z0+2,c,a*.77,3.5);
  for(const side of [-1,1]){
    const hue=side===1?water:c;
    const braid=(p,s)=>{
      const q=s*14-t*13+.71*sin(7*s+side);
      const d=side*r*(.13+.86*sin(PI*s))*(1-s**7);
      p.set(x+d*cos(q),y+d*(.68*sin(q)+.22*cos(s*17+t*10)),z0+span*s);
    };
    fx.line(hue,a,.55,56,braid,side===1?92:96);
    if(fx.detail)fx.line(hue,a*.92,.081,52,(p,s)=>{
      braid(p,s);p.x+=side*r*.21*sin(PI*s);p.y+=r*.19*sin(11*s);
    });
    // Swept whiskers and isolated flecks of foam, never a closed ground ring.
    fx.line(gold,a*.95,.13,32,(p,s)=>{
      const d=r*s*(1.5+.45*sin(s*7+t*14));
      p.set(x+side*d,y+.86*d*sin(5*s+t*8),b.front-s*span*.31);
    });
    for(let i=0;i<(fx.detail?22:9);i++){
      const f=(noise(i+side*32)+t*.85)%1;
      const d=.18+r*noise(i+73);
      fx.line(i%4?water:pearl,pulse(f)*a,.069+.065*noise(i),6,(p,s)=>{
        p.set(x+side*(d+.83*s),.075+noise(i+8)*.64*s*s,z0+span*f-s*(1.25+1.2*noise(i)));
      });
    }
  }
  fx.sparks(x,y,z0+1.4,u,c,a,2.5,22);
}

export function paintSpear(fx,e,t){
  const id=e.brushPose.id;
  const tip=e.tipPath.at(-1)?.point;
  const v=tip?fx.focus.copy(tip).applyMatrix4(fx.inverse):fx.focus.set(0,1.19,3.1);
  switch(id){
    case 293: return mantle(fx,e,t,v,false);
    case 294: mantle(fx,e,t,v,true);return royalThrust(fx,e,t);
    case 571: return pierce(fx,e,t,v);
    case 562: case 563: return whirlwind(fx,e,t,v);
    default: technique(fx,e,t,v);
  }
}
