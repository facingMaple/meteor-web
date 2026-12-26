// The spear vortex and hammer updraft share a proxy surface and noise map.
// One front surface per caster: no back-face glare when the camera enters it.
import * as THREE from './vendor/three.module.js';
import { sampleEffectKeys } from './native-effect-transforms.js';

// A small seamless turbulence map. Two advected samples give liquid wisps
// without a screen capture, extra render targets or a stack of particles.
function cloudMap() {
  const size = 128, field = new Float32Array(size * size);
  let seed = 917;
  const smooth = x => x*x*(3-2*x);
  for (let cells=4, weight=.51; cells<=64; cells*=2, weight*=.5) {
    const grid = Float32Array.from({length: cells*cells}, () => {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      return seed / 4294967296;
    });
    for (let y=0; y<size; y++) {
      const v=y*cells/size, j=Math.floor(v), b=smooth(v-j);
      const row=j*cells, next=((j+1)%cells)*cells;
      for (let x=0; x<size; x++) {
        const u=x*cells/size, i=Math.floor(u), a=smooth(u-i), k=(i+1)%cells;
        field[y*size+x]+=weight*((1-b)*((1-a)*grid[row+i]+a*grid[row+k])
          +b*((1-a)*grid[next+i]+a*grid[next+k]));
      }
    }
  }
  const texture = new THREE.DataTexture(Uint8Array.from(field, n=>n*255),size,size,THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function auraMaterial(cloud) {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: true, depthWrite: false, toneMapped: false,
    // Use a tinted transmission layer plus independent luminous highlights.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { cloud: { value: cloud } },
    vertexShader: `
      attribute vec4 aura;
      attribute float groundOffset;
      attribute vec2 warmth;
      attribute float hammerPhase;
      varying vec4 params;
      varying vec2 charge;
      varying float altitude;
      varying vec3 surface;
      varying vec3 viewNormal;
      varying vec3 toEye;
      varying float phase;
      void main() {
        mat4 mv = modelViewMatrix * instanceMatrix;
        vec4 p = mv * vec4(position,1.);
        altitude = normal.y*length(instanceMatrix[0].xyz) + groundOffset;
        surface = normal;
        viewNormal = normalize(mat3(mv)*normal);
        toEye = -p.xyz;
        params = aura;
        charge = warmth;
        phase = hammerPhase;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D cloud;
      varying vec4 params;
      varying vec2 charge;
      varying float altitude;
      varying vec3 surface;
      varying vec3 viewNormal;
      varying vec3 toEye;
      varying float phase;
      void main() {
        float t=params.x;
        float hot=params.y;
        vec3 n=normalize(surface);
        vec3 vn=normalize(viewNormal);
        float facing=clamp(dot(vn,normalize(toEye)),0.,1.);
        float edge=1.-facing;
        float rim=edge*edge;
        // Rotate the flow on the sphere itself. Cartesian projections keep
        // the crown and the seam behind the caster continuous.
        float theta=t*mix(.77,-.46,hot);
        vec2 q=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*n.xz;
        vec2 uv=vec2(q.x+.49*q.y, n.y-.38*q.y+.13*q.x);
        uv.y-=t*mix(.14,.28,hot);
        float curl=texture2D(cloud,uv*vec2(.64,1.2)).r-.5;
        vec2 flow=uv*vec2(.85,2.2)+vec2(.19*t,curl*.92);
        float mist=texture2D(cloud,flow).r;
        float glints=0.;
        if(params.w>.5) {
          float grain=texture2D(cloud,flow*2.64+vec2(curl,-.17*t)).r;
          mist+=.24*(grain-.5);
          glints=smoothstep(.71,.85,grain)*smoothstep(.5,.75,mist);
        }
        if(phase>=0.) {
          // 俯爆压头灯. Separate the thin lit rim, drifting glass and
          // moving gold seams. Keep the fighter clear behind the centre.
          float lift=smoothstep(3.64,5.35,t);
          float beat=sin(3.14159265*phase);
          float mantle=1.-smoothstep(.54,.94,facing);
          float frost=.5+.5*cos(4.*q.y-3.*q.x+4.8*n.y-2.9*t+curl*4.);
          vec3 bronze=mix(vec3(1.,.20,.035),vec3(1.,.71,.21),frost);
          vec3 azure=mix(vec3(.16,.31,1.),vec3(.17,.98,1.),frost);
          vec3 glass=mix(bronze,azure,.17+.8*lift);
          vec3 sun=vec3(1.,.68,.23);
          vec3 pearl=mix(vec3(1.,.92,.65),vec3(.68,.98,1.),lift);
          float tide=n.y+.18*q.x-.14*q.y+.23*curl;
          float fold=sin(9.*tide-3.3*t+.87*sin(4.*q.y+t)+2.5*mist);
          float folded=smoothstep(.19,.77,mist+.45*curl);
          float wisp=smoothstep(-.58,.95,fold)*folded;
          float stria=exp(-12.*abs(fold-.37))*folded;
          float rimLight=exp(-9.*facing);
          float inner=exp(-31.*abs(facing-.24-.14*curl));
          // Three curving fault lines cross the globe obliquely. The
          // bright patches move in opposite directions along their edges.
          float bend=.12*sin(4.*n.y+5.*q.x+t)+.13*curl;
          float fault=min(abs(q.x+.42*n.y+bend),abs(q.y-.5*n.y-bend));
          fault=min(fault,abs(tide+.22*cos(3.*q.y-2.31*t)));
          float seam=exp(-52.*fault)+.31*exp(-12.*fault);
          float glint=.24+.76*smoothstep(.24,.76,mist+.16*sin(t*5.+q.x*8.));
          // The eight ground pulses climb from the floor to the crown.
          float crest=abs(n.y+.52-1.57*phase+.09*curl);
          float wave=beat*(exp(-19.*crest)+.42*exp(-5.*crest));
          float contact=exp(-9.*abs(altitude));
          float sheen=pow(max(0.,dot(vn,vec3(-.53,.65,.54))),21.);
          // Eight gold trigrams on a tilted belt. The strokes trail the
          // moving glint, leaving the middle of the sphere transparent.
          float sector=atan(q.y,q.x+.00001)*1.27323954;
          float column=abs(fract(sector+.5)-.5);
          float signId=mod(floor(sector+.5),8.);
          float level=10.8*(n.y+.29*q.x-.18*q.y);
          float row=clamp(floor(level+.5),-1.,1.);
          float solid=mod(floor(signId/exp2(row+1.)),2.);
          float bar=(1.-smoothstep(.16,.26,abs(level-row)))*
            (1.-smoothstep(.209,.233,column))*mix(smoothstep(.028,.056,column),1.,solid);
          float ray=.5+.5*cos(2.35619449*sector-3.6*t);
          float gilding=bar*(.35+1.38*ray*ray+.76*beat)*smoothstep(.06,.29,facing);
          vec3 light=glass*(.29+.89*wisp+.42*folded+rim*1.32);
          light+=pearl*(.77*stria+1.61*rimLight+inner*glint+1.52*sheen+glints);
          light+=sun*(seam*glint*(1.58+lift)+.97*contact+1.83*gilding);
          light+=mix(sun,pearl,.53)*(1.86*wave);
          float opacity=.37+.72*rim+.37*folded;
          gl_FragColor=vec4(light,opacity)*params.z*(.065+.935*mantle);
          return;
        }
        if(hot>.5) {
          // The proxy is a sampling volume only. Fade to zero at both
          // grazing angles and the centre, with no continuous surface.
          float clear=smoothstep(.035,.31,facing)*(1.-smoothstep(.68,.94,facing));
          float rise=n.y+.32*q.x-.21*q.y+.26*curl;
          float fold=sin(8.*rise-4.2*t+1.35*sin(q.x*4.+t)+1.86*mist);
          float billow=smoothstep(.36,.81,mist+.54*curl);
          float plume=smoothstep(-.42,.99,fold)*billow;
          float silk=exp(-8.*abs(fold-.48))*smoothstep(.54,.77,mist+.25*curl);
          float shimmer=.5+.5*sin(3.3*t+q.y*4.6+5.*n.y+curl*8.);
          vec3 dawn=mix(vec3(.38,.79,1.),vec3(1.,.54,.18),shimmer);
          // Give the moving wisps some body between pulses. Only the
          // vapour absorbs background light, leaving the centre clear.
          float haze=.52*billow+.32*plume;
          vec3 light=dawn*(1.36*plume+haze)+vec3(1.,.93,.72)*(.77*silk+glints);
          gl_FragColor=vec4(light,.56*haze)*clear*params.z;
          return;
        }
        float silk=smoothstep(.35,.74,mist+.42*curl);
        float vein=1.-smoothstep(.0,.057,abs(mist+.34*curl-.63));
        float lip=1.-smoothstep(.04,.26,facing);
        float seam=1.-smoothstep(.0,.032,abs(facing-.34-.19*curl));
        float sheen=pow(max(0.,dot(vn,vec3(-.46,.72,.52))),18.);
        float sweep=1.-smoothstep(.0,.09,abs(n.y+.25*curl-.57*sin(3.2*t+q.x*1.8)));
        float angle=2.15*t+2.35*n.y+2.48*q.x+1.35*q.y+1.83*curl+3.25*facing;
        float ribbon=.5+.5*sin(angle);
        float opal=smoothstep(.06,.96,cos(angle*.79+1.3*silk));
        float line=.51*lip+seam*(.13+.37*silk)+.24*sheen;
        float thread=(.14*vein+.21*silk+.12*sweep)*(.08+1.08*edge);
        // Staggered scallops, strongest near the silhouette.
        vec3 bright=mix(vec3(.12,.94,.94),vec3(.72,.52,1.),charge.x*opal);
        bright=mix(bright,vec3(1.,.79,.36),charge.y*(.19+.78*ribbon));
        float rows=n.y*11.+t*.82;
        float col=atan(q.y,q.x)*5.092958+floor(rows)*.5;
        float dx=fract(col)-.5;
        float scale=1.-smoothstep(.018,.071,abs(fract(rows)-.35-1.37*dx*dx));
        float facets=scale*smoothstep(.24,.76,edge)*(.14+.46*silk)*(1.-smoothstep(.78,.97,abs(n.y)));
        float density=.014+.18*rim+.04*silk;
        vec3 pearl=mix(bright,vec3(1.),.71);
        vec3 color=bright*(density+thread*.58+facets)+pearl*(line*.81+glints*edge);
        if(abs(altitude)<.28) {
          float base=1.-smoothstep(.0,.28,abs(altitude));
          color+=bright*base*(.14+.27*silk);
          color+=pearl*.23*base*base*base;
        }
        float breath=.5-.5*cos(13.962634*t);
        float gaps=smoothstep(.12,.84,.58*silk+.42*ribbon);
        color*=.095+gaps*(.19+.28*breath);
        density*=.16;
        gl_FragColor=vec4(color, density)*params.z;
      }`
  });
}

const clamp = n => Math.min(1,Math.max(0,n));
const smooth = n => { const x=clamp(n); return x*x*(3-2*x); };

export class SkillAuras {
  constructor(scene) {
    const capacity=12; // Same cap as the live effect graph, including tails.
    this.cloud=cloudMap();
    const geometry=new THREE.SphereGeometry(1,64,40);
    this.params=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4)
      .setUsage(THREE.DynamicDrawUsage);
    this.groundOffset=new THREE.InstancedBufferAttribute(new Float32Array(capacity),1)
      .setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aura',this.params);
    geometry.setAttribute('groundOffset',this.groundOffset);
    this.warmth=new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2)
      .setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('warmth',this.warmth);
    this.hammerPhase=new THREE.InstancedBufferAttribute(new Float32Array(capacity),1)
      .setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('hammerPhase',this.hammerPhase);
    this.mesh=new THREE.InstancedMesh(geometry,auraMaterial(this.cloud),capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.name='流光气罩';
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=3;
    this.transform=new THREE.Matrix4();
    this.center=new THREE.Vector3();
    this.scale=new THREE.Vector3();
    this.key=new Array(28);
    this.clear();
    scene.add(this.mesh);
  }
  clear() {
    this.mesh.visible=false;
    this.mesh.count=0;
  }
  // Read only the spherical attack keys. The hammer's later flat shock
  // volume grows to 65x and must never scale the skin around the caster.
  radius(e, name) {
    const source=e.names.get(name)?.source;
    const key=source && sampleEffectKeys(source.keys,e.time,this.key);
    if(!key){
      this.key[12]=this.key[13]=1;
      return 2.4;
    }
    return .08*source.dimensions[0]*key[8];
  }
  add(e, world, eye, gain, detail, inverse) {
    // Only the bell has a lingering surface. Spin and hammer hand off
    // directly to their next stage, without drawing two shells at once.
    if((!e.live && e.brushPose.id!==567) || this.mesh.count>=this.params.count)return;
    const t=e.time;
    let clock=t, heat=1, height=1.06, radius, strength;
    let phase=-1,collapse=0;
    switch(e.brushPose.id) {
      case 293: // 万圣龙王破 — inflate during the sustained spin.
        heat=0;
        radius=this.radius(e,'attackball01');
        strength=smooth(t/.24);
        break;
      case 294: // Draw the field back into the releasing thrust.
        if(t>=.34)return;
        heat=0;
        clock+=3.47;
        // At .237 s the attack ball expands again in a single frame for
        // the outgoing shock. Finish the inward motion on the caster.
        radius=this.radius(e,'attackball');
        if(t>=.237)radius=1.8*(1-smooth((t-.237)/.103));
        strength=1-smooth(t/.34);
        break;
      case 325: { // 俯爆压头灯 — the sphere travels with the rising hammer.
        if(t<=1.8)return;
        radius=this.radius(e,'attackball')*(.4+.6*smooth((t-1.8)/.24));
        // Use the same expansion keys as the ground pressure wave.
        const keys=e.names.get('attackwave')?.source.keys??[];
        phase=0;
        for(let i=0;i+2<keys.length;i+=3){
          const start=keys[i][0],end=keys[i+2][0];
          if(t>=start&&t<end){phase=(t-start)/(end-start);break;}
        }
        strength=smooth((t-1.8)/.24)*(.236+.074*Math.sin(Math.PI*phase)**2+.044*smooth((t-3.84)/1.46));
        break;
      }
      case 326:
        if(t>=1.1)return;
        clock+=5.3;
        phase=0;
        collapse=smooth((t-.73)/.37);
        radius=this.radius(e,'attackball01')*(1-.96*collapse);
        strength=(.28+.11*collapse)*(1-smooth((t-.995)/.105));
        break;
      case 567: // 金钟罩 — a soft second breath as the guard closes.
        if(t>=1.13)return;
        radius=2.08*(1-(1-clamp(t*3.6))**3);
        height=.57*radius;
        strength=(.16+.12*Math.sin(t*7)**2)*smooth(t/.22)*(1-smooth((t-.77)/.36));
        break;
      default: return;
    }
    if(heat===0)e.spearRadius=radius;
    const center=this.center.set(0,height,0);
    if(collapse>0){
      const head=e.limbs?.[0]?.path.at(-1)?.point;
      if(head)center.applyMatrix4(world).lerp(head,collapse).applyMatrix4(inverse);
    }
    // Ease out near the camera before its near plane can slice through the skin.
    const distance=eye.distanceTo(center);
    strength*=gain*smooth((distance-radius)/1.45);
    if(strength<.005)return;
    const slot=this.mesh.count++;
    this.transform.makeTranslation(center.x,center.y,center.z).scale(this.scale.setScalar(radius)).premultiply(world);
    this.mesh.setMatrixAt(slot,this.transform);
    this.params.setXYZW(slot,clock,heat,strength,detail?1:0);
    this.hammerPhase.setX(slot,phase);
    if(heat===0)this.warmth.setXY(slot,smooth((clock-.42)/1.44),smooth((clock-2.08)/1.15));
    else this.warmth.setXY(slot,0,0);
    // Outside the sphere for airborne casts, so no false floor is visible.
    this.groundOffset.setX(slot,e.actor.grounded ? height : radius+1);
  }
  flush() {
    if(!this.mesh.count)return;
    this.mesh.instanceMatrix.needsUpdate=true;
    this.params.needsUpdate=true;
    this.groundOffset.needsUpdate=true;
    this.warmth.needsUpdate=true;
    this.hammerPhase.needsUpdate=true;
    this.mesh.visible=true;
  }
  dispose() {
    this.clear();
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.cloud.dispose();
  }
}
