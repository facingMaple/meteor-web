import * as THREE from './vendor/three.module.js';

// A single world-space batch. Quads 0/1 expand in view space for particles.
// Type 2 spans consecutive samples of a moving weapon.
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

const V = THREE.Vector3, point = new V();

// Shared sampling only. Each effect supplies its own shader, anchors and particles.
export class WeaponSweep {
  constructor(capacity, fragmentShader, name, life) {
    this.life=life;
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
    this.mesh.name=name;
    this.paths=new Map();
    this.mesh.visible=false;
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
  trail(model, swinging, unit, base, tip) {
    const life=this.life;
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
      if (sample.gain) this.onMotion?.(model,path,sample,d,unit);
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
      if(to.gain) this.scatter(to,from,unit);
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
