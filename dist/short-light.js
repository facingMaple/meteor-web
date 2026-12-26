// 匕首 · 彼岸花 / 双刺 · 两仪. All geometry uses the existing SkillLight batch.
import { Vector3 } from './vendor/three.module.js';
import { sampleLimbs,clamp,ease,pulse,noise,flash,glint,embers,flareHit,bevel,trail } from './light-brush.js';

const {sin,cos,PI}=Math, tau=2*PI;
const scarlet=0xff1338, rose=0xff387f, violet=0x8925ff, amber=0xff8d24;
const jade=0x10e3ae, sky=0x35baff, gold=0xffb83b, pearl=0xe2ffff;

// Uppercase letters are weapons, lowercase letters are feet. H is the
// dagger user's empty left hand. Keep kicks independent of the knife.
const mounts={
  245:'R',246:'R',247:'R',248:'R',249:'l',250:'R',251:'Rr',252:'Rlr',
  253:'RH',255:'R',256:'lr',257:'H',258:'R',259:'R',343:'R',370:'R',371:'l',558:'R',559:'lr',
  226:'LR',227:'LR',228:'l',229:'l',230:'L',231:'R',232:'L',233:'LR',234:'LR',
  235:'LR',236:'lr',237:'R',238:'L',239:'LR',240:'LR',241:'l',242:'l',243:'lr',
  244:'LR',350:'LR',351:'lr',352:'LR',353:'L',354:'L',355:'R',356:'L',357:'l',
  358:'l',359:'R',360:'l',361:'l',362:'lr',363:'LR',364:'LR',556:'LR',557:'LR'
};
const landings=new Set([332,333,334,336,344,345,346,347]);
const aliases={237:238,238:237,557:489};
export function shortWeapon(e,pose){
  const id=pose?.id;
  if((!mounts[id]&&!landings.has(id))||e.id!=='pos'+(aliases[id]??id))return null;
  const weapon=e.actor.weaponSelection??e.actor.weapon??e.actor.combat?.weapon;
  const dual=id<=244||(id>=344&&id<=364)||id===556||id===557;
  return weapon===(dual?'dual':'dagger')?weapon:null;
}

export function sampleShort(e,state,socket){
  e.shortFrame=state.frame;
  if(landings.has(state.pose.id)){
    // Several airborne links hold their first frame until ground contact.
    if(state.frame>state.pose.start)e.landedAt??=e.time;
    return;
  }
  sampleLimbs(e,state,socket,mounts[state.pose.id]??'',e.shortLight==='dual'?[0,-5.8,0]:[0,11.808,0]);
  if(state.pose.id===259||state.pose.id===235)sampleStroke(e,state);
}

// A planar petal that can unfold horizontally or tilt up in a spray.
function petal(fx,x,y,z,q,tilt,length,width,c,a){
  if(a<.012||fx.count+4>fx.xyz.count)return;
  const dx=cos(q),dz=sin(q),r=length*cos(tilt),h=length*sin(tilt);
  for(const v of [-1,1])for(const u of [-1,1]){
    fx.vertex(x+dx*r*u-dz*width*v,y+h*u,z+dz*r*u+dx*width*v,u,v-28,c,a);
  }
  fx.join();
}
function bloom(fx,x,y,z,u,size,c,alt,petals){
  const a=pulse(u);
  if(!a)return;
  const open=ease(u*1.84),n=fx.detail?petals:Math.ceil(petals*.6);
  for(let i=0;i<n;i++){
    const q=tau*i/n+u*.71,d=size*(.19+.42*open+.18*u*noise(i));
    const tilt=(1.21-.99*open)+.61*noise(i+5),light=flash(u,.21+.34*noise(i+40),.14);
    petal(fx,x+cos(q)*d,y+d*sin(tilt)+.36*u,z+sin(q)*d,q,tilt,
      size*(.28+.28*open),size*(.09+.14*noise(i+2)),i%2?alt:c,a*(.54+.52*light));
    if(i%2===0)glint(fx,x+1.5*cos(q)*d,y+1.7*d*sin(tilt),z+1.5*sin(q)*d,alt,a*light,.37);
  }
  glint(fx,x,y+.32,z,c,.89*a,size*1.36,.75,12);
}
function rush(fx,p,u,c,scale,side){
  const a=pulse(u);
  if(!a)return;
  for(let i=0;i<(fx.detail?14:6);i++){
    const d=scale*(.35+noise(i+4))*ease(u),q=i*2.4;
    const light=a*flash(u,.15+.5*noise(i),.13);
    glint(fx,p.x+d*cos(q),p.y+d*(sin(q)+.51-u),p.z+d*side*.62,
      i%4?c:pearl,light,.16+.18*noise(i+3),1.54);
  }
}
function gather(fx,p,u,c,size){
  const a=pulse(u);
  if(!a)return;
  for(let i=0;i<(fx.detail?20:9);i++){
    const v=clamp((u-.48*noise(i))/.52),d=(1-v)**1.55*size,q=2.4*i+2.1*v;
    glint(fx,p.x+d*cos(q),p.y+d*sin(q),p.z+d*(noise(i+1)-.5),
      i%5?c:pearl,pulse(v),.17+.17*noise(i+11));
  }
  glint(fx,p.x,p.y,p.z,c,a*(.56+.41*sin(u*14)),size*.91,1,12);
}
function colour(id,dual,left,i){
  if(dual)return left?(id===235||id===238?sky:jade):gold;
  if(id===258)return [violet,rose,scarlet][i];
  if(id===558||id===246||id===256||id===371||id===249)return violet;
  return id===250||id===253||id===247?amber:rose;
}
function drawLimbs(fx,e,t,dual){
  const {id,attacks}=e.brushPose,f=e.shortFrame;
  for(const {key,left,path} of e.limbs??[]){
    if(!path.length)continue;
    const p=fx.focus.copy(path.at(-1).point).applyMatrix4(fx.inverse);
    const side=left?-1:1;
    if(id===558||id===259||id===239||id===557||id===364){
      const u=1-(attacks[0].start-f)/Math.max(1,Math.min(19,attacks[0].start-e.brushPose.start));
      gather(fx,p,u,dual?(left?jade:gold):id===558?violet:scarlet,1.35);
    }
    for(let i=0;i<attacks.length;i++){
      if(id===343&&i===1)continue; // Rear strike uses the box, independent of the knife.
      const {start,end}=attacks[i],age=t-(e.brushHits[i]??Infinity);
      const a=clamp((f-start+4)/4)*clamp((end+5-f)/5);
      if(!a&&!(age>=0&&age<.34))continue;
      const c=colour(id,dual,left,i),kick=key==='r'||key==='l';
      const beat=flash(f,start+.75,1.55)+.47*flash(f,end+.28,1.2);
      const width=kick ? .29 : dual ? .21 : .25;
      if(a){
        if(id!==259||f<start-1)trail(fx,e,Math.max(start-4,f-(kick?5:4)),Math.min(f,end+1),
          c,a*(.67+.45*beat),width,path);
        glint(fx,p.x,p.y,p.z,c,a*(.32+.56*beat),.57+beat*.48);
        glint(fx,p.x,p.y,p.z,c,a*.55,.98,.72,12);
        fx.glow(p.x,p.y,p.z,c,a*(.12+.38*beat),1.25);
      }
      if(age>=0&&age<.34){
        // Pin the tiny burst to the hand/foot at the first contact frame.
        const contacts=e.contacts??={},k=key+i;
        const world=contacts[k]??=(path.find(v=>v.frame>=start)??path.at(-1)).point;
        const at=world.clone().applyMatrix4(fx.inverse);
        rush(fx,at,age/.34,c,kick ? .91 : .74,side);
        if(id===258||id===255||id===343||id===240||id===234||id===232)
          flareHit(fx,at.x,at.y,at.z,c,age,id===258 ? 1.21 : .73);
      }
    }
  }
}

// Two short fang-shaped cuts close towards a common point, then break up.
function fangs(fx,p,u,size,c,alt){
  const a=pulse(u);
  if(!a)return;
  for(const side of [-1,1]){
    bevel(fx,(v,s)=>{
      const d=s*ease(u*4);
      v.set(p.x+side*size*(.86-1.43*d),p.y+size*(1-1.56*d*d),
        p.z+size*(.34*sin(PI*d)-.41*(1-d)));
    },side>0?c:alt,a*1.18,size*.69,28,p.y,p.z);
  }
}
// Keep the full dash in world space even after the short swipe history
// has expired. Capture the water contact on a simulation tick as well.
function sampleStroke(e,state){
  const hit=state.pose.attacks[0],f=state.frame;
  const tip=e.limbs[0]?.path.at(-1)?.point;
  if(!tip)return;
  if(state.pose.id===235){
    if(!e.splash&&f>=hit.start&&e.actor.grounded){
      const other=e.limbs[1]?.path.at(-1)?.point??tip;
      const point=tip.clone().lerp(other,.5);
      point.y=e.actor.root.position.y;
      e.splash={time:e.time,point};
    }
    return;
  }
  if(f<hit.start-1||e.pierceEnd!=null)return;
  const track=e.pierce??=[];
  const prev=track.at(-1),step=prev?prev.point.distanceTo(tip):0;
  if(step>4||prev&&e.time-prev.time>.12)track.length=0;
  if(!track.length||step>.024)
    track.push({point:tip,time:e.time,distance:track.length?prev.distance+step:0});
  if(f>=hit.end+.25)e.pierceEnd=e.time;
}

// The two sides of the shock cone read in silhouette behind the player,
// even when the camera looks straight down the length of the stroke.
function splitWake(fx,head,reach,age,a){
  const n=fx.detail?28:16;
  const extent=Math.min(3.35,reach*.78);
  if(extent<.12||fx.count+4*(n+1)>fx.xyz.count)return;
  for(const side of [-1,1]){
    for(let j=0;j<=n;j++){
      const u=j/n,d=1-u,lip=sin(PI*u);
      const spread=extent*(.53+age*.73)*d**1.45;
      const width=lip*extent*.16;
      for(const v of [0,1]){
        fx.vertex(head.x+side*(spread-width*v*.64),
          head.y+spread*(.32+.14*side)-width*v+.12*lip,
          head.z-extent*d-.21*v*lip,v,u-5,side>0?0xff2140:0xff6322,
          a*Math.sqrt(lip)*(.56+.66*u));
      }
      if(j)fx.join();
    }
    const x=head.x+side*extent*.22;
    glint(fx,x,head.y+.16,head.z-extent*.54,scarlet,a*.66,1.31,.53,12);
  }
}

// Sample at equal distances rather than equal times. Rapid acceleration
// would otherwise concentrate most of the light at the launch position.
function pierceStroke(fx,e,t){
  const path=e.pierce,length=path?.at(-1)?.distance;
  if(!(length>.06))return;
  const age=e.pierceEnd==null?0:t-e.pierceEnd;
  const power=clamp(1-age/.39),open=clamp(length/2.5);
  if(!power)return;
  const steps=fx.detail?44:24,cut=clamp((age-.024)/.38)**1.45;
  let j=1;
  for(let i=0;i<=steps;i++){
    const d=length*(cut+(1-cut)*i/steps);
    while(j<path.length-1&&path[j].distance<d)j++;
    const a=path[j-1],b=path[j];
    fx.path[i].lerpVectors(a.point,b.point,clamp((d-a.distance)/(b.distance-a.distance))).applyMatrix4(fx.inverse);
  }
  if(fx.count+2*(steps+1)>fx.xyz.count)return;
  for(let i=0;i<=steps;i++){
    const u=i/steps,p=fx.path[i];
    const tangent=fx.tangent.subVectors(fx.path[Math.min(steps,i+1)],fx.path[Math.max(0,i-1)]);
    const width=open*(.36+.67*power)*Math.pow(sin(PI*u),.57)*(1.07+.13*sin(17*u-26*t));
    const side=fx.side.subVectors(fx.eye,p).cross(tangent).normalize().multiplyScalar(width);
    const k=power*open*(.61+.68*u)*clamp(12*u)*clamp(25*(1-u));
    const c=u<.26?violet:u<.72?scarlet:0xff421c;
    for(const sign of [-1,1])fx.vertex(p.x+sign*side.x,p.y+sign*side.y,p.z+sign*side.z,sign,u-32,c,k);
    if(i)fx.join();
  }
  const head=fx.path[steps],burst=flash(age,.03,.058);
  splitWake(fx,head,length,age,open*clamp(1-age/.23));
  glint(fx,head.x,head.y,head.z,scarlet,power*open,1.54,.72,12);
  glint(fx,head.x,head.y,head.z,amber,open*(.62*power+.44*burst),1.13,.47);
  fx.glow(head.x,head.y,head.z,scarlet,power*open*.81,2.02);
  // Backlit fragments peel off the blade and drift away from the path.
  for(let i=0;i<(fx.detail?29:12);i++){
    const u=noise(i+51),p=fx.path[Math.floor(u*steps)],q=i*2.4;
    const d=(.24+.72*noise(i+18))*(1-u*.61+age*2.2);
    const x=p.x+cos(q)*d,y=p.y+sin(q)*d+.3*age;
    const a=open*power*(.61+.36*sin(t*31+i*2.4));
    if(i%2===0)petal(fx,x,y,p.z,PI*.5+.23*cos(q),.24*sin(q),.38+.33*u,.11,i%4?scarlet:amber,a);
    else glint(fx,x,y,p.z,i%2?amber:rose,a,.15+.26*u,.66);
  }
  // A broken shock front at full extension, normal to the thrust.
  if(e.pierceEnd==null)return;
  const a=pulse(age/.29);
  for(let i=0;i<3&&a;i++){
    const n=fx.detail?18:10;
    if(fx.count+2*(n+1)>fx.xyz.count)return;
    for(let k=0;k<=n;k++){
      const u=k/n,q=i*tau/3+u*1.94+age*2.4,lip=sin(PI*u);
      for(const v of [0,1]){
        const d=(.29+ease(age/.28)*1.22)*open*(1-.35*lip*v);
        fx.vertex(head.x+d*cos(q),head.y+d*sin(q),head.z-.19-.53*v*lip,v,u-5,
          i===1?amber:scarlet,a*lip*.98);
      }
      if(k)fx.join();
    }
  }
}

// A folding moon in a tilted plane. Two knife points sweep down either
// side and meet below the fighter. The lip thins to nothing at the horns.
function moonArc(fx,center,r,q,span,tilt,c,a){
  const n=fx.detail?36:20;
  if(a<.012||fx.count+2*(n+1)>fx.xyz.count)return;
  for(let i=0;i<=n;i++){
    const u=i/n,angle=q+span*u,lip=sin(PI*u);
    for(const v of [0,1]){
      const d=r*(1-.42*lip*v);
      fx.vertex(center.x+d*cos(angle)*cos(tilt),center.y+d*sin(angle),
        center.z+d*cos(angle)*sin(tilt),v,u-5,c,a*Math.sqrt(lip));
    }
    if(i)fx.join();
  }
}
function moonPool(fx,e,t){
  const age=t-e.splash.time,u=age/.59;
  if(u<0||u>=1)return;
  const p=e.splash.point.clone().applyMatrix4(fx.inverse);
  const a=clamp(1-u*u)*clamp(.26+age*19),r=.46+1.74*ease(age/.38);
  const y=p.y+.074;
  if(fx.count+4<=fx.xyz.count){
    for(const v of [-1,1])for(const s of [-1,1])
      fx.vertex(p.x+r*s,y,p.z+r*v,s,v-36,0x1dbce9,a*.82);
    fx.join();
  }
  // Expanding ripples have separate births. No terrain decal before landing.
  for(let j=0;j<2;j++){
    const v=(age-j*.102)/.45;
    if(v<=0||v>=1)continue;
    const d=.29+(2.19-.38*j)*ease(v);
    fx.line(j?pearl:jade,.66*pulse(v),.15,54,(b,s)=>{
      const q=s*tau+.7*j;
      b.set(p.x+d*cos(q),y+.02,p.z+d*sin(q));
    });
  }
  for(let i=0;i<(fx.detail?36:15);i++){
    const q=i*2.4,seed=noise(i+1),v=clamp((age-.083*seed)/(.27+.29*seed));
    const d=.31+(1.07+1.17*noise(i+13))*v;
    const h=4*v*(1-v)*(.42+1.62*seed);
    const x=p.x+d*cos(q),z=p.z+d*sin(q),shine=flash(v,.31+.42*noise(i),.17);
    glint(fx,x,y+h,z,i%4?sky:gold,pulse(v)*(.39+.75*shine),.11+seed*.14,1+1.15*Math.abs(1-2*v));
  }
  glint(fx,p.x,y+.21,p.z,sky,flash(age,.052,.069),1.94,.74,12);
  fx.glow(p.x,y,p.z,jade,a*.39,1.85);
}
function lakeMoon(fx,e,t){
  const f=e.shortFrame-e.brushPose.start;
  const rise=ease(f/4),fall=clamp((f-3.6)/3.6);
  const center=new Vector3(0,1.38+.28*rise-.79*fall,.22+.63*fall);
  for(const side of [-1,1]){
    const c=side>0?0x46dfff:0xffd288;
    moonArc(fx,center,.48+1.04*rise,PI*.5+side*(.33+fall*1.35),
      side*(1.33+1.49*rise),.79+side*.33+fall*.44,c,pulse(f/8.6)*.88);
  }
  if(e.splash)moonPool(fx,e,t);
  // Lift a single silver crescent as the hands roll up from the water.
  const u=(f-10)/10;
  if(u<=0||u>=1)return;
  center.set(0,1.34,.06);
  moonArc(fx,center,1.53,-1.97-3.37*u,-3.22,1.19,0x86eaff,.79*pulse(u));
  for(let i=0;i<(fx.detail?17:8);i++){
    const q=-1.97-3.37*u-3.22*noise(i+7),r=1.55+.42*noise(i);
    glint(fx,r*cos(q)*.38,1.34+r*sin(q),r*cos(q)*.93,i%4?sky:gold,
      pulse(u)*flash(u,.18+.65*noise(i+39),.16),.23,1.4);
  }
}

function dagger(fx,e,t){
  const {id,start}=e.brushPose,f=e.shortFrame-start;
  const age=t-(e.brushHits[0]??Infinity);
  if(id===259){
    // 阎罗. Close the petals at the caster, then open them at the moving
    // execution box. Leave the last burst behind when the fighter recovers.
    const prep=pulse(f/20);
    if(prep)for(let i=0;i<10;i++){
      const q=i*tau/10-f*.058,d=.54+1.61*(1-f/20);
      petal(fx,d*cos(q),.31+.58*prep,d*sin(q),q,.8+.42*prep,.65,.19,
        i%2?violet:scarlet,prep*.77);
    }
    pierceStroke(fx,e,t);
    if(!(age>=0&&age<.69))return;
    const box=e.names.get('attackbox');
    const hit=box&&fx.waveBounds(e,box);
    const point=e.execution??=(hit?.center??new Vector3(0,1.46,1)).applyMatrix4(fx.world);
    const p=point.clone().applyMatrix4(fx.inverse);
    bloom(fx,p.x,.09,p.z,age/.43,1.14,scarlet,violet,9);
    flareHit(fx,p.x,p.y,p.z,scarlet,age,1.12);
    embers(fx,p.x,.2,p.z,rose,age/.49,1.56,17);
  }else if(id===558&&age>=0){
    const hit=e.contacts?.R0;
    if(!hit)return;
    const p=hit.clone().applyMatrix4(fx.inverse);
    fangs(fx,p,age/.39,1.36,violet,rose);
    flareHit(fx,p.x,p.y,p.z,violet,age,1.44);
    bloom(fx,p.x,p.y-.43,p.z,age/.48,1.1,violet,rose,7);
  }else if(id===559){
    const node=e.names.get('attackball');
    const box=node&&fx.waveBounds(e,node);
    if(!box)return;
    const {x,y,z}=box.center,r=box.width;
    const a=pulse((f-6)/24);
    for(const side of [-1,1])bevel(fx,(p,s)=>{
      const q=side*PI*.5+s*2.91+f*.29,d=r*(.52+.48*sin(PI*s));
      p.set(x+d*cos(q),y+r*(1.22-2.12*s),z+d*sin(q));
    },side>0?rose:violet,a,.91,30,y,z);
    bloom(fx,x,y-r*.62,z,(t-(e.brushHits[1]??Infinity))/.44,r,rose,amber,11);
  }else if(id===253&&age>=0){
    const u=age/.41;
    for(const side of [-1,1])bevel(fx,(p,s)=>{
      const q=s*2.55*ease(u*3);
      p.set(side*(.28+.7*sin(q)),.15+1.87*(1-cos(q)),.56+1.4*sin(q));
    },side>0?amber:rose,pulse(u),.67,22);
  }else if(id===343){
    const elapsed=t-(e.brushHits[1]??Infinity);
    if(elapsed<0||elapsed>.43)return;
    const node=e.names.get('attackbox');
    if(!node)return;
    const point=e.rearHit??=fx.waveBounds(e,node)?.center.applyMatrix4(fx.world);
    if(!point)return;
    const p=point.clone().applyMatrix4(fx.inverse);
    flareHit(fx,p.x,p.y,p.z,scarlet,elapsed,1.02);
    bloom(fx,p.x,p.y-.52,p.z,elapsed/.43,1.18,scarlet,rose,8);
  }else if(id===258&&e.contacts?.R2){
    const p=e.contacts.R2.clone().applyMatrix4(fx.inverse);
    bloom(fx,p.x,p.y-.52,p.z,(t-e.brushHits[2])/.43,1.18,scarlet,rose,8);
  }
}

// 合太极. Two dots chase one another across the translucent seal. The
// middle links use only the moving limbs, so the mark never slides along.
function seal(fx,x,y,z,r,angle,a){
  if(a<.01||fx.count+4>fx.xyz.count)return;
  const dx=r*cos(angle),dz=r*sin(angle);
  for(const v of [-1,1])for(const u of [-1,1])
    fx.vertex(x+u*dx-v*dz,y,z+u*dz+v*dx,u,v-24,jade,a);
  fx.join();
  for(const side of [-1,1]){
    const px=x-.32*dz*side,pz=z+.32*dx*side;
    glint(fx,px,y+.06,pz,side>0?jade:gold,a,.63);
  }
}
function twin(fx,e,t){
  const {id,start}=e.brushPose,f=e.shortFrame-start;
  const age=t-(e.brushHits[0]??Infinity);
  if(id===235)return lakeMoon(fx,e,t);
  if(id===244||id===364){
    const finish=id===364;
    const open=finish?ease(f/14):ease(f/19);
    const a=open*clamp(((finish?31:43)-f)/12);
    const x=0,z=finish?1.6:0,r=(finish?2.61:2.26)*open;
    seal(fx,x,.083,z,r,t*2.3,a*.71);
    for(const side of [-1,1]){
      const c=side>0?gold:jade;
      const q=side*PI*.5+t*5.5;
      const h=finish ? .45+1.36*open : 1.96-.89*open;
      bevel(fx,(p,s)=>{
        const d=r*(.96-.36*s*s);
        p.set(x+d*cos(q+2.7*s),h*s+.18,z+d*sin(q+2.7*s));
      },c,a*.86,.93,27,h,z);
      glint(fx,x+r*.61*cos(q+2.7),h,z+r*.61*sin(q+2.7),c,a,1.26);
    }
    if(finish&&age>=0){
      flareHit(fx,0,1.27,z,gold,age,1.56);
      bloom(fx,x,.08,z,age/.54,1.77,gold,jade,10);
    }
  }else if(id>=350&&id<=363&&age>=0){
    const u=age/.34,kick=mounts[id].includes('l');
    const hit=e.contacts?.[mounts[id][0]+'0'];
    if(!hit||!pulse(u))return;
    const p=hit.clone().applyMatrix4(fx.inverse);
    const c=id%2?gold:jade;
    if(kick||id===363)bloom(fx,p.x,p.y-.23,p.z,u,1.09,c,pearl,7);
    else{
      const side=mounts[id][0]==='L'?-1:1;
      flareHit(fx,p.x,p.y,p.z,c,age,1.08);
      // One curved palm print blossoms on the alternating strikes.
      bevel(fx,(v,s)=>{
        const q=side*(1.21+3.81*s+1.14*u),r=(.33+.73*ease(u))*(.68+.38*s);
        v.set(p.x+r*cos(q),p.y+r*sin(q),p.z+.09+.51*u);
      },c,pulse(u)*.89,.53,22,p.y,p.z);
    }
  }else if(id===239){
    // 双龙通臂掌. Each stream ends at its own moving weapon.
    for(const {path,left} of e.limbs??[]){
      if(!path.length)continue;
      const side=left?-1:1,c=left?jade:gold;
      const p=path.at(-1).point.clone().applyMatrix4(fx.inverse);
      const a=pulse((f-10)/39),beat=flash(f,left?17:27,3.8)+flash(f,39,3);
      bevel(fx,(v,s)=>{
        const q=s*4.1-t*10,r=(1-s)*(.43+.71*sin(PI*s));
        v.set(p.x*s+side*r*cos(q),p.y*s+1.19*(1-s)+r*sin(q),p.z*s+.51*r);
      },c,a*(.72+.5*beat),.59,27,p.y,p.z);
      glint(fx,p.x,p.y,p.z,c,a*(.44+.7*beat),1.29,.91,12);
      embers(fx,p.x,p.y,p.z,c,(f-(left?15:26))/17,1.17,14);
    }
  }else if(id===556){
    const wave=e.names.get('attackwave');
    const r=wave?fx.waveBounds(e,wave)?.depth??2.3:2.3;
    const a=pulse((f-7)/35);
    for(const side of [-1,1]){
      const c=side>0?gold:jade;
      const q=side*PI*.5+f*.34;
      bevel(fx,(p,s)=>{
        const angle=q+s*3.57,d=r*(.46+.54*s);
        p.set(d*cos(angle),.33+1.7*s+.44*sin(angle*2),d*sin(angle));
      },c,a,1.07,32);
      for(let i=0;i<(fx.detail?12:6);i++){
        const u=noise(i),angle=q+3.57*u,d=r*(.46+.54*u);
        petal(fx,d*cos(angle),.44+1.7*u+.44*sin(2*angle),d*sin(angle),
          angle+1.25,.37,.28,.09,c,a*(.51+.39*sin(14*t+i)));
      }
    }
    bloom(fx,0,.17,0,(t-(e.brushHits[1]??Infinity))/.46,r*.86,jade,gold,13);
  }else if(id===557){
    const u=f/21,a=pulse(u);
    for(let i=0;i<(fx.detail?28:13);i++){
      const v=clamp((u-.48*noise(i))*1.89),q=i*2.4+v*3,d=1.39-.62*v+.45*sin(PI*v);
      const x=d*cos(q),y=.12+v*(2.62+noise(i)),z=d*sin(q);
      const c=i%4?jade:gold;
      petal(fx,x,y,z,q+.7,.82,.32,.085,c,pulse(v));
      glint(fx,x,y,z,c,pulse(v)*.71,.24);
    }
    fx.glow(0,.32,0,jade,a*.72,2.37);
  }else if(id===241&&age>=0){
    for(let i=0;i<7;i++){
      const q=i*tau/7;
      glint(fx,1.16*cos(q),.17,1.16*sin(q),i%2?gold:jade,
        pulse((age-i*.017)/.27),.58,1.37);
    }
  }else if(id===243||id===236){
    fangs(fx,fx.focus.set(0,1.25,1.1),age/.34,1.12,jade,gold);
  }
}
export function paintShort(fx,e,t){
  if(e.shortFrame==null)return;
  // Stop the cast clock on interruption. The shared batch applies the fade.
  if(!e.live)t=e.retiredAt;
  const id=e.brushPose.id,dual=e.shortLight==='dual';
  if(landings.has(id)){
    if(e.landedAt!=null)embers(fx,0,.1,0,dual?jade:rose,(t-e.landedAt)/.27,.86,9);
    return;
  }
  drawLimbs(fx,e,t,dual);
  if(dual)twin(fx,e,t);
  else dagger(fx,e,t);
}
