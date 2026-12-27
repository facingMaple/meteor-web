// 凤黯流 · Ink-coloured pinions and ember edges. All strokes use the shared
// SkillLight batch. Only socket coordinates and live attack volumes are read.
import { Vector3 } from './vendor/three.module.js';
import { sampleLimbs, clamp, ease, pulse, noise, flash, glint, embers, flareHit,
  trail, focus, seal, plume, mote, reflection } from './light-brush.js';

const {PI,sin,cos}=Math,tau=2*PI;
const violet=0x7935fd, dusk=0x5921e2, plum=0xce39d7, ruby=0xf81c49, vermilion=0xff451e,
  gold=0xffad39, pearl=0xffebbe;
const landing=new Set([346,427,428,429]);
const forms={
  31:'w7_3',285:'w7_3',292:'w7_3',254:'w7_3',291:'w7_3',
  316:'w4_2',372:'w4_2',373:'w4_2',
  299:'w5_2',297:'w5_2',304:'w5_2',305:'w5_2',
  271:'w0_3',270:'w0_3',560:'w0_3',
  451:'w9_3r',452:'w9_3r',453:'w9_3r',454:'w9_3r',455:'w9_3r',456:'w9_3r',487:'w9_3r'
};
const tracks={
  248:'L',249:'R',250:'L',251:'LR',253:'LR',370:'R',343:'L',257:'LR',
  245:'r',246:'l',247:'r',252:'LR',256:'lr',258:'r',292:'lr',
  421:'LR',559:'S'
};
function samples(e,id){
  // The last pose keeps both weapon dummies on the floor after the release.
  if(id===487)return [];
  const form=forms[id],dual=form==='w9_3r',data=e.manifest?.weaponAttachments;
  // The weapon changes inside several branches without changing the equipped
  // item. Use the active form's two sockets rather than the equipped dagger.
  const points=[];
  if(form)for(const side of dual?['R','L']:['R']){
    const key=side.toLowerCase(),model=side==='L'?'w9_3l':form;
    const tip=data?.['suchou-feng-an-'+model]?.['d_wpn'+key+'e']?.position;
    points.push({key:side,path:[],name:'d_wpn'+side,tip:tip??[0,side==='L'?17:-21,0],form});
    points.push({key:'hilt',path:[],name:'d_wpn'+side,tip:[0,0,0]});
  }
  for(const key of tracks[id]??''){
    const name=key==='S'?'bau_Spine':key===key.toLowerCase()?'bad_'+key.toUpperCase()+'_Foot':'bau_'+key+'_Hand';
    points.push({key,path:[],name,tip:[0,0,0]});
  }
  return points;
}
export function sampleFengAn(e,state,socket){
  const {pose,frame}=state;
  e.fengFrame=frame;
  e.fengForm=forms[pose.id];
  if(landing.has(pose.id)){
    if(frame>pose.start)e.landedAt??=e.time;
    return;
  }
  e.limbs??=samples(e,pose.id);
  sampleLimbs(e,state,socket,'',[0,0,0]);
  for(const limb of e.limbs){
    const point=limb.path.at(-1)?.point;
    if(!point||limb.key==='hilt')continue;
    pose.attacks.forEach(({start},i)=>{
      if(frame>=start)(limb.contacts??=[])[i]??=point;
    });
  }
}
const local=(fx,point)=>point?.clone().applyMatrix4(fx.inverse);
const current=(fx,limb)=>local(fx,limb?.path.at(-1)?.point);
const age=(e,i=0)=>e.time-(e.brushHits[i]??Infinity);
function bounds(fx,e,name,active=false){
  const node=e.names.get(name);
  if(!node)return null;
  const k=node.source.keys;
  if(active&&(!e.live||e.time<k[0][0]||e.time>k.at(-1)[0]))return null;
  return fx.waveBounds(e,node);
}

// A full quill spans a pair of points in 3D. Cant the vanes independently
// so a folding wing has depth even when viewed directly from above.
function quill(fx,p,dx,dy,dz,width,c,a,tilt=0){
  if(!(a>.012)||fx.count+4>fx.xyz.count)return;
  const r=width/(Math.hypot(dx,dy)||1),wx=-dy*r*cos(tilt),wy=dx*r*cos(tilt),wz=width*sin(tilt);
  for(const v of [-1,1])for(const h of [-1,1]){
    const k=.5+.5*h;
    fx.vertex(p.x+dx*k+wx*v,p.y+dy*k+wy*v,p.z+dz*k+wz*v,h,v-84,c,a);
  }
  fx.join();
}
function scatter(fx,p,u,r,c,count,fall=0){
  if(!(u>0&&u<1))return;
  for(let i=0;i<(fx.detail?count:count*.45);i++){
    const seed=noise(i+33),v=clamp(1.24*u-.24*seed),q=i*2.4+.64*v;
    const d=r*ease(v)*(.45+.65*seed),h=v*(1.4*noise(i+12)+.46-v*.96)-fall*v*v;
    const x=p.x+d*cos(q),y=p.y+h*r,z=p.z+d*sin(q);
    const a=pulse(v)*(.47+.72*flash(v,.12+.59*seed,.18));
    mote(fx,x,y,z,i%4?c:gold,a,(.12+.21*seed)*Math.min(r,2),q+v*5,.78*sin(3*q+5*v));
    if(fx.detail)glint(fx,x,y,z,i%3?c:gold,a*.78,.37,.53);
  }
}
function wings(fx,p,span,flap,fold,c,a,t){
  if(a<.01)return;
  const n=fx.detail?12:7;
  for(const sign of [-1,1]){
    const joint=(v,s)=>v.set(p.x+sign*span*(.05+.55*s),
      p.y+span*(.12*sin(PI*s)+flap*s*.43),p.z+span*(.23*s*fold-.11*sin(PI*s)));
    const root=new Vector3();
    for(let i=n-1;i>=0;i--){
      const u=i/(n-1),k=.19+.8*u,w=.18+.83*u;
      joint(root,k);
      const dx=sign*span*(.08+.42*w)*(1-.61*fold);
      const dy=span*(.11*sin(5*t+2*u)+.55*flap*u-.59*(1-u)-fold*.49);
      const dz=span*(.45*fold-.32+.12*u);
      const light=flash(u,(t*1.45)%1,.22);
      quill(fx,root,dx,dy,dz,span*.11,i%3?c:ruby,a*(.72+.33*light),sign*(.2+.46*u));
      if(i%2===0)glint(fx,root.x+.9*dx,root.y+.9*dy,root.z+.9*dz,gold,a*(.36+.56*light),span*.084);
      if(fx.detail)quill(fx,root,dx*.64,dy*.61+.04*span,dz*.31,span*.076,i%2?gold:plum,a*.62,-.31);
    }
    fx.line(c,a*.87,.095*span,24,joint,96);
    fx.line(gold,a*.56,.025*span,24,joint);
  }
}

// The six temporary weapons are apparitions, sculpted in the hand's frame.
function apparition(fx,e,limb,hilt,tip,c){
  const h=current(fx,hilt);
  if(!h)return;
  const pose=e.brushPose;
  const draw=pose.id===456?clamp((pose.end-e.fengFrame)/8):1;
  const d=tip.clone().sub(h),a=.67*ease(e.time*9)*draw;
  const shape=limb.form;
  fx.line(c,a,.096,10,(p,s)=>p.copy(h).addScaledVector(d,s),96);
  const head=h.clone().addScaledVector(d,shape==='w7_3' ? .69:shape==='w4_2' ? .76:.16);
  const end=tip.clone().sub(head);
  quill(fx,head,end.x,end.y,end.z,shape==='w5_2' ? .4:.23,c,a*1.2,.38);
  if(shape==='w4_2'){
    for(const side of [-1,1])quill(fx,head,-d.y*.33*side+.1,d.x*.33*side,.54*side,.39,ruby,a,.82);
    glint(fx,tip.x,tip.y,tip.z,gold,a,.89,1,12);
  }
}
function handwork(fx,e){
  const {id,attacks}=e.brushPose,f=e.fengFrame;
  for(let n=0;n<e.limbs?.length;n++){
    const limb=e.limbs[n],{key,path,form}=limb;
    if(key==='S'||key==='hilt'||!path.length)continue;
    const p=current(fx,limb),left=key==='L'||key==='l',c=left?violet:ruby;
    if(form)apparition(fx,e,limb,e.limbs[n+1],p,c);
    attacks.forEach(({start,end},i)=>{
      const k=age(e,i),a=clamp((f-start+4)*.3)*clamp((end+6-f)*.2);
      if(a){
        const width=form ? .29:key==='r'||key==='l' ? .25:.17;
        trail(fx,e,Math.max(start-5,f-8),end+2,c,a*.85,width,path);
        glint(fx,p.x,p.y,p.z,c,a*(.4+.5*flash(f,start+1,1.8)),.83,.69,12);
      }
      if(k>=0&&k<.33&&limb.contacts?.[i]){
        const h=local(fx,limb.contacts[i]);
        reflection(fx,h,left?plum:gold,k/.33,form ? .95:.78);
        if(!form)embers(fx,h.x,h.y,h.z,c,k/.33,.75,7);
      }
    });
  }
}

// Five alternating hand strikes and the two hidden weapon branches all
// use their own frame windows. Freeze each cut at its first contact sample.
function rake(fx,p,u,r,angle,side,c,talons=1){
  const a=pulse(u);
  if(!a)return;
  const cs=cos(angle),sn=sin(angle),reach=ease(u*3);
  for(let i=0;i<talons;i++){
    const offset=(i-.5*(talons-1))*.22;
    const cut=(v,s)=>{
      const h=side*(2*s*reach-1),d=h*r,k=r*(offset+.29*(1-h*h));
      v.set(p.x+d*cs-k*sn,p.y+d*sn+k*cs,p.z+r*(.25-.34*h*h+.18*u));
    };
    fx.line(i===1?plum:c,a*.96,.24*r,18,cut,96);
    fx.line(i===1?gold:pearl,a*.66,.032*r,16,cut);
    const h=new Vector3();cut(h,.89);
    glint(fx,h.x,h.y,h.z,c,a*.75,.41*r,.72);
  }
}
const tilt={248:.55,249:-.62,250:1.31,251:.5,343:-.25,370:-1.06,245:.65,246:1.33,247:-.21,
  252:-1.36,256:.72,258:-.34,292:1.42,299:.54,297:-.39,304:1.2,305:-1.44,285:.23,254:-.34,291:.08,316:.76};
const scale={250:1.25,343:.9,370:1.32,252:1.22,247:1.15,299:1.38,297:1.42,304:1.64,305:1.72,285:1.53,254:1.47,291:1.51,316:1.21};
function closeStrikes(fx,e){
  const {id,attacks}=e.brushPose;
  attacks.forEach((hit,i)=>{
    const u=age(e,i)/(id===251 ? .29:.41);
    if(!(u>=0&&u<1))return;
    const limb=e.limbs[i%e.limbs.length],h=local(fx,limb.contacts?.[i]);
    if(!h)return;
    const side=(id+i)%2?1:-1,c=side>0?ruby:violet;
    const r=scale[id]??(id===251&&i===4?1.31:.84);
    rake(fx,h,u,r,i%2?-tilt[id]:tilt[id],side,c,id===248||id===249||id===250||id===251&&i===4?3:1);
    if(id!==251||i===4)scatter(fx,h,u,r,c,6);
    if(id===250||id===370||id===305)plume(fx,h,side*.45,1.96,-.2,.49,c,pulse(u),13*u);
  });
}
// Three kicks open in succession, from a clipped spur to a full fan.
// Start at each striking limb's sampled position. The shed tips stay
// there even if the next air move carries the fighter away.
function aerial(fx,e,id){
  const u=age(e)/.44, a=pulse(u);
  if(!a)return;
  const spread=ease(u*2.6),pair=id===252||id===256;
  const span=id===247?1.74:id===246?1.42:1.1;
  for(const limb of e.limbs){
    const p=local(fx,limb.contacts?.[0]);
    if(!p)continue;
    const sign=limb.key.toLowerCase()==='r'?1:-1;
    const c=sign>0?ruby:violet;
    const angle=id===252?-1.32:id===256?.56:tilt[id];
    const n=fx.detail&&!pair?7:5;
    for(let j=0;j<n;j++){
      const v=j/(n-1)-.5,q=angle+v*spread*(pair?1.07:1.66)-.31*u;
      const r=span*spread*(1-.86*v*v);
      quill(fx,p,sign*r*cos(q),r*sin(q)-.42*u*u,r*(.75-.59*v),
        .17*r,j===n-1?gold:c,a*(.87-.43*u),v+.5);
    }
    glint(fx,p.x,p.y,p.z,gold,.57*a,.61,.32);
  }
}
function spiral(fx,p,u,r,c,sign){
  const a=pulse(u);
  if(!a)return;
  const turn=sign*(u*4.7+PI);
  for(const side of [-1,1]){
    const curl=(v,s)=>{
      const q=turn+side*PI*.5+3.54*sign*s,d=r*(.53+.45*s);
      v.set(p.x+d*cos(q),p.y+r*(s-.57)*.45,p.z+d*sin(q));
    };
    fx.line(c,a,.19*r,26,curl,96);
    fx.line(gold,a*.68,.042*r,21,curl);
    for(let j=0;j<4;j++){
      const h=new Vector3();curl(h,.24+j*.23);
      mote(fx,h.x,h.y,h.z,j%2?c:gold,a,r*.17,turn+j*.7,.94);
    }
  }
}

// 暗犽. A low rising vortex, two hooked saber cuts, then paired fronts.
// At the last link neither the old sword range nor its clock applies here.
function nightFang(fx,e,t,id){
  const f=e.fengFrame-e.brushPose.start,k=age(e);
  if(id===421){
    const p=new Vector3(0,1.2,.52);
    focus(fx,p,f/7,violet,1.52);
    if(k<0)return;
    for(let i=1;i<=2;i++){
      const a=bounds(fx,e,'attackwave0'+i,true);
      if(a)spiral(fx,a.center,k/.48,a.width,i===1?ruby:violet,i===1?-1:1);
    }
    scatter(fx,p,k/.54,2.88,gold,24);
    fx.glow(0,1,0,ruby,pulse(k/.52),3.36);
  }else if(id===271||id===270){
    const side=id===271?-1:1,c=side<0?violet:vermilion,hand=current(fx,e.limbs[0]);
    if(hand)focus(fx,hand,f/(id===271?16:14),c,1.55);
    const origin=new Vector3(0,1.45,.96);
    rake(fx,origin,k/.43,1.94,.86*side,side,c,2);
    spiral(fx,new Vector3(0,.12,.09),k/.46,1.82,c,side);
    scatter(fx,origin,k/.5,1.94,c,13);
  }else if(id===560){
    const hand=current(fx,e.limbs[0]);
    if(hand)focus(fx,hand,f/11,ruby,1.64);
    e.brushPose.attacks.forEach(({start,end},i)=>{
      const side=i?1:-1,c=i?vermilion:violet;
      // Leave only the shed feathers after the four-frame blade has passed.
      // Store them in world space, so the caster cannot drag the wake away.
      const wake=e.fengWake?.[i];
      if(wake&&e.fengFrame>end+1){
        const u=(t-wake.at)/.35;
        if(!(u>0&&u<1))return;
        for(let j=0;j<wake.points.length;j++){
          const v=clamp(u*(.83+.38*noise(6+j))),p=local(fx,wake.points[j]);
          mote(fx,p.x,p.y+(noise(j)*1.8-.3)*v-v*v,p.z-v*.46,
            j%3?c:gold,(1-v)*.94,.31+noise(j+4)*.22,side*(v*2.38+j*.39),.25+v);
        }
      }
      if(e.fengFrame<start||e.fengFrame>end+1)return;
      const b=bounds(fx,e,'attackwave0'+(i+1),true);
      if(!b)return;
      const {center,width,depth,front}=b;
      const u=clamp((e.fengFrame-start)/(end+1-start));
      const curve=(p,s)=>{
        const h=2*s-1;
        p.set(center.x+h*width,center.y+width*(.28*h*side+.12*h*h),front-depth*1.4*h*h);
      };
      fx.line(c,1.2,.6,38,curve,i?96:92);
      fx.line(i?gold:pearl,1,.098,30,curve);
      const n=fx.detail?17:9,h=new Vector3();
      const points=[];
      for(let j=0;j<n;j++){
        const q=2*j/(n-1)-1;
        curve(h,j/(n-1));
        const length=Math.min(front*.72,2.96)*(.86-.48*q*q);
        points.push(h.clone().applyMatrix4(fx.world));
        quill(fx,h,-q*.45,side*q*.39+.28*sin(8*u+j),-length,.32,j%3?c:gold,.96,.67);
        if(j%2===0)plume(fx,h,-q*.81,.42*sin(q*5),-length,.56,c,.86,t*16+j);
        glint(fx,h.x,h.y,h.z,c,.6,.64,.58);
      }
      (e.fengWake??=[])[i]={points,at:t};
      fx.glow(center.x,center.y,front,c,.96,width);
    });
  }
}

// 阎罗. The first cutting plane widens into a gate. Five alternating
// slashes and an upward stroke open it for the phoenix and its verdict.
function gate(fx,e,t,id){
  const f=e.fengFrame-e.brushPose.start,k=age(e);
  if(id===451){
    const q=clamp(f/12),p=new Vector3(0,1.5,.92);
    focus(fx,p,q,violet,2.5);
    if(q<1){
      wings(fx,p,1.08+1.32*q,.77,.95-.74*q,violet,sin(q*PI)*.81,t);
      seal(fx,new Vector3(0,.085,0),2.47-q,-q*2.6,PI/2,ruby,sin(q*PI)*.71,100);
    }
    const b=bounds(fx,e,'attackbox01',true);
    if(!b||k<0)return;
    const u=clamp(k/.68),h=b.center;h.y=1.37;
    wings(fx,h,b.width,.85-1.55*u,.18,ruby,pulse(u),t);
    plume(fx,h,0,.51,-Math.min(2.6,h.z),.71,violet,pulse(u),t*18);
    glint(fx,h.x,h.y,h.z,gold,pulse(u),1.13,.65);
    scatter(fx,h,u,b.width*.84,gold,14);
    fx.glow(h.x,h.y,h.z,ruby,pulse(u),b.width);
  }else{
    const b=bounds(fx,e,'attackbox');
    if(!b)return;
    e.brushPose.attacks.forEach((hit,i)=>{
      const u=age(e,i)/.43;
      if(!(u>=0&&u<1))return;
      const c=(i+id)%2?ruby:violet,side=(i+id)%2?-1:1;
      const angle=id===455?1.52:id===452 ? .09:id===453 ? .46*side:-.94*side;
      rake(fx,b.center,u,id===455?2.78:b.width,angle,side,c,id===455?3:1);
      scatter(fx,b.center,u,b.width*.83,c,16);
      if(id!==455)seal(fx,new Vector3(0,.083,b.center.z),b.width*.96,side*u*1.37,PI/2,c,pulse(u)*.54,56);
      if(id===455)for(const s of [-1,1])plume(fx,b.center,s*1.17,3.9,.37,1.02,c,pulse(u),t*19);
      fx.glow(b.center.x,b.center.y,b.center.z,c,pulse(u)*.72,b.width);
    });
  }
}
function verdict(fx,e,t,id){
  const lane=bounds(fx,e,'attackbox01'),heart=bounds(fx,e,'attackbox02');
  if(!lane||!heart)return;
  const h=heart.center,span=heart.width;
  if(id===456){
    const k=age(e),q=(e.fengFrame-e.brushPose.start)/10;
    for(const limb of e.limbs)if(limb.form){
      const blade=current(fx,limb);if(blade)focus(fx,blade,q,ruby,1.56);
    }
    if(k>=0&&k<.81){
      const a=pulse(k/.81);
      for(const s of [-1,1]){
        const cut=(p,v)=>p.set(s*lane.width*(1-v)*sin(PI*v),.08+4*sin(PI*v),
          lane.front*v*ease(k*4.2));
        fx.line(s>0?ruby:violet,a,.79,38,cut,96);
        fx.line(gold,a*.77,.12,28,cut);
      }
      scatter(fx,h,k/.81,span,gold,24);
    }
  }
  // POS 487 keeps the effect clock of 456. Holding the crossed blades on
  // that clock keeps the final fan continuous across the five slow hits.
  const lift=ease((t-.55)/.81),last=id===487?age(e,4):-Infinity;
  const fade=clamp(1-last/.51),a=lift*fade;
  if(a<=0)return;
  const pulseHit=id===487?e.brushHits.reduce((m,k)=>Math.max(m,flash(t-k,.044,.062)),0):0;
  const p=new Vector3(0,1.68+1.04*lift+.28*pulseHit,h.z+.61);
  const sweep=.59+.32*sin(t*8)-1.08*ease(last*3.8);
  wings(fx,p,(.56+.54*lift+.16*pulseHit)*span,sweep,.68*(1-lift),dusk,a,t);
  seal(fx,new Vector3(0,.087,h.z),span*1.27,-t*.77,PI/2,violet,a*.69,100);
  for(let i=-2;i<=2;i++){
    const q=sin(6*t+.7*i),c=i%2?plum:vermilion;
    plume(fx,p,.56*i+.31*q,-1.32-.28*(2-Math.abs(i)),-.58,.59,c,a*.68,t*18+i);
  }
  if(id!==487)return;
  e.brushHits.forEach((hit,i)=>{
    const lastCut=i===4,u=(t-hit)/(lastCut ? .59:.36);
    if(!(u>=0&&u<1))return;
    const side=i%2?-1:1,c=lastCut?gold:side>0?ruby:violet;
    const rakePos=h.clone();rakePos.x=lastCut?0:side*span*(.42-.09*i);
    rakePos.z+=.8-i*.41;
    rake(fx,rakePos,u,lastCut?3.18:2.17,side*(.93+.16*i),-side,c,lastCut?3:1);
    scatter(fx,rakePos,u,lastCut?3.5:1.62,c,lastCut?36:9,.47);
    if(lastCut){
      const base=new Vector3(0,.11,h.z);
      for(let j=0;j<(fx.detail?9:5);j++){
        const angle=2.4*j,d=2.58*ease(u*2.67),x=cos(angle),z=sin(angle);
        base.set(d*x,.1,h.z+d*z);
        plume(fx,base,x,1.7+2.24*noise(j+42),z,.82,j%2?ruby:gold,pulse(u),t*15+j);
      }
      fx.glow(0,1,h.z,vermilion,pulse(u)*1.45,4.2);
    }
  });
}

// 降神. The airborne pivot follows the moving spine. Hold the impact at
// the second contact in world space while the fighter rebounds.
function descent(fx,e,t){
  const spine=e.limbs[0],k=age(e),impact=age(e,1);
  const bound=bounds(fx,e,'attackball'),h=bound?.center??current(fx,spine);
  if(!h)return;
  const r=bound?.width??1.6,f=e.fengFrame-e.brushPose.start;
  const rise=ease(f/15),dive=ease(k/.34),breakUp=ease(impact/.37);
  const a=rise*(1-breakUp);
  if(a>.01){
    const hinge=h.clone();hinge.z-=.46;hinge.y+=.42;
    wings(fx,hinge,(.88+1.04*rise-.8*dive)*r,.9-.69*rise+.86*dive,
      .66*(1-rise)+.22*dive,violet,a,t);
    for(const sign of [-1,1]){
      const outer=hinge.clone();outer.x+=sign*rise*r*.71;outer.y+=.2;
      quill(fx,outer,sign*rise*r*.56,.52+.62*dive,-rise*r*.83,.31,gold,.82*a,.45);
      plume(fx,outer,sign*rise*r*.46,1.02+.9*dive,-rise*r,.77,ruby,.83*a,t*12);
    }
    if(k<0)focus(fx,h,f/15,ruby,1.5);
    if(k>=0){
      const apex=local(fx,spine.contacts?.[0])??h;
      const n=fx.detail?9:5;
      for(let i=0;i<n;i++){
        const q=tau*i/n+t*4.6,u=.5+.5*sin(q+2*t),c=i%3?dusk:vermilion;
        const p=new Vector3(h.x+cos(q)*r*.39,h.y-r*.53,h.z+sin(q)*r*.39);
        const length=Math.min(5.91,Math.max(1.34,apex.y-p.y)+u*1.3);
        const flare=r*(.52+.53*u);
        const curve=(v,s)=>{
          const turn=q+s*1.08,rad=flare*s*(1.42-.56*s);
          v.set(p.x+cos(turn)*rad,p.y+length*s,p.z+sin(turn)*rad);
        };
        fx.line(c,.81*a,.28,17,curve,i%3?92:96);
        plume(fx,p,flare*cos(q+.61),length,flare*sin(q+.61),.61,c,.88*a,t*17+i);
        quill(fx,p,.68*cos(q+.5),length*.5,.68*sin(q+.5),.18,i%2?ruby:gold,a,.58);
      }
    }
  }
  const u=impact/.64;
  if(!(u>=0&&u<1))return;
  const p=local(fx,spine.contacts?.[1])??h;
  const radius=2.34,ground=p.clone();ground.y=Math.max(.085,p.y-1.26);
  seal(fx,ground,3.14*ease(u*3),-u*1.6,PI/2,violet,pulse(u),56);
  spiral(fx,ground,u,radius*ease(u*4),vermilion,-1);
  scatter(fx,ground,u,2.95,ruby,28);
  // First the compressed wash moves out, then a broken ridge of fire
  // follows below the trailing feathers, leaving the caster unobstructed.
  const echo=clamp((u-.12)/.88),n=fx.detail?15:8;
  for(let i=0;i<n;i++){
    const q=tau*i/n+.28*echo,d=radius*(.6+.55*ease(echo*2));
    const dx=cos(q),dz=sin(q),rim=ground.clone();rim.x+=d*dx;rim.z+=d*dz;
    const h=.45+1.54*noise(i+36);
    plume(fx,rim,dx*1.14,h,dz*1.14,.66,i%2?plum:vermilion,.96*pulse(echo),i+t*17);
    glint(fx,rim.x,rim.y+.09,rim.z,gold,pulse(echo)*.61,.85,.36);
  }
  scatter(fx,ground,echo,1.88,violet,16);
  for(let i=0;i<(fx.detail?14:7);i++){
    const q=tau*i/(fx.detail?14:7)+.19,d=radius*ease(u*3.2);
    quill(fx,ground,d*cos(q),.37+1.49*noise(i+3),d*sin(q),.31,i%3?violet:gold,pulse(u),.64);
  }
  flareHit(fx,p.x,ground.y+.22,p.z,gold,impact,1.42);
}

export function paintFengAn(fx,e,t){
  if(!Number.isFinite(e.fengFrame))return;
  const id=e.brushPose.id,k=age(e);
  if(landing.has(id)){
    const u=(t-(e.landedAt??Infinity))/.32;
    if(u>=0&&u<1)scatter(fx,new Vector3(0,.12,.16),u,id===429?1.61:1.04,id===346?violet:ruby,10);
    return;
  }
  handwork(fx,e);
  if(id===559)return descent(fx,e,t);
  if((id>=245&&id<=247)||id===252||id===256)aerial(fx,e,id);
  if([421,271,270,560].includes(id))return nightFang(fx,e,t,id);
  if(id>=451&&id<=455)return gate(fx,e,t,id);
  if(id===456||id===487)return verdict(fx,e,t,id);
  if(id===257){
    // 猛虎靠山 pulls the distant contact sphere in towards the shoulder.
    const sphere=bounds(fx,e,'attack_sphere_7',true);
    if(sphere){
      wings(fx,sphere.center,sphere.width,.46,.33,plum,.85,t);
      glint(fx,sphere.center.x,sphere.center.y,sphere.center.z,ruby,.77,1.37,.62,12);
    }
    const chest=bounds(fx,e,'attackbox')?.center;
    if(chest)scatter(fx,chest,age(e,1)/.4,1.7,ruby,17);
  }else if(id===253){
    const h=bounds(fx,e,'attack_cylinder_3');
    if(h){
      spiral(fx,h.center,k/.47,h.width,violet,1);
      scatter(fx,h.center,k/.58,1.75,gold,12);
    }
  }else if(id===255||id===371){
    const p=bounds(fx,e,'attack_sphere')?.center;
    if(p)spiral(fx,p,k/.29,1.44,id===255?ruby:violet,id===255?-1:1);
  }else if(id===372){
    const u=k/.77,p=new Vector3(0,1.3,.1);
    spiral(fx,p,u,2.76,ruby,-1);
    scatter(fx,p,u,1.89,violet,13);
  }else if(id===373){
    const b=bounds(fx,e,'attackwave');
    if(!b)return;
    spiral(fx,b.center,k/.5,b.width,vermilion,1);
    scatter(fx,b.center,k/.62,2.8,gold,28);
    flareHit(fx,b.center.x,.26,b.center.z,ruby,k,1.49);
  }else if(id===291){
    closeStrikes(fx,e);
    const h=bounds(fx,e,'attack_cylinder_8',true);
    if(h)rake(fx,h.center,(t-.61)/.59,h.width,.16,1,ruby);
  }else if(id===28||id===31||id===36){
    scatter(fx,new Vector3(0,1.13,.3),t/.48,.88,id===31?gold:violet,8,.62);
  }else if(!e.brushPose.attacks.length){
    // Short evade and turning links can hold their final frame indefinitely.
    const side=id%2?-1:1;
    scatter(fx,new Vector3(side*.31,.17,.01),t/.31,.85,side<0?plum:ruby,7);
  }else closeStrikes(fx,e);
}
