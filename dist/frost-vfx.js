import * as THREE from './vendor/three.module.js';

import { iceNoise } from './frost-material.js';

// A single world-space batch. Quads 0/1 expand in view space for vapor and
// tumbling shards. Type 2 spans consecutive samples of a moving weapon.
const vertexShader = `
  attribute vec4 fx;
  varying vec2 st;
  varying vec3 data;
  void main() {
    st = uv;
    data = fx.xyz;
    vec4 p = modelViewMatrix * vec4(position, 1.);
    if (fx.x < 1.5) {
      float a = fx.z, c = cos(a), s = sin(a);
      p.xy += mat2(c,s,-s,c) * ((uv*2.-1.) * fx.w);
    }
    gl_Position = projectionMatrix * p;
  }`;

const life = .20;
const fragmentShader = `
  varying vec2 st;
  varying vec3 data;
  uniform float clock;
  ${iceNoise}
  void main() {
    vec2 p = st*2.-1.;
    float a = data.y;
    vec3 color = vec3(.6,.86,1.);
    if (data.x < .5) {
      // Twisting, frayed strands with a soft outer veil.
      float t = clock*1.8 + data.z*13.;
      float flow = haze(2.8*p-vec2(t*.35,t*.7))-.5;
      float x = p.x + .20*sin(3.*p.y-t) + .36*flow;
      float v = x + .12*sin(p.y*6.-2.*t);
      float w = .46 + .26*cos(t+3.*p.y) + .2*flow;
      a *= (1.-smoothstep(.06,1.,dot(p,p))) *
        ((.4+flow*.5)*exp(-x*x*4.) + .43*exp(-x*x*14./w) + .30*exp(-v*v*90./w));
    } else if (data.x < 1.5) {
      float x = p.x*(1.7+.8*sin(data.z*3.));
      float edge = abs(x)+abs(p.y+.18*x);
      float facet = step(0.,x)*.36 + step(0.,p.y-x)*.28;
      color = mix(vec3(.28,.64,1.),vec3(1.),facet+.36);
      a *= (1.-smoothstep(.60,.91,edge)) + .35*exp(-dot(p,p)*4.);
    } else {
      float u = st.x, age = data.z;
      vec2 q = vec2(u*8., (clock - age*${life})*45.);
      float mist = haze(q) + .42*haze(q*2.87);
      vec2 ice = crystal(q + .24*mist, .022);
      float line = u + (mist-.7)*(.06+.21*age);
      float edge = exp(-abs(line-.91)*33.);
      float veil = smoothstep(.04,.87,u)*(1.-smoothstep(.86,1.,u));
      float flecks = smoothstep(.36,.89,ice.x+.52*mist-age*.85);
      color = mix(vec3(.27,.65,1.),vec3(.97,1.,1.),clamp(edge+ice.y+.55*mist,0.,1.));
      a *= (.14+.43*mist+ice.y*1.7)*veil*(.44+.56*flecks) + edge*(.42+.46*flecks)
           + .23*exp(-abs(line-.72)*48.)*flecks;
    }
    gl_FragColor = vec4(color, min(1.,a));
    #include <colorspace_fragment>
  }`;

const V = THREE.Vector3;
const frac = x => x - Math.floor(x);
const point = new V(), base = new V(), tip = new V();

export class FrostVfx {
  constructor(capacity = 768) {
    const geometry = new THREE.BufferGeometry(), indices = [];
    this.position = new THREE.BufferAttribute(new Float32Array(capacity*12),3).setUsage(THREE.DynamicDrawUsage);
    this.fx = new THREE.BufferAttribute(new Float32Array(capacity*16),4).setUsage(THREE.DynamicDrawUsage);
    const uv = new THREE.BufferAttribute(new Float32Array(capacity*8),2);
    for(let i=0;i<capacity*4;i+=4) {
      uv.setXY(i,0,0).setXY(i+1,1,0).setXY(i+2,0,1).setXY(i+3,1,1);
      indices.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    geometry.setIndex(indices);
    geometry.setAttribute('position',this.position);
    geometry.setAttribute('fx',this.fx);
    geometry.setAttribute('uv',uv);
    this.clock = {value:0};
    this.mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      uniforms:{clock:this.clock}, vertexShader,fragmentShader,transparent:true,
      side:THREE.DoubleSide,depthWrite:false,toneMapped:false,forceSinglePass:true
    }));
    this.mesh.frustumCulled=false;
    this.mesh.name='霜魄 · 寒气与碎冰';
    this.paths=new Map();
    this.clear();
  }

  begin(time, low) {
    if(time<this.clock.value) this.paths.clear();
    this.clock.value=time;
    this.low=low;
    this.count=0;
    for(const path of this.paths.values()) path.active=false;
  }
  particle(kind, pos, size, angle, alpha) {
    if(this.count>=this.position.count) return;
    for(let j=0;j<4;j++) {
      this.position.setXYZ(this.count,pos.x,pos.y,pos.z);
      this.fx.setXYZW(this.count++,kind,alpha,angle,size);
    }
  }
  // Read only visible geometry. Native helper boxes extend past both ends.
  emit(model, index, swinging=false, flight=false) {
    if(!model?.visible || !model.userData?.frozen) return;
    const mesh=model.children.find(o=>o.isMesh&&o.visible);
    const box=mesh?.geometry.boundingBox;
    if(!box) return;
    mesh.updateWorldMatrix(true,false);
    const matrix=mesh.matrixWorld, scale=matrix.getMaxScaleOnAxis();
    const size=box.getSize(point), axis=size.x>size.z?'x':'z';
    const length=size[axis], unit=scale*Math.min(1.35,Math.max(.36,length/21));
    box.getCenter(base);tip.copy(base);
    base[axis]=box.min[axis];tip[axis]=box.max[axis];
    // The hammer head is on the shorter half of its local axis.
    if(model.name!=='w4_0' && Math.abs(base[axis])>Math.abs(tip[axis])) [base[axis],tip[axis]]=[tip[axis],base[axis]];
    base.applyMatrix4(matrix);tip.applyMatrix4(matrix);
    const time=this.clock.value;
    const n=Math.ceil((this.low?5:10)*Math.min(1.6,length/19+.28));
    for(let i=0;i<n*2;i++) {
      const shard=i>=n, seed=i*2.39996+(index%101)*1.73;
      const age=frac(time*(shard ? .68 : .44)+seed*.37);
      const u=.06+.88*frac(seed*.25751+.1)+.06*Math.sin(time+seed);
      point.lerpVectors(base,tip,u);
      const drift=unit*(.45+age*2.7);
      point.x+=Math.sin(seed+age*2)*drift;
      point.z+=Math.cos(seed*3+age)*drift;
      point.y+=unit*(shard?1.15-3.1*age:2.8*age-.32)+drift*.44*Math.sin(seed*5);
      const fade=Math.sin(age*Math.PI);
      if(shard) this.particle(1,point,unit*(.11+.14*frac(seed)),seed+age*4,fade*(.75+.24*Math.sin(seed+time*5)));
      else this.particle(0,point,unit*(1.14+1.16*age),.58*Math.sin(seed+age*2),fade*.29);
    }
    if(flight) {
      // A spinning projectile leaves a stable wake through its center.
      model.parent.getWorldPosition(base);
      tip.copy(base);tip.y+=unit*.98;base.y-=unit*.98;
    } else base.lerp(tip,.49);
    if(swinging || this.paths.has(model)) this.trail(model,swinging,unit);
  }

  trail(model, swinging, unit) {
    let path=this.paths.get(model);
    if(!path) {
      path={samples:[],pool:[]};
      this.paths.set(model,path);
    }
    path.active=true;
    const t=this.clock.value, points=path.samples;
    while(points.length && t-points[0].t>life) path.pool.push(points.shift());
    if(points.length) points[0].gain=0; // Its preceding sample has expired.
    const last=points.at(-1);
    if(swinging && (!last || t-last.t>=1/100)) {
      const sample=path.pool.pop()||{a:new V(),b:new V()};
      sample.a.copy(base); sample.b.copy(tip); sample.t=t;
      const d=last?Math.max(last.b.distanceTo(tip),last.a.distanceTo(base)):0;
      sample.gain=last && path.swinging && t-last.t<.09 && d<3
        ? THREE.MathUtils.smoothstep(d/(t-last.t),1.3,5.5) : 0;
      points.push(sample);
    }
    path.swinging=swinging;
    if(!points.length) this.paths.delete(model);
    // Round the sampled arc with a quadratic spline through the midpoints.
    // Clamp the ends of each continuous run so the head meets the model.
    const steps=this.low?2:4;
    for(let i=0;i<points.length && this.count<this.position.count;i++) {
      const to=points[i], from=points[i-1], next=points[i+1];
      if(!to.gain && !next?.gain) continue;
      const left=to.gain?from:to, right=next?.gain?next:to;
      for(let k=0;k<steps && this.count<this.position.count;k++) {
        for(let j=0;j<4;j++) {
          const f=(k+(j<2?0:1))/steps;
          const l=.5*(1-f)**2, r=.5*f*f, m=1-l-r;
          const age=THREE.MathUtils.clamp((t-(left.t*l+to.t*m+right.t*r))/life,0,1);
          const key=j%2?'b':'a';
          point.copy(to[key]).multiplyScalar(m).addScaledVector(left[key],l).addScaledVector(right[key],r);
          this.position.setXYZ(this.count,point.x,point.y,point.z);
          this.fx.setXYZW(this.count++,2,Math.max(to.gain,next?.gain||0)*(1-age)**1.35,age,0);
        }
      }
      // Shed crystals into the wake and let them fall in world space.
      if(to.gain && !this.low && Math.floor(to.t*32)!==Math.floor(from.t*32)) {
        const seed=to.t*234, age=(t-to.t)/life;
        point.lerpVectors(to.a,to.b,.65+.34*Math.sin(seed));
        point.y+=unit*age*(Math.cos(seed)*1.6-age);
        point.x+=unit*age*Math.sin(seed*3);
        this.particle(1,point,unit*.32,seed+age*4,to.gain*(1-age));
      }
    }
  }
  end() {
    for(const [model,path] of this.paths) if(!path.active) this.paths.delete(model);
    this.mesh.visible=this.count>0;
    this.mesh.geometry.setDrawRange(0,this.count/4*6);
    if(this.count) for(const a of [this.position,this.fx]) {
      a.clearUpdateRanges();a.addUpdateRange(0,this.count*a.itemSize);a.needsUpdate=true;
    }
  }
  clear() {this.paths.clear();this.mesh.visible=false;}
  dispose() {
    this.clear();this.mesh.removeFromParent();
    this.mesh.geometry.dispose();this.mesh.material.dispose();
  }
}
