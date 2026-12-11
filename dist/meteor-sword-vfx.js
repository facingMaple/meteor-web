import * as THREE from './vendor/three.module.js';

export const FEIXI_APPEARANCE = 'meteor-feixi-sword';
export const JINYAO_APPEARANCE = 'meteor-jinyao-sword';
export const isMeteorSwordAppearance = id => id === FEIXI_APPEARANCE || id === JINYAO_APPEARANCE;
// Measured on feixi-sword.gmb after native (x,y,z) -> Three (x,z,-y).
// The guard reaches z≈6; the grip/tassel remain below it and never burn.
export const FEIXI_BLADE = Object.freeze({ base: 6.1, tip: 21.04256, halfWidth: .391, halfThickness: .155, palette: 'feixi' });
export const JINYAO_BLADE = Object.freeze({ ...FEIXI_BLADE, tip: 21.03666, palette: 'jinyao' });
const STARTS = [1, 4.9, 8.7, 12.8], COUNTS = [3, 2, 4, 3], DURATIONS = [.78, .84, .72, .80];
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
function material(fragmentShader, uniforms = {}) {
 return new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader,
  transparent:true, blending:THREE.AdditiveBlending, depthTest:true, depthWrite:false,
  side:THREE.DoubleSide, toneMapped:false, forceSinglePass:true });
}
function ribbonGeometry(segments=24) {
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
export function meteorSwordSamples(time,{low=false}={}) {
 const phase=((time%16)+16)%16, samples=[];
 for(let i=0;i<4;i++)for(let k=0;k<(low?Math.min(2,COUNTS[i]):COUNTS[i]);k++){
  const duration=DURATIONS[i]+k*.08, progress=(phase-STARTS[i]-k*.13)/duration;
  if(progress>0&&progress<1)samples.push({batch:i,index:k,progress});
 }
 return samples;
}
export class MeteorSwordVfx {
 constructor(scene,{quality='high'}={}) {
  this.scene=scene;this.quality=quality;this.time=0;this.entries=new Map();this.disposed=false;
  this.inverse=new THREE.Matrix4();this.sceneInverse=new THREE.Matrix4();this.eye=new THREE.Vector3();this.right=new THREE.Vector3();
  this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.tangent=new THREE.Vector3();this.offset=new THREE.Vector3();
 }
 _create(actor,model) {
  const profile=model.userData.meteorBlade,root=new THREE.Group(),variant={value:profile.palette==='jinyao'?0:1};root.name=`流星剑-${profile.palette==='jinyao'?'烬曜':'绯曦'} · 燃焰与流星`;root.matrixAutoUpdate=false;
  const flameMaterial=material(FIRE,{time:{value:0},edgeFactor:{value:1},detail:{value:this.quality==='low'?3:5},variant});
  const flame=new THREE.Mesh(new THREE.PlaneGeometry(1,1),flameMaterial);flame.frustumCulled=false;root.add(flame);
  const comets=[];
  for(let i=0;i<4;i++){
   const tail=new THREE.Mesh(ribbonGeometry(),material(COMET,{variant})),head=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material(HEAD,{variant}));
   tail.frustumCulled=head.frustumCulled=false;tail.visible=head.visible=false;root.add(tail,head);comets.push({tail,head});
  }
  this.scene.add(root);const entry={model,profile,root,flame,comets};this.entries.set(actor,entry);return entry;
 }
 clearActor(actor){const e=this.entries.get(actor);if(!e)return;e.root.removeFromParent();e.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.entries.delete(actor);}
 setQuality(quality){this.quality=quality;for(const e of this.entries.values())e.flame.material.uniforms.detail.value=quality==='low'?3:5;}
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
   if(!root.visible)continue;
   model.updateWorldMatrix(true,false);root.matrix.multiplyMatrices(this.sceneInverse,model.matrixWorld);root.matrixWorldNeedsUpdate=true;
   this.inverse.copy(model.matrixWorld).invert();this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inverse);
   this.eye.z-=(profile.tip+profile.base)/2;
   this.right.set(this.eye.y,-this.eye.x,0);if(this.right.lengthSq()<1e-8)this.right.set(1,0,0);this.right.normalize();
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
   const samples=meteorSwordSamples(this.time-(profile.palette==='jinyao'?0:1.4),{low:this.quality==='low'});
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
