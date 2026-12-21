// A single translucent batch for brush strokes. All paths are in metres in the
// caster's X/right, Y/up, Z/forward frame. The middle of each brush stroke
// stays sharp; the broad luminous skirts share its silhouette and depth test.
import { attackMatrix, nativeEffectBounds } from './native-effect-contacts.js';
import { SNOW_POSE, SNOW_FADE_FRAME, snowTravel } from './sword-snow.js';
import { PhoenixSpirit } from './phoenix-spirit.js';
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
const swordArts = new Map([[267,.37],[268,.66],[275,.49],[276,.31],[277,.35]]);
const swordCuts = new Map([
  [260,ice],[261,jade],[262,jade],[263,0x64eaff],[264,0xffcc71],
  [266,0xff8054],[269,gold],[270,ice],[272,0x91edff],[273,jade],[274,0x9ebaff]
]);
const swordBasics = new Set([...swordCuts.keys(),265,271,340,341,342]);
const swordLights = new Set([...swordBasics,...swordArts.keys(),SNOW_POSE,368,369,560,561]);
const replacements = new Set([...swordLights,293,294,325,326,327,328,367,416,562,563,565,566,567,571,331]);
// Other moves keep their original effects and receive a short accent per hit.
const strokes = new Map();
for (const [ids,style,color] of [
  [[279,280,281,286],'thrust',ice],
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
      vec3 jian(float x,float y){
        float edge=.168-.063*y-.117*smoothstep(.78,.975,y);
        float blade=max(x-edge,max(.295-y,y-.975)*3.);
        float guard=max(x-.64,abs(y-.286-.051*x*x*2.)*4.-.083);
        float grip=max(x-.082,abs(y-.189)*3.-.29);
        float pommel=x+abs(y-.081)*3.-.15;
        float d=min(min(blade,guard),min(grip,pommel));
        float body=1.-smoothstep(-.018,.029,d);
        float spine=exp(-x*30.)*step(.3,y);
        float halo=exp(-max(0.,d)*5.);
        return vec3(body,spine,halo)*smoothstep(.0,.04,y)*(1.-smoothstep(.96,1.,y));
      }
      varying vec4 ink;
      varying vec2 st;
      void main(){
        // Below the brush atlas: a luminous double-edged jian silhouette.
        if(st.y < -1.5) {
          float x=abs(st.x), y=st.y+3.;
          vec3 mask=jian(x,y);
          float body=mask.x,spine=mask.y,halo=mask.z;
          vec3 hue=mix(ink.rgb,vec3(1.,.99,.86),.36*body+.62*spine);
          gl_FragColor=vec4(hue,ink.a*(.24*halo+.76*body));
        } else if(st.y>1.5) {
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
    this.phoenix=new PhoenixSpirit(scene);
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
    this.sweep=[];
    this.path=Array.from({length:65},()=>new THREE.Vector3());
    this.setQuality('high');this.clear();scene.add(this.mesh,this.light);
  }
  setQuality(quality){this.low=quality==='low';this.light.visible=!this.low;}
  clear(){
    this.auras.clear();this.phoenix.clear();
    this.count=0;this.n=0;this.peak=0;this.light.intensity=0;
    this.geometry.setDrawRange(0,0);this.mesh.visible=false;
  }
  dispose(){this.clear();this.auras.dispose();this.phoenix.dispose();this.mesh.removeFromParent();this.light.removeFromParent();this.geometry.dispose();this.mesh.material.dispose();}
  setup(effect,pose){
    if(!replacements.has(pose?.id)&&!strokes.has(pose?.id))return;
    if(effect.id!=='pos'+(pose.id===567?489:pose.id))return;
    effect.brushPose=pose;
    effect.brushTransform=new THREE.Matrix4();
    effect.brushHits=[];
    effect.tipPath=[];
    effect.swordLight=swordLights.has(pose.id);
    // Keep the original graph and its attack anchors intact for both visual
    // attachment and gameplay. Replaced meshes are never submitted to WebGL.
    effect.replaced=replacements.has(pose.id);
  }
  sample(effect,state){
    // The animation clock can change speed independently of the effect clock.
    if(effect?.brushPose?.id===560){
      effect.waveFrame=state.blend||state.pose?.id!==560 ? undefined : state.frame;
    }
    if(!effect?.brushPose||effect.brushPose.id!==state.pose?.id||state.blend)return;
    effect.actor.root.updateWorldMatrix(true,false);
    effect.brushTransform.copy(effect.actor.root.matrixWorld);
    if(effect.brushPose.id===368){
      const m=effect.actor.character.getVisualAttachmentMatrix?.('bau_Head',this.socket);
      if(m){
        effect.phoenixHead??=new THREE.Vector3();
        effect.phoenixHead.setFromMatrixPosition(m).applyMatrix4(this.inverse.copy(effect.brushTransform).invert());
      }
    }
    const id=effect.brushPose.id;
    if(effect.replaced&&!swordArts.has(id)&&!swordBasics.has(id))return;
    // All three air attacks hold the first frame of their follow-up
    // until ground contact. Don't release the ripple during that hold.
    if(id>=340&&id<=342){
      if(state.frame>state.pose.start)effect.landedAt??=effect.time;
      return;
    }
    const trackCut=swordCuts.has(id)||id===267||id===268||id===276;
    // Track the actual blade across simulation ticks, even on a slow display.
    // Skip dedicated skin effects and never bridge a teleport or a new cast.
    const model=effect.actor.weaponModel;
    if(id===269||id===274){
      // 烛举焰残 strikes with the left heel. 燕双飞 alternates feet;
      // don't join the two paths or follow the inactive sword.
      effect.footPaths??=[[],[]];
      effect.brushPose.attacks.forEach(({start,bones},i)=>{
        const path=effect.footPaths[i];
        if(state.frame<start-4||state.frame>start+6||(path.length&&effect.time-path.at(-1).time<1/90))return;
        const foot=bones.find(b=>b.endsWith(' Foot'))?.replaceAll(' ','_');
        const m=foot&&effect.actor.character.getVisualAttachmentMatrix?.(foot,this.socket);
        if(!m)return;
        const point=new THREE.Vector3().setFromMatrixPosition(m);
        if(path.length&&point.distanceToSquared(path.at(-1).point)>9)path.length=0;
        path.push({point,time:effect.time});
      });
    }else if(model&&(trackCut||(
      model.visible&&!model.userData?.frozen&&!model.userData?.butterflyBlade?.polishedFbx&&
      strokes.get(id)?.style==='cut'))){
      const sockets=resolveWeaponSockets(effect.manifest,model.name,effect.actor);
      const end=sockets?.d_wpnre||sockets?.d_wpnle;
      const path=effect.tipPath;
      if(end?.position&&(!path.length||effect.time-path.at(-1).time>=1/90)){
        model.updateWorldMatrix(true,false);
        const point=new THREE.Vector3(...end.position).applyMatrix4(nativeToModel).applyMatrix4(model.matrixWorld);
        if(path.length&&point.distanceToSquared(path.at(-1).point)>9)path.length=0;
        while(path.length&&effect.time-path[0].time>(trackCut ? .72 : .17))path.shift();
        path.push({point,time:effect.time});
      }
    }
    effect.brushPose.attacks?.forEach(({start},i)=>{
      if(effect.brushHits[i]!=null)return;
      const range=state.frameIntervals?.find(r=>r.from<=start&&r.to>=start&&r.to>r.from);
      if(range)effect.brushHits[i]=effect.time-(range.to-start)/(range.to-range.from)*((range.timeTo-range.timeFrom)||0);
      else if(effect.replaced&&!state.frameIntervals?.length&&state.frame>=start)
        effect.brushHits[i]=effect.time-(state.frame-start)/(effect.actor.combat?.fps||30);
    });
  }
  update(effects,camera){
    this.clear();
    let casters=0;
    for(const e of effects)if((e.brushPose?.id===368||e.brushPose?.id===369)&&e.live)casters++;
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
      if(e.brushPose.id===368&&e.live)this.phoenix.add(e,this.world,camera,this.gain,casters);
      this.paint(e,e.time,camera,casters);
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
  // The two original cylinders set the formation's radius and lifetime.
  // Individual blades share the brush batch and face out along the ring.
  swordFormation(e,t){
    const inner=e.names.get('cylinder_11')?.source;
    const outer=e.names.get('cylinder_12')?.source;
    if(!inner||!outer)return;
    const start=inner.keys[0][0],end=outer.keys.at(-1)[0];
    if(t<=start||t>=end||(!e.live&&e.retiredAt<start))return;
    const fade=clamp((end-t)/.55),rise=clamp((t-start)/.63);
    const a=rise*rise*(3-2*rise)*fade*fade*(3-2*fade);
    const phase=(t-start)*1.23,r=inner.dimensions[0]*.08+.19*rise;
    const amber=0xffbe6c,peach=0xff866c;
    this.glow(0,.72,0,peach,.45*a,2.9);
    this.ring(0,.085,0,r-.22,peach,a,-phase,0,.13);
    this.ring(0,.088,0,r+.23,amber,1.19*a,phase,0,.19);
    const count=12;
    for(let i=0;i<count;i++){
      const angle=i*TAU/count+phase,dx=cos(angle),dz=sin(angle);
      const light=.81+.19*cos(3*angle+t*2);
      const h=(i%2?1.12:1.44)*(.69+.31*rise),y=.12+.052*sin(t*4+i*TAU/3);
      if(this.count+4>this.xyz.count)return;
      // Turn slightly toward the viewer so the edge-on swords stay legible.
      let sx=-dz,sz=dx;
      const viewLength=Math.hypot(this.eye.x,this.eye.z)||1;
      const facing=(sx*this.eye.z-sz*this.eye.x)/viewLength;
      // A continuous tangent bias keeps the guard from flipping at the sides.
      sx=.56*facing*sx+this.eye.z/viewLength;
      sz=.56*facing*sz-this.eye.x/viewLength;
      const w=.396/(Math.hypot(sx,sz)||1);
      for(const v of [0,1])for(const u of [-1,1]){
        const radius=r+.16*v;
        this.vertex(dx*radius+sx*w*u,y+v*h,dz*radius+sz*w*u,u,v-3,
          i%2?peach:amber,a*light);
      }
      this.join();
      this.line(amber,.96*a,.075,4,(p,s)=>{
        const d=r-.35+.66*s;
        p.set(d*dx,.104,d*dz);
      });
      if(this.detail){
        this.flare(dx*r,y+h*.29,dz*r,amber,.38*a*light,.34);
        this.line(peach,.68*a,.062,12,(p,s)=>{
          const v=angle-s*.43;
          p.set(r*cos(v),y+.22*h-.13*s,r*sin(v));
        });
      }
    }
  }
  // Project the same oriented volume used for contact onto the caster's
  // right and forward axes, including scale and rotation inherited from EF.
  waveBounds(e,node){
    const matrix=attackMatrix(e,node);
    const bounds=nativeEffectBounds(node.source);
    if(!matrix||!bounds)return null;
    const local=this.socket.multiplyMatrices(this.inverse,matrix);
    const {center,half}=bounds;
    center.applyMatrix4(local);
    const m=local.elements;
    const span=axis=>Math.abs(m[axis])*half.x+Math.abs(m[axis+4])*half.y+Math.abs(m[axis+8])*half.z;
    const depth=span(2);
    return {center,depth,width:span(0),front:center.z+depth};
  }
  // 血残气丧 has two independent PLANE contacts. The EF tracks outlive
  // their POS attack frames, so neither clock alone defines a live blade.
  twinSwordWave(e,t){
    if(!e.live||!Number.isFinite(e.waveFrame))return;
    for(let i=0;i<2;i++){
      const hit=e.brushPose.attacks[i],node=e.names.get('attackwave0'+(i+1));
      if(!hit?.bones.includes('effect')||!node)continue;
      const keys=node.source.keys;
      if(t<keys[0][0]||t>keys.at(-1)[0]||e.waveFrame<hit.start||e.waveFrame>hit.end+1)continue;
      const bounds=this.waveBounds(e,node);
      if(!bounds)continue;
      const {center,depth,width,front}=bounds;
      const color=i?0x06baff:0xff3212,light=i?0x8bfffe:0xffbc43;
      const u=clamp((e.waveFrame-hit.start)/(hit.end+1-hit.start));
      const gain=.86+.23*sin(Math.PI*u);
      const tilt=(i?1:-1)*width*.235;
      const thickness=Math.min(.62,depth*.63);
      // The bright apex touches the forward support plane. Both tips
      // reach the lateral limits. Fine traces trail inside that envelope.
      const point=(p,q,lag)=>p.set(center.x+width*q,center.y+tilt*q,
        front-depth*(1.12*q*q+lag*(1-.52*q*q)));
      this.line(color,1.34*gain,thickness,48,(p,s)=>point(p,2*s-1,0));
      this.line(light,.99*gain,thickness*.21,48,(p,s)=>point(p,2*s-1,.086));
      this.line(color,.65*gain,thickness*.61,48,(p,s)=>point(p,2*s-1,.39));
      if(this.detail){
        for(let k=0;k<14;k++){
          const q=noise(k+19)*1.88-.94;
          const lag=.48+noise(k+4)*1.08;
          this.line(k%3?color:light,.88*gain,thickness*.13,8,(p,s)=>
            point(p,q*(1-.13*s),.08+s*lag));
        }
      }
      this.glow(center.x,center.y,front,color,.81*gain,Math.min(3.1,width));
      this.flare(center.x,center.y,front,light,.84*gain,thickness*2.12);
    }
  }
  // 凤凰雏: three silk crescents follow the attack volumes. Keep the
  // centre clear so the footwork reads against the rising, wider arcs.
  phoenixDance(e,t){
    if(!e.live)return;
    const spin=t-.07;
    if(spin>0&&spin<1)this.ring(0,.11,0,.74+.51*spin,0xffac86,.39*sin(Math.PI*spin),-spin*7,.08,.14);
    for(let i=0;i<3;i++){
      const node=e.names.get('attackslash0'+(i+1));
      if(!node)continue;
      const keys=node.source.keys,start=keys[0][0],end=keys.at(-1)[0];
      if(t<start||t>=end)continue;
      const matrix=effectNodeMatrix(e,node);
      if(!matrix)continue;
      const local=this.socket.multiplyMatrices(this.inverse,matrix);
      const u=(t-start)/(end-start),a=sin(u*Math.PI);
      const radius=node.source.dimensions[0];
      const edge=(p,s,r)=>{
        const angle=(i%2?-1:1)*((s-.5)*3.7+(u-.5)*2.4)-i*1.26;
        const v=p.set(radius*r*cos(angle),radius*r*sin(angle),0).applyMatrix4(local);
        v.y+=.13*sin(s*4+u*3);
        return v;
      };
      const color=i===1?0xff98ab:0xff835f;
      this.line(color,.54*a,.32,40,(p,s)=>edge(p,s,.94));
      this.line(0xffda9d,.69*a,.068,40,(p,s)=>edge(p,s,1));
      if(this.detail){
        this.line(color,.45*a,.056,36,(p,s)=>edge(p,s,.78+.12*s));
        for(let j=0;j<6;j++)this.line(0xffbe94,.68*a,.042,5,(p,s)=>
          edge(p,.1+j*.132+.079*s,1.05+.19*noise(j+5*i)+.12*u));
      }
    }
  }
  snowSword(e,t){
    if(!e.live)return;
    const f=t*30, frost=0x87cbff,white=0xe2f7ff;
    // Fine edge and broad translucent wash follow the same moving cut.
    const silk=(a,w,path)=>{
      this.line(frost,.49*a,w,38,path);
      this.line(white,.91*a,w*.19,38,path);
    };
    // Draw the opening glint at the real grip.
    if(f<20){
      const m=e.actor.character.getVisualAttachmentMatrix?.('d_wpnR',this.socket);
      const p=m?this.focus.setFromMatrixPosition(m).applyMatrix4(this.inverse):this.focus.set(-.65,1.5,.5);
      const u=f/20,a=sin(Math.PI*u);
      this.flare(p.x,p.y,p.z,white,a*.92,.96);
      this.line(white,a,.048,12,(v,s)=>v.set(p.x+3.5*(s-.5),p.y,p.z));
      this.sparks(p.x,p.y,p.z,u,frost,.55,1.4,18);
    }
    // Flash step, with a tapering trace back toward the take-off point.
    if(f>=19&&f<35){
      const u=(f-19)/16,a=pulse(u),d=snowTravel(f);
      this.flare(0,1.42,0,white,.7*a,1.94);
      this.pool(0,.075,-d,2.7,frost,.54*a);
      for(const side of [-1,1]){
        silk(a*.64,.42,(p,s)=>{
          const phi=s*3.61+u*3.6;
          p.set(side*sin(phi)*(.4+s),.14+3.9*s,cos(phi)-d*(1-s));
        });
      }
      this.glow(0,.46,0,frost,a,2.85);
      for(let i=0;i<(this.detail?13:6);i++){
        const angle=i*2.4+u*4;
        this.line(i%3?frost:white,a*(.43+.42*noise(i)),.08+.18*noise(i+7),18,(p,s)=>{
          const r=(.4+noise(i+14))*(1-.55*s);
          p.set(r*cos(angle+s*1.4),1.37+r*sin(angle+s*1.4),.63-s*(d+.91));
        });
      }
      this.sparks(0,.44,-d,u,white,.87,2.4);
    }
    // Returning stroke sweeps up into a vertical hoop, then breaks open.
    if(f>=30&&f<46){
      const u=(f-30)/16,a=sin(Math.PI*u)**.6;
      for(let i=0;i<2;i++)silk(a*(i?.58:1),.58,(p,s)=>{
        const v=2.1+u*6.3-s*(1.16+u*3.36)+i*2.87;
        const r=1.78+.84*sin(u*Math.PI)+.17*i+.41*s;
        p.set(cos(v)*r+.6*(1-u),2.1+sin(v)*r,.65+1.17*cos(v)+s*2.8);
      });
      this.ring(0,.1,1,1.1+1.9*u,frost,.54*a,u*4,.19,.21);
      this.sparks(0,.27,1.2,u,white,.65,3.4);
    }
    // Crossed domes crest on frames 49–52, then shatter into snow.
    if(f>=46&&f<66){
      const u=(f-46)/20,a=clamp((f-46)/3)*clamp((57-f)/5);
      const z=this.anchor(e,'AttackSnow')?.z??5.2;
      this.pool(0,.08,z,6.5,frost,.32*pulse(u));
      this.glow(0,.84,z,white,.78*a,5.2);
      this.ring(0,.12,z,2.6+2.35*ease(u*2),white,.76*pulse(u),u*4,0,.22);
      if(a>0)for(let i=0;i<(this.detail?6:4);i++){
        // Tilt each sweep about its own chord. The crests pass one
        // another rather than all converging on a single bright pole.
        const side=i%2?1:-1,phi=side*(.38+.39*Math.floor(i/2))+.54*u;
        const radius=4.95-.17*i;
        const tilt=[.94,.82,-.48,-.59,.72,-.93][i];
        const delay=.39*i,head=clamp((f-46-delay)/3.8),tail=clamp((f-50-delay)/6);
        const arc=(p,s,offset)=>{
          const v=Math.PI*(tail+(head-tail)*s);
          const rise=sin(v),lateral=side*cos(v)*radius;
          const twist=rise*radius*sin(tilt)+offset+.38*sin(2*v+i)*rise;
          p.set(lateral*cos(phi)-twist*sin(phi),.16+rise*(radius*cos(tilt)+.72+.54*offset),
            z+lateral*sin(phi)+twist*cos(phi));
        };
        silk(a,.88,(p,s)=>arc(p,s,0));
        if(this.detail)for(let j=1;j<=4;j++)
          this.line(white,.41*a,.04+.043*noise(i+j),32,(p,s)=>arc(p,s,.089*j+.12*sin(8*s+i+j)));
      }
      this.sparks(0,1.4,z,u,white,.95,5.1,50);
    }
    if(f>=54&&f<SNOW_FADE_FRAME){
      const u=(f-54)/(SNOW_FADE_FRAME-54);
      this.glow(0,.44,0,0xff244b,.64*pulse(u),2.1);
      this.sparks(0,.32,0,u,0xff657b,.47,1.1,12);
    }
  }
  phoenixWave(e,t,camera,casters){
    const box=e.names.get('attackwavebox');
    if(!box)return;
    const keys=box.source.keys,start=keys[0][0],end=keys.at(-1)[0];
    if(t>end+.15||(!e.live&&e.retiredAt<start))return;
    const bounds=this.waveBounds(e,box);
    if(!bounds)return;
    const {center,depth,width,front}=bounds;
    const a=clamp(.42+(t-start)*24)*clamp(1-(t-end)/.15);
    const progress=clamp((t-start)/(end-start));
    const height=center.y-.61;
    if(e.live)this.phoenix.add(e,this.world,camera,this.gain,casters,{front,height,start,end});
    if(t<start)return;
    for(let i=0;i<2;i++){
      const sign=i?-1:1,c=i?0xff785b:0xffb74f;
      // Preserve the near sweep of each attack plane as the tail of its
      // own crescent. The two bright centres share the box's leading edge.
      const node=e.names.get('attackwave0'+(i+1));
      const plane=node&&effectNodeMatrix(e,node);
      const rear=plane?this.focus.setFromMatrixPosition(plane).applyMatrix4(this.inverse).z:front-depth;
      const reach=Math.max(0,front-rear);
      const tilt=sign*(1.38+1.54*progress);
      for(let j=0;j<(this.detail?4:2);j++){
        const offset=[0,.32,.86,1.49][j];
        this.line(j===1?0xffefc2:c,a*[1.35,1.04,.71,.46][j],[.78,.17,.38,.1][j],48,(p,s)=>{
          const q=2*s-1;
          p.set(center.x+q*width,height+q*tilt+.09*j,
            front-q*q*reach*.32-offset*(1-q*q));
        });
      }
      // Breaking streaks follow each blade back toward the moving plane.
      // Stagger the fragments so they never form a solid wall across the view.
      const trails=this.detail?19:8;
      for(let k=0;k<trails;k++){
        const seed=i*trails+k, q=noise(seed+21)*2-1;
        const travel=(progress*2+noise(seed+47))%1;
        const fade=a*(1-travel)*(.44+.68*noise(seed));
        this.line(c,fade,.075+.11*noise(seed+6),8,(p,s)=>{
          const f=travel+(.12+.33*noise(seed+8))*s*(1-travel);
          const d=reach*(.32*q*q+f*(1-.32*q*q));
          p.set(center.x+width*q*(1-.58*f),height+q*tilt*(1-f)+.29*sin(4*f+seed),front-d);
        });
      }
      if(plane&&t<=node.source.keys.at(-1)[0]){
        const v=this.focus;
        this.line(c,a*.59*(1-progress),.32,28,(p,s)=>{
          const q=2*s-1;
          p.set(v.x+q*width*.68,v.y+q*tilt*.73,rear-.92*q*q);
        });
      }
    }
    this.glow(center.x,height,front,ember,a,3.2);
    this.flare(center.x,height,front,gold,a,2.36);
    this.sparks(0,1.25,1,t*1.65,gold,1,2.8);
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
  // Slice the measured tip track by attack window. A late render may see
  // several strokes together, but no line connects two separate cuts.
  swordCut(e,u,start,life,c,path=e.tipPath){
    const a=pulse(u), autumn=e.brushPose.id===276;
    const points=this.sweep;
    points.length=0;
    for(const sample of path){
      if(sample.time<start-(e.footPaths ? .12 : .036)||sample.time>start+life*.58)continue;
      if(!points.length||points.at(-1).distanceToSquared(sample.point)>.018)points.push(sample.point);
    }
    const n=points.length;
    if(n<3)return false;
    // Quadratic B-spline across measured samples. The original poses advance
    // in discrete frames and straight joins would make a polygon at speed.
    for(let j=0;j<(this.detail?3:2);j++){
      const offset=.077*j+.096*u;
      this.line(j===1?0xffed9b:c,a*(j===0?1.28:.76),j===0 ? .34 : .072,Math.min(52,n*4),(p,s)=>{
        const at=s*n, k=Math.min(n-1,Math.floor(at)),f=at-k;
        const left=.5*(1-f)**2,right=.5*f*f;
        p.copy(points[k]).multiplyScalar(1-left-right)
          .addScaledVector(points[Math.max(k-1,0)],left)
          .addScaledVector(points[Math.min(k+1,n-1)],right).applyMatrix4(this.inverse);
        p.set(p.x*(1+offset),p.y+offset*(autumn?1:-1),p.z*(1+offset));
      });
    }
    return true;
  }
  leaves(u,seed,c,autumn){
    const count=this.detail?19:8;
    for(let k=0;k<count;k++){
      const m=k+seed*13, age=u-.18*noise(m+7);
      if(age<0||age>=1)continue;
      const angle=k*2.4+seed+age*2.8;
      const reach=.6+noise(m)*1.55, height=.62+noise(31+m)*1.49;
      this.line(k%3?c:0xffdf72,1.42*pulse(age),.103+.084*noise(m+4),6,(p,s)=>{
        const v=age+.127*s,theta=angle+.28*s,r=.84+reach*v;
        p.set(r*cos(theta),.43+height*v+.58*sin(v*Math.PI)+.069*sin(s*Math.PI),
          (autumn?1.65:0)+r*sin(theta)*(autumn ? .48:1));
      });
    }
  }
  swordArt(e,t){
    const id=e.brushPose.id;
    // Light gathers at the hand before the first thrust.
    if(e.live&&(id===275||id===277)&&!e.brushHits.length){
      const c=id===275?gold:ice;
      this.charge((t-(id===275?0:.35))/(id===275 ? .45:.57),c);
    }
    const life=swordArts.get(id);
    if(id===277&&e.brushHits[0]!=null){
      // The rain continues between thrusts, while individual needles fire
      // only when their own attack window is crossed.
      const rain=pulse((t-e.brushHits[0])/1.75);
      for(let j=0;j<(this.detail?36:16);j++){
        const v=(t*2.6+noise(j*13))%1;
        const x=noise(j+41)*4.2-2.1,h=4.1-v*4.35;
        this.line(0x75cfff,rain*pulse(v)*1.18,.063,3,(p,s)=>
          p.set(x-.08*s,h-.78*s,.31+noise(j+8)*3.15+.44*s));
      }
    }
    e.brushHits.forEach((when,i)=>{
      const u=(t-when)/life,a=pulse(u);
      if(!a)return;
      if(id===267||id===268){
        // 残泉回春 → 风残草尽. Two spring cuts feed the airborne whirl.
        const spin=id===268,c=spin?0x58ff8a:jade;
        this.swordCut(e,u,when,life,c);
        if(spin){
          for(let j=0;j<3;j++){
            const base=j*TAU/3+u*5;
            this.line(j===0?gold:jade,a,j===0 ? .093:.34,36,(p,s)=>{
              const theta=base+s*3.58,r=1.15+u*1.22+s*.38;
              p.set(cos(theta)*r,.14+1.84*s+.41*sin(theta),sin(theta)*r);
            });
          }
          this.leaves(u,i,c,false);
        }else{
          this.ring(0,.15,0,.68+1.14*ease(u),c,a*.76,t*4,.09);
          this.sparks(0,.18,0,u,c,.9,1.88,15);
        }
        this.glow(0,1,0,c,a*.67,2.45);
      }else if(id===275){
        // 忌夏日. Sun disk at the point of the extended blade.
        const z=1.42+1.84*ease(u*2),y=1.84;
        this.glow(0,y,z,ember,a,2.32);
        for(let k=0;k<12;k++){
          const theta=k*TAU/12+.68*u;
          this.line(k%2?gold:ember,a,.083,7,(p,s)=>{
            const r=.32+(.55+.31*noise(k))*s+.47*u;
            p.set(r*cos(theta),y+r*sin(theta),z-.45*s);
          });
        }
        this.flare(0,y,z,gold,a*1.28,1.21);
        this.line(gold,a*1.35,.36,12,(p,s)=>p.set(.11,y-.21*s,z+.61-s*2.32));
        for(let j=0;j<3;j++){
          this.line(j===1?gold:ember,a*1.14,j===1 ? .12:.26,26,(p,s)=>{
            const theta=j*TAU/3+u*4+s*2.81,r=(.42+.52*u)*(.78+.3*s);
            p.set(cos(theta)*r,y+sin(theta)*r,z-.47+.53*s);
          });
        }
        this.sparks(.1,y,z,u,gold,1,1.51,22);
      }else if(id===276){
        // 忌秋风. Six alternating rising strokes, amber and russet.
        const sign=i%2?-1:1;
        this.swordCut(e,u,when,life,ember);
        this.line(gold,a,.189,24,(p,s)=>{
          const q=s*2-1;
          p.set(sign*1.72*q,1.95+q*1.17+u*.43,2.35-1.47*q*q+.36*u);
        });
        this.leaves(u,i,ember,true);
        this.glow(.47*sign,1.4,1.64,ember,.45*a);
      }else{
        // 忌冬雨. Each actual thrust launches a short burst of ice needles.
        const y=[2,2.08,1.94,1.46,1.7][i]??1.8, z=1.66+1.56*ease(u*2);
        this.flare(.12,y,z,ice,a,1.02);
        this.glow(.12,y,z,ice,.67*a,2);
        this.sparks(.12,y,z,u,ice,.94,1.09,12);
        const count=this.detail?8:5;
        for(let j=0;j<count;j++){
          const theta=j*2.4+i, reach=j ? .52+noise(i*9+j)*.64:0;
          const x=.12+reach*cos(theta),dy=reach*sin(theta);
          this.line(j%2?0xbdfaff:ice,a*(j ? .95:1.55),j ? .12:.37,9,(p,s)=>{
            const r=.43+.58*s;
            p.set(x*r,y+dy*r+.5*(1-s)-u*.4,z-2.13+s*3.04-.65*reach);
          });
        }
      }
    });
  }
  swordBasic(e,t){
    const id=e.brushPose.id;
    if(id===340||id===341){
      if(e.landedAt==null)return;
      const u=(t-e.landedAt)/.24,sign=id===340?1:-1;
      if(u>=1)return;
      this.ring(0,.08,0,.28+.64*ease(u),id===340?ice:jade,.66*pulse(u),sign*u*2,.036,.13);
      return;
    }
    if(id===265||id===342){
      // Fold the air cut into a point, then release one ripple on landing.
      const falling=id===342, u=falling ? (e.landedAt==null ? 0 : (t-e.landedAt)/.38) : clamp(t/.26);
      const a=falling?clamp(1-3*u):sin(u*1.57);
      if(a>0)for(const side of [-1,1])this.line(ice,.83*a,.15,23,(p,s)=>{
        const v=falling?s:s*u;
        p.set(side*(1-v)*(.13+.53*sin(v*Math.PI)),2.53-2.46*v,.36+.37*v);
      });
      if(falling&&u>0&&u<1){
        this.ring(0,.1,.73,1.52*ease(u),jade,.95*pulse(u),2*u,.04,.21);
        this.sparks(0,.13,.73,u,ice,.73,1.2,12);
      }
      return;
    }
    e.brushHits.forEach((when,i)=>{
      const life=id===274 ? .26 : .32,u=(t-when)/life,a=pulse(u);
      if(!a)return;
      if(id===271){
        const z=1.55+1.08*ease(u);
        this.line(ice,a,.22,11,(p,s)=>p.set(0,1.18+.12*s,z-1.34+1.34*s));
        for(const sign of [-1,1])this.line(jade,.78*a,.076,17,(p,s)=>{
          const r=.26*(1-s),angle=s*5+u*4;
          p.set(sign*r*cos(angle),1.3+sign*r*sin(angle),z-1.47*(1-s));
        });
        this.flare(0,1.3,z,ice,.87*a,.51);
        return;
      }
      const c=i?ice:swordCuts.get(id);
      // Measured tip path stays fixed in world space as the player steps
      // forward. A short arc covers missing sockets and sparse network poses.
      if(this.swordCut(e,u,when,life,c,e.footPaths?.[i]))return;
      const sign=(id+i)%2?1:-1;
      for(let j=0;j<(this.detail?2:1);j++)this.line(j?0xffedbc:c,a,j ? .056 : .25,22,(p,s)=>{
        const theta=sign*(2.65*s-1.52+.57*u),r=1.67+.16*s-.12*j;
        p.set(sin(theta)*r,1.33+sign*(.55-s)+.13*u,cos(theta)*r);
      });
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
  paint(e,t,camera,casters){
    if(!e.replaced)return this.accent(e,t);
    if(swordBasics.has(e.brushPose.id))return this.swordBasic(e,t);
    if(swordArts.has(e.brushPose.id))return this.swordArt(e,t);
    // POS links each own an independent EF clock. A retired wind-up can
    // finish fading, but may never fire a new impact after interruption.
    const fired=start=>e.live||e.retiredAt>=start;
    const id=e.brushPose.id;
    switch(id){
      case 367: // 爆气
        this.blast(0,0,t/RAGE_BURST.effectTime,RAGE_BURST.radius,red);
        break;
      case 368: this.swordFormation(e,t);break;
      case 369: this.phoenixWave(e,t,camera,casters);break;
      case SNOW_POSE: this.snowSword(e,t);break;
      case 560: this.twinSwordWave(e,t);break;
      case 561: this.phoenixDance(e,t);break;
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
