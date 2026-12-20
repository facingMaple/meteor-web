// A single translucent batch for brush strokes. All paths are in metres in the
// caster's X/right, Y/up, Z/forward frame. The middle of each brush stroke
// stays sharp; the broad luminous skirts share its silhouette and depth test.
import { SkillAuras } from './skill-aura.js';
import { RAGE_BURST } from './rage-burst.js';
import * as THREE from './vendor/three.module.js';
import { effectNodeMatrix, resolveWeaponSockets } from './native-effect-transforms.js';

const nativeToModel = new THREE.Matrix4().makeRotationX(-Math.PI/2);
const TAU = 2*Math.PI, {sin,cos} = Math;
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => 1 - (1-clamp(x))**3;
const pulse = u => u<0 || u>1 ? 0 : Math.min(1,u*10) * (1-u*u);
const noise = i => { const n=sin(i*137.51+19.13)*4157.71; return n-Math.floor(n); };
const ember=0xff4819, gold=0xffac31, jade=0x11e8c3, ice=0x56bcff, violet=0x9564ff, red=0xff1336;
const replacements = new Set([293,294,325,326,327,328,367,368,369,416,560,561,562,563,565,566,567,571,331]);
// Other moves keep their original effects. A short accent fires at each real
// attack window, including the separate thrusts of 忌冬雨.
const strokes = new Map();
for (const [ids,style,color] of [
  [[262,263,264,266,269,270,272,273,274],'cut',jade],
  [[271,275,276,277,279,280,281,286],'thrust',ice],
  [[295,296,299,301,302,309,312,313,374,375,572,573],'cut',ember],
  [[297,300,304,321,323,291],'crush',gold],
  [[244,350,351,352,353,354,355,356,357,358,359,360,361,362,363],'cut',violet],
  [[259,343,558,559,568,569,570],'cut',red],
  [[421,422,423,424,425,426],'thrust',gold]
]) for (const id of ids) strokes.set(id,{style,color});

function brushMaterial(){
  return new THREE.ShaderMaterial({
    transparent:true, depthTest:true, depthWrite:false, side:THREE.DoubleSide,
    forceSinglePass:true, toneMapped:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 brush;
      varying vec4 ink;
      varying vec2 st;
      void main(){
        st=uv; ink=brush;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 ink;
      varying vec2 st;
      void main(){
        // The shock band reserves the UV range above the stroke atlas.
        if(st.y>1.5) {
          float u=st.x;
          float billow=.5+.5*sin(23.*st.y+5.*sin(11.*st.y)+u*6.);
          float d=abs(u-.72);
          float crest=exp(-d*24.);
          float spray=exp(-d*5.)*(.24+.42*billow);
          float lip=exp(-abs(u-.9)*47.);
          float wake=exp(-abs(u-.34-.075*billow)*19.);
          float a=crest+spray+lip*.76+wake*.27;
          vec3 fire=mix(ink.rgb,vec3(1.,.83,.27),.45*billow+.4*lip);
          gl_FragColor=vec4(mix(fire,vec3(1.,.98,.78),crest),
            ink.a*min(1.,a)*smoothstep(0.,.21,u)*(1.-smoothstep(.91,1.,u)));
        } else if(ink.a<0.) {
          // Negative gain encodes a soft light pool or lens glint.
          float r2=dot(st,st);
          gl_FragColor=vec4(ink.rgb, -ink.a*pow(max(0.,1.-r2),3.));
        } else {
          float d=abs(st.x);
          float core=exp(-d*26.);
          float filaments=pow(.5+.5*cos(89.*st.x+6.*sin(st.y*7.)+st.y*12.),5.);
          float halo=exp(-d*4.)*(1.-smoothstep(.6,1.,d));
          float rim=exp(-abs(d-.23-.04*sin(st.y*19.))*57.);
          float a=core*.94+halo*(.48+.38*filaments)+.23*rim;
          gl_FragColor=vec4(mix(ink.rgb, vec3(1.,.98,.90), core*.87), min(1.,ink.a*a));
        }
      }`
  });
}

export class SkillLight {
  constructor(scene,groundHeight=null){
    this.groundHeight=groundHeight;
    this.auras=new SkillAuras(scene);
    this.geometry=new THREE.BufferGeometry();
    const cap=16384;
    this.xyz=new THREE.BufferAttribute(new Float32Array(cap*3),3).setUsage(THREE.DynamicDrawUsage);
    this.uv=new THREE.BufferAttribute(new Float32Array(cap*2),2).setUsage(THREE.DynamicDrawUsage);
    this.ink=new THREE.BufferAttribute(new Float32Array(cap*4),4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position',this.xyz);
    this.geometry.setAttribute('uv',this.uv);
    this.geometry.setAttribute('brush',this.ink);
    this.indices=new THREE.BufferAttribute(new Uint16Array(cap*3),1).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setIndex(this.indices);
    this.mesh=new THREE.Mesh(this.geometry,brushMaterial());
    this.mesh.name='招式光绘'; this.mesh.frustumCulled=false; this.mesh.renderOrder=4;
    this.light=new THREE.PointLight(0xffffff,0,6,2);
    this.light.name='招式映光'; this.light.castShadow=false;
    this.world=new THREE.Matrix4(); this.inverse=new THREE.Matrix4();
    this.socket=new THREE.Matrix4();this.eye=new THREE.Vector3(); this.origin=new THREE.Vector3(); this.focus=new THREE.Vector3();
    this.point=new THREE.Vector3();this.side=new THREE.Vector3();this.tangent=new THREE.Vector3();
    this.path=Array.from({length:65},()=>new THREE.Vector3());
    this.setQuality('high');this.clear();scene.add(this.mesh,this.light);
  }
  setQuality(quality){this.low=quality==='low';this.light.visible=!this.low;}
  clear(){
    this.auras.clear();
    this.count=0;this.n=0;this.peak=0;this.light.intensity=0;
    this.geometry.setDrawRange(0,0);this.mesh.visible=false;
  }
  dispose(){this.clear();this.auras.dispose();this.mesh.removeFromParent();this.light.removeFromParent();this.geometry.dispose();this.mesh.material.dispose();}
  setup(effect,pose){
    if(!replacements.has(pose?.id)&&!strokes.has(pose?.id))return;
    if(effect.id!=='pos'+(pose.id===567?489:pose.id))return;
    effect.brushPose=pose;
    effect.brushTransform=new THREE.Matrix4();
    effect.brushHits=[];
    effect.tipPath=[];
    // Keep the original graph and its attack anchors intact for both visual
    // attachment and gameplay. Replaced meshes are never submitted to WebGL.
    effect.replaced=replacements.has(pose.id);
  }
  sample(effect,state){
    if(!effect?.brushPose||effect.brushPose.id!==state.pose?.id||state.blend)return;
    effect.actor.root.updateWorldMatrix(true,false);
    effect.brushTransform.copy(effect.actor.root.matrixWorld);
    if(effect.brushPose.id===368){
      const m=effect.actor.character.getVisualAttachmentMatrix?.('bau_Spine1',this.socket);
      if(m){
        effect.shoulder??=new THREE.Vector3();
        effect.shoulder.setFromMatrixPosition(m).applyMatrix4(this.inverse.copy(effect.brushTransform).invert());
      }
    }
    if(effect.replaced)return;
    // Track the actual blade across simulation ticks, even on a slow display.
    // Skip dedicated skin effects and never bridge a teleport or a new cast.
    const model=effect.actor.weaponModel;
    if(model?.visible&&!model.userData?.frozen&&!model.userData?.butterflyBlade?.polishedFbx&&
      strokes.get(effect.brushPose.id).style==='cut'){
      const sockets=resolveWeaponSockets(effect.manifest,model.name,effect.actor);
      const end=sockets?.d_wpnre||sockets?.d_wpnle;
      const path=effect.tipPath;
      if(end?.position&&(!path.length||effect.time-path.at(-1).time>=1/90)){
        model.updateWorldMatrix(true,false);
        const point=new THREE.Vector3(...end.position).applyMatrix4(nativeToModel).applyMatrix4(model.matrixWorld);
        if(path.length&&point.distanceToSquared(path.at(-1).point)>9)path.length=0;
        while(path.length&&effect.time-path[0].time>.17)path.shift();
        path.push({point,time:effect.time});
      }
    }
    effect.brushPose.attacks?.forEach(({start},i)=>{
      if(effect.brushHits[i]!=null)return;
      const range=state.frameIntervals?.find(r=>r.from<=start&&r.to>=start&&r.to>r.from);
      if(range)effect.brushHits[i]=effect.time-(range.to-start)/(range.to-range.from)*((range.timeTo-range.timeFrom)||0);
    });
  }
  update(effects,camera){
    this.clear();
    // Draw the player's casts first so the crowd budget always protects them.
    for(const hero of [true,false])for(const e of effects){
      if(!e.brushPose||!!e.actor.hero!==hero||e.actor.dead||e.actor.disposed||e.actor.scriptRemoved)continue;
      if(e.live){e.actor.root.updateWorldMatrix(true,false);e.brushTransform.copy(e.actor.root.matrixWorld);}
      this.world.copy(e.brushTransform);
      this.inverse.copy(this.world).invert();
      this.origin.setFromMatrixPosition(this.world);
      if(camera)camera.getWorldPosition(this.eye);
      else this.eye.copy(this.origin).addScalar(6);
      const distance=this.eye.distanceTo(this.origin);
      if(!hero&&distance>55)continue;
      this.eye.applyMatrix4(this.inverse);
      this.detail=!this.low&&distance<22&&(hero||effects.length<5);
      this.gain=hero ? 1 : (effects.length>4 ? .52 : .76);
      // Released shock waves complete their travel. A cancelled wind-up or
      // charge fades in place without leaving its aura behind.
      if(!e.live&&e.replaced&&![326,328,367,563,566].includes(e.brushPose.id)){
        this.gain*=clamp(1-(e.time-e.retiredAt)/.18);
        if(!this.gain)continue;
      }
      this.auras.add(e,this.world,this.eye,this.gain,this.detail);
      this.paint(e,e.time);
    }
    this.auras.flush();
    if(!this.n)return;
    for(const attr of [this.xyz,this.uv,this.ink,this.indices]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,attr===this.indices?this.n:this.count*attr.itemSize);
      attr.needsUpdate=true;
    }
    this.mesh.visible=true;this.geometry.setDrawRange(0,this.n);
  }
  vertex(x,y,z,u,v,color,a){
    const p=this.point.set(x,y,z).applyMatrix4(this.world), i=this.count++;
    this.xyz.setXYZ(i,p.x,p.y,p.z);this.uv.setXY(i,u,v);
    this.ink.setXYZW(i,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,a*this.gain);
  }
  join(){
    const i=this.count-4,idx=this.indices.array;
    idx[this.n++]=i;idx[this.n++]=i+1;idx[this.n++]=i+2;
    idx[this.n++]=i+2;idx[this.n++]=i+1;idx[this.n++]=i+3;
  }
  // Camera-facing sweeping strokes. Width varies along a curve like a brush
  // lifting off the page. The path is resampled in 3D, not a screen overlay.
  line(color,gain,width,steps,curve){
    if(gain<=.005||!Number.isFinite(gain))return;
    const n=this.detail?steps:Math.max(1,Math.ceil(steps*.62));
    if(this.count+2*(n+1)>this.xyz.count)return;
    for(let i=0;i<=n;i++)curve(this.path[i],i/n);
    for(let i=0;i<=n;i++){
      const t=i/n,p=this.path[i],taper=n===1?1:Math.max(0,sin(Math.PI*t));
      this.tangent.subVectors(this.path[Math.min(n,i+1)],this.path[Math.max(0,i-1)]);
      const side=this.side.subVectors(this.eye,p).cross(this.tangent).normalize().multiplyScalar(width*(.08+.92*Math.sqrt(taper)));
      const a=gain*(n===1?1:Math.min(1,taper*4));
      this.vertex(p.x-side.x,p.y-side.y,p.z-side.z,-1,t,color,a);
      this.vertex(p.x+side.x,p.y+side.y,p.z+side.z,1,t,color,a);
      if(i)this.join();
    }
  }
  pool(x,y,z,r,c,a){
    if(a<.005||this.count+4>this.xyz.count)return;
    for(const v of [-1,1])for(const u of [-1,1])this.vertex(x+u*r,y,z+v*r,u,v,c,-a);
    this.join();
  }
  // Broad soft haze around a luminous point, plus two tapered glints.
  flare(x,y,z,c,a,r){
    if(a<.01||this.count+4>this.xyz.count)return;
    const side=this.side.set(this.eye.z-z,0,x-this.eye.x).normalize().multiplyScalar(r);
    const up=this.tangent.set(this.eye.x-x,this.eye.y-y,this.eye.z-z).cross(side).normalize().multiplyScalar(r);
    for(const v of [-1,1])for(const u of [-1,1])
      this.vertex(x+u*side.x+v*up.x,y+v*up.y,z+u*side.z+v*up.z,u,v,c,-a*.48);
    this.join();
    if(!this.detail)return;
    this.line(c,a,.112*r,8,(p,s)=>p.set(x+(2*s-1)*r,y,z));
    this.line(c,a,.054*r,8,(p,s)=>p.set(x,y+(s-.5)*r,z));
  }
  glow(x,y,z,c,a,r=2.6){
    this.pool(x,.052,z,r,c,a*.32);
    const power=this.gain*a;
    if(!this.low&&power>this.peak){
      this.peak=power; this.light.position.set(x,y,z).applyMatrix4(this.world);
      this.light.color.setHex(c);this.light.intensity=power*6.5;
    }
  }
  anchor(e,name){
    const node=e.names.get(name.toLowerCase());
    if(!node||e.time<node.source.keys[0][0]||e.time>node.source.keys.at(-1)[0])return null;
    const m=effectNodeMatrix(e,node);
    return m?this.focus.setFromMatrixPosition(m).applyMatrix4(this.inverse):null;
  }
  // A pair of brush strokes with a hairline racing ahead of the wave.
  ring(x,y,z,r,c,a,phase=0,tilt=0,width=.22){
    for(let i=0;i<2;i++){
      const base=phase+Math.PI*i;
      this.line(c,a,width,32,(p,t)=>{
        const v=base+t*3.47,rad=r+.045*sin(6*v+phase);
        p.set(x+rad*cos(v),y+tilt*sin(v)+.04*sin(3*v+phase),z+rad*sin(v));
      });
      if(this.detail)this.line(c,a*.75,.052,21,(p,t)=>{
        const v=base-.8+t*2.2,rad=r+.12+.13*t;
        p.set(x+rad*cos(v),y+.04+tilt*sin(v),z+rad*sin(v));
      });
    }
  }
  sparks(x,y,z,t,c,gain,range=2,count=26){
    for(let i=0;i<(this.detail?count:count/2);i++){
      const u=t-noise(i+47)*.16;
      if(u<0||u>1)continue;
      const angle=i*2.4,r=range*(.5+.6*noise(i)),h=.42+1.6*noise(i+12);
      this.line(i%4?c:0xffebbd,gain*(1-u),.022+.04*noise(i+33),3,(p,s)=>{
        const v=clamp(u+s*(.02+.09*noise(i+10))),d=r*(1-(1-v)**2);
        p.set(x+cos(angle)*d,y+v*(h*2.8-3.3*v),z+sin(angle)*d);
      });
    }
  }
  // Share a coarse fan of floor probes between concentric waves. Each ray
  // stops probing once it reaches a ledge. No physics or collision is changed.
  waveLimits(e,x,y,z,r){
    if(!this.groundHeight)return null;
    const limits=e.waveLimits??=new Float32Array(this.detail?16:8).fill(Infinity);
    const last=e.probedRadius||0;
    if(r+1<last)return limits;
    const probe=r+2.4;
    e.probedRadius=probe;
    for(let i=0;i<limits.length;i++){
      if(Number.isFinite(limits[i]))continue;
      const a=TAU*i/limits.length;
      const w=this.point.set(x+probe*cos(a),y,z+probe*sin(a)).applyMatrix4(this.world);
      const floor=this.groundHeight(w.x,w.z,w.y+1);
      // A dropped frame may skip most of the wave. Never use the first
      // unsupported sample itself as the edge of the floor.
      if(!Number.isFinite(floor)||floor<w.y-1.3)limits[i]=(last+probe)*.5;
    }
    return limits;
  }
  // A rolling annulus in world space. The leading edge stays close to the
  // floor, the crest kicks up, and the long inner wake trails behind it.
  shockwave(e,x,y,z,r,phase,gain,height,color){
    if(r<.35||gain<=.01)return;
    const steps=this.detail?96:48;
    if(this.count+6*(steps+1)>this.xyz.count)return;
    const limits=this.waveLimits(e,x,y,z,r);
    const width=Math.min(r*.68,1.42+height*.96+.064*r);
    const wave=(v,u)=>{
      const ripple=sin(9*v+phase)*.4+cos(17*v-phase)*.22+sin(31*v)*.17;
      const spray=noise(Math.round(v/TAU*steps)%steps);
      const crest=.62+.28*ripple+.42*spray;
      const rad=r+width*(u-1+.055*ripple);
      const rise=u===.72 ? height*crest : (u===0 ? .05 : 0);
      let alpha=gain;
      if(limits){
        const f=v/TAU*limits.length,i=Math.floor(f),w=f-i;
        const a=clamp((limits[i%limits.length]-rad)/2.4);
        const b=clamp((limits[(i+1)%limits.length]-rad)/2.4);
        alpha*=a+(b-a)*w;
      }
      this.vertex(x+rad*cos(v),y+rise,z+rad*sin(v),u,2+v+phase,color,alpha);
    };
    for(const [inner,outer] of [[0,.72],[.72,.89],[.89,1]]){
      for(let i=0;i<=steps;i++){
        const v=i*TAU/steps;
        wave(v,inner);wave(v,outer);
        if(i)this.join();
      }
    }
  }
  // Each return to minimum radius in AttackWave begins a new pulse. Spread
  // the fast initial expansion across the outward stroke so it stays legible
  // at low frame rates. The contact graph continues to use the unmodified keys.
  hammerPulses(e,t){
    const node=e.names.get('attackwave');
    const v=this.anchor(e,'AttackWave');
    if(!v||!node)return;
    const {keys,dimensions}=node.source;
    for(let i=0;i+2<keys.length;i+=3){
      const start=keys[i][0],end=keys[i+2][0];
      if(t<start || t>(keys[i+3]?.[0]??end))continue;
      if(!e.live&&e.retiredAt<start)return;
      const u=clamp((t-start)/(end-start));
      const scale=keys[i][8]+(keys[i+2][8]-keys[i][8])*(1-(1-u)**1.45);
      const r=dimensions[0]*.08*scale;
      const a=clamp(u*4.6)*clamp((1-u)*2.65);
      this.shockwave(e,v.x,v.y,v.z,r,i+u,a*.68,.53,ember);
      this.sparks(v.x,v.y,v.z,u,gold,a,4.9,16);
      return;
    }
  }
  hammerSlam(e,t){
    for(const name of ['attackwave01','attackwave02']){
      const node=e.names.get(name),v=this.anchor(e,name);
      if(!node||!v)continue;
      const {keys,dimensions}=node.source;
      const start=keys[0][0];
      if(!e.live&&e.retiredAt<start)continue;
      // Freeze the strike point before the caster drops away from its
      // airborne pose. Both cylinder centres use the same lower anchor.
      if(!e.impactCenter){
        const p=e.impactCenter=v.clone().applyMatrix4(this.world);
        const floor=this.groundHeight?.(p.x,p.z,p.y+1.5);
        if(Number.isFinite(floor)&&floor>p.y-1.5)p.y=floor;
      }
      v.copy(e.impactCenter).applyMatrix4(this.inverse);
      const u=clamp((t-start)/(keys.at(-1)[0]-start));
      const r=dimensions[0]*.08*node.key[8];
      const first=name==='attackwave01';
      const a=clamp(u*24)*(1-u*u);
      this.shockwave(e,v.x,v.y+.1,v.z,r,u*5,a*(first?1:.76),first?1.28:.72,first?ember:gold);
      if(first){
        this.flare(v.x,v.y+.16,v.z,ember,a,2);
        this.sparks(v.x,v.y+.14,v.z,u,gold,a,5);
      }
    }
  }
  // An expanding pressure front with a slower after-ring and travelling plumes.
  blast(x,z,u,r,c){
    if(u<=0||u>=1)return;
    const a=pulse(u),d=r*ease(u*1.18);
    this.glow(x,.85,z,c,a*1.15,d+.75);
    this.ring(x,.16,z,d,c,1.4*a,u*3,.06,.42);
    this.ring(x,.1+u*.72,z,d*(.68+.3*u),c,a,-u*4,.18,.15);
    for(let i=0;i<(this.detail?11:6);i++){
      const angle=i*2.4+u, height=.4+noise(i)*1.5;
      this.line(c,a,.12,13,(p,s)=>{
        const v=angle+.65*s,rad=d*(.54+s*.55);
        p.set(x+cos(v)*rad,.09+height*s*s*a,z+sin(v)*rad);
      });
    }
    this.flare(x,.22,z,c,a*(1-u),2.5);
    for(let i=0;i<7;i++){
      const angle=TAU*i/7+u*.24;
      this.line(c,a,.115,12,(p,s)=>{
        const v=angle+.16*noise(i+Math.floor(s*10));
        p.set(x+d*s*cos(v),.076,z+d*s*sin(v));
      });
    }
    this.sparks(x,.23,z,u,c,1.3,r*1.16,44);
  }
  vortex(t,r,c,accent,a){
    const phase=t*7.6;
    this.glow(0,1,.1,c,.68*a,r*1.3);
    this.ring(0,.13,0,r,c,a,phase,.08);
    for(let i=0;i<3;i++){
      const base=phase+i*TAU/3;
      for(let j=0;j<(this.detail?3:2);j++){
        this.line(j===1?accent:c,a*(j ? .78 : 1.19),j ? .078 : .36,32,(p,s)=>{
          const v=base+s*4.9-j*.35,rad=r*(.73+.27*sin(s*3.7)+.08*sin(v*2)+.05*j);
          p.set(cos(v)*rad,.13+s*(1.8+.52*cos(base))+.17*j+.19*sin(v),sin(v)*rad);
        });
      }
    }
    for(let i=0;i<(this.detail?24:9);i++){
      const v=(noise(i+6)+t*.91)%1,theta=phase*.53+i*2.4;
      this.line(i%3?c:accent,a*pulse(v),.078,7,(p,s)=>{
        const angle=theta+.22*s,rad=r*(1+.14*sin(angle*3))*1.09;
        p.set(cos(angle)*rad,.12+v*2.35+.28*s,sin(angle)*rad);
      });
    }
    this.sparks(0,.32,0,(t*1.7)%1,accent,a,r,24);
  }
  wings(t,shoulder){
    // Paired pinions unfurl from the shoulder blades, then fold into the cast.
    const u=clamp((t-.12)/2.04),a=pulse(u),fan=ease(u*3.3)*(1-.66*ease((u-.85)*6.7));
    if(!a)return;
    const lift=.3*sin(6*t), fire=0xff264a;
    const x=shoulder?.x??0,y=shoulder?.y??1.76,z=(shoulder?.z??0)-.16;
    this.glow(0,1,-.42,ember,a);
    this.ring(0,.12,0,1.38*fan,gold,.85*a,t*3,.07);
    for(const sign of [-1,1]){
      const n=this.detail?10:7;
      for(let i=0;i<n;i++){
        const f=i/(n-1), length=fan*(3.25-1.5*f+.19*sin(f*5));
        const h=(1.59-3.15*f+lift+.13*sin(7*t+f*4))*fan;
        if(i%2===0)this.flare(x+sign*length,y+h,z-.65-.53*f,gold,.75*a,.27);
        for(let j=0;j<(this.detail?3:2);j++){
          this.line(j===1?gold:fire,a*(j===2 ? .7 : 1.2),[.32,.109,.057][j],22,(p,s)=>{
            const b=sin(s*Math.PI);
            const bend=b*(.57+.24*sin(6*s+t*3)-j*.14);
            p.set(x+sign*(.12+s*length+.15*b),y+s*h+bend,
              z-s*(.65+.53*f)+.26*b+.19*s*cos(t*5+f*4));
          });
        }
      }
      // Floating paired vanes break away from each wing.
      for(let i=0;i<(this.detail?15:6);i++){
        const v=(t*.77+noise(i+4))%1, f=noise(31+i);
        this.line(i%3?gold:fire,pulse(v)*a,.084,5,(p,s)=>{
          const w=v+.095*s;
          p.set(x+sign*fan*(.52+2.92*w),y+.8-2.1*f+1.08*sin(w*4+f)+.075*sin(s*3),z-.58-.7*w);
        });
      }
      this.flare(x+.45*sign,y+.24,z-.1,fire,a*.55,1.39);
    }
  }
  // Crescent centred on the authored travelling contact, with a receding wake.
  blade(x,y,z,slope,r,c,a){
    for(let i=0;i<(this.detail?4:2);i++){
      this.line(i===1?gold:c,a*(i>1 ? .6 : 1.25),[.48,.124,.22,.058][i],32,(p,s)=>{
        const q=2*s-1;
        p.set(x+q*r,y+q*slope+.06*i,z-q*q*r*.74-i*(.14+.04*sin(q*5)));
      });
    }
    this.glow(x,y,z,c,a*.82);
    this.flare(x,y,z,c,a,1.22);
    if(this.detail)for(let i=0;i<10;i++){
      const q=2*noise(i+37)-1;
      this.line(i%2?c:gold,a*.92,.063,6,(p,s)=>p.set(x+q*(r+.26*s),y+q*slope+.1*sin(s*7+i),
        z-q*q*r*.74-s*(.33+noise(i)*2.1)));
    }
  }
  lance(v,t,c,a){
    const {x,y,z}=v;
    const length=Math.min(5,Math.max(1,z));
    this.glow(x,y,z,c,a);
    this.flare(x,y,z,c,a,1.42);
    this.line(c,1.5*a,.44,10,(p,s)=>p.set(x,y,z+.47-s*length));
    for(let i=0;i<3;i++)this.line(i===2?gold:c,a,i===2 ? .09 : .24,36,(p,s)=>{
      const angle=i*TAU/3+t*16+s*9,r=.76*sin(s*2.75);
      p.set(x+r*cos(angle),y+r*sin(angle),z-s*length);
    });
    this.sparks(x,y,z,t*5%1,c,a,1.5,16);
  }
  bell(t,r,a){
    this.glow(0,1,0,gold,.7*a,r*1.34);
    this.ring(0,.1,0,r,gold,a*1.25,t*3,.03,.32);
    this.ring(0,.12,0,r*.73,ember,a,-t*3);
    for(let i=0;i<8;i++){
      const theta=i*TAU/8+t*.55,dx=cos(theta),dz=sin(theta);
      // Eight trigrams rotate independently of the rising crown.
      for(let j=0;j<3;j++){
        const split=i&(1<<j),d=r*(.8+j*.058);
        for(let k=0;k<=(split?1:0);k++)this.line(gold,a*1.05,.067,1,(p,s)=>{
          const w=r*.32*(split?(.46*s+.54*k-.5):s-.5);
          p.set(dx*d+dz*w,.105,dz*d-dx*w);
        });
      }
      this.line(gold,a*.76,.114,19,(p,s)=>{
        const v=theta+s*.42,rad=r*(.91-.15*s-.56*s**4);
        p.set(cos(v)*rad,.14+s*r*1.13,sin(v)*rad);
      });
    }
    this.ring(0,.14+r*1.13,0,.21*r,gold,a,t*4,.03,.16);
    this.sparks(0,.26,0,t*1.5%1,gold,a,r);
  }
  solar(t,a){
    // Counter-rotating solar orbits and embers before the hammer falls.
    const r=2.62*(.98+.04*sin(19*t));
    this.glow(0,1.21,0,ember,a,r*1.3);
    this.ring(0,.12,0,r,ember,a,t*3,.06,.33);
    for(let i=0;i<3;i++){
      const base=TAU*i/3+t*2.3;
      const orbit=(p,s)=>{
        const v=s*4.83+t*5, tilt=1.35*sin(v),d=r*cos(v);
        return p.set(d*cos(base)-tilt*sin(base),1.38+sin(v)*1.6,d*sin(base)+tilt*cos(base));
      };
      this.line(i?gold:ember,a,.29,36,orbit);
      const head=orbit(this.focus,.96);
      this.flare(head.x,head.y,head.z,gold,a,.86);
    }
    this.sparks(0,.15,0,t*1.4%1,ember,a,r*1.22,40);
  }
  thunder(x,z,t,seed){
    if(t<=0||t>=.55)return;
    const a=pulse(t/.55),flicker=Math.floor(t*19)+seed;
    this.glow(x,1,z,violet,a*1.5);
    this.flare(x,.36,z,violet,a,2.86);
    const bolt=(p,s)=>{
      const jitter=(noise(Math.round(s*21)+flicker)-.5)*.82*clamp(s*6);
      return p.set(x+s*.92+jitter,.09+s*7,z-jitter*.65+.33*sin(s*15));
    };
    this.line(violet,a*1.72,.68,21,bolt);
    for(let i=0;i<(this.detail?6:3);i++){
      const angle=i*2.4+seed;
      const start=(6+i*2)/21;
      const {x:bx,y:by,z:bz}=bolt(this.focus,start);
      this.line(i%2?ice:violet,a,.173,11,(p,s)=>{
        const jitter=(noise(i*47+Math.round(s*11)+flicker)-.5)*s;
        p.set(bx+cos(angle)*2.15*s+jitter,by*(1-s)+.14*s,bz+sin(angle)*2.15*s-jitter);
      });
    }
    this.ring(x,.15,z,1.55*ease(t*2.4),violet,a,t*5,.09,.31);
    this.sparks(x,.28,z,t/.55,ice,1,2);
  }
  charge(t,c){
    const a=pulse(t);
    if(!a)return;
    this.glow(0,1,.48,c,a*.65);
    for(let i=0;i<6;i++)this.line(c,a*.91,.12,19,(p,s)=>{
      const v=i*TAU/6+3*t+2*s,d=(1-s)*(2.2-t);
      p.set(cos(v)*d,.1+1.46*s,sin(v)*d+.55);
    });
  }
  accent(e,t){
    const {style,color}=strokes.get(e.brushPose.id);
    e.brushHits.forEach((when,i)=>{
      const u=(t-when)/(style==='crush' ? .46 : .32),a=pulse(u);
      if(!a)return;
      if(style==='crush'){
        this.ring(0,.14,1.85,1.48*ease(u),color,a,2*u,.12);
        this.sparks(0,.17,1.85,u,color,a,1.45,14);
      }else if(style==='thrust'){
        this.line(color,a,.21,9,(p,s)=>p.set(0,1.16+.19*s,.5+2*u+2.3*s));
      }else if(e.tipPath.length>=3){
        const path=e.tipPath;
        const tip=this.focus.copy(path.at(-1).point).applyMatrix4(this.inverse);
        this.line(color,1.23*a,.29,2*(path.length-1),(p,s)=>{
          const f=s*(path.length-1),k=Math.min(Math.floor(f),path.length-2);
          p.copy(path[k].point).lerp(path[k+1].point,f-k).applyMatrix4(this.inverse);
        });
        this.flare(tip.x,tip.y,tip.z,color,a,.43);
        this.glow(tip.x,tip.y,tip.z,color,.48*a,1.7);
        return;
      }else{
        const sign=(e.brushPose.id+i)%2?1:-1;
        for(let j=0;j<(this.detail?2:1);j++)this.line(color,a*.94,j ? .044 : .21,19,(p,s)=>{
          const theta=sign*((s+u)*1.94-1.85),d=1.72+.2*s-.15*j;
          p.set(sin(theta)*d,1.48-.74*s+.28*u+j*.17,cos(theta)*d);
        });
      }
      this.glow(0,1,1.55,color,.46*a,1.7);
    });
  }
  paint(e,t){
    if(!e.replaced)return this.accent(e,t);
    // POS links each own an independent EF clock. A retired wind-up can
    // finish fading, but may never fire a new impact after interruption.
    const fired=start=>e.live||e.retiredAt>=start;
    const id=e.brushPose.id;
    switch(id){
      case 367: // 爆气
        this.blast(0,0,t/RAGE_BURST.effectTime,RAGE_BURST.radius,red);
        break;
      case 368: this.wings(t,e.shoulder);break; // 凤凰羽
      case 369:
      case 560: { // 凤凰羽 / 血残气丧
        const phoenix=id===369;
        for(let i=0;i<2;i++){
          const start=phoenix ? .04 : (i ? .737 : .37);
          const v=this.anchor(e,'AttackWave0'+(i+1));
          if(v&&fired(start))this.blade(v.x,v.y,v.z,(i?-1:1)*(phoenix?1.75:.8),
            phoenix?2.35:2.02,phoenix?ember:red,pulse((t-start)/(phoenix ? .47 : .27)));
        }
        if(phoenix){
          const v=this.anchor(e,'AttackWaveBox');
          if(v&&fired(.044))this.flare(v.x,v.y,v.z,gold,pulse((t-.044)/.46),1.84);
          this.sparks(0,1.25,1,t*1.65,gold,1,2.8);
        }
        break;
      }
      case 561: // 凤凰雏
        this.charge(t*4,ember);
        for(let i=0;i<3;i++){
          const start=.27+i*.267,u=(t-start)/.32;
          if(!fired(start)||!pulse(u))continue;
          this.ring(0,1.32+.35*i-.46*u,0,1.52+u,gold,pulse(u),t*11,i%2 ? .71 : -.71,.37);
          this.sparks(0,1.3,.64,u,ember,1,2.1,14);
        }
        break;
      case 293: // 万圣龙王破
        if(t<3.44)this.vortex(t,2.43*(.45+.55*ease(t*2.8)),jade,ice,Math.min(1,t*12,(3.44-t)*5));
        break;
      case 294: {
        if(t<.34)this.vortex(t,2.33-t*4,jade,gold,1-t/.34);
        const v=this.anchor(e,'AttackShock');
        if(v&&fired(.237)){
          const u=(t-.2367)/.77;
          v.z+=6*ease(u*1.64);
          this.lance(v,t,jade,pulse(u));
        }
        break;
      }
      case 562: this.vortex(t,1.4+ease(t),ice,jade,pulse((t-.16)/.75));break;
      case 563: {
        const v=this.anchor(e,'AttackBox');
        if(v&&fired(.577))this.blade(v.x,v.y,v.z,1.28,.54,jade,pulse((t-.577)/.165));
        if(fired(.72))this.blast(0,4.8,(t-.72)/.61,3.2,ice);
        break;
      }
      case 416: // 虎啸波
      case 571: {
        const tiger=id===416,c=tiger?gold:jade,start=tiger?1.04:.646;
        this.charge(t/start,c);
        const v=this.anchor(e,tiger?'AttackBox':'AttackWave02');
        if(v&&fired(start))this.lance(v,t,c,pulse((t-start)/(tiger ? .47 : .23)));
        break;
      }
      case 325: // 俯爆压头灯
        this.charge(t/2,gold);
        this.hammerPulses(e,t);
        if(t>1.8&&t<5.38&&fired(1.8))this.solar(t,clamp((t-1.8)*4));
        break;
      case 326: {
        if(t<1.1)this.solar(t+5.3,clamp((1.1-t)*4));
        this.hammerSlam(e,t);
        break;
      }
      case 327: // Falling hammer
        for(let i=0;i<8;i++)this.line(i%2?gold:ember,pulse(t/.63),.19,17,(p,s)=>{
          const angle=i*TAU/8+t*4+s,r=.51+1.41*s;
          p.set(cos(angle)*r,.25+5*s,sin(angle)*r);
        });
        break;
      case 328: // Ground contact and receding embers
        this.blast(0,0,t/.91,4.8,gold);
        if(t<.83)this.shockwave(e,0,.09,0,8.8*(1-(1-t/.83)**2),t*4,pulse(t/.83),.91,ember);
        this.sparks(0,.16,0,t/1.77,ember,.94,4.2,36);
        break;
      case 567: this.bell(t,2.08*ease(t*3.6),pulse(t/1.13));break; // 金钟罩
      case 566: // 焚雷震八方
        this.charge(t/.79,ember);
        for(let i=0;i<3;i++){
          const start=.773+i*.096;
          if(t>start&&fired(start)){
            const u=(t-start)/(.51+i*.11);
            const ball=e.names.get('attackball0'+(i+1));
            const center=this.anchor(e,'AttackBall0'+(i+1));
            if(center&&ball){
              const radius=ball.source.dimensions[0]*.08*ball.key[8];
              this.shockwave(e,center.x,.1,center.z,radius,2*i+u,pulse(u)*.8,.68,i===1?gold:ember);
            }
            if(i===2)this.blast(0,2.4,u,4.4,ember);
            else this.ring(0,.1+u*(1+i),2.4,(2.2+i)*ease(u),gold,pulse(u),t*5,.14,.33);
          }
        }
        break;
      case 565: { // 雷斩
        this.charge(t/.82,violet);
        if(fired(.8))this.blade(0,1.92,3.6,1.95,.55,ice,pulse((t-.8)/.24));
        for(let i=0;i<3;i++){
          const v=this.anchor(e,'AttackLight0'+(i+1)),start=[.907,1.013,1.14][i];
          if(v&&fired(start))this.thunder(v.x,v.z,(t-start)*1.65,i*7);
        }
        break;
      }
      case 331: this.thunder(0,3.4,t,37);break;
    }
  }
}
