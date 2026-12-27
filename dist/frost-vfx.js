import * as THREE from './vendor/three.module.js';
import { desktopLiteGraphics } from './mobile-resources.js';

import { iceNoise } from './frost-material.js';
import { WeaponSweep } from './weapon-sweep.js';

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

export class FrostVfx extends WeaponSweep {
  constructor(capacity = 768) {
    super(capacity,fragmentShader,'霜魄 · 寒气与碎冰',life);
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
    const n=Math.ceil((desktopLiteGraphics?2:this.low?5:10)*Math.min(1.6,length/19+.28));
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
    if(swinging || this.paths.has(model)) this.trail(model,swinging,unit,base,tip);
  }

  scatter(to,from,unit) {
    // Shed crystals into the wake and let them fall in world space.
    const t=this.clock.value;
    if(!this.low && Math.floor(to.t*32)!==Math.floor(from.t*32)) {
      const seed=to.t*234, age=(t-to.t)/life;
      point.lerpVectors(to.a,to.b,.65+.34*Math.sin(seed));
      point.y+=unit*age*(Math.cos(seed)*1.6-age);
      point.x+=unit*age*Math.sin(seed*3);
      this.particle(1,point,unit*.32,seed+age*4,to.gain*(1-age));
    }
  }
}
