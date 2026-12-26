import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const V=(...p)=>new T.Vector3(...p);
const {PI,sin,cos,abs}=Math;
const gold=0xc89551,bright=0xffcb76,jade=0x2f6157,ebony=0x252532,bronze=0x824727;
const cx=-.8864,cz=-1.27;

// Generate a new, continuous masonry surface from each contact triangle.
// The sloped stair guides are handled below, as individual treads.
function paving(nodes,assets){
  const xyz=[],uv=[],tri=new T.Triangle(),n=V(),finishes=[];
  for(const m of nodes){
    if(!/^(di01|room0[23]|taijie0[34])$/.test(m.name))continue;
    const {index:{array:a},groups,attributes:{position:p}}=m.geometry;
    for(const {start,count,materialIndex:k} of groups){
      if(k===1||k===3)continue;
      for(let i=start;i<start+count;i+=3){
        tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
        tri.getNormal(n);
        if(tri.getArea()<.00001)continue;
        for(const v of [tri.a,tri.b,tri.c]){
          xyz.push(v.x,v.y,v.z);
          uv.push(abs(n.y)>.65?v.x:abs(n.x)>.65?v.z:v.x,abs(n.y)>.65?v.z:v.y);
          finishes.push(k);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('finish',new T.Float32BufferAttribute(finishes,1));g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({map:assets.slate,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{brickMap:{value:assets.brick},agate:{value:assets.grain},seal:{value:assets.dragons},bandMap:{value:assets.relief}});
    s.vertexShader='attribute float finish; varying float surface;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurface=finish;');
    s.fragmentShader='uniform sampler2D brickMap,agate,seal,bandMap;varying float surface;\n'+s.fragmentShader
    .replace('#include <map_fragment>',`
      vec2 st=vMapUv;
      float grain=texture2D(agate,st*.64).r;
      float coat=texture2D(agate,st*.13+grain*.021).g;
      float wet=smoothstep(.36,.65,.73*coat+.27*grain);
      vec3 flag=texture2D(map,st/5.7).rgb;
      float detail=flag.g;
      vec3 c=flag*vec3(.87,1.19,1.29)*(.66+grain*.83);
      float brass=0.;
      if(surface>4.5&&surface<6.5){
        vec3 slab=texture2D(brickMap,st/6.75).rgb;
        c=slab.g*vec3(.76,1.24,1.25)*(.79+.72*grain);
        detail=slab.g;
        float band=mod(st.y-.4,4.);
        if(surface>5.5&&band<.58){
          float frieze=texture2D(bandMap,vec2(st.x/2.,band/.58)).g;
          c=vec3(1.43,1.19,.58)*frieze;
          detail=frieze;
          brass=max(1.-smoothstep(.02,.049,min(band,.58-band)),smoothstep(.15,.29,frieze));
        }
      }else if(siteWorld.y>11.5){
        float edge=abs(siteWorld.z+1.27);
        float d=length(vec2(abs(siteWorld.x+.89)-83.,edge));
        float trim=abs(edge-2.04);
        brass=1.-smoothstep(.02,.05,min(trim,abs(trim-.146)));
        float weave=abs(mod(st.x+.43,1.2)-.6);
        brass+=step(weave+trim,.234)*step(.154,weave+trim);
        if(d<4.3){
          vec3 img=texture2D(seal,(st-vec2(siteWorld.x<0.?-83.89:82.11,-1.27))/8.48+.5).rgb;
          float crown=1.-smoothstep(3.94,4.02,d);
          c=mix(c,img*vec3(1.,1.28,1.04),crown);
          detail=mix(detail,img.g,crown);
          brass=step(.066,abs(d-4.17))*step(.13,4.3-d)*step(4.,d)+1.-smoothstep(.014,.06,abs(d-4.23));
        }
      }
      diffuseColor.rgb=mix(c,vec3(.73,.395,.102)*(.52+.83*grain),clamp(brass,0.,1.));
      float reliefHeight=detail*.112+grain*.011+.005*brass;
    `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=.56-wet*.22;')
    .replace('#include <normal_fragment_maps>',`
      vec3 vx=dFdx(-vViewPosition),vy=dFdy(-vViewPosition),u=cross(vy,normal),v=cross(normal,vx);
      float det=dot(vx,u);
      normal=normalize(max(1e-7,abs(det))*normal-sign(det)*(dFdx(reliefHeight)*u+dFdy(reliefHeight)*v));
    `).replace('#include <opaque_fragment>',`
      float film=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=vec3(.097,.22,.245)*film*(.25+wet);
      outgoingLight+=vec3(.3,.13,.032)*brass;
      #include <opaque_fragment>
    `);
  };
  const mesh=new T.Mesh(g,mat);mesh.name='天枢 · 龙纹水磨青砖';mesh.receiveShadow=true;
  return mesh;
}

function stairway(m,stone,trim){
  const {attributes:{position:p},index:{array:a}}=m.geometry;
  const tri=new T.Triangle(),top=[],base=[];
  for(let i=0;i<a.length;i+=3){
    tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
    if(tri.getNormal(V()).y<.6)continue;
    const h=Math.min(tri.a.y,tri.b.y,tri.c.y);
    for(const point of [tri.a,tri.b,tri.c]){
      const points=point.y<h+.1?base:top;
      if(!points.some(q=>q.distanceTo(point)<.01))points.push(point.clone());
    }
  }
  if(top.length!==2||base.length!==2)throw new Error('钟乳洞石阶定位失败 '+m.name);
  const b=base[0].clone().lerp(base[1],.5),t=top[0].clone().lerp(top[1],.5);
  const n=26,step=t.clone().sub(b).divideScalar(n);
  const P=frame(b.x,b.y,b.z,Math.atan2(step.x,step.z)),w=base[0].distanceTo(base[1]),d=Math.hypot(step.x,step.z);
  for(let i=0;i<n;i++){
    const z=(i+.5)*d,h=(i+.51)*step.y;
    stone.box(P,0,-b.y+.03,z,w,h+b.y-.03,d+.001,i%2?0x909b96:0x859593,3);
    stone.box(P,0,h-.077,z-.025,w+.025,.077,d+.052,0xadb7ae,3);
    trim.box(P,0,h-.062,z-d*.5-.053,w,.026,.012,i%5?bronze:gold);
    for(const side of [-1,1])trim.box(P,side*(w*.5-.16),h+.003,z,.049,.006,d,gold);
  }
}

// Bronze lattice, pierced sunbursts and suspended votive lights mark both
// ends of the bridge. The jambs sit behind the existing entrance corners.
export function buildCourts(model,nodes,assets,lamps,low){
  model.add(paving(nodes,assets));
  const trim=new Batch(),glow=new Batch(),stone=new Batch(),lacquer=new Batch();
  for(const m of nodes)if(/^Line/.test(m.name))stairway(m,stone,trim);
  function beacon(x,y,z,r){
    const point=h=>V(x,y+r*h,z),ring=(a,b,s,t,c)=>trim.pole(point(a),point(b),s*r,t*r,c,8);
    ring(0,.3,1.22,1.13,ebony);ring(.3,.46,1.1,.84,gold);
    ring(.46,2.34,.69,.46,jade);ring(2.34,2.69,.68,1.21,gold);
    ring(2.69,2.83,1.24,1.06,bronze);
    glow.pole(point(2.8),point(4.43),.75*r,.7*r,0xffae54,8);
    for(let i=0;i<8;i++){
      const o=V(cos(i*PI/4)*.76*r,0,sin(i*PI/4)*.76*r);
      trim.pole(point(2.7).add(o),point(4.51).add(o),.057*r,.075*r,bronze,4);
    }
    ring(4.37,4.48,1.07,1.35,gold);ring(4.48,4.91,1.39,.37,jade);
    ring(4.91,5.31,.32,.019,bright);lamps.push(point(3.53));
  }
  for(const [x,z] of [[-17.105,-18.5],[-18.042,15.674],[17.094,-18.5],[16.157,15.674]]){
    const u=Math.sign(x),v=Math.sign(z);
    beacon(x+u*3.29,16,z-v*3.24,.51);
    beacon(x-u*3.29,16,z+v*3.24,.51);
  }
  for(const x of [-10.8,9])for(const z of [-11.3,8.7])beacon(x,11.78,z,.42);
  for(const x of [-69,67.15])for(const z of [-36.41,33.91])beacon(x,6,z,.51);
  for(const x of [-5.5,3.65])for(const z of [-20.55,18])beacon(x,4.4,z,.34);
  for(const s of [-1,1]){
    const P=frame(cx+s*71.9,12.4,cz,-s*PI/2);
    // The chamber-side lintel is set against the rock, clear of the full
    // 8 m opening. The second row of columns faces the bridge.
    const R=frame(cx+s*73.83,12.4,s<0?-1.27:-1.37,s*PI/2);
    lacquer.box(R,0,8.045,0,12.71,1.34,.55,0x461b14);
    for(const h of [8.06,8.27,9.19,9.39])trim.box(R,0,h,.32,12.76,.072,.11,gold);
    for(let i=-4;i<=4;i++){
      const x=i*1.3;
      for(const side of [-1,1]){
        trim.pole(R(x,8.35,.32),R(x+side*.55,8.77,.32),.045,.043,bronze,4);
        trim.pole(R(x,9.16,.32),R(x+side*.55,8.77,.32),.045,.043,gold,4);
      }
      trim.pole(R(x,8.76,.3),R(x,8.76,.41),.22,.13,jade,8);
    }
    for(const side of [-1,1]){
      beacon(cx+s*74.51,12.24,cz+side*5.44,.51);
      const C=h=>R(side*4.54,h,0);
      trim.pole(C(0),C(8.1),.47,.37,jade,low?8:12);
      for(const [y,r,c] of [[0,.538,ebony],[.46,.53,bronze],[.65,.49,gold],[6.93,.418,gold],[7.12,.45,bronze],[7.65,.51,gold]]){
        trim.pole(C(y),C(y+(y===0?.46:.18)),r,r,c,low?8:12);
      }
      for(let i=0;i<3;i++){
        lacquer.box(R,side*(4.74+i*.145),7.36+i*.255,0,1.14+i*.28,.24,.94+.13*i,0x641f13);
        trim.box(R,side*(4.74+i*.145),7.56+i*.255,0,1.16+i*.28,.054,.96+.13*i,gold);
      }
      if(!low)for(let i=-1;i<=1;i++){
        const z=i===0?.479:.407;
        trim.pole(R(side*4.54+.224*i,.77,z),R(side*4.54+.224*i,6.97,z-.063),.025,.019,gold,5);
      }
      for(const u of [4.27,4.94]){
        const pt=h=>P(side*u,h,1.08);
        trim.pole(pt(0),pt(9.78),.35,.31,jade,10);
        for(const [y,r,c] of [[0,.51,ebony],[.4,.445,gold],[.6,.389,bronze],[1.03,.372,gold],[7.76,.36,gold],[8.02,.46,jade],[8.3,.49,bright],[8.4,.54,bronze]]){
          trim.pole(pt(y),pt(y+(y?.115:.4)),r,r,c,10);
        }
      }
      for(let j=0;j<4;j++){
        const width=1.26+j*.64;
        lacquer.box(P,side*4.63,8.46+j*.31,1.1,width,.25,1.65+j*.45,0x861e12);
        trim.box(P,side*4.63,8.7+j*.31,1.1,width+.02,.071,1.67+j*.45,gold);
      }
      for(const x of [77.8,82.1,86.4]){
        const Q=frame(cx+s*x,12.4,cz+side*8.57,side<0?0:PI);
        lacquer.box(Q,0,1,0,3.89,6.39,.26,0x481610);
        for(const u of [-1.94,0,1.94])trim.box(Q,u,1,.16,.11,6.46,.06,gold);
        for(let j=0;j<4;j++){
          const h=1.06+1.57*j;
          for(const u of [-.93,.93]){
            trim.box(Q,u,h,.16,1.85,.072,.061,gold);
            for(const a of [-1,1]){
              trim.pole(Q(u,h+.21,.19),Q(u+a*.58,h+.78,.19),.045,.041,gold,4);
              trim.pole(Q(u,h+1.34,.19),Q(u+a*.58,h+.78,.19),.045,.041,gold,4);
            }
          }
        }
      }
    }
    lacquer.box(P,0,9.52,1,14,.77,2.19,0x651310);
    for(const y of [9.49,10.22])trim.box(P,0,y,1,14,.09,2.21,gold);
    // Two offset bronze petals form the crest of the portal.
    for(const z of [-.28,2.24]){
      const pts=(a,r,h)=>P(cos(a)*r,9.84+sin(a)*r,z+h);
      for(let i=0;i<20;i++){
        const a=PI*i/10;
        trim.quad(pts(a,.25,0),pts(a-.161,.55,.1),pts(a,i%2?1.28:.92,0),pts(a+.161,.55,.1),bright);
      }
      glow.pole(P(0,9.84,z-.16),P(0,9.84,z+.16),.27,.27,0xffbf50,12);
    }
  }
  const install=(batch,name,material)=>{
    const mesh=batch.mesh(name,material);mesh.castShadow=mesh.receiveShadow=true;model.add(mesh);
  };
  install(trim,'天枢 · 鎏金云阙',new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.42,side:T.DoubleSide}));
  install(stone,'天枢 · 八道登阶',new T.MeshStandardMaterial({vertexColors:true,map:assets.grain,bumpMap:assets.grain,bumpScale:.004,roughness:.53,side:T.DoubleSide}));
  install(lacquer,'天枢 · 朱漆雕栏',new T.MeshStandardMaterial({vertexColors:true,roughness:.27}));
  install(glow,'天枢 · 长明灯',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide}));
}
