import * as THREE from './vendor/three.module.js';
import { desktopLiteGraphics } from './mobile-resources.js';

export const FEIXI_APPEARANCE = 'meteor-feixi-sword';
export const JINYAO_APPEARANCE = 'meteor-jinyao-sword';
export const isMeteorSwordAppearance = id => id === FEIXI_APPEARANCE || id === JINYAO_APPEARANCE;
// Measured on feixi-sword.gmb after native (x,y,z) -> Three (x,z,-y).
// The guard reaches z≈6; the grip/tassel remain below it and never burn.
export const FEIXI_BLADE = Object.freeze({ base: 6.1, tip: 21.04256, halfWidth: .391, halfThickness: .155, palette: 'feixi' });
export const JINYAO_BLADE = Object.freeze({ ...FEIXI_BLADE, tip: 21.03666, palette: 'jinyao' });
// The wrapped section is z=0.9..3.1. The skinned fingers centre on z=-0.48
// relative to d_wpnR. Only move the visible meshes on the equipped clone.
export function seatFeixiGrip(model) {
 if(model.userData.meteorBlade?.palette!=='feixi'||model.userData.gripOffsetZ!=null)return;
 const offset=-2.48;
 for(const mesh of model.children)mesh.position.z+=offset;
 model.userData.gripOffsetZ=offset;
}

// Keep the old contact bounds in the two fallback paths that sample a box
// instead of the native sockets. The hand transform itself never moves.
export function weaponContactBounds(model) {
 const box=new THREE.Box3().setFromObject(model);
 const offset=model.userData.gripOffsetZ;
 if(offset)box.translate(new THREE.Vector3().setFromMatrixColumn(model.matrixWorld,2).multiplyScalar(-offset));
 return box;
}

// Work on the actual PBR surface, including the back and bevels. A shared
// template clock is safe here: no per-actor combat state goes into the skin.
export function addFeixiRadiance(material,clock) {
 material.onBeforeCompile=shader=>{
  shader.uniforms.feixiTime=clock;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 vFeixi;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvFeixi=position;');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 vFeixi; uniform float feixiTime;')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   {
    float z=vFeixi.z, t=feixiTime;
    float pulse=.5+.5*sin(3.1*t);
    float u=clamp((z-4.65)/16.4,0.,1.);
    float x=abs(vFeixi.x)/max(.045,.37*(1.-smoothstep(.85,1.02,u)));
    float sweep=fract(t*.56+.08)*1.48-.24-u;
    float glint=exp(-155.*sweep*sweep);
    float spine=exp(-x*x*10.);
    float strand=exp(-abs(x-.46-.10*sin(z*1.8-t*4.))*21.);
    vec3 rose=vec3(1.,.038,.126), pearl=vec3(1.,.53,.38), lilac=vec3(.44,.15,.85);
    vec3 sheen=mix(rose,lilac,.19+.17*sin(z*1.3-t*2.5));
    vec3 light=sheen*(.115+.065*pulse+.21*glint+.38*strand)
               +spine*(rose*(.36+.18*pulse)+pearl*(1.24*glint+.11))
               +pearl*(.18+glint*.6)*smoothstep(.67,.96,x);
    float blade=smoothstep(4.85,5.6,z);
    float jewel=exp(-2.9*dot(vFeixi.xy,vFeixi.xy))*
      (exp(-4.*(z-4.08)*(z-4.08))+.65*exp(-6.*(z-.29)*(z-.29)));
    float thread=.5+.5*sin(z*8.-t*4.+vFeixi.x*3.);
    vec3 hilt=rose*(.035+.11*thread)+jewel*(rose*.83+pearl*.6*pulse);
    vec3 silk=mix(rose,lilac,thread)*(.19+.18*pulse+.27*thread);
    totalEmissiveRadiance+=mix(mix(silk,hilt,smoothstep(-1.,-.2,z)),light,blade);
   }`);
 };
 material.customProgramCacheKey=()=> 'feixi-aurora-1';
}
const STARTS = [1, 4.9, 8.7, 12.8], COUNTS = [3, 2, 4, 3], DURATIONS = [.78, .84, .72, .80];
const MAX_COMETS = Math.max(...COUNTS);
const PATHS = [
  [[175,330],[420,370],[655,480],[865,555]],
  [[825,650],[650,710],[460,820],[235,890]],
  [[275,980],[430,925],[620,910],[820,950]],
  [[180,620],[385,555],[590,410],[780,305]]
];
const clamp = THREE.MathUtils.clamp;
const VERTEX = `varying vec2 vUv;
void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
// The approved natural-fire preview's advected, domain-warped noise, evaluated
// directly by the game GPU. No canvas uploads, external files or frame atlas.
const FIRE = `
varying vec2 vUv;
uniform float time;
uniform float edgeFactor;
uniform float detail;
uniform float variant;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float n=0.,a=.5;mat2 m=mat2(1.6,-1.2,1.2,1.6);for(int i=0;i<5;i++){if(float(i)>=detail)break;n+=a*noise(p);p=m*p+vec2(9.1,7.3);a*=.5;}return n;}
void main(){
 float x=(vUv.x-.5)*216.;
 float y=(1.-vUv.y)*1120.-65.;
 float t=time+variant*2.73;
 float edge=19.*edgeFactor*smoothstep(6.,170.,y);
 float d=abs(x)-edge;
 vec2 p=vec2(x*.045,y*.018+t*2.5);
 vec2 warp=vec2(fbm(p*.68+vec2(3.,t*.17)),fbm(p*.83+vec2(-7.,t*.09)));
 float billow=fbm(p+3.1*warp),fine=fbm(p*2.7+vec2(t*.3,0.));
 float reach=12.+62.*pow(billow,1.5);
 float field=1.-max(0.,d)/reach+(billow-.5)*1.1+(fine-.5)*.34;
 float height=smoothstep(-45.,65.,y)*(1.-smoothstep(965.,1035.,y));
 float outside=smoothstep(-3.,3.,d);
 float heat=clamp(1.-max(0.,d)/55.+(billow-.55)*1.3,0.,1.);
 float alpha=smoothstep(.18,.83,field)*outside*height*.86;
 alpha*=smoothstep(.15,.55,billow+max(0.,1.-d/35.)*.32);
 vec3 ember=mix(vec3(.95,.075,.008),vec3(.73,.015,.09),variant);
 vec3 orange=mix(vec3(1.,.43,.025),vec3(1.,.14,.27),variant);
 vec3 core=mix(vec3(1.,.94,.56),vec3(1.,.77,.75),variant);
 vec3 color=mix(ember,orange,smoothstep(.08,.60,heat));
 color=mix(color,core,pow(heat,4.)*.84);
 float glow=exp(-max(0.,d)*.065)*outside*height*.12;
 alpha=clamp(alpha+glow,0.,.94);
 if(alpha<.008)discard;
 gl_FragColor=vec4(color,alpha);
}`;
const COMET = `varying vec2 vUv; uniform float variant;
void main(){
 float crossFade=exp(-pow((vUv.y-.5)*5.,2.));
 float tail=pow(vUv.x,1.9);
 vec3 color=mix(mix(vec3(1.,.57,.10),vec3(1.,.13,.29),variant),mix(vec3(1.,.95,.74),vec3(1.,.82,.85),variant),pow(vUv.x,5.));
 gl_FragColor=vec4(color,crossFade*tail);
}`;
const HEAD = `varying vec2 vUv; uniform float variant;
void main(){vec2 p=vUv-.5;float r=length(p);float a=exp(-r*r*32.);
 a+=exp(-abs(p.x)*110.-abs(p.y)*15.)*.4+exp(-abs(p.y)*110.-abs(p.x)*15.)*.4;
 gl_FragColor=vec4(mix(mix(vec3(1.,.57,.10),vec3(1.,.16,.32),variant),mix(vec3(1.,.97,.80),vec3(1.,.91,.92),variant),exp(-r*r*110.)),a);}`;
// One narrow billboard along the handle. Coordinates are in the model's
// original units, so the glints stay on the two stones as the hand rotates.
const AURORA = `varying vec2 vUv; uniform float time;
float star(vec2 p){
 vec2 q=abs(p);
 return exp(-dot(p,p)*68.)+exp(-q.x*42.-q.y*2.9)+exp(-q.y*54.-q.x*3.6);
}
void main(){
 vec2 p=(vUv-0.5)*vec2(5.,11.)+vec2(0.,.5);
 float t=time, pulse=.7+.3*sin(t*3.1);
 vec3 rose=vec3(1.,.085,.28), ice=vec3(.45,.29,1.), pearl=vec3(1.,.8,.66);
 vec2 gem=p-vec2(0.,4.05);
 vec3 light=rose*exp(-dot(gem,gem)*1.6)*(.26+.38*pulse)
           +pearl*star(gem)*(.27+.55*pulse);
 vec2 bead=p-vec2(0.,.27);
 light+=ice*exp(-dot(bead,bead)*3.)*.42+pearl*star(bead*1.6)*(.8-.46*pulse);
 float u=(-p.y-.2)/3.65;
 float mask=smoothstep(0.,.32,u)*(1.-smoothstep(.7,1.,u));
 float a=7.8*u-3.2*t;
 float d=p.x-(.32+.48*u)*sin(a);
 float e=p.x+(.25+.5*u)*sin(a+.72);
 light+=mask*(mix(rose,ice,.5+.5*cos(a))*(.34*exp(-d*d*7.)+.73*exp(-abs(d)*26.))
              +mix(ice,rose,u)*(.19*exp(-e*e*9.)+.52*exp(-abs(e)*35.)));
 for(int i=0;i<5;i++){
  float f=float(i), v=fract(.39*t+.21*f);
  vec2 spark=vec2((.6+.34*v)*sin(f*5.+t*2.),-.45-v*3.8);
  light+=mix(ice,pearl,v)*star((p-spark)*3.8)*sin(v*3.14159);
 }
 // The transparent preview must only cover the luminous parts of the quad.
 float coverage=clamp(max(light.r,max(light.g,light.b)),0.,1.);
 gl_FragColor=vec4(light,coverage);
}`;

// x is remaining lifetime, y is distance along the outer half of the blade.
const WAKE = `varying vec2 vUv; uniform float time;
void main(){
 float life=clamp(vUv.x,0.,1.);
 float y=(1.-vUv.y)/(.28+.72*life);
 float wave=sin(19.*life-time*5.);
 float core=exp(-abs(y-.036)*48.);
 float veil=exp(-y*5.)+.24*exp(-abs(y-.22-.05*wave)*12.);
 float strand=exp(-abs(y-.34-.09*wave)*77.)+.48*exp(-abs(y-.61+.05*wave)*100.);
 vec3 hue=mix(vec3(.46,.13,1.),vec3(1.,.055,.19),smoothstep(.36,.94,life));
 float glitter=pow(max(0.,sin(119.*life+time*7.)*cos(33.*y+time*3.)),12.);
 vec3 light=hue*(.74*veil+.64*strand)+vec3(1.,.72,.66)*(core+.83*glitter);
 gl_FragColor=vec4(light,life*sqrt(life)*smoothstep(0.,.03,y)*(1.-smoothstep(.78,1.,y)));
}`;
function material(fragmentShader, uniforms = {}) {
 return new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader,
  transparent:true, blending:THREE.AdditiveBlending, depthTest:true, depthWrite:false,
  side:THREE.DoubleSide, toneMapped:false, forceSinglePass:true });
}
function ribbonGeometry(segments) {
 const g=new THREE.BufferGeometry(), uv=[],indices=[];
 for(let i=0;i<=segments;i++){uv.push(i/segments,0,i/segments,1);if(i<segments){const j=i*2;indices.push(j,j+1,j+2,j+2,j+1,j+3);}}
 g.setAttribute('position',new THREE.BufferAttribute(new Float32Array((segments+1)*6),3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);return g;
}
function point(batch,index,progress,profile,out) {
 const p=PATHS[batch],u=1-progress,L=profile.tip-profile.base;
 let x=0,y=0;
 const weights=[u*u*u,3*u*u*progress,3*u*progress*progress,progress*progress*progress];
 for(let j=0;j<4;j++){x+=(p[j][0]+(index-1)*18)*weights[j];y+=(p[j][1]+(index-1)*72+(j%2?12*index:0))*weights[j];}
 // Each palette retains the accepted preview's path direction and depth.
 const pink=profile.palette!=='jinyao';
 return out.set((pink?512-x:x-512)/945*L,Math.sin(progress*Math.PI)*(index%2?1:-1)*L*.045,
  profile.tip-(y+(pink?((batch%2)?-45:35):0)-75)/945*L);
}
export function meteorSwordSamples(time,{low=false,lite=false}={}) {
 const phase=((time%16)+16)%16, samples=[];
 const limit=lite?1:low?2:MAX_COMETS;
 for(let i=0;i<4;i++)for(let k=0;k<Math.min(limit,COUNTS[i]);k++){
  const duration=DURATIONS[i]+k*.08, progress=(phase-STARTS[i]-k*.13)/duration;
  if(progress>0&&progress<1)samples.push({batch:i,index:k,progress});
 }
 return samples;
}
const HISTORY=40, LIFETIME=.21, SUBSTEPS=6, LOW_SUBSTEPS=2;
// Interpolate both sides of each strip through the recorded world positions.
// Limit tangents on short intervals so a sudden stop doesn't leave a loop.
function arcPoint(out,a,b,c,d,t){
 const t2=t*t, blend=t2*(3-2*t);
 const span=b.distanceTo(c);
 const m0=t*(1-t)*(1-t)*Math.min(.5,span/Math.max(1e-7,a.distanceTo(c)));
 const m1=t2*(t-1)*Math.min(.5,span/Math.max(1e-7,b.distanceTo(d)));
 return out.copy(b).lerp(c,blend).addScaledVector(c,m0).addScaledVector(a,-m0)
  .addScaledVector(d,m1).addScaledVector(b,-m1);
}
function feixiAccents(root,time,lite){
 // Keep the emissive hilt and attack trail in every tier. The additional
 // transparent glints on top of the tassel are purely decorative.
 let aurora=null;
 if(!lite){
  aurora=new THREE.Mesh(new THREE.PlaneGeometry(5,11),material(AURORA,{time}));
  // AURORA already outputs the light contribution. Add it once (ONE, ONE)
  // without attenuating the glow a second time by its coverage.
  aurora.material.premultipliedAlpha=true;
  aurora.frustumCulled=false;
  root.add(aurora);
 }
 const trail=new THREE.Mesh(ribbonGeometry((HISTORY-1)*(lite?LOW_SUBSTEPS:SUBSTEPS)),material(WAKE,{time}));
 trail.frustumCulled=false;
 trail.visible=false;
 trail.geometry.attributes.uv.setUsage(THREE.DynamicDrawUsage);
 root.add(trail);
 const samples=Array.from({length:HISTORY},()=>({base:new THREE.Vector3(),tip:new THREE.Vector3(),time:0}));
 return {aurora,trail,samples,count:0,head:0};
}

export class MeteorSwordVfx {
 constructor(scene,{quality='high'}={}) {
  this.scene=scene;this.quality=quality;this.time=0;this.entries=new Map();this.disposed=false;
  this.lite=desktopLiteGraphics;
  this.inverse=new THREE.Matrix4();this.sceneInverse=new THREE.Matrix4();this.eye=new THREE.Vector3();this.right=new THREE.Vector3();
  this.visualWorld=new THREE.Matrix4();this.gripShift=new THREE.Matrix4();
  this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.tangent=new THREE.Vector3();this.offset=new THREE.Vector3();
 }
 get flameDetail(){return this.lite?2:this.quality==='low'?3:5;}
 _create(actor,model) {
  const profile=model.userData.meteorBlade,root=new THREE.Group(),variant={value:profile.palette==='jinyao'?0:1};root.name=`流星剑-${profile.palette==='jinyao'?'烬曜':'绯曦'} · 燃焰与流星`;root.matrixAutoUpdate=false;
  const flameMaterial=material(FIRE,{time:{value:0},edgeFactor:{value:1},detail:{value:this.flameDetail},variant});
  const flame=new THREE.Mesh(new THREE.PlaneGeometry(1,1),flameMaterial);flame.frustumCulled=false;root.add(flame);
  const comets=[];
  for(let i=0;i<(this.lite?1:MAX_COMETS);i++){
   const tail=new THREE.Mesh(ribbonGeometry(this.lite?8:24),material(COMET,{variant})),head=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material(HEAD,{variant}));
   tail.frustumCulled=head.frustumCulled=false;tail.visible=head.visible=false;root.add(tail,head);comets.push({tail,head});
  }
  const entry={model,profile,root,flame,comets};
  if(profile.palette==='feixi')entry.accents=feixiAccents(root,flameMaterial.uniforms.time,this.lite);
  this.scene.add(root);this.entries.set(actor,entry);return entry;
 }
 _accents(e,combat,dt){
  const fx=e.accents,{aurora,trail,samples}=fx;
  // Face the viewer around the shaft axis, just above the inlaid gems.
  if(aurora){
   aurora.position.copy(this.eye).normalize().multiplyScalar(.43);
   aurora.position.z+=.5;
   aurora.rotation.set(Math.PI/2,0,Math.atan2(this.right.y,this.right.x),'ZXY');
  }
  const now=this.time;
  while(fx.count && now-samples[(fx.head-fx.count+HISTORY)%HISTORY].time>=LIFETIME)fx.count--;
  if(dt>0 && combat?.attacking){
   const last=samples[(fx.head+HISTORY-1)%HISTORY],next=samples[fx.head];
   next.tip.set(0,0,e.profile.tip).applyMatrix4(this.visualWorld);
   next.base.set(0,0,(e.profile.tip+e.profile.base)/2).applyMatrix4(this.visualWorld);
   const span=next.tip.distanceTo(next.base);
   const distance=last.tip.distanceTo(next.tip);
   if(fx.serial!==combat.serial || distance>span*3.6 || now-last.time>.12)fx.count=0;
   fx.serial=combat.serial;
   if(!fx.count || distance>span*.009){
    next.time=now;
    fx.head=(fx.head+1)%HISTORY;
    fx.count=Math.min(HISTORY-1,fx.count+1);
   }
  }
  trail.visible=fx.count>=2;
  if(!trail.visible)return;
  // Store history in world space. Reproject into the current VFX sibling so
  // the arc stays behind instead of rotating with the next animation frame.
  const {position,uv}=trail.geometry.attributes;
  const at=i=>samples[(fx.head-fx.count+clamp(i,0,fx.count-1)+HISTORY)%HISTORY];
  const steps=this.lite||this.quality==='low'?LOW_SUBSTEPS:SUBSTEPS;
  let vertex=0;
  for(let i=0;i<fx.count-1;i++){
   const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
   for(let k=i===0?0:1;k<=steps;k++){
    const t=k/steps,life=1-(now-THREE.MathUtils.lerp(b.time,c.time,t))/LIFETIME;
    const base=arcPoint(this.a,a.base,b.base,c.base,d.base,t).applyMatrix4(this.inverse);
    const tip=arcPoint(this.b,a.tip,b.tip,c.tip,d.tip,t).applyMatrix4(this.inverse);
    position.setXYZ(vertex,base.x,base.y,base.z);position.setXYZ(vertex+1,tip.x,tip.y,tip.z);
    uv.setX(vertex,life);uv.setX(vertex+1,life);
    vertex+=2;
   }
  }
  position.needsUpdate=uv.needsUpdate=true;
  trail.geometry.setDrawRange(0,6*(fx.count-1)*steps);
 }
 clearActor(actor){const e=this.entries.get(actor);if(!e)return;e.root.removeFromParent();e.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.entries.delete(actor);}
 setQuality(quality){this.quality=quality;for(const e of this.entries.values())e.flame.material.uniforms.detail.value=this.flameDetail;}
 update(dt,{actors=[],camera}={}) {
  if(this.disposed)return;
  this.time+=Number.isFinite(dt)?Math.max(0,dt):0;
  const wanted=new Set(actors.filter(actor=>!actor.disposed&&actor.weapon==='sword'&&isMeteorSwordAppearance(actor.weaponAppearance)&&actor.weaponModel?.userData.meteorBlade));
  for(const [actor,e]of this.entries)if(!wanted.has(actor)||e.model!==actor.weaponModel)this.clearActor(actor);
  if(!camera)return;
  camera.updateWorldMatrix(true,false);this.scene.updateWorldMatrix(true,false);this.sceneInverse.copy(this.scene.matrixWorld).invert();
  for(const actor of wanted){
   const e=this.entries.get(actor)||this._create(actor,actor.weaponModel),{model,root,profile,flame}=e;
   root.visible=!actor.dead&&!actor.vfxHidden&&actor.root?.visible!==false&&model.visible;
   if(!root.visible){if(e.accents){e.accents.count=0;e.accents.trail.visible=false;}continue;}
   model.updateWorldMatrix(true,false);
   this.visualWorld.copy(model.matrixWorld);
   if(model.userData.gripOffsetZ)this.visualWorld.multiply(this.gripShift.makeTranslation(0,0,model.userData.gripOffsetZ));
   root.matrix.multiplyMatrices(this.sceneInverse,this.visualWorld);root.matrixWorldNeedsUpdate=true;
   this.inverse.copy(this.visualWorld).invert();this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inverse);
   this.right.set(this.eye.y,-this.eye.x,0);if(this.right.lengthSq()<1e-8)this.right.set(1,0,0);this.right.normalize();
   if(e.accents)this._accents(e,actor.combat,dt);
   const length=profile.tip-profile.base,halfSpan=profile.halfWidth*108/19;
   const positions=flame.geometry.attributes.position;
   for(let i=0;i<positions.count;i++){
    const uv=flame.geometry.attributes.uv;
    const z=profile.base+(uv.getY(i)*1120.-90.)/945.*length;
    positions.setXYZ(i,this.right.x*(uv.getX(i)-.5)*halfSpan*2,this.right.y*(uv.getX(i)-.5)*halfSpan*2,z);
   }
   positions.needsUpdate=true;
   const projected=Math.hypot(this.right.x*profile.halfWidth,this.right.y*profile.halfThickness);
   flame.material.uniforms.edgeFactor.value=projected/profile.halfWidth;
   flame.material.uniforms.time.value=this.time;
   const samples=meteorSwordSamples(this.time-(profile.palette==='jinyao'?0:1.4),{low:this.quality==='low',lite:this.lite});
   e.comets.forEach(({tail,head},i)=>{
    const s=samples[i];tail.visible=head.visible=!!s;if(!s)return;
    const envelope=clamp(s.progress/.1,0,1)*clamp((1-s.progress)/.2,0,1);
    const pos=tail.geometry.attributes.position,segments=pos.count/2-1;
    for(let j=0;j<=segments;j++){
     const t=Math.max(0,s.progress-.24*(1-j/segments));point(s.batch,s.index,t,profile,this.a);
     point(s.batch,s.index,Math.min(1,t+.004),profile,this.b);this.tangent.subVectors(this.b,this.a);
     this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inverse).sub(this.a);
     this.offset.crossVectors(this.tangent,this.eye);if(this.offset.lengthSq()<1e-12)this.offset.copy(this.right);this.offset.normalize().multiplyScalar(length*.005*(.12+.88*j/segments)*envelope);
     pos.setXYZ(j*2,this.a.x-this.offset.x,this.a.y-this.offset.y,this.a.z-this.offset.z);
     pos.setXYZ(j*2+1,this.a.x+this.offset.x,this.a.y+this.offset.y,this.a.z+this.offset.z);
    }
    pos.needsUpdate=true;
    point(s.batch,s.index,s.progress,profile,head.position);
    // The local camera is also transformed through the weapon's rotation/scale.
    const toward=this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inverse).sub(head.position).normalize();
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),toward);head.scale.setScalar(length*.041*envelope);
   });
  }
 }
 clear(){for(const actor of [...this.entries.keys()])this.clearActor(actor);}
 dispose(){if(this.disposed)return;this.clear();this.disposed=true;}
}
