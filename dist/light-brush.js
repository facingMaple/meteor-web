import { Matrix4, Vector3 } from './vendor/three.module.js';
import { resolveWeaponSockets } from './native-effect-transforms.js';

const nativeToModel=new Matrix4().makeRotationX(-Math.PI/2);
const bones={L:'d_wpnL',R:'d_wpnR',l:'bad_L_Foot',r:'bad_R_Foot',H:'bau_L_Hand'};
function pathsFor(e,keys,fallback){
  const {actor,manifest}=e;
  return [...keys].map(key=>{
    const left=key==='L'||key==='l',armed=key==='L'||key==='R';
    const model=actor.weaponModels?.find(m=>/l$/i.test(m.name)===left)??actor.weaponModel;
    // 乾坤刀 re-seats both meshes when drawn, combined or thrown. Read the
    // displayed weapon axis rather than the AMB dummy left on the sheath.
    const mounted=armed&&(e.stanceLight==='qiankun'||e.suchouLight==='snow-cloud')&&model?.matrixWorld?model:null;
    const sockets=armed&&(mounted?.userData?.qiankunGripAttachments??resolveWeaponSockets(manifest,model?.name,actor));
    const tip=armed?(sockets?.[left?'d_wpnle':'d_wpnre']?.position??
      fallback):[0,0,0];
    return {key,left,name:bones[key],tip,path:[],mounted};
  });
}
export function sampleLimbs(e,state,socket,keys,fallback){
  if(e.lastLimbSample!=null&&e.time-e.lastLimbSample<1/120-1e-6)return;
  e.lastLimbSample=e.time;
  const ch=e.actor.character;
  for(const {name,tip,path,mounted} of e.limbs??=pathsFor(e,keys,fallback)){
    let m;
    if(mounted){
      mounted.updateWorldMatrix(true,false);
      m=socket.multiplyMatrices(mounted.matrixWorld,nativeToModel);
    }else m=ch.getVisualAttachmentMatrix?.(name,socket);
    if(!m){
      const bone=ch.getAttachment?.(name);
      if(!bone)continue;
      bone.updateWorldMatrix(true,false);
      m=bone.matrixWorld;
    }
    const point=new Vector3().fromArray(tip).applyMatrix4(m),last=path.at(-1);
    if(last&&(e.time-last.time>.12||last.point.distanceToSquared(point)>16))path.length=0;
    while(path.length&&e.time-path[0].time>.23)path.shift();
    path.push({point,frame:state.frame,time:e.time});
  }
}

// Shared primitives in the caster-local SkillLight batch.
const {sin,cos,PI}=Math,white=0xffefd1;
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-clamp(x))**3;
const pulse=u=>u>0&&u<1?Math.min(1,u*9)*(1-u*u):0;
const noise=i=>{const x=sin(i*51.73+14)*6141.5;return x-Math.floor(x);};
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
function trail(fx,e,first,last,c,a,width,path=e.tipPath){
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
export {clamp,ease,pulse,noise,glint,flash,embers,flareHit,bevel,edge,trail};

const pearl=0xfff6d5;
function focus(fx,p,u,c,r){
  if(!(u>0&&u<1))return;
  const a=ease(u*3.5)*(.46+.54*u);
  const n=fx.detail?24:10;
  for(let i=0;i<n;i++){
    const v=(noise(i+4)+u*1.61)%1,q=i*2.4+v*2.47,d=(1-v)**1.65*r;
    glint(fx,p.x+d*cos(q),p.y+d*(noise(i+9)*1.6-.8),p.z+d*sin(q),i%4?c:pearl,
      a*sin(v*PI),.08+.19*v,1.4);
  }
  glint(fx,p.x,p.y,p.z,c,a*1.3,r*.62,.86,12);
  glint(fx,p.x,p.y,p.z,pearl,a*(.55+.37*sin(21*u)),r*.39,.47);
  fx.glow(p.x,p.y,p.z,c,.64*a,r);
}
// A moving highlight travels the cutting edge. Taper both ends so that
// crossed slashes leave space between the reflections.
function crescent(fx,p,u,c,span,tilt,sign=1,power=1){
  const a=pulse(u)*power;
  if(!a)return;
  const k=ease(u*3.1),cy=cos(tilt),sy=sin(tilt);
  const curve=(v,s)=>{
    const q=sign*(2*s*k-1),d=.27*span*(1-q*q);
    v.set(p.x+span*q*cy-d*sy,p.y+span*q*sy+d*cy,p.z+d*.71+.54*u);
  };
  bevel(fx,curve,c,a,.31*span,32,p.y-1,p.z-1);
  fx.line(c,.72*a,.074*span,30,curve);
  const h=fx.focus;curve(h,.94);
  glint(fx,h.x,h.y,h.z,pearl,a,.21*span,.68);
}
// Tilted planes in the caster's space. The two crescents can stand behind
// the target, lie on the stone, or follow the hook as it turns.
function seal(fx,p,r,turn,tilt,c,a,channel=56){
  if(!(a>.009)||fx.count+4>fx.xyz.count)return;
  const ca=cos(turn)*r,sa=sin(turn)*r;
  for(const v of [-1,1])for(const u of [-1,1]){
    const d=u*sa+v*ca;
    fx.vertex(p.x+u*ca-v*sa,p.y+d*cos(tilt),p.z+d*sin(tilt),u,v-channel,c,a);
  }
  fx.join();
}
// Single-sided facets travelling out of the impact, or gathering inwards.
function shards(fx,p,u,r,c,n,reverse=false){
  if(!(u>0&&u<1))return;
  for(let i=0;i<(fx.detail?n:n*.42);i++){
    const life=clamp(u*1.37-noise(i+81)*.36);
    const a=pulse(life)*(.4+.75*flash(life,.18+noise(i+33)*.58,.11));
    if(a<.03||fx.count+4>fx.xyz.count)continue;
    const k=reverse?1-life:ease(life),s=noise(i+7);
    const angle=2.39996*i+life*(reverse?2.5:.42);
    const d=r*(.32+.67*s)*k,x=p.x+d*cos(angle),z=p.z+d*sin(angle);
    const y=p.y+r*k*(noise(i+24)*.78+.26-.54*k);
    const q=angle+life*4.7,sz=(.15+.29*noise(i+15))*Math.min(1,r*.37);
    for(const v of [-1,1])for(const w of [-1,1]){
      const h=.25*w;
      fx.vertex(x+sz*(cos(q)*v-sin(q)*h),y+sz*(sin(q)*v+cos(q)*h),z+.3*v*sz,
        w,v-52,i%4?c:pearl,a);
    }
    fx.join();
  }
}
// A moving sheet of flame with an independent spine for each tuft.
function plume(fx,p,dx,dy,dz,w,c,a,phase){
  if(!(a>.008))return;
  const n=fx.detail?10:5;
  if(fx.count+2*(n+1)>fx.xyz.count)return;
  const side=fx.side.set(fx.eye.x-p.x,fx.eye.y-p.y,fx.eye.z-p.z)
    .cross(fx.tangent.set(dx,dy,dz)).normalize();
  for(let i=0;i<=n;i++){
    const h=i/n,bend=.24*h*sin(h*8-phase)+.12*h*sin(h*17-phase*.7);
    for(const u of [-1,1]){
      const k=(u+bend)*w;
      fx.vertex(p.x+h*dx+k*side.x,p.y+h*dy+k*side.y,p.z+h*dz+k*side.z,u,h-48,c,a);
    }
    if(i)fx.join();
  }
}
export {focus,crescent,seal,shards,plume};

// A tilted plume, leaf or ice crystal. Rotate the long axis independently
// of the tilt so individual feathers turn over as they drift in world space.
export function mote(fx,x,y,z,c,a,r,q,tilt,channel=84){
  if(!(a>.012&&r>0)||fx.count+4>fx.xyz.count)return;
  const width=channel===84?r*.46:r,dx=cos(q),dy=sin(q);
  for(const v of [-1,1])for(const u of [-1,1]){
    const h=u*r*dy+v*width*dx;
    fx.vertex(x+u*r*dx-v*width*dy,y+h*cos(tilt),z+h*sin(tilt),u,v-channel,c,a);
  }
  fx.join();
}

// A brief travelling reflection on the sampled cutting edge. Unlike a point
// light this can be used on every stroke, also in the low quality preset.
export function reflection(fx,p,c,u,r=1){
  const a=pulse(u);
  if(!a)return;
  const k=a*(.45+.78*flash(u,.21,.14)+.44*flash(u,.62,.095));
  glint(fx,p.x,p.y,p.z,c,.83*k,r,.53,12);
  glint(fx,p.x,p.y,p.z,pearl,.88*k,r*.53,.33);
  if(fx.detail)glint(fx,p.x,p.y,p.z,c,.49*k,r*.19,2.48);
}
