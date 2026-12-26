import * as THREE from './vendor/three.module.js';
import { createButterflyLightGeometry } from './butterfly-light.js';
import { WeaponSweep } from './weapon-sweep.js';

const life = .23, limit = 36;
const base = new THREE.Vector3(), tip = new THREE.Vector3(), point = new THREE.Vector3();
const ribbon = `
  varying vec2 st;
  varying vec3 data;
  uniform float clock;
  void main() {
    vec3 color;
    float alpha = data.y;
    if (data.x < 1.5) {
      vec2 p = st*2.-1.;
      float star = exp(-26.*abs(p.x*p.y)) * (1.-smoothstep(.0,1.,length(p)));
      color = mix(vec3(.28,.15,1.), vec3(.84,.99,1.), star);
      alpha *= data.x < .5 ? exp(-4.8*dot(p,p)) : star;
    } else {
      float u = st.x, age = data.z;
      float t = clock-age*${life};
      float wave = sin(25.*t+u*4.) + .5*sin(51.*t-3.*u);
      float x = u+(.018+.055*age)*wave;
      float edge = exp(-abs(x-.87)*45.);
      float silk = exp(-abs(x-.68-.12*sin(t*21.))*48.);
      float haze = pow(max(0.,sin(3.14159*u)),1.5);
      float dust = pow(.5+.5*cos(x*74.+wave),5.);
      color = mix(vec3(.33,.11,.96),vec3(.21,.70,1.),smoothstep(.33,.9,x));
      color = mix(color,vec3(.85,.98,1.),edge+.55*silk);
      alpha *= (.22+.17*dust)*haze + (.86*edge+.44*silk)*(1.-smoothstep(.93,1.,u));
    }
    gl_FragColor = vec4(color,alpha);
    #include <colorspace_fragment>
  }`;

// Reuse the actual wing outlines, veins and antennae. Fold both wings around
// the body in the vertex shader, so every airborne butterfly fits in one draw.
function createSwarm() {
  const {wing,body} = createButterflyLightGeometry();
  const geometry = new THREE.InstancedBufferGeometry();
  const positions = [], tints = [];
  for (const sign of [-1,1,0]) {
    const {position,color} = (sign ? wing : body).attributes;
    for (let i=0; i<position.count; i++) {
      positions.push(position.getX(i)*(sign||1),position.getY(i),sign);
      tints.push(color.getX(i),color.getY(i),color.getZ(i),color.getW(i));
    }
  }
  wing.dispose(); body.dispose();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('tint',new THREE.Float32BufferAttribute(tints,4));
  for (const name of ['centerSize','motion']) geometry.setAttribute(name,
    new THREE.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
    vertexShader:`
      attribute vec4 centerSize, motion, tint;
      varying vec4 shade;
      void main() {
        vec4 p = modelViewMatrix * vec4(centerSize.xyz,1.);
        float wing = position.z;
        float bend = wing*(.57+.51*sin(motion.x))+.19*cos(motion.x*.61);
        vec3 v = vec3(position.xy,0.);
        if (wing != 0.) {
          v.x *= cos(bend);
          v.z = position.x*sin(bend);
          v.y += .22*v.z;
        }
        float c=cos(motion.y),s=sin(motion.y);
        v.xy = mat2(c,s,-s,c)*v.xy;
        p.xyz += v*centerSize.w;
        vec3 hue = mix(vec3(.28,.82,1.),vec3(.72,.32,1.),motion.z);
        shade = vec4(mix(hue,vec3(.91,1.,1.),tint.r),min(1.,tint.a*1.92)*motion.w);
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec4 shade;
      void main(){
        gl_FragColor = shade;
        #include <colorspace_fragment>
      }`
  }));
  mesh.frustumCulled=false;
  mesh.name='蝶影 · 振翅';
  mesh.renderOrder=7;
  mesh.visible=false;
  return mesh;
}

export class ButterflySweep extends WeaponSweep {
  constructor(scene) {
    super(768,ribbon,'蝶影 · 流光',life);
    this.mesh.renderOrder=5;
    this.swarm=createSwarm();
    this.flies=Array.from({length:limit},()=>({origin:new THREE.Vector3()}));
    this.live=new Set();
    this.serial=0;
    scene.add(this.mesh,this.swarm);
  }

  begin(time,low) {
    if(time<this.clock.value) this.clear();
    super.begin(time,low);
    this.live.clear();
  }

  emit(model, swinging, flight=false) {
    const blade=model?.userData?.butterflyBlade;
    if (!model?.visible || !blade?.polishedFbx) return;
    this.live.add(model);
    if (!swinging && !this.paths.has(model)) return;
    model.updateWorldMatrix(true,false);
    if (flight) {
      model.parent.getWorldPosition(base);
      tip.copy(base);base.y-=.11;tip.y+=.11;
    } else {
      base.fromArray(blade.baseLocal).applyMatrix4(model.matrixWorld);
      tip.fromArray(blade.tipLocal).applyMatrix4(model.matrixWorld);
      // Put the outer strand at the far end of the sheath. Limit broad
      // sweeps on the long staff without changing the equipment itself.
      if (model.userData.qiankunGripAttachments?.d_wpnls) {
        point.copy(base);base.copy(tip);tip.copy(point);
      }
      base.lerp(tip,Math.max(.08,1-1.15/Math.max(.01,base.distanceTo(tip))));
    }
    this.trail(model,swinging,flight ? .75 : Math.min(1.2,Math.sqrt(blade.size||1)),base,tip);
  }

  onMotion(model,path,sample,distance,unit) {
    path.travel=(path.travel||0)+distance*sample.gain;
    const spacing=this.low ? .98 : .5;
    if (path.travel<spacing || sample.t-(path.birth??-1)<(this.low ? .09 : .044)) return;
    path.birth=sample.t;
    path.travel=0;
    const id=this.serial++, seed=id*2.39996;
    const fly=this.flies[id%limit];
    fly.model=model;
    fly.t=sample.t;fly.seed=seed;fly.size=unit*(.133+.026*Math.sin(seed*3.1));
    fly.life=.48+.08*Math.cos(seed);
    fly.origin.lerpVectors(sample.a,sample.b,.71+.23*Math.cos(seed*1.44));
  }

  scatter(to,from,unit) {
    if (this.low || Math.floor(to.t*48)===Math.floor(from.t*48)) return;
    const age=(this.clock.value-to.t)/life;
    for (let i=0;i<2;i++) {
      const seed=to.t*235+i*1.88;
      point.lerpVectors(to.a,to.b,.61+.37*Math.sin(seed));
      point.y+=age*.19*Math.cos(seed*2.);
      point.x+=age*.16*Math.sin(seed*3.);
      this.particle(1,point,unit*(.026+.018*Math.cos(seed)),seed,to.gain*(1-age));
    }
  }

  end() {
    const geometry=this.swarm.geometry, {centerSize,motion}=geometry.attributes;
    let n=0;
    for (const fly of this.flies) {
      if (!fly.model) continue;
      const age=(this.clock.value-fly.t)/fly.life;
      if (age>=1 || !this.live.has(fly.model)) {fly.model=null;continue;}
      const phase=fly.seed+age*11.;
      const fade=(1-age*age)*Math.min(1,.47+age*5);
      point.copy(fly.origin);
      point.x+=age*(.37*Math.sin(fly.seed)+.074*Math.cos(phase));
      point.z+=age*.28*Math.cos(fly.seed);
      point.y+=age*(.24+.19*Math.cos(2.*fly.seed))+.034*Math.sin(phase)*age;
      const angle=.82*Math.sin(fly.seed)+.23*Math.sin(phase*.58);
      centerSize.setXYZW(n,point.x,point.y,point.z,fly.size*(1-.45*age));
      motion.setXYZW(n++,phase,angle,.5+.5*Math.sin(fly.seed*1.43),fade);
      this.particle(0,point,fly.size,angle,fade*.44);
    }
    geometry.instanceCount=n;
    this.swarm.visible=n>0;
    if(n) centerSize.needsUpdate=motion.needsUpdate=true;
    super.end();
  }

  clear() {
    super.clear();
    this.live.clear();
    this.swarm.geometry.instanceCount=0;
    this.swarm.visible=false;
    for(const fly of this.flies) fly.model=null;
  }
  dispose() {
    super.dispose();
    this.swarm.removeFromParent();
    this.swarm.geometry.dispose();this.swarm.material.dispose();
  }
}
