// 大刀 · 烬月. Socket paths are captured on simulation ticks in world space.
// Only the final drawing pass converts them to the caster's current frame.
import { Vector3 } from './vendor/three.module.js';
import { resolveWeaponSockets } from './native-effect-transforms.js';

const {sin,cos,PI}=Math,TAU=2*PI;
const gold=0xffb43e,fire=0xff5015,blood=0xff152f,steel=0xaadfff,teal=0x21d3bb,
  violet=0x8352ff,ice=0x39bfff,white=0xffefd1;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=u=>u>0&&u<1?Math.min(1,u*9)*(1-u*u):0;
const noise=i=>{const x=sin(i*51.73+14)*6141.5;return x-Math.floor(x);};
const cuts=new Map([
  [295,[steel]],[296,[gold]],[299,[teal]],[300,[gold]],[301,[fire]],[302,[ice,teal]],
  [305,[gold]],[306,[fire]],[307,[blood]],[309,[steel]],[338,[gold]]
]);
const chops=new Map([[297,fire],[298,steel],[303,gold],[304,fire],[375,fire],[573,ice]]);
export function isBladePose(id,actor){
  if(id===338||id===339)return (actor.weapon??actor.combat?.weapon)==='blade';
  return cuts.has(id)||chops.has(id)||id===374||id===572||id===565||id===331||(id>=310&&id<=314);
}

export function sampleBlade(e,state,socket){
  const {pose,frame}=state,id=pose.id;
  e.bladeFrame=frame-pose.start;
  if(id===339)return;
  const path=e.tipPath,last=path.at(-1);
  if(last&&e.time-last.time<1/120-1e-6)return;
  const {character,weaponModel}=e.actor,foot=id===338;
  const name=foot?'bad_R_Foot':'d_wpnR';
  let matrix=character.getVisualAttachmentMatrix?.(name,socket);
  if(!matrix){
    const bone=character.getAttachment?.(name);
    if(!bone)return;
    bone.updateWorldMatrix(true,false);
    matrix=bone.matrixWorld;
  }
  const sockets=resolveWeaponSockets(e.manifest,weaponModel?.name,e.actor);
  const point=new Vector3();
  // 断石危 strikes with the hilt while the blade points backwards.
  if(id===300)point.fromArray(sockets?.d_wpnrs?.position??[-.181,-2.157,0]);
  else if(!foot)point.fromArray(sockets?.d_wpnre?.position??[-.575,-23.529,0]);
  point.applyMatrix4(matrix);
  if(id===572){
    // Unwrap the blade azimuth on simulation ticks. The slower mist follows
    // the same signed turn across ±π, including changes in animation speed.
    const local=point.clone().applyMatrix4(socket.copy(e.brushTransform).invert());
    const q=Math.atan2(local.z,local.x),delta=q-(e.lastAzimuth??q);
    e.windAngle=(e.windAngle??q)+Math.atan2(sin(delta),cos(delta));
    e.lastAzimuth=q;
  }
  if(id===310){
    e.bladeGrip??=new Vector3();
    e.bladeSide??=new Vector3();
    e.bladeGrip.fromArray(sockets?.d_wpnrs?.position??[-.181,-2.157,0]).applyMatrix4(matrix);
    e.bladeSide.setFromMatrixColumn(matrix,0).normalize();
  }
  if(last&&(e.time-last.time>.12||last.point.distanceToSquared(point)>49))path.length=0;
  while(path.length&&e.time-path[0].time>.39)path.shift();
  path.push({point,time:e.time,frame});
  // Latch the low point during the chop. Recovery steps cannot tow the cracks.
  if(chops.has(id)&&!e.impact&&frame>=pose.attacks[0].start){
    const local=point.clone().applyMatrix4(socket.copy(e.brushTransform).invert());
    if(local.y<1.25&&local.z>1.4)e.impact={point,time:e.time};
  }
}

// Analytic glints and embers, batched with the blade. Each one faces the
// camera and has its own attack/decay clock. No global exposure changes.
function glint(fx,x,y,z,c,a,r,aspect=1,channel=8){
  if(!(a>.012)||fx.count+4>fx.xyz.count)return;
  const right=fx.side.set(fx.eye.z-z,0,x-fx.eye.x).normalize().multiplyScalar(r);
  const up=fx.tangent.set(fx.eye.x-x,fx.eye.y-y,fx.eye.z-z).cross(right).normalize().multiplyScalar(r*aspect);
  for(const v of [-1,1])for(const u of [-1,1])
    fx.vertex(x+u*right.x+v*up.x,y+v*up.y,z+u*right.z+v*up.z,u,v-channel,c,a);
  fx.join();
}
const flash=(time,peak,width)=>Math.exp(-(((time-peak)/width)**2));
function embers(fx,x,y,z,c,u,size,count){
  if(!(u>0&&u<1))return;
  for(let i=0;i<(fx.detail?count:count*.42);i++){
    const seed=noise(i+41),v=clamp((u-.31*seed)*1.52);
    const a=pulse(v)*(.2+.92*flash(v,.23+.47*noise(i+1),.143));
    const d=size*ease(v)*(.22+.9*noise(i+19)),q=2.4*i;
    glint(fx,x+d*cos(q),y+size*v*(2.5*seed+.9-2.14*v),z+d*sin(q),
      i%3?c:white,a,.1+.24*noise(i+12),.74+seed);
  }
}
function flareHit(fx,x,y,z,c,age,size){
  if(!(age>-.09&&age<.48))return;
  const hot=flash(age,.036,.048),echo=flash(age,.166,.045);
  const a=hot+.5*echo;
  glint(fx,x,y,z,c,.74*a,size*1.51,.8,12);
  glint(fx,x,y,z,white,a*.85,size*.81,.48);
  fx.glow(x,y,z,c,a*1.08,size*1.5);
  embers(fx,x,y,z,c,age/.48,size,17);
}

// A hot bevel, a broad translucent back and a separate sliver of reflected
// light. Taper the bevel on both ends so the arc reads as a heavy edge.
function bevel(fx,curve,c,a,width,steps,cy=1.48,cz=0){
  const n=fx.detail?steps:Math.ceil(steps*.62);
  if(a<.005||fx.count+2*(n+1)>fx.xyz.count)return;
  for(let i=0;i<=n;i++){
    const s=i/n,p=fx.path[i];
    curve(p,s);
    const taper=Math.max(0,sin(PI*s)),gain=a*Math.min(1,5*taper);
    const d=Math.min(.68,width*(.48+.99*s)*Math.sqrt(taper)/Math.max(.15,Math.hypot(p.x,p.y-cy,p.z-cz)));
    fx.vertex(p.x,p.y,p.z,0,s-5,c,gain);
    fx.vertex(p.x*(1-d),p.y+(cy-p.y)*d,p.z+(cz-p.z)*d,1,s-5,c,gain);
    if(i)fx.join();
  }
}
function edge(fx,curve,c,a,width,steps=32,cy,cz){
  if(a<.006)return;
  bevel(fx,curve,c,a*.94,width*2.85,steps,cy,cz);
  fx.line(c,a*.34,width*.64,steps,curve);
}
function trail(fx,e,first,last,c,a,width){
  const path=e.tipPath;
  let i=path.findIndex(q=>q.frame>=first),j=path.length-1;
  if(i<0||a<.005)return;
  while(j>=i&&path[j].frame>last)j--;
  if(j<=i)return;
  const at=k=>path[Math.max(i,Math.min(j,k))].point;
  edge(fx,(p,s)=>{
    const u=i+(j-i+1)*s,k=Math.floor(u),d=u-k;
    const left=.5*(1-d)**2,right=.5*d*d;
    p.copy(at(k)).multiplyScalar(1-left-right).addScaledVector(at(k-1),left)
      .addScaledVector(at(k+1),right).applyMatrix4(fx.inverse);
  },c,a,width,Math.min(52,4*(j-i+1)));
}
function fissure(fx,x,z,u,c,r){
  const a=pulse(u);
  if(!a)return;
  flareHit(fx,x,.27,z,c,u*.51,r*1.1);
  glint(fx,x,.09,z,c,1.28*flash(u,.127,.105),r*(.61+.64*ease(u*3)),.86,16);
  embers(fx,x,.07,z,gold,u,r,26);
  for(let i=0;i<5;i++){
    const angle=i*2.4+.4,d=r*(.61+.58*noise(i))*ease(u*2.5);
    fx.line(c,a*.73,.129,13,(p,s)=>{
      const w=sin(s*26+i)*.145*s;
      p.set(x+d*s*sin(angle)+w*cos(angle),.071,z+d*s*cos(angle)-w*sin(angle));
    });
    glint(fx,x+d*sin(angle),.13,z+d*cos(angle),c,a*.53,r*.53,.41);
  }
}
function cleave(fx,x,z,u,c,w){
  const a=pulse((u+.08)/.44);
  if(!a)return;
  const reach=clamp((u+.105)/.125);
  edge(fx,(p,s)=>{
    const q=2.43*(1-s*reach);
    p.set(x*cos(q*.5),.18+3.85*sin(q),z-3.62*(1-cos(q)));
  },c,a,w,39,.15,z-3.62);
}
function heavy(fx,e,t,c){
  const hit=e.brushHits[0];
  if(hit==null)return;
  const p=e.impact?.point.clone().applyMatrix4(fx.inverse);
  const age=t-(e.impact?.time??(hit+.048)),z=p?.z??3.4,x=p?.x??0;
  cleave(fx,x,z,age,c,.58);
  fissure(fx,x,z,age/.51,c,e.brushPose.id===304?2.87:2);
}

// Short cuts, the double lift, the two successive thrusts and the shared kick.
function cut(fx,e,t,tip){
  const {brushPose:pose}=e,id=pose.id,f=pose.start+e.bladeFrame;
  pose.attacks.forEach(({start,end},i)=>{
    const a=clamp((f-start+4)/4)*clamp((end+6-f)/6);
    if(!a)return;
    const c=cuts.get(id)[i];
    const age=e.brushHits[i]==null?-1:t-e.brushHits[i];
    const thrust=id===306||id===307;
    if(!thrust&&id!==300)trail(fx,e,start-3,end+1,c,a,id===338 ? .18:.415);
    const shine=flash(f,start+1,.93)+.55*flash(f,end+1,1.33);
    glint(fx,tip.x,tip.y,tip.z,c,a*(.31+.7*shine),.88+shine*.66);
    if(age>=0){
      // Leave sparks at each strike, even during a fast recovery step.
      const hits=e.flashPoints??=[];
      const contact=hits[i]??=tip.clone().applyMatrix4(fx.world);
      const p=contact.clone().applyMatrix4(fx.inverse);
      flareHit(fx,p.x,p.y,p.z,c,age,id===338 ? .61:1.03);
    }
    if(id===305&&age>=0){
      const rise=ease(age/.18);
      edge(fx,(p,s)=>{
        const q=1.44*s*rise;
        p.set(.09*sin(5*q),.21+3.52*sin(q),2.75-2.41*(1-cos(q)));
      },gold,a,.37);
    }
    if(thrust||id===300){
      for(let j=0;j<7;j++){
        const d=j*.3,q=2.4*j;
        glint(fx,tip.x+cos(q)*d*.13,tip.y+sin(q)*d*.15,tip.z-d,c,
          a*(.09+.79*flash(f,start+2-j*.46,1.45)),.79-j*.044);
      }
    }
  });
}
function volume(fx,e,name){
  const n=e.names.get(name),keys=n?.source.keys;
  if(!keys?.length||e.time<keys[0][0]||e.time>keys.at(-1)[0])return null;
  return fx.waveBounds(e,n);
}

// A travelling bank of wind with rolling highlights and cooler shadows.
// Keep one cut in the foreground, using the real weapon path as its edge.
function gust(fx,t,r,h,c,a,dir,spin){
  const n=fx.detail?32:15;
  for(let i=0;i<n;i++){
    const u=(t*.98+noise(i+38))%1,q=(spin??dir*t*6)+dir*i*2.4;
    const d=r*(.57+.48*u),x=d*cos(q),z=d*sin(q);
    const light=flash(u,.32+.34*noise(i),.16);
    const y=.16+u*(h+.53*sin(q*2));
    glint(fx,x,y,z,i%4?c:white,a*pulse(u)*(.15+.86*light),.25+.33*noise(i+12));
    if(i%4===0)glint(fx,x,y,z,c,a*(.19+.78*light),1.92,.74,12);
  }
  const q=spin??dir*t*7,d=.82*r;
  glint(fx,d*cos(q),.45,d*sin(q),c,.67*a,1.31,.62);
  fx.glow(d*cos(q),.38,d*sin(q),c,a*(.5+.38*sin(13*t)),r*.84);
}
// 旋风. One open, swept sheet anchored to the tip. The trailing lip rolls
// down towards the ground and tears into cinders, leaving the centre clear.
function fireWind(fx,e,t,tip){
  const hit=e.brushPose.attacks[0],f=e.brushPose.start+e.bladeFrame;
  const a=ease((f-hit.start+19)/14)*clamp((hit.end+10-f)/9);
  if(!a)return;
  const angle=Math.atan2(tip.z,tip.x),radius=Math.hypot(tip.x,tip.z);
  const open=ease((f-hit.start+3)/10),beat=.5+.5*cos(2*angle-.9);
  const heat=a*(.56+.44*beat);
  glint(fx,tip.x,tip.y,tip.z,gold,heat,1.18,.81);
  glint(fx,tip.x,tip.y,tip.z,fire,a*.78,1.73,.78,12);
  fx.glow(tip.x,tip.y,tip.z,fire,heat,2.4);
  if(!open){
    trail(fx,e,f-3,f,gold,a*.71,.31);
    return;
  }
  const n=fx.detail?52:28,arc=1.7+open*3.51;
  if(fx.count+2*(n+1)>fx.xyz.count)return;
  for(let i=0;i<=n;i++){
    const u=i/n,q=angle+arc*u,taper=Math.sqrt(Math.max(0,sin(PI*u)));
    const d=radius+.19*taper+.13*u*sin(q*3+t*7);
    const y=tip.y*(1-u)+u*(.75+.42*sin(q+t*6));
    const width=taper*(.49+1.44*open)*(1+.13*sin(17*u+t*12));
    const k=a*taper*(1.45-u)*(.86+.23*beat);
    for(const v of [0,1]){
      const r=d-width*(v-.18)*.73;
      fx.vertex(r*cos(q),y+width*(v-.18)*.84,r*sin(q),v,u-20,gold,k);
    }
    if(i)fx.join();
  }
  for(let i=0;i<(fx.detail?34:14);i++){
    const u=(noise(i+20)+t*1.57)%1,q=angle+u*arc;
    const d=radius+u*(noise(i+2)*1.56-.49);
    const y=tip.y*(1-u)+u*(.38+2.27*noise(i+51));
    const light=a*pulse(u)*(.26+.88*flash(u,.22+.47*noise(i+7),.14));
    glint(fx,d*cos(q),y,d*sin(q),i%3?gold:fire,light,.14+.22*noise(i+8),1.35);
    if(i%5===0)glint(fx,d*cos(q),y,d*sin(q),fire,light,1.73,.76,12);
  }
}

// 狂风. The bright outside end is level with the weapon. Increasing
// azimuth points back along this swing, so the inner tail follows it.
function gale(fx,e,t){
  const hit=e.brushPose.attacks[0],f=e.bladeFrame+e.brushPose.start;
  const a=clamp((f-hit.start+18)/18)*clamp((hit.end+8-f)/8);
  if(!a)return;
  const r=Math.max(3.25,volume(fx,e,'attackwave01')?.depth??0);
  const angle=e.windAngle??-t*8;
  trail(fx,e,f-5,f,ice,a,.4);
  gust(fx,t,r,2.96,ice,a,-1,angle*.31);
  bevel(fx,(p,s)=>{
    const q=angle+(1-s)*5,d=r*(.54+.47*s);
    p.set(d*cos(q),.19+s*s*2.24,d*sin(q));
  },steel,a*.66,1.47,34,.55);
}

// 雷斩. Reuse one backbone for the white-hot core and violet corona.
// Fork origins coincide with actual trunk vertices on both quality levels.
function thunderbolt(fx,x,y,z,depth,i,age,duration){
  const a=clamp((duration+.13-age)/.21);
  const blink=flash(age,.028,.045)+.72*flash(age,.156,.041)+.29*flash(age,.282,.033);
  const power=a*(.19+.87*blink),seed=47*i+(age<.115?0:age<.24?7:17);
  const height=15.8+i*2.16,lean=i===1?-1:1;
  const trunk=(p,s)=>{
    const k=Math.round(s*43),jag=(noise(seed+k)-.5)*1.08;
    const turn=1.23*sin(12*s+i)+.53*sin(28*s+i*.8);
    p.set(x+lean*(turn+jag)*Math.sqrt(s)+s*(i-1),
      y+.09+s*height,z+s*1.77+Math.sqrt(s)*(.88*sin(s*15+i)+jag));
  };
  const n=42;
  fx.line(0x6026ff,power*.64,.89,n,trunk);
  fx.line(0x296fff,power*.79,.36,n,trunk);
  fx.line(0xeeeeff,power*1.34,.13,n,trunk);
  const origin=new Vector3(),steps=fx.detail?n:Math.ceil(n*.62);
  for(let j=0;j<(fx.detail?6:3);j++){
    const u=Math.round((.14+j*.095)*steps)/steps;
    trunk(origin,u);
    const side=j%2?1:-1,span=1.4+noise(i*21+j)*1.61;
    const fork=(p,s)=>{
      const kink=(noise(seed+43*j+Math.round(s*15))-.5)*Math.sqrt(s);
      p.set(origin.x+side*(span*s+.74*kink),
        origin.y-s*height*u*(.59+.39*noise(j+7))+.36*kink,
        origin.z+lean*span*.54*s+.69*kink);
    };
    fx.line(j%2?ice:violet,power*.76,.22,15,fork);
    if(fx.detail)fx.line(steel,power,.067,15,fork);
    glint(fx,origin.x,origin.y,origin.z,violet,power*.54,2.25,1.36,12);
  }
  // Fork along the full length of the hit box, with the final burst at
  // the forward boundary. Neither the glow nor the branches cause hits.
  for(const side of [-1,1]){
    const arc=(p,s)=>{
      const jag=(noise(Math.round(23*s)+seed+side*61)-.5)*sin(PI*s);
      p.set(x+jag*1.68,y+.12+.67*Math.abs(jag),z+side*depth*s);
    };
    fx.line(0x682aff,power*.73,.52,23,arc);
    fx.line(steel,power*.86,.14,23,arc);
  }
  const front=z+depth;
  glint(fx,x,y+.11,front,ice,power*1.19,2.45,.82,16);
  glint(fx,x,y+.11,z,ice,power*1.01,3.04,.86,16);
  glint(fx,x,y+1.07,z,violet,power,3.73,1.18,12);
  embers(fx,x,y+.16,z,ice,age/.41,1.84,14);
  fx.glow(x,y+.28,z,violet,power,3.25);
  fx.glow(x,y+.25,front,ice,power*.83,2.15);
  if(i===2){
    // The final return stroke forks down to the end of the ground scar.
    trunk(origin,Math.round(.49*steps)/steps);
    const fork=(p,s)=>{
      const jag=(noise(seed+Math.round(28*s))-.5)*sin(PI*s);
      p.set(origin.x+(x-origin.x)*s+1.49*jag,
        origin.y+(y+.16-origin.y)*s+1.29*jag,
        origin.z+(front-origin.z)*s+sin(s*14)*sin(PI*s));
    };
    fx.line(0x582aff,power*.73,.61,28,fork);
    fx.line(steel,power*1.23,.19,28,fork);
    embers(fx,x,y+.23,front,ice,age/.47,2.24,19);
  }
}

function storm(fx,e,t,tip){
  if(t<.8){
    const a=pulse(t/.81);
    glint(fx,tip.x,tip.y,tip.z,violet,a*(.72+.43*sin(t*19)),1.41);
    embers(fx,tip.x,tip.y,tip.z,ice,1-t/.81,1.42,21);
  }
  const box=volume(fx,e,'attackbox');
  if(box){
    fx.line(ice,1,.38,26,(p,s)=>p.set(box.center.x,.14+1.76*(1-s)**3,box.front*s));
    cleave(fx,0,3.1,t-.88,violet,.63);
  }
  for(let i=0;i<3;i++){
    const key='attacklight0'+(i+1),node=e.names.get(key);
    if(!node)continue;
    const start=node.source.keys[0][0],age=t-start;
    if(age<0||age>.52||!e.live&&e.retiredAt<start)continue;
    const strikes=e.strikes??=[];
    if(!strikes[i]){
      const bounds=fx.waveBounds(e,node);
      if(!bounds)continue;
      const world=bounds.center.applyMatrix4(fx.world);
      const floor=fx.groundHeight?.(world.x,world.z,fx.origin.y+1.5);
      world.y=Number.isFinite(floor)?floor:fx.origin.y;
      strikes[i]=world;
      (e.strikeDepths??=[])[i]=bounds.depth;
    }
    const {x,y,z}=strikes[i].clone().applyMatrix4(fx.inverse);
    thunderbolt(fx,x,y,z,e.strikeDepths[i],i,age,node.source.keys.at(-1)[0]-start);
  }
}

// 腥风. A broken copper corona with a bright inner crescent. Its plane
// faces the player camera, while the split cuts below orbit the fighter.
function eclipse(fx,t,a,r,y){
  if(a<=.005)return;
  const angle=Math.atan2(fx.eye.x,fx.eye.z),dx=cos(angle),dz=-sin(angle);
  for(let i=0;i<3;i++){
    const arc=(p,s)=>{
      const q=t*1.77+i*TAU/3+s*2.04;
      p.set(dx*r*cos(q),y+r*sin(q),dz*r*cos(q));
    };
    bevel(fx,arc,blood,a,.68,21,y);
    fx.line(blood,a,.29,21,arc);
    fx.line(gold,a,.059,21,arc);
  }
  glint(fx,0,y,0,blood,a*(.37+.21*sin(11*t)),r*2.18,1,12);
  for(let i=0;i<(fx.detail?26:10);i++){
    const q=i*2.4+t*2.23,d=r*(.94+.63*noise(i));
    glint(fx,dx*d*cos(q),y+d*sin(q),dz*d*cos(q),i%3?fire:gold,
      a*flash(sin(8*t+i),.89,.35),.18+.55*noise(i+13));
  }
}

// 腥风起式. Work in the moving grip's frame so the two streams attach
// to the broad face even when the actor turns the blade edge-on.
function gather(fx,e,t){
  if(!e.bladeGrip||!e.tipPath.length)return;
  const release=e.names.get('attackwave01')?.source.keys[0][0]??.843;
  const charge=clamp(t/release),a=ease(t/.34)*clamp(1-(t-release)/.28);
  if(!a)return;
  const root=e.bladeGrip.clone().applyMatrix4(fx.inverse);
  const tip=e.tipPath.at(-1).point.clone().applyMatrix4(fx.inverse);
  const side=e.bladeSide.clone().transformDirection(fx.inverse);
  const normal=tip.clone().sub(root).cross(side).normalize();
  const p=new Vector3();
  const sweep=.13+.83*charge,beat=.64+.36*sin(16*t-1);
  // A broad moving reflection runs from guard to tip.
  for(let i=0;i<=9;i++){
    const s=.09+.098*i,hot=flash(s,sweep,.215);
    p.lerpVectors(root,tip,s);
    glint(fx,p.x,p.y,p.z,blood,a*(.22+.53*hot+.14*beat),.53+.36*hot,1,12);
    for(const sign of [-1,1]){
      p.lerpVectors(root,tip,s).addScaledVector(side,sign*(.09+.065*s));
      glint(fx,p.x,p.y,p.z,sign>0?fire:blood,a*(.15+.39*hot),.26+hot*.21);
    }
  }
  const n=fx.detail?34:14;
  for(let i=0;i<n;i++){
    // Stagger the first sparks and draw the last ones in before release.
    const u=clamp((charge-.54*noise(i+26))/.46);
    const angle=i*2.4+2.75*u,d=(1-u)**1.7*(.87+1.36*noise(i+59));
    const s=.16+.73*noise(i+3)+(.97-sweep)*.08;
    p.lerpVectors(root,tip,s).addScaledVector(side,d*cos(angle)).addScaledVector(normal,d*sin(angle));
    glint(fx,p.x,p.y,p.z,i%4?fire:gold,a*pulse(u),.15+.21*noise(i+24),1.4);
  }
  p.lerpVectors(root,tip,sweep);
  glint(fx,p.x,p.y,p.z,gold,a*(.4+.51*beat),.71,.75);
  fx.glow(p.x,p.y,p.z,fire,a*(.15+.36*beat),1.55);
  if(t>=release)flareHit(fx,tip.x,tip.y,tip.z,fire,t-release,1.5);
}

function bloodWind(fx,e,t){
  const id=e.brushPose.id,f=e.bladeFrame;
  if(id===310){
    gather(fx,e,t);
    const a=ease((t-.77)/.3);
    gust(fx,t,2.55,1.2,blood,a,-1);
    const wave=volume(fx,e,'attackwave01');
    if(wave)fx.pool(0,.07,0,wave.width,blood,.59*flash(t,1.01,.098));
  }else if(id===311){
    flareHit(fx,0,1.4,0,fire,t,1.86);
  }else if(id===312||id===313){
    const dir=id===312?1:-1,a=clamp(f/6)*clamp((e.brushPose.end-e.brushPose.start-f)/9);
    const wave=volume(fx,e,'attackwave');
    const r=wave?Math.max(2,Math.max(wave.width,wave.depth)):2.6;
    const frame=f+e.brushPose.start;
    trail(fx,e,frame-5,frame,blood,a,.49);
    gust(fx,t,r,id===312?1.96:2.84,blood,a,dir);
    for(let k=0;k<3;k++){
      const q=k*TAU/3+dir*t*6;
      glint(fx,r*.69*cos(q),1.33,r*.69*sin(q),fire,a*flash(f,9+12*k,2.6),2.19,.81,12);
    }
  }else if(id===314){
    const lift=ease(t/.94),collapse=clamp((t-1.06)/.46);
    const r=(.16+1.26*lift)*(1-.78*collapse),y=2.7+1.78*lift-.95*collapse;
    eclipse(fx,t,lift,r,y);
    for(let i=0;i<(fx.detail?31:12);i++){
      const u=(noise(i)+t*1.26)%1,q=i*2.4+t*2,d=(1-u)*2.58+r*.62;
      glint(fx,d*sin(q),.23+u*y,d*cos(q),i%4?fire:white,
        lift*pulse(u)*(.27+.81*flash(u,.64,.12)),.13+.3*noise(i+87),1.62);
    }
    // The last sparks curl into the centre just before the finishing chop.
    for(const side of [-1,1]){
      bevel(fx,(p,s)=>{
        const q=t*4+side*PI+s*3.7,d=r*(1-s)*1.48;
        p.set(d*cos(q),y+d*sin(q),.35*sin(q));
      },side>0?fire:blood,lift*(.37+.62*collapse),.51,23,y);
    }
    fx.glow(0,1.1,0,blood,lift*(.59+.36*sin(t*12)),3);
  }else{
    const box=volume(fx,e,'attackboxwave');
    if(box)e.finisher=box.front;
    const z=e.finisher??3.4;
    cleave(fx,0,3.6,t-.065,blood,.84);
    fissure(fx,0,3.6,(t-.048)/.71,fire,3.15);
    if(!e.finisher)return;
    const a=pulse((t-.04)/.72);
    for(let i=0;i<7;i++){
      const d=i/6,age=t-.056-.2*d;
      if(age<=0)continue;
      const power=flash(age,.08,.069)+.38*flash(age,.26,.057);
      glint(fx,0,.6,d*z,i%2?fire:blood,power,1.74,1.53,12);
      if(i%2===0)embers(fx,0,.16,d*z,fire,age/.55,2.31,14);
    }
    fx.line(blood,a,.72,24,(p,s)=>p.set(0,.12+.09*sin(s*26),z*s));
  }
}

export function paintBlade(fx,e,t){
  const id=e.brushPose.id;
  if(id===339)return;
  // A cancelled wind-up may fade, but must never emit its next burst.
  if(!e.live)t=e.retiredAt;
  const point=e.tipPath.at(-1)?.point;
  const tip=point?fx.focus.copy(point).applyMatrix4(fx.inverse):fx.focus.set(0,1.25,2.74);
  if(cuts.has(id))return cut(fx,e,t,tip);
  if(chops.has(id)){
    heavy(fx,e,t,chops.get(id));
    if(id===573){
      const wave=volume(fx,e,'attackbox');
      if(wave)edge(fx,(p,s)=>p.set((2*s-1)*wave.width,.25+sin(PI*s)*.37,wave.front-1.36*(2*s-1)**2),ice,1,.48);
    }
    return;
  }
  if(id===374)return fireWind(fx,e,t,tip);
  if(id===572)return gale(fx,e,t);
  if(id===565)return storm(fx,e,t,tip);
  bloodWind(fx,e,t);
}
