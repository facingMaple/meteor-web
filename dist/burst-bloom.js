// 爆气 · 彼岸花. All casts share one dynamic batch. A little absorption
// keeps the silk red even on bright stone, where additive light turns pink.
import * as THREE from './vendor/three.module.js';
import { glint, flash, ease, clamp, noise } from './light-brush.js';
import { RAGE_BURST } from './rage-burst.js';

const {sin,cos,PI}=Math, tau=2*PI;
const smooth=x=>{x=clamp(x); return x*x*(3-2*x);};
const capacity=16384;
// The pressure front stops at the contact radius. Only loose silk and
// pollen drift past it. These clocks are in seconds on the pose timeline.
const release=.158;

function material(){
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
    forceSinglePass:true,side:THREE.DoubleSide,
    blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    vertexShader:`
      attribute vec4 bloom;
      varying vec4 style;
      varying vec2 st;
      void main(){
        style=bloom; st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 style;
      varying vec2 st;
      void main(){
        float x=st.x,s=st.y,kind=style.x,age=style.y,seed=style.z,gain=style.w;
        vec3 crimson=vec3(.35,.068,.107),scarlet=vec3(.76,.154,.172);
        vec3 coral=vec3(.96,.52,.41),gold=vec3(1.,.78,.54);
        float mid=sin(3.141593*s);
        if(kind<.5){
          // Fast, low billows. Scallops travel outwards separately with
          // the petals, never closing into a line around the player.
          float drift=.39*sin(6.*x+seed-4.*age)+.16*cos(13.*x+seed);
          float v=s+.083*drift;
          float w=.5+.5*sin(17.*v-4.*x+seed-8.*age);
          float plume=exp(-4.3*x*x)*(.54+.44*w);
          float fold=exp(-17.*abs(v-.78+.21*x*x));
          float rush=exp(-11.*abs(v-.38-.99*age+.17*x*x));
          float veil=smoothstep(.01,.36,s)*(1.-smoothstep(.77,1.,s));
          float mask=veil*(1.-smoothstep(.31,1.,abs(x)))*gain;
          float ink=(.09+.33*plume+.14*fold)*mask;
          float trail=exp(-31.*abs(v-.68+.26*x*x))*(.21+.79*w);
          vec3 light=crimson*ink+scarlet*(.19*plume+.26*fold)*mask+coral*(.26*trail+.39*rush*w)*mask;
          gl_FragColor=vec4(light,ink);
        }else if(kind<1.5){
          // Undulating narrow recurved petals. A travelling fold picks up
          // vermilion along the lip while the interior stays wine-red.
          float ruffle=sin(s*12.+seed+age*5.)+.38*sin(s*28.+seed);
          float u=x+.087*ruffle;
          float width=.41+.093*ruffle+.081*sin(8.*s+seed);
          float d=abs(u)-width;
          float flesh=1.-smoothstep(-.23,.14,d);
          float hem=exp(-24.*abs(d+.041));
          float silk=.5+.5*cos(27.*u+1.7*ruffle);
          float shine=exp(-12.*abs(u-.18*ruffle));
          float flush=exp(-4.*abs(s-.25-age*.98));
          float veil=smoothstep(.0,.18,s)*(1.-smoothstep(.87,1.,s))*gain;
          float ink=veil*(.26*flesh+.14*exp(-4.*abs(d)));
          vec3 light=mix(crimson,scarlet,.17+.55*flush)*ink;
          light+=veil*(scarlet*(.088+.087*silk)*flesh+coral*(hem*.42+shine*.16)*(.49+flush));
          gl_FragColor=vec4(light,ink);
        }else if(kind<2.5){
          // Paired filaments, translucent roots and warm pollen tips.
          float tip=smoothstep(.89,.985,s);
          float thread=exp(-5.*abs(x));
          float veil=smoothstep(.01,.32,s)*(1.-smoothstep(.975,1.,s))*gain;
          vec3 hue=mix(scarlet,gold,.22*s+.78*tip);
          gl_FragColor=vec4(veil*(hue*thread+scarlet*.12*exp(-2.*abs(x))),veil*.63*thread);
        }else if(kind<3.5){
          // One rounded, folded blade of silk with a tapered root. A warm
          // glint sweeps across as the loose petal tumbles through the air.
          float u=x+.2*sin(s*5.+seed);
          float d=abs(u)-(.26+.74*s)*pow(max(0.,mid),.37)+.07*sin(13.*s+seed);
          float soft=1.-smoothstep(-.28,.18,d);
          float vein=exp(-13.*abs(u+.12*sin(5.*s)));
          float lip=exp(-17.*abs(d+.055));
          float turn=.5+.5*cos(age*14.+seed);
          float ink=soft*gain*smoothstep(.0,.22,mid);
          vec3 petal=mix(crimson,scarlet,.25+.59*s+.15*turn);
          gl_FragColor=vec4(ink*(petal*.61+coral*(.18*vein+.54*lip)*(.42+turn)),ink*.55);
        }else{
          // A short blur behind the fastest petals, never a hard ray.
          float haze=exp(-6.*x*x)*mid*s*gain;
          gl_FragColor=vec4(scarlet*haze*.68,haze*.22);
        }
      }`
  });
}

export class BurstBloom {
  constructor(scene){
    const geometry=new THREE.BufferGeometry();
    this.mesh=new THREE.Mesh(geometry,material());
    this.mesh.name='爆气 · 彼岸花';
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=3;
    this.point=new THREE.Vector3();
    this.clear();
    scene.add(this.mesh);
  }
  // Most matches spend very little time in burst. Defer the buffers until
  // the first one, then upload only the ranges in use.
  allocate(){
    const g=this.mesh.geometry;
    const attribute=n=>new THREE.BufferAttribute(new Float32Array(n*capacity),n).setUsage(THREE.DynamicDrawUsage);
    this.xyz=attribute(3);this.st=attribute(2);this.style=attribute(4);
    this.index=new THREE.BufferAttribute(new Uint16Array(3*capacity),1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position',this.xyz);g.setAttribute('uv',this.st);
    g.setAttribute('bloom',this.style);g.setIndex(this.index);
  }
  clear(){
    this.count=this.n=0;
    this.mesh.visible=false;
    this.mesh.geometry.setDrawRange(0,0);
  }
  flush(){
    if(!this.n)return;
    for(const a of [this.xyz,this.st,this.style,this.index]){
      a.clearUpdateRanges();a.addUpdateRange(0,a===this.index?this.n:this.count*a.itemSize);a.needsUpdate=true;
    }
    this.mesh.geometry.setDrawRange(0,this.n);
    this.mesh.visible=true;
  }
  dispose(){
    this.clear();this.mesh.removeFromParent();
    this.mesh.geometry.dispose();this.mesh.material.dispose();
  }

  // One cross section of a curved ribbon, in the caster's local space.
  pair(fx,x,y,z,dx,dy,dz,s,kind,age,seed,gain){
    const i=this.count;
    for(let side=-1;side<=1;side+=2){
      const p=this.point.set(x+side*dx,y+side*dy,z+side*dz).applyMatrix4(fx.world);
      const j=this.count++;
      this.xyz.setXYZ(j,p.x,p.y,p.z);this.st.setXY(j,side,s);
      this.style.setXYZW(j,kind,age,seed,gain*fx.gain);
    }
    if(s>0){
      this.index.setX(this.n++,i-2);this.index.setX(this.n++,i-1);this.index.setX(this.n++,i);
      this.index.setX(this.n++,i);this.index.setX(this.n++,i-1);this.index.setX(this.n++,i+1);
    }
  }

  add(fx,t){
    if(t<0||t>=RAGE_BURST.effectTime)return;
    if(!this.xyz)this.allocate();
    const strength=1.25*flash(t,.045,.043)+.62*flash(t,release,.049);
    glint(fx,0,.21,0,0xff4a43,.81*strength,2.66,.32);
    glint(fx,0,.41,0,0xffbe85,flash(t,.049,.032),1.28,.53);
    if(!fx.low&&strength*fx.gain>fx.peak){
      fx.peak=strength*fx.gain;
      fx.light.position.set(0,.87,0).applyMatrix4(fx.world);
      fx.light.color.setHex(0xdc2935);fx.light.intensity=fx.peak*6;
    }
    this.petals(fx,t,false);
    this.petals(fx,t,true);
    this.stamens(fx,t);
    this.scatter(fx,t);
  }

  petals(fx,t,raised){
    const n=raised?(fx.detail?13:9):9,steps=fx.detail?22:13;
    for(let i=0;i<n;i++){
      const k=noise(i+81),seed=i*2.4;
      const age=t-(raised ? .011 : 0)-k*(raised ? .029 : .013);
      const life=age/(raised ? .51 : .33);
      if(life<=0||life>=1)continue;
      if(this.count+2*(steps+1)>capacity)return;
      const gain=smooth(age/.031)*(1-smooth((life-.41)/.59));
      const spread=ease(age/(raised ? .195 : .139));
      const lift=ease(age/.167);
      const angle=tau*(i+.21*k)/n+(raised ? .29 : 0);
      const reach=(RAGE_BURST.radius-.065)*spread*(raised ? .69+.23*noise(i+9) : .90+.10*k);
      const peak=(raised?1.22+1.16*k:.36+.59*k)*lift;
      // Peel the existing petal off its root. Compress its long curve into
      // a bent, freely moving petal instead of fading the flower in place.
      const dt=raised?Math.max(0,t-release-.046*k):0;
      const fly=1-Math.exp(-5.7*dt),fold=smooth(dt/.21);
      const travel=fly*(2.12+1.86*noise(i+23));
      const tail=raised?0:.82*smooth((life-.28)/.72);
      for(let j=0;j<=steps;j++){
        const s=j/steps,v=tail+(1-tail)*s+(.68-s)*.78*fold;
        const curl=raised?sin(v*(1.54+.73*lift)):v;
        const r=.065+reach*curl+travel;
        const q=angle+(raised?-.83-.29*k:1)*(.62-.71*v+.14*sin(PI*v))+.22*life+.29*fly*sin(seed);
        const x=cos(q),z=sin(q);
        const h=.082+peak*(raised?sin(v*2.84):v*v)+.33*life*life
          +dt*(1.4+3.7*k-11*dt)+fold*(s-.5)*sin(seed+dt*16);
        const tilt=raised ? .53*sin(seed+v*4+life*2)+dt*(7+8*k) : .26*v*sin(seed+4*v);
        const width=raised?(.13+.46*spread)*Math.sqrt(sin(PI*s))*(1-.56*fold):(.025+.55*r*(1-.75*v**4));
        const w=width*cos(tilt);
        this.pair(fx,r*x,h,r*z,-w*z,width*sin(tilt),w*x,s,raised?1:0,life,seed,gain);
      }
    }
  }

  stamens(fx,t){
    const n=fx.detail?21:12,steps=fx.detail?17:11;
    for(let i=0;i<n;i++){
      const k=noise(i+2),age=t-.026-.036*k,u=age/.36;
      if(u<=0||u>=1)continue;
      if(this.count+2*(steps+1)>capacity)return;
      const gain=smooth(u*5)*(1-smooth((u-.38)/.62));
      const q=tau*Math.floor(i/3)/(n/3)+.16*(i%3)+.09*k;
      const reach=RAGE_BURST.radius*(.66+.26*noise(i+33))*ease(u*2.26);
      const high=(1.47+1.35*noise(i+78))*ease(u*2.07);
      for(let j=0;j<=steps;j++){
        const s=j/steps,v=s+(1-s)*smooth((u-.36)/.55);
        const r=.08+reach*(v+.14*sin(PI*v));
        const h=.18+high*(.58*v+.42*v*v*v);
        const a=q+.46*sin(v*3.6)+u*.21,x=cos(a),z=sin(a);
        const w=(.031+.021*(1-v))*(1+1.8*smooth((s-.87)/.12));
        this.pair(fx,r*x,h,r*z,-w*z,w*.61,w*x,s,2,u,i,gain);
        if(j===steps)glint(fx,r*x,h,r*z,0xff9756,.78*gain,.124,.72);
      }
    }
  }

  scatter(fx,t){
    // Two flights: low, fast pieces thrown by the shock and a slower
    // shower lifted by the opening flower. Keep the first seeds on mobile.
    const steps=fx.detail?6:4;
    for(let i=0;i<(fx.detail?65:31);i++){
      const k=noise(i+71),fast=i%3!==1;
      const launch=fast ? .077+.079*k : release+.14*k;
      const dt=t-launch,life=fast ? .42+.24*noise(i+19) : .51+.14*noise(i+19);
      const v=dt/life;
      if(v<=0||v>=1)continue;
      if(this.count+2*(steps+1)>capacity)return;
      const flight=1-Math.exp(-(fast?6.1:3.7)*dt);
      const q=i*2.4+(.28+.16*k)*sin(i+v*3.2);
      const reach=fast ? 1.18+.72*noise(i+21) : .61+.68*noise(i+21);
      const r=RAGE_BURST.radius*((.28+.23*k)*(1-flight)+reach*flight);
      const x=cos(q),z=sin(q),cx=r*x,cz=r*z;
      const y=.31+.81*k+(fast?1.02:2.08)*4*v*(1-v)-.61*v*v;
      const near=smooth((Math.hypot(fx.eye.x-cx,fx.eye.y-y,fx.eye.z-cz)-.5)/1.75);
      const gain=smooth(dt/.044)*(1-smooth((v-.48)/.52))*smooth(y*3)*near;
      if(gain<.006)continue;
      // Start lengthwise in the flow. The outer edge rolls onto its side
      // under drag, revealing a much smaller silhouette as it falls.
      const pitch=.18+(1.27+.89*k)*sin(v*6.8+i)*flight;
      const roll=i+v*(5+5*noise(i+47)),cp=cos(pitch),sp=sin(pitch);
      const size=.13+.36*noise(i+43)**1.65;
      const len=size*(1+(fast?1.73:.64)*(1-flight)**2),w=size*(.52+.27*k);
      const bow=size*(.24+.27*k);
      for(let j=0;j<=steps;j++){
        const s=j/steps,d=(2*s-1)*len,bend=bow*sin(PI*s);
        const twist=roll+(s-.5)*1.8*sin(i+v*6);
        const side=cos(twist),up=sin(twist);
        const dx=-side*z-up*sp*x,dy=up*cp,dz=side*x-up*sp*z;
        this.pair(fx,cx+d*cp*x-bend*sp*x,y+d*sp+bend*cp,cz+d*cp*z-bend*sp*z,
          w*dx,w*dy,w*dz,s,3,v,i,gain);
      }
      const shine=flash(v,.19+.15*k,.081);
      glint(fx,cx-bow*sp*x,y+bow*cp,cz-bow*sp*z,0xd83e35,gain*(.12+.21*shine),size*1.1,.74);
      if(!fast||dt>=.24||this.count+8>capacity)continue;
      const trail=gain*(1-smooth(dt/.24)),span=Math.min(r-.19,1.93*(1-flight));
      for(let j=0;j<=3;j++){
        const s=j/3,d=span*(1-s);
        this.pair(fx,cx-d*x,y-d*.29,cz-d*z,-w*z,w*.91,w*x,s,4,v,i,trail);
      }
    }
  }
}
