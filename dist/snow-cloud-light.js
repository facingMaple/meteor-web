// 雪云刀 · 霜刃、流云、月下拔刀。Only the weapon sockets, attack bounds
// and contact clocks come from the style. All marks share the SkillLight batch.
import { Vector3 } from './vendor/three.module.js';
import { sampleLimbs,clamp,ease,pulse,noise,flash,glint,reflection,focus,mote,
  trail,bevel,seal,shards,plume,crescent } from './light-brush.js';

const {sin,cos,PI}=Math;
const ice=0x63deff,blue=0x327aff,mint=0x53ffcf,violet=0xa477ff,moon=0xe8fbff,gold=0xffbf53;
const ground=new Vector3(0,.08,0);
const mounts={
  430:'RL',431:'LR',438:'r',439:'r',440:'RL',441:'LR',444:'RL',
  447:'RL',448:'RL',458:'r',520:'L',521:'LR',523:'RL',524:'LR',
  485:'LR',486:'LR',568:'r',569:'Rl'
};

// Each toe releases powder independently, leaving it at the point of contact.
// Schedule in effect time so a hit stop or a repeated sample never emits twice.
function sampleSteps(e,socket){
  const ch=e.actor.character;
  e.snowSteps??=[[],[]];
  for(let i=0;i<2;i++){
    const start=i===0?.2366666667:.23,steps=e.snowSteps[i];
    if(e.time<start||steps.length===20)continue;
    const side=i===0?'R':'L',toe='bbd_'+side+'_Toe0';
    let m=ch.getVisualAttachmentMatrix?.(toe,socket);
    if(!m){
      const b=ch.getAttachment?.(toe)??ch.getAttachment?.('bad_'+side+'_Foot');
      if(!b)continue;
      b.updateWorldMatrix(true,false);m=b.matrixWorld;
    }
    const p=new Vector3().setFromMatrixPosition(m);
    while(steps.length<20){
      const time=start+steps.length/75;
      if(time>e.time+1e-7)break;
      const prev=steps.at(-1);
      const point=prev?prev.point.clone().lerp(p,clamp((time-prev.time)/(e.time-prev.time))):p;
      steps.push({point,time});
    }
  }
}
export function sampleSnowCloud(e,state,socket){
  const {id,start}=state.pose;
  e.snowFrame=state.frame;
  if(id===459){
    if(state.frame>start)e.landedAt??=e.time;
    return;
  }
  // 524 shares 521's effect clock. The one-frame 485 already has its own.
  if(id===524)e.sheathingAt??=e.time-(state.consumed||0);
  if(id===449||id===450)sampleSteps(e,socket);
  sampleLimbs(e,state,socket,mounts[id]??'R',[0,-22.29,0]);
  for(const limb of e.limbs??[]){
    const p=limb.path.at(-1)?.point;
    if(!p)continue;
    e.brushHits.forEach((hit,i)=>{
      if(hit!=null)(limb.contacts??=[])[i]??=p;
    });
  }
}
function local(fx,p){
  return p?p.clone().applyMatrix4(fx.inverse):new Vector3(0,1.36,1.17);
}
function volume(fx,e,name){
  const node=e.names.get(name);
  if(!node)return null;
  const keys=node.source.keys,start=keys[0][0],end=keys.at(-1)[0];
  if(e.time<start||e.time>end||(!e.live&&e.retiredAt<start))return null;
  const bounds=fx.waveBounds(e,node);
  return bounds&&{...bounds,u:(e.time-start)/(end-start)};
}

// Two intersecting facets give each shard a thin edge from any camera angle.
// The half-length vector points along the shard, never along the screen.
function crystal(fx,x,y,z,dx,dy,dz,width,color,a){
  if(!(a>.01)||fx.count+8>fx.xyz.count)return;
  const axis=fx.tangent.set(dx,dy,dz);
  const side=fx.side.set(fx.eye.x-x,fx.eye.y-y,fx.eye.z-z).cross(axis).normalize();
  const n=fx.detail?2:1;
  for(let j=0;j<n;j++){
    if(j)side.cross(axis).normalize();
    for(const v of [-1,1])for(const u of [-1,1]){
      const k=u*width;
      fx.vertex(x+v*dx+k*side.x,y+v*dy+k*side.y,z+v*dz+k*side.z,u,v-52,
        j?blue:color,a*(j?.44:v>0?1.14:.5));
    }
    fx.join();
  }
}
// Falling flakes and a soft puff in the wake of the ice, with no solid disc.
function spray(fx,p,u,r,color,n=12){
  const a=pulse(u);
  if(!a)return;
  glint(fx,p.x,p.y,p.z,color,a*.52,1.26*r,.63,12);
  for(let i=0;i<(fx.detail?n:n*.42);i++){
    const k=noise(i+7),v=clamp(u*1.32-k*.32),q=i*2.4+.37*v;
    const d=r*(.26+.83*noise(i+52))*ease(v);
    const y=p.y+r*(v*(1.5+1.48*k-2.41*v)-.18*noise(i));
    const x=p.x+cos(q)*d,z=p.z+sin(q)*d;
    const b=pulse(v)*(.34+.7*flash(v,.21+.43*k,.14));
    if(i%3)mote(fx,x,y,z,i%2?color:moon,.91*b,.09+.18*k,q+v*3,.71*sin(q),88);
    else glint(fx,x,y,z,i%2?gold:ice,b,.16+.21*k,.84);
  }
}
function cuttingEdge(fx,e,c,width=.23){
  for(const [j,limb] of (e.limbs??[]).entries()){
    const p=limb.path.at(-1)?.point;
    if(!p)continue;
    const tip=local(fx,p);
    e.brushPose.attacks.forEach(({start,end},i)=>{
      const a=clamp((e.snowFrame-start+5)/4)*clamp((end+6-e.snowFrame)/5);
      if(!a)return;
      const tint=j?gold:i%2?mint:c;
      trail(fx,e,start-4,end+4,tint,a*(j?.47:.92),width,limb.path);
      glint(fx,tip.x,tip.y,tip.z,tint,a*(j?.52:.83),.47,.67);
      if(!j&&e.brushHits[i]!=null)reflection(fx,tip,moon,(e.time-e.brushHits[i])/.26,.71);
    });
  }
}

// 霸王落. The kick draws snow up from the ground. The falling ice spear
// strikes once, then the five actual collision cylinders split the ridge.
function avalanche(fx,e,t){
  const lift=e.brushPose.id===568;
  if(lift){
    const a=pulse(t/.76);
    seal(fx,ground,.8+1.85*ease(t/.45),t*2,PI/2,ice,a*.93,88);
    shards(fx,ground,t/.59,2.84,mint,32,true);
    for(let i=0;i<6;i++){
      const angle=i*PI/3+1.7*t,d=2.1-1.33*ease(t/.67);
      crystal(fx,d*cos(angle),.27+4.11*(t/.67)**2,d*sin(angle),
        -.17*cos(angle),.62,-.17*sin(angle),.14,i%2?ice:blue,a*.82);
    }
    return;
  }
  const fall=clamp(t/.56),d=1-fall*fall;
  const a=clamp(t/.09)*clamp((.72-t)/.18);
  const center=new Vector3(0,.09,2.3);
  if(a){
    const h=1.84+d*3.12;
    crystal(fx,0,h,2.3,0,1.86,-.46,.49,ice,a);
    for(let i=0;i<5;i++){
      const q=2.4*i+t*3.2;
      crystal(fx,cos(q)*.53,h+.15,2.3+sin(q)*.53,.32*cos(q),1.31,.32*sin(q)-.36,
        .17,i%2?blue:violet,a*.78);
    }
    glint(fx,0,h-1.58,2.7,moon,a,1.08,.58);
    seal(fx,center,3.37-.93*fall,t*2.8,PI/2,ice,a*.84,88);
    for(let i=0;i<3;i++){
      const q=i*2*PI/3+4*t;
      plume(fx,new Vector3(.28*cos(q),h-1.47,2.64+.28*sin(q)),
        1.12*cos(q),3.5,1.12*sin(q)-.82,.63,i===0?gold:ice,a*.64,q+t*11);
    }
  }
  for(let i=1;i<=5;i++){
    const v=volume(fx,e,'attackwave0'+i);
    if(!v)continue;
    const {center:p,u,width,front}=v,k=ease(2.5*u),b=pulse(u),n=fx.detail?7:4;
    const r=Math.max(.5,width);
    for(let j=0;j<n;j++){
      const s=j/(n-1)*2-1;
      const h=k*(.69+i*.43)*(.47+.57*noise(i*7+j));
      const x=p.x+.78*s*r,z=front-(.47+.22*s*s)*v.depth;
      crystal(fx,x,h,z,s*h*.49,h,h*.49,.12+h*.14,j%3?ice:violet,b*.83);
      glint(fx,x,.21,z,ice,b*.41,.83,.32,12);
    }
    fx.line(ice,.77*b,.31,20,(q,s)=>{
      const k=s*2-1;
      q.set(p.x+k*width,.22+.16*cos(11*s),front-v.depth*(.11+.58*k*k));
    },92);
  }
  e.brushHits.forEach((hit,i)=>{
    const u=(t-hit)/.42,b=pulse(u),p=new Vector3(0,.14,1.49+1.66*i);
    if(!b)return;
    const c=i===1?gold:ice;
    fx.pressure(e,p.x,p.y,p.z,(2.63+.83*i)*ease(u),u,b*.76,c,9+i);
    spray(fx,p,u,1.7+i*.43,c,16);
    glint(fx,p.x,p.y,p.z,c,b*.45,2.42+i*.17,1,16);
    fx.glow(p.x,.74,p.z,c,b*.79,2.75);
  });
}

// Each feather joins the leading edge and bends with the wing. Cant the wing
// towards the viewer to keep the vanes separated through a side-on spin.
function wing(fx,p,r,u,i,sign,c,a){
  const yaw=Math.atan2(fx.eye.x,-fx.eye.z)+.22*sin(i*2+u*3);
  const x=cos(yaw)*sign,z=sin(yaw)*sign;
  const tilt=.54-.47*u,reach=ease(u*2),span=r*(.58+.22*reach);
  const n=fx.detail?12:7;
  const bone=(q,s)=>{
    const length=span*(.15+.61*s),arc=sin(s*PI);
    q.set(x*length,p.y+span*(.16+tilt*s+.22*arc),z*length+.28*arc);
  };
  fx.line(c,.46*a,.13*r,22,bone,92);
  const root=new Vector3();
  for(let j=0;j<n;j++){
    if(fx.count+4>fx.xyz.count)break;
    const s=j/(n-1);
    bone(root,s);
    const length=span*(.25+.29*s),w=.087*span;
    const angle=-1.32+1.78*s+.34*sin(PI*s)-.47*u;
    const ca=cos(angle),sa=sin(angle);
    for(const v of [-1,1])for(const k of [-1,1]){
      const d=length*(k*.5+.36),offset=v*w;
      const radial=d*ca-offset*sa;
      fx.vertex(root.x+x*radial,root.y+d*sa+offset*ca,
        root.z+z*radial+.31*d,k,v-84,j%4?c:gold,a*(.72+.19*s));
    }
    fx.join();
    if(j%3===0)glint(fx,root.x,root.y,root.z,moon,a*.51,.41,.65);
  }
}
// 凤凰雏. Three expanding contacts unfold three flights of plumage.
function fledgling(fx,e,t){
  const launch=volume(fx,e,'attackbox');
  if(launch){
    const p=launch.center;
    seal(fx,ground,launch.width,t*5,PI/2,gold,pulse(launch.u)*.91,100);
    shards(fx,p,launch.u,launch.width,ice,22,true);
  }
  for(let i=0;i<3;i++){
    const v=volume(fx,e,'attackslash0'+(i+1));
    if(!v)continue;
    const {center:p,u,width:r}=v,a=pulse(u);
    const c=[mint,ice,violet][i],angle=i*.78+t*2.3;
    for(const sign of [-1,1]){
      wing(fx,p,r,u,i,sign,c,a);
      fx.line(c,.57*a,r*.084,34,(q,s)=>{
        const turn=sign*(s*3.65*ease(u*1.85)+u*1.87)+i*.54;
        q.set(r*cos(turn),p.y+r*(.18*sin(turn+.54*i)+.33*(s-.47)),p.z+r*sin(turn));
      },92);
    }
    seal(fx,ground,r,-angle,PI/2,ice,a*.37,88);
    glint(fx,0,p.y+.7,p.z,gold,a*.77,1.97,.51,12);
    fx.glow(0,p.y,p.z,c,.71*a,r*.94);
  }
  // Shed the down over a longer tail than the cutting feathers.
  e.brushHits.forEach((hit,i)=>{
    const u=(t-hit)/.54;
    if(!pulse(u))return;
    for(let k=0;k<(fx.detail?16:7);k++){
      const q=k*2.4+u*.6+i*.84,d=(1.38+i)*(ease(u)*.79+.18);
      mote(fx,d*cos(q),1.7+u*(5*noise(k+4)+1.7-4*u),d*sin(q),
        k%4?ice:gold,.84*pulse(u),.14+.27*noise(k+2),q+3*u,sin(5*u+q));
    }
  });
}

// 死斗 · 雪压孤城. The direct cast has a two-second personal animation
// followed by one very wide plane and a much longer, narrower forward box.
function winterCourt(fx,e,t){
  const v=volume(fx,e,'attackbox');
  const summon=ease(t/.62),release=clamp((t-1.67)/.33),a=summon*(1-release);
  const turn=t*(1.13+.53*t)+release*1.4;
  const r=(v?.width??2.06)*(.48+.52*summon)*(1-.66*release);
  const h=1.68+1.97*summon-1.54*release;
  const crest=new Vector3(0,h,.23);
  seal(fx,ground,r*1.41,-turn*.46,PI/2,blue,a*.83,100);
  seal(fx,ground,r*1.03,turn*.39,PI/2,moon,a*.68,88);
  seal(fx,crest,1.59*a,turn,.35,ice,.75*a,88);
  glint(fx,0,h,.23,violet,a*.63,1.74,1,12);
  for(let i=0;i<6;i++){
    const q=i*PI/3+turn,dx=cos(q),dz=sin(q),c=i%2?ice:violet;
    const y=1.43+.44*sin(2*q+t*3)+.32*summon+release;
    const len=.48+.39*summon;
    crystal(fx,dx*r,y,dz*r,dx*.36,len,dz*.36,.24,c,a*.87);
    glint(fx,dx*(r+.36),y+len,dz*(r+.36),gold,.71*a,.41,.66);
    if(i%2===0)fx.line(c,.44*a,.26,28,(p,s)=>{
      const angle=q-1.95*(1-s);
      p.set(cos(angle)*r,y*s+.23+.63*sin(s*PI),sin(angle)*r);
    },92);
  }
  for(let i=0;i<(fx.detail?39:16);i++){
    const u=(noise(i+13)+t*.61)%1,q=i*2.4+turn+u;
    const d=r*(1.46-u*.62);
    mote(fx,cos(q)*d,.18+h*u,sin(q)*d,i%3?ice:gold,pulse(u)*a,.08+.23*noise(i),q,sin(q),88);
  }
  const beat=.5+.34*sin(10*t)+.67*flash(t,1.82,.14);
  fx.glow(0,h,0,ice,beat*summon,3.8);
  if(release){
    focus(fx,new Vector3(0,2,1),release,moon,2.74);
    reflection(fx,crest,ice,release,2.1);
  }
}
function whiteout(fx,e,t){
  // The support of the box and plane is queried each frame. Consequently
  // the central spearhead and the two wide tips don't share a guessed range.
  const box=volume(fx,e,'attackwavebox'),wings=volume(fx,e,'attackwave02');
  if(box){
    const {u,width,center:p,front}=box,a=pulse(u);
    const span=wings?.width??width,edge=wings?.front??p.z;
    const curve=(v,s)=>{
      const k=2*s-1,b=Math.abs(k);
      v.set(p.x+k*span,p.y-1.57+.16*span*b**3+.71*sin(PI*b)+.48*b,
        front-(front-edge)*b**1.93);
    };
    bevel(fx,curve,ice,.78*a,Math.min(5,1.17+width*.58),52,0,1.6);
    fx.line(blue,.81*a,.56+u*.88,52,curve,92);
    fx.line(moon,.66*a,.11+u*.19,52,curve);
    const n=fx.detail?21:11,q=new Vector3();
    for(let i=0;i<n;i++){
      const s=i/(n-1);
      curve(q,s);
      const length=.76+u*(1.6+noise(i)*2.5);
      const dx=(s-.5)*length;
      const height=(.42+1.54*noise(i+1))*u;
      crystal(fx,q.x-dx*.5,q.y+height,q.z-length,dx*.5,-height,length,
        .21+.39*u,i%3?ice:gold,a*.83);
      glint(fx,q.x,q.y,q.z,ice,a*.77,1.19+u*2.34,.57,12);
    }
    seal(fx,p,Math.min(3.93,width*.74),u*PI*.63,.17,ice,a*.62,88);
    glint(fx,p.x,p.y,front,moon,a,2.61,.57);
    fx.glow(p.x,p.y,p.z,ice,a*1.2,width);
    // Freeze the wake progressively along the actual swept distance. Fill
    // skipped intervals by interpolation on slower displays.
    const ridges=e.ridges??=[];
    const prev=e.snowFront??0,step=e.snowProgress??0;
    while(ridges.length<12&&(ridges.length+1)/12<=u+.025){
      const k=clamp(((ridges.length+1)/12-step)/Math.max(.001,u-step));
      ridges.push(prev+(front-prev)*k);
    }
    e.snowFront=front;e.snowProgress=u;
  }
  // Fragments slide off the wake, then fall back onto the blade. They
  // cannot travel past the last sampled front if the cast is interrupted.
  if(!e.snowFront)return;
  const end=e.snowFront,n=fx.detail?48:21;
  for(let i=0;i<e.ridges.length;i++){
    const v=(i+1)/12,u=(t-.02-.47*v)/.76,b=pulse(u);
    if(!b)continue;
    // Twin ridges shear outwards under the wave, fading from near to far.
    const z=e.ridges[i];
    for(const sign of [-1,1]){
      const x=sign*(.62+5.23*v),h=ease(u*3)*(.44+1.17*noise(i));
      crystal(fx,x,h,z,.52*sign*h,h,.63*h,.17+.31*v,
        i%3?blue:violet,b*.73);
      glint(fx,x,.14,z,ice,b*.59,1.34+v,.57,12);
    }
  }
  for(let i=0;i<n;i++){
    const seed=noise(i+53),u=(t-.04-seed*.46)/1.08;
    if(!pulse(u))continue;
    const x=(i%2?1:-1)*(.51+seed*7.4)*(.45+.55*ease(u));
    const y=.36+u*(3.71+6*noise(i)-6.94*u);
    mote(fx,x,y,end*(.11+.74*seed+.09*u),i%5?ice:gold,
      pulse(u),.14+.46*noise(i+29),i*1.62+u*3,sin(3*u+i),88);
  }
  const spot=local(fx,e.limbs?.[0]?.path.at(-1)?.point);
  reflection(fx,spot,ice,(t-1.38)/.67,.97);
}

// 破喉击 → 死斗 is an independent branch, ending in six released cuts.
// The final one continues after the sheath animation has already finished.
function winterCuts(fx,e,t){
  if(!e.live&&!e.finishingCuts)return;
  const p=volume(fx,e,'attackbox02')?.center??new Vector3(0,2,3.6);
  const a=clamp(t*2)*clamp((2.58-t)*4);
  seal(fx,p,3.58*ease(t/.89),t*.61,.17,ice,.67*a,88);
  seal(fx,new Vector3(0,.083,p.z),4.4*ease(t/1.1),-t*.8,PI/2,blue,.52*a,100);
  if(t<1.5)shards(fx,p,t/1.5,4.41,mint,34,true);
  for(let i=0;i<6;i++){
    const name='slash0'+(i+1),node=e.names.get(name);
    if(!node)continue;
    const keys=node.source.keys,start=keys[0][0],last=keys.at(-1)[0];
    const q=i*PI/3+.43*t,c=i%2?ice:violet;
    if(t<start){
      const k=ease((t-start+.23)/.23),d=(1-k)*2.44;
      crystal(fx,p.x+d*cos(q),p.y+d*sin(q),p.z,cos(q)*.73,sin(q)*.73,.36,.23,c,a*(1-k));
      continue;
    }
    if(t>last)continue;
    const u=(t-start)/(last-start),origin=fx.anchor(e,name)?.clone()??p;
    const tilt=[.36,-.73,.08,-1.17,.81,-.23][i];
    crescent(fx,origin,u,c,i===5?4.78:3.28,tilt,i%2?1:-1,1.17);
    reflection(fx,origin,gold,u,2.08);
    spray(fx,origin,u,i===5?3.8:1.9,c,i===5?32:15);
    if(i===5){
      for(const sign of [-1,1])plume(fx,p,sign*4.5,1.83,-.67,1.45,ice,pulse(u),u*11);
      fx.glow(p.x,p.y,p.z,moon,pulse(u),4.8);
    }
  }
}

function flashDraw(fx,e,t,vertical){
  const box=volume(fx,e,'attackbox');
  if(box)e.drawOrigin??=box.center.clone().applyMatrix4(fx.world);
  const p=local(fx,e.drawOrigin??e.limbs?.[0]?.contacts?.[0]);
  const u=(t-e.brushHits[0])/.51,a=pulse(u),c=vertical?violet:ice;
  if(a){
    const tilt=vertical?1.38:.09;
    const span=vertical?2.65:3.17;
    const cut=(v,s)=>{
      const d=span*(s*ease(u*4)*2-1);
      v.set(p.x+cos(tilt)*d,p.y+sin(tilt)*d,p.z+sin(s*PI)*.42);
    };
    fx.line(c,a,.52,21,cut,92);
    fx.line(moon,.84*a,.075,21,cut);
    reflection(fx,p,gold,u,1.66);
    shards(fx,p,u,2.14,c,17);
  }
  if(t>=.67||!e.snowSteps)return;
  for(const [side,steps] of e.snowSteps.entries()){
    for(let i=0;i<steps.length;i+=fx.detail?1:2){
      const {time,point}=steps[i],life=clamp((t-time)/(.67-time));
      const q=local(fx,point),k=noise(i+side*31);
      q.x+=(side?1:-1)*life*(k+.17);
      q.y+=.06+life*(.71+.47*k-.69*life);
      q.z-=life*(.64+k);
      glint(fx,q.x,q.y,q.z,c,pulse(life)*.57,.38+.31*k,.61,12);
      if(!(i%3))mote(fx,q.x,q.y,q.z,moon,pulse(life),.14,k+life*5,.53,88);
    }
  }
}

function switchMode(fx,e,id,t,tip){
  const close=id===431||id===441,open=id===440||id===447;
  const c=close?violet:open?ice:mint;
  const p=tip.clone().lerp(local(fx,e.limbs?.[1]?.path.at(-1)?.point),.5);
  const u=(t-e.brushHits[0])/.41,a=pulse(u);
  if(e.brushHits[0]==null)focus(fx,p,t/(id===430?.54:.3),c,1.43);
  if(!a)return;
  const k=close?1-ease(u):ease(u);
  seal(fx,p,.55+1.01*k,u*1.61,.44,c,a*.71,88);
  reflection(fx,p,gold,u,1.09);
  if(close)shards(fx,p,u,1.52,c,13,true);
  else crescent(fx,p,u,c,1.67,open?-.55:.72,open?1:-1,.73);
}

export function paintSnowCloud(fx,e,t){
  const id=e.brushPose.id;
  if(id===451)return winterCourt(fx,e,t);
  if(id===369)return whiteout(fx,e,t);
  if(id===459){
    if(e.landedAt!=null)spray(fx,ground,(t-e.landedAt)/.32,1.46,ice);
    return;
  }
  if(id>=494&&id<=500){
    const u=t/.36;
    spray(fx,ground,u,1.39,mint,8);
    seal(fx,ground,1.77*ease(u),t*3,PI/2,ice,.49*pulse(u),88);
    return;
  }
  const limb=e.limbs?.[0],tip=local(fx,limb?.path.at(-1)?.point);
  const spear=id>=442&&id<=445;
  const color=spear?mint:id===433||id===450||id===521||id===522?violet:ice;
  cuttingEdge(fx,e,color,spear?.31:.24);
  if(id===568||id===569)return avalanche(fx,e,t);
  if(id===570)return fledgling(fx,e,t);
  if(id===456||id===487)return winterCuts(fx,e,t);
  if(id===449||id===450)return flashDraw(fx,e,t,id===450);
  if(id===430||id===431||id===440||id===441||id===447||id===448)
    return switchMode(fx,e,id,t,tip);
  if(id===485||id===486||id===524){
    const u=(t-(e.sheathingAt??0)+(id===485?.045:0))/.32;
    reflection(fx,tip,gold,u,.75);
    shards(fx,tip,u,.94,violet,8,true);
    return;
  }
  if(id===521){focus(fx,tip,t/.39,violet,1.35);return;}
  if(id===523){
    // 弧月 leaves the palms. The dummy can return through a very different
    // path, so keep both edges on the sampled weapon rather than a parabola.
    const u=(t-.24)/1.16,a=pulse(u);
    for(const [i,l] of (e.limbs??[]).entries()){
      const p=local(fx,l.path.at(-1)?.point);
      trail(fx,e,e.brushPose.start,e.brushPose.end,i?blue:ice,.74*a,.26,l.path);
      seal(fx,p,1.17,t*8+i*PI,.28+.52*sin(4*t),i?mint:ice,a*.72,76);
      glint(fx,p.x,p.y,p.z,gold,a*.8,.62,.28);
    }
    return;
  }
  if(id===444&&t<.8)focus(fx,tip,t/.8,mint,1.31);
  e.brushHits.forEach((hit,i)=>{
    const u=(t-hit)/(id===444?.34:.49),a=pulse(u);
    if(!a)return;
    const p=local(fx,limb?.contacts?.[i]);
    if(id>=452&&id<=455){
      const box=volume(fx,e,'attackbox');
      if(box)(e.cutOrigins??=[])[i]??=box.center.clone().applyMatrix4(fx.world);
      const q=local(fx,e.cutOrigins?.[i]??limb?.contacts?.[i]);
      const sign=(i+id)%2?1:-1;
      crescent(fx,q,u,sign>0?ice:violet,box?.width??2.48,sign*(.36+.21*(id-452)),sign);
      spray(fx,q,u,1.6,ice);
      reflection(fx,q,gold,u,1.38);
    }else if(id===438||id===439||id===458){
      const up=id===439;
      const q=up?mint:ice;
      spray(fx,p,u,1.19,q,11);
      plume(fx,p,up?.23:-.57,up?1.77:.41,up?.59:1.24,.59,q,.76*a,u*11);
    }else if(spear){
      const c=id===443?gold:id===444&&i%2?ice:mint;
      if(id===444){
        const k=(i+t)*1.3;
        for(let j=0;j<(fx.detail?7:3);j++){
          const q=j*2.4+k+u;
          mote(fx,p.x+cos(q)*1.7*u,p.y+u*(2.56*noise(j)-1.42),p.z+sin(q)*1.7*u,
            j%3?c:gold,a,.19+noise(j)*.24,q,.7*sin(q),28);
        }
      }else{
        const tilt=id===442?.21:id===443?-.64:1.17;
        crescent(fx,p,u,c,id===445?1.73:1.26,tilt,id===443?-1:1,.71);
        shards(fx,p,u,1.26,c,9);
      }
    }else{
      // Three blade cuts leave a flake, a crescent and a fan respectively.
      const c=id===520?gold:color;
      if(id===432||id===446)seal(fx,p,1.19*ease(u),u*1.83,.37,c,a*.79,88);
      if(id===433||id===522)crescent(fx,p,u,c,1.6,id===433?-.58:.48,-1,.71);
      if(id===434||id===520||id===446){
        const up=id===446?-1:id===520?.67:0;
        for(let j=-1;j<=1;j++){
          const d=ease(u)*.92;
          crystal(fx,p.x+j*d,p.y+up*d,p.z+d,j*.29,up*.45,.46,.115,j?ice:c,a*.95);
        }
      }
      spray(fx,p,u,1.07,c,11);
    }
  });
}
