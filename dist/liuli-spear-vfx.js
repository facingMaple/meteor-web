import * as THREE from './vendor/three.module.js';

export const LIULI_SPEAR = 'collection-butterfly-liuli-spear';
export const LIULI_BLADE = 'collection-butterfly-liuli-blade';
export function hasLiuliEffect(model) {
  return model.visible && (model.name===LIULI_SPEAR || model.name===LIULI_BLADE);
}

// 巨剑的蝶翼在护手处。枪尾 (-22) 对齐剑尖 (34.86)，枪头水环中心 (20.4)
// 对齐护手 (5.9)，游鱼从剑尖方向游回蝶翼。仅变换光效，不改武器和拖尾挂点。
const bladeScale = (34.86 - 5.9) / (20.4 + 22);
const bladeTransform = new THREE.Matrix4().makeScale(-1.08, 1, -bladeScale)
  .setPosition(0, 0, 5.9 + 20.4 * bladeScale);
const { sin, cos, PI } = Math;
const tau = 2 * PI;
const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const fract = x => x - Math.floor(x);
const rand = i => fract(sin(i * 78.233 + .48) * 43758.5453);
const V = THREE.Vector3;

// One sample per source frame from 10 through 35 at 30 fps. X and Z follow
// the fish's projected path relative to the shaft. Y wraps it around the pole.
const route = new THREE.CatmullRomCurve3([
  [-3, 0, -14], [.4, 2, -10], [1.6, 3, -6], [.2, 4, -3],
  [-2.5, 4, -1], [-5.6, 2, 4], [-4.1, -1, 8], [-2, -3, 10],
  [0, -4, 11.5], [3, -3, 12.4], [5.3, -2, 13.6], [6.6, 0, 15.7],
  [6.8, 1, 18.7], [6.4, 2, 21], [5.7, 2.7, 22.5], [5, 3.1, 23.8],
  [4, 3.5, 25], [3.1, 3.8, 25.5], [2, 4, 25.7], [1, 4, 25.5],
  [0, 3.8, 25], [-1, 3.6, 24.2], [-2, 3.2, 23.4], [-3, 2.7, 22.5],
  [-3.4, 2, 21], [-3.3, 1, 19]
].map(p => new V(...p)));

// The clip cuts off with the crest still visible. Give it time to dissolve
// before restarting. All moving layers share the game's pausable clock.
export function liuliPhase(time) {
  const frame = time * 30 % 90;
  return {
    frame,
    swim: smooth(frame, 10, 13) * (1 - smooth(frame, 31, 35)),
    flash: smooth(frame, 30, 38) * (1 - smooth(frame, 38, 47)),
    crest: smooth(frame, 29, 38) * (1 - smooth(frame, 60, 86))
  };
}

const water = 0, fin = 1, body = 2, mist = 3, star = 4, drop = 5, halo = 6;
const blue = 0x72b7ff, white = 0xe6fbff, ice = 0x9cdaff, gold = 0xffda86;
const tint = new THREE.Color();

function material() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      attribute vec4 path;
      attribute vec4 ink;
      attribute float kind;
      varying vec2 st;
      varying vec4 shade;
      varying float mode;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        float scale = length(modelViewMatrix[0].xyz);
        if(kind < 2.5) {
          vec2 d = (mat3(modelViewMatrix)*path.xyz).xy;
          p.xy += vec2(-d.y,d.x) / max(.00001,length(d)) * uv.x * path.w * scale;
        } else {
          p.xy += uv * path.w * scale;
        }
        st=uv; shade=ink; mode=kind;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform float clock;
      varying vec2 st;
      varying vec4 shade;
      varying float mode;
      float line(float x, float k) { return exp(-abs(x)*k); }
      void main() {
        vec3 c=shade.rgb;
        float x=st.x, u=st.y, d=abs(x), r=length(st), a;
        if(mode < .5) {
          float w = sin(16.*u-clock*5.)+.37*sin(32.*u+clock*4.);
          float lip = line(x-.67-.095*w,28.);
          float thread = line(x+.48-.15*sin(13.*u+clock*4.),40.);
          float silk = pow(.5+.5*sin(9.*x+1.6*w),3.);
          c=mix(c,vec3(.92,.99,1.),lip+.4*thread);
          a=(.31+.32*silk)*max(0.,1.-d*d)+.61*lip+.42*thread;
        } else if(mode < 1.5) {
          float rim=line(d-.8,10.);
          a=.34+.31*pow(.5+.5*cos(9.*x+3.*u),3.)+.62*rim;
          c=mix(c,vec3(1.),rim*.7);
        } else if(mode < 2.5) {
          float scales=pow(.5+.5*cos(52.*u+3.*sin(8.*x)),4.);
          float rim=line(d-.85,12.);
          float eye=length(vec2((u-.18)*3.6,d-.53));
          a=(.62+.32*rim+.16*scales+.29*line(x,5.))*smoothstep(.065,.17,eye);
          c=mix(c,vec3(1.),rim*.8);
        } else if(mode < 3.5) {
          // Curling, translucent water around the butterfly guard.
          vec2 q=st*3.;
          q+=.43*sin(q.yx*2.1+clock*vec2(1.5,-1.3));
          q+=.19*cos(q.yx*3.7-clock*1.8);
          float vein=sin(3.*q.y+clock+sin(3.4*q.x))+cos(2.8*q.x-clock);
          float lip=line(vein,7.);
          c=mix(c,vec3(.86,.96,1.),lip);
          a=(.14+.19*abs(vein)+.66*lip)*(1.-smoothstep(.16,1.,r));
        } else if(mode < 4.5) {
          a=exp(-r*5.)+.94*exp(-64.*abs(x*u))*(1.-smoothstep(.02,1.,r));
        } else if(mode < 5.5) {
          float rim=line(r-.78,13.);
          float gleam=exp(-42.*dot(st-vec2(-.33,.45),st-vec2(-.33,.45)));
          a=.07*(1.-smoothstep(.5,.85,r))+rim*(.34+.5*abs(u))+gleam;
        } else {
          a=exp(-5.*r*r);
        }
        gl_FragColor=vec4(c,clamp(a*shade.a,0.,1.));
        #include <colorspace_fragment>
        // Preserve the blue tint over bright terrain and retain coverage in menu captures.
        gl_FragColor.rgb *= gl_FragColor.a;
        gl_FragColor.a *= mode > 5.5 ? .45 : .88;
      }`
  });
}

// A single local-space batch shared by all visible copies of this skin.
// Each copy borrows the rendered weapon matrix without altering its bounds.
export class LiuliSpearVfx {
  constructor() {
    this.geometry = new THREE.BufferGeometry();
    this.material = material();
    this.copies = [];
    this.points = Array.from({length: 129}, () => new V());
    this.tangent = new V();
    const capacity = 4096;
    for (const [name, size] of Object.entries({position:3, path:4, uv:2, ink:4, kind:1})) {
      this.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capacity*size), size)
        .setUsage(THREE.DynamicDrawUsage));
    }
    this.geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(capacity*3),1)
      .setUsage(THREE.DynamicDrawUsage));
  }

  vertex(p, tangent, radius, x, y, kind, alpha) {
    const a=this.geometry.attributes, i=this.count++;
    a.position.setXYZ(i,p.x,p.y,p.z);
    a.path.setXYZW(i,tangent.x,tangent.y,tangent.z,radius);
    a.uv.setXY(i,x,y);
    a.ink.setXYZW(i,tint.r,tint.g,tint.b,alpha);
    a.kind.setX(i,kind);
  }

  quad(i) {
    const index=this.geometry.index;
    index.setXYZ(this.indices,i,i+1,i+2);
    index.setXYZ(this.indices+3,i+2,i+1,i+3);
    this.indices+=6;
  }

  sprite(p, radius, kind, color, alpha) {
    if (alpha<.003) return;
    tint.setHex(color);
    this.quad(this.count);
    for (const y of [-1,1]) for (const x of [-1,1]) this.vertex(p,p,radius,x,y,kind,alpha);
  }

  strip(steps, kind, color, alpha, sample) {
    if (alpha<.003) return;
    const points=this.points;
    tint.setHex(color);
    for (let i=0; i<=steps; i++) {
      const p=points[i];
      p.width=sample(p,i/steps);
    }
    for (let i=0; i<=steps; i++) {
      const p=points[i], u=i/steps;
      const dir=this.tangent.subVectors(points[Math.min(i+1,steps)],points[Math.max(i-1,0)]);
      if (i<steps) this.quad(this.count);
      const gain=kind===body ? alpha : alpha*smooth(u,0,.06)*(1-smooth(u,.74,1));
      this.vertex(p,dir,p.width,-1,u,kind,gain);
      this.vertex(p,dir,p.width,1,u,kind,gain);
    }
  }

  // The tail forks into two long rippling fins. Bend the spine first so
  // the fins trail the turn instead of rotating rigidly with the head.
  fish(center, forward, length, angle, alpha, small=false) {
    if (alpha<.003) return;
    const right=new V().crossVectors(forward,new V(0,1,0)).normalize();
    const up=new V().crossVectors(right,forward);
    const color=small ? gold : white;
    const place=(p,u,offset) => p.copy(center).addScaledVector(forward,-u*length)
      .addScaledVector(right,length*(offset+.1*u*sin(angle-u*7)))
      .addScaledVector(up,.07*length*u*cos(angle-u*6));
    this.strip(14,body,color,alpha,(p,u)=>{
      place(p,u*.59,0);
      return length*(.124-.076*u)*Math.sqrt(Math.max(0,sin(PI*u)))+.008;
    });
    for (const sign of [-1,1]) {
      this.strip(14,fin,color,alpha*.94,(p,u)=>{
        place(p,.5+u*(sign===1 ? .59 : .49),sign*(.14*u+.04*sin(u*PI)));
        return length*(.015+.041*sin(PI*u))*(1-u*.76);
      });
      if (!small) this.strip(9,fin,ice,alpha*.95,(p,u)=>{
        place(p,.23+.39*u,sign*(.07+.093*sin(u*PI*.82)));
        return length*.048*sin(u*PI);
      });
    }
    this.sprite(center,length*.39,halo,small?gold:ice,.32*alpha);
  }

  draw(time,low) {
    this.indices=this.count=0;
    const {frame,swim,flash,crest}=liuliPhase(time);
    const p=new V(), direction=new V();
    const t=time%300;
    this.material.uniforms.clock.value=t;
    // Clear glass down the shaft; three finer eddies around the head.
    for (let i=0;i<3;i++) {
      this.strip(68,water,i===0?white:blue,i===0 ? .52 : .4,(v,u)=>{
        const a=10*u+i*2.1-t*2.6, r=.58+1.17*sin(PI*u)**2;
        v.set(r*cos(a),r*sin(a),-22+u*53.8);
        return (.34+.36*sin(PI*u))*(1+.23*sin(17*u+t*5));
      });
    }
    for (let i=0;i<3;i++) {
      this.strip(42,water,i===1?white:ice,.51,(v,u)=>{
        const a=i*2.08+u*5+t*1.9,r=1.4+(3.8+.52*sin(13*u+t*2))*sin(u*PI);
        v.set(r*cos(a),r*sin(a),12.2+15.2*u);
        return (.2+.77*sin(PI*u))*(1+.34*sin(u*11-t*4));
      });
    }
    for (const side of [-1,1]) {
      p.set(0,side*1.1,20.5);
      this.sprite(p,7.8+flash*2,mist,blue,.56+flash*.29);
      this.sprite(p,6.7+flash*3,halo,ice,.19+flash*.31);
    }
    for(let i=0;i<5;i++){
      const a=t*(1.62+.09*i)+i*2.51, r=4.8+.83*cos(a*2);
      p.set(r*cos(a),r*sin(a),19+5*sin(a*.86+i));
      direction.set(-sin(a),cos(a),.55*cos(a*.86+i)).normalize();
      this.fish(p,direction,1.8+.35*sin(i*9),12*t+i,.94,true);
    }

    // Leave a fading ribbon along the actual path as the silver fish climbs.
    const head=Math.min(1,Math.max(0,(frame-10)/25));
    if (head>0 && frame<76) {
      const tail=Math.max(0,(frame-24)/52);
      for (const sign of [-1,1]) this.strip(92,water,sign>0?ice:blue,1-smooth(frame,39,76),(v,u)=>{
        const f=tail+(head-tail)*u;
        route.getPoint(f,v);
        v.x+=sign*.36*sin(13*f+t*3);
        v.y+=sign*.4;
        return (.26+1.14*u)*(.86+.14*cos(24*f+t*6));
      });
      route.getPoint(head,p);
      route.getTangent(head,direction);
      this.fish(p,direction,5.9,19*t,swim);
    }
    // Crest and spray: the brightest frame is 38, the lip lingers much longer.
    for(let i=0;i<3;i++) this.strip(64,water,i===0?white:blue,crest*(i===0 ? .87 : .68),(v,u)=>{
      const a=5.25*u+.046*frame+i*.22;
      const r=5.35+2.25*smooth(frame,32,51)+.36*sin(6*a+i+t*4);
      v.set(r*cos(a),2.5*sin(a*2+i*.6),20.4+r*sin(a));
      return (.25+1.05*sin(PI*u))*(1+.36*cos(17*u+2*t+i));
    });
    for(let i=0;i<(low?16:34);i++){
      const a=i*2.4+t*.65, z=rand(i+31)*2-1, r=Math.sqrt(1-z*z);
      const age=fract(.76*t+rand(i));
      const spray=i%2===0;
      const radius=spray ? 2+smooth(frame,30,60)*(6+4*rand(i)) : 2.6+4.2*age;
      p.set(radius*r*cos(a),radius*r*sin(a),20+radius*z+age*1.7);
      this.sprite(p,.17+.41*rand(i+9),drop,ice,spray?crest*.88:sin(PI*age)*.58);
    }
    for(let i=0;i<(low?12:30);i++){
      const a=i*2.4+t*1.2, r=i%3 ? 1.4 : 4.7;
      p.set(r*cos(a),r*sin(a),i%3 ? -21+51*fract(rand(i)+t*.13) : 15+rand(i)*11);
      this.sprite(p,.36+rand(i+18)*1.1,star,i%5?white:gold,(.5+.5*sin(7*t+i*1.71))**5);
    }
    this.geometry.setDrawRange(0,this.indices);
    for(const attr of Object.values(this.geometry.attributes)) {
      attr.clearUpdateRanges(); attr.addUpdateRange(0,this.count*attr.itemSize); attr.needsUpdate=true;
    }
    this.geometry.index.clearUpdateRanges();
    this.geometry.index.addUpdateRange(0,this.indices);
    this.geometry.index.needsUpdate=true;
  }

  update(scene,models,time,low=false) {
    this.clear();
    if (!models.length) return;
    this.draw(time,low);
    models.forEach((model,i)=>{
      const mesh=this.copies[i] ??= new THREE.Mesh(this.geometry,this.material);
      mesh.name='碎光琉璃 · 游鱼水环';
      mesh.frustumCulled=false;
      mesh.matrixAutoUpdate=false;
      mesh.renderOrder=5;
      model.updateWorldMatrix(true,false);
      mesh.matrix.copy(model.matrixWorld);
      if (model.name===LIULI_BLADE) mesh.matrix.multiply(bladeTransform);
      mesh.matrixWorldNeedsUpdate=true;
      mesh.visible=true;
      if(mesh.parent!==scene)scene.add(mesh);
    });
  }

  clear() { for(const mesh of this.copies) mesh.visible=false; }
  dispose() {
    for(const mesh of this.copies) mesh.removeFromParent();
    this.copies.length=0;
    this.geometry.dispose();
    this.material.dispose();
  }
}
