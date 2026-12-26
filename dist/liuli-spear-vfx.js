import * as THREE from './vendor/three.module.js';

export const LIULI_SPEAR = 'collection-butterfly-liuli-spear';
export const LIULI_BLADE = 'collection-butterfly-liuli-blade';
const qiankunBlade = 'collection-butterfly-liuli-qiankun-r';
const qiankunSheath = 'collection-butterfly-liuli-qiankun-l';
export function hasLiuliEffect(model) {
  return model.visible && flows.has(model.name);
}

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const fract = x => x - Math.floor(x);
const rand = i => fract(sin(i * 78.233 + .48) * 43758.5453);
const V = THREE.Vector3;

// 枪尾到蝶翼下缘。游鱼绕过握持区，尾迹不在枪头回旋。
const spearRoute = new THREE.CatmullRomCurve3([
  [-1.8,1.2,-17.8], [.7,2.4,-15], [3.1,1.4,-12], [3.2,-1.2,-9.2],
  [.6,-2.8,-6.3], [-2.8,-2.4,-3.6], [-4.1,.3,-.6], [-2.6,2.6,2.2],
  [.6,3,5.3], [3.3,1.6,8.3], [3.5,-1.1,11.1], [2,-2.2,13.8]
].map(p => new V(...p)));

// Sword-local path from the butterfly guard to just below the tip.
const bladeRoute = new THREE.CatmullRomCurve3([
  [2.1,-1.3,7.2], [3.4,-2.1,10], [1.2,-2.6,13], [-2.5,-1.7,15],
  [-4.2,.3,17.4], [-2.9,1.9,20.1], [.2,2.4,22.2], [3.2,1.2,24.1],
  [3.9,-1.2,26.3], [2.4,-2.2,28.5], [-.4,-1.9,30.4], [-1.5,-.6,32]
].map(p => new V(...p)));

// Two fine strands span the whole weapon. Keep the brighter accents on
// the shaft of the spear and clear of the sword's butterfly guard.
const spearFlow = {
  route:spearRoute, start:-21.6, length:53, turns:1.85,
  crestStart:-16, crestLength:26, glowCenter:-5, glowSpacing:8,
  fishStart:-14, fishSpacing:11.5
};
const bladeFlow = {
  route:bladeRoute, start:5.4, length:29.4, turns:1.16,
  crestStart:12, crestLength:19, glowCenter:22, glowSpacing:5,
  fishStart:10, fishSpacing:8.9
};

// 天青听雨的两处握点在 -11.25 和 0。银鱼绕过双手，亮纹在锤颈下方收束。
const hammerFlow = {
  route:new THREE.CatmullRomCurve3([
    [-1.2,1.1,-17.8], [1.2,2,-15.4], [3.2,.6,-12.8], [2.7,-1.9,-10.6],
    [.2,-2.7,-8.3], [-2.9,-1.8,-6], [-3.6,1,-3.9], [-1.7,2.8,-1.7],
    [1.3,2.9,.4], [3.3,.9,2.4], [2.6,-1.7,4.9]
  ].map(p => new V(...p))),
  start:-19.7, length:36.4, turns:1.56,
  crestStart:-16.8, crestLength:19, glowCenter:-9.6, glowSpacing:6.1,
  fishStart:-15.7, fishSpacing:9.1,
  // 两缕细水纹顺着锤头轮廓向外展开，避免被宽锤面挡住。
  steps:112,
  radius:(z,r) => THREE.MathUtils.lerp(r,5.9,smooth(z,.8,7.2)*(1-.64*smooth(z,13,17.4)))
};

// 乾坤刀沿用巨剑的细水纹。刀从蝶翼游向刀尖，鞘从鞘底游向鞘口。
// 只缩放特效，两件错开半个周期，收刀后鞘的水纹仍然连续。
function fitBladeFlow(start,end,width) {
  const scale=(end-start)/bladeFlow.length;
  return new THREE.Matrix4().makeScale(width ?? scale,width ?? scale,scale)
    .setPosition(0,0,start-bladeFlow.start*scale);
}
const flows = new Map([
  [LIULI_SPEAR, {flow:spearFlow}],
  [LIULI_BLADE, {flow:bladeFlow}],
  ['collection-butterfly-liuli-hammer', {flow:hammerFlow}],
  [qiankunBlade, {flow:bladeFlow, transform:fitBladeFlow(3.6,22.25)}],
  [qiankunSheath, {flow:bladeFlow, transform:fitBladeFlow(-18.2,2.85), offset:1.5}],
  // 水纹纵贯双刺的两端，游鱼在左右手交替出现。
  ['collection-butterfly-liuli-dual-r', {flow:bladeFlow, transform:fitBladeFlow(-6.57,5.14,.51)}],
  ['collection-butterfly-liuli-dual-l', {flow:bladeFlow, transform:fitBladeFlow(-6.57,5.14,.51), offset:1.5}],
  ['collection-butterfly-liuli-knuckle-r', {flow:bladeFlow, transform:fitBladeFlow(-3.6,4.39,.41)}],
  ['collection-butterfly-liuli-knuckle-l', {flow:bladeFlow, transform:fitBladeFlow(-3.6,4.39,.41), offset:1.5}],
  ['collection-butterfly-liuli-dual-sword-r', {flow:bladeFlow, transform:fitBladeFlow(.85,11.69,.42)}],
  ['collection-butterfly-liuli-dual-sword-l', {flow:bladeFlow, transform:fitBladeFlow(.85,11.69,.42), offset:1.5}],
  ['collection-butterfly-liuli-dagger', {flow:bladeFlow, transform:fitBladeFlow(2.4,18.65,.64)}]
]);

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

// Share a local-space batch per weapon shape, even in mixed matches.
// Each copy borrows the rendered weapon matrix without altering its bounds.
export class LiuliSpearVfx {
  constructor() {
    this.batches = new Map();
    this.material = material();
    this.copies = [];
    this.bladeFrame = new THREE.Matrix4();
    this.points = Array.from({length: 129}, () => new V());
    this.tangent = new V();
  }

  createBatch() {
    const geometry = new THREE.BufferGeometry();
    const capacity = 4096;
    for (const [name, size] of Object.entries({position:3, path:4, uv:2, ink:4, kind:1})) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capacity*size), size)
        .setUsage(THREE.DynamicDrawUsage));
    }
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(capacity*3),1)
      .setUsage(THREE.DynamicDrawUsage));
    return geometry;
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

  drawFlow(t,low,{frame,swim,flash,crest},flow) {
    const {route,start,length,turns}=flow;
    const p=new V(), direction=new V();
    for (let i=0;i<2;i++) {
      this.strip(flow.steps ?? 76,water,i ? ice : blue,i ? .4 : .51,(v,u)=>{
        const a=tau*turns*u+i*PI-t*1.8;
        const z=start+length*u;
        const radius=1.1+1.38*sin(PI*u)+.23*sin(15*u+t*3);
        const r=flow.radius ? flow.radius(z,radius) : radius;
        v.set(r*cos(a),.72*r*sin(a),z);
        return (.14+.32*sin(PI*u))*(1+.22*sin(16*u-4*t+i));
      });
    }
    // A single wake follows the fish up the blade and thins out behind it.
    const head=THREE.MathUtils.clamp((frame-10)/25,0,1);
    if (head>0 && frame<60) {
      const tail=smooth(frame,17,60);
      this.strip(80,water,ice,.72*(1-smooth(frame,31,60)),(v,u)=>{
        route.getPoint(tail+(head-tail)*u,v);
        return (.14+.61*u)*(.88+.12*sin(18*u-t*5));
      });
      route.getPoint(head,p);
      route.getTangent(head,direction);
      this.fish(p,direction,4.45,19*t,swim);
    }
    // The crest travels in two tapered arcs towards the tip.
    const lift=smooth(frame,29,86);
    for (const side of [-1,1]) {
      this.strip(64,water,side>0 ? blue : white,.58*crest,(v,u)=>{
        const a=4.2*u-.048*frame;
        const r=1.35+(2.75-lift)*sin(PI*u);
        v.set(side*r*cos(a),side*.7*r*sin(a),flow.crestStart+6*lift+u*(flow.crestLength-3*lift));
        return (.1+.52*sin(PI*u))*(1+.16*cos(21*u+t*4));
      });
      p.set(side*1.25,-side*.65,flow.glowCenter+side*flow.glowSpacing+5*lift);
      this.sprite(p,3.4,mist,blue,.09+.16*flash);
      this.sprite(p,2.6,halo,ice,.08+.17*flash);
    }
    for (let i=0;i<3;i++) {
      const a=t*1.68+i*tau/3, r=2.94;
      p.set(r*cos(a),r*sin(a),flow.fishStart+i*flow.fishSpacing+2.1*sin(a));
      direction.set(-r*sin(a),r*cos(a),2.1*cos(a)).normalize();
      this.fish(p,direction,1.55,12*t+i,.83,true);
    }
    for (let i=0;i<(low ? 14 : 28);i++) {
      const age=fract(rand(i)+t*(.19+.08*rand(i+4)));
      const a=i*2.4+t, r=1.5+rand(i+9)*2.2;
      p.set(r*cos(a),.75*r*sin(a),start+1+(length-1.6)*age);
      const fade=sin(PI*age);
      if(i%2) this.sprite(p,.12+.24*rand(i+7),drop,ice,fade*(.42+.26*crest));
      else this.sprite(p,.36+.58*rand(i+5),star,i%6 ? white : gold,fade*(.5+.5*sin(6*t+i))**4);
    }
  }

  draw(time,low,modelName=LIULI_SPEAR) {
    if (!this.batches.has(modelName)) this.batches.set(modelName,this.createBatch());
    this.geometry=this.batches.get(modelName);
    this.indices=this.count=0;
    const {flow,offset=0}=flows.get(modelName);
    this.material.uniforms.clock.value=time%300;
    this.drawFlow((time+offset)%300,low,liuliPhase(time+offset),flow);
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
    for(const name of flows.keys()) {
      if (models.some(m=>m.name===name)) this.draw(time,low,name);
    }
    models.forEach((model,i)=>{
      const geometry=this.batches.get(model.name);
      const mesh=this.copies[i] ??= new THREE.Mesh(geometry,this.material);
      mesh.geometry=geometry;
      mesh.name='碎光琉璃 · 游鱼水环';
      mesh.frustumCulled=false;
      mesh.matrixAutoUpdate=false;
      mesh.renderOrder=5;
      model.updateWorldMatrix(true,false);
      mesh.matrix.copy(model.matrixWorld);
      const frame=model.userData.butterflyBlade?.frame;
      if (frame) mesh.matrix.multiply(this.bladeFrame.fromArray(frame));
      const {transform}=flows.get(model.name);
      if (transform) mesh.matrix.multiply(transform);
      mesh.matrixWorldNeedsUpdate=true;
      mesh.visible=true;
      if(mesh.parent!==scene)scene.add(mesh);
    });
  }

  clear() { for(const mesh of this.copies) mesh.visible=false; }
  dispose() {
    for(const mesh of this.copies) mesh.removeFromParent();
    this.copies.length=0;
    for (const geometry of this.batches.values()) geometry.dispose();
    this.batches.clear();
    this.material.dispose();
  }
}
