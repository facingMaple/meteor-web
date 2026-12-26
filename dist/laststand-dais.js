import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
const {PI,sin,cos}=Math;
const V=(...xyz)=>new T.Vector3(...xyz);
const gilt=0xe6b76b,ochre=0xb88340,ink=0x47636a,bronze=0x6c9185;

// Chased metal catches glints on raised edges, with darker, rougher pits.
// The dragon disc and the strips on the four faces share the same finish.
function chased(assets,low,map=assets.dial){
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.uniforms.patina={value:assets.grain};
    s.fragmentShader='uniform sampler2D patina;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float grain=texture2D(patina,vMapUv*8.).b;
      float worn=texture2D(patina,vMapUv*2.4).r;
      vec3 castColor=diffuseColor.rgb;
      float metal=smoothstep(.017,.24,castColor.r-castColor.b);
      float high=dot(castColor,vec3(.5,.42,.08));
      float h=high*.046+metal*.008+grain*.005;
      diffuseColor.rgb*=mix(vec3(.55,.84,.87),vec3(1.18,1.03,.79),metal)*(.74+.63*grain);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.043,.15,.128),metal*.55*(1.-smoothstep(.15,.44,worn)));
    `).replace('#include <normal_fragment_maps>',`
      ${low?'':`
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      normal=normalize(max(abs(det),1e-8)*normal-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));`}
      metalnessFactor=.08+.41*metal;
      roughnessFactor=clamp(.76-.24*metal-.26*high+.13*grain,.31,.83);
    `).replace('#include <opaque_fragment>',`
      vec3 glint=reflectedLight.directSpecular;
      outgoingLight+=glint/(1.+glint*2.2)-glint;
      outgoingLight+=vec3(.19,.32,.38)*pow(1.-abs(dot(normal,normalize(vViewPosition))),4.)*(.18+high);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function chainLink(low){
  // Elliptical centre line with a constant round cross section.
  const p=[],uv=[],indices=[],n=low?16:30,k=low?6:10;
  for(let i=0;i<=n;i++){
    const t=i*2*PI/n,tx=.66*cos(t),ty=1.37*sin(t);
    const len=Math.hypot(tx,ty);
    for(let j=0;j<=k;j++){
      const a=j*2*PI/k,r=.194*cos(a);
      p.push(1.37*cos(t)+r*tx/len,.66*sin(t)+r*ty/len,.194*sin(a));
      uv.push(i*3/n,j/k);
      const idx=i*(k+1)+j,next=idx+k+1;
      if(i<n&&j<k)indices.push(idx,next,idx+1,next,next+1,idx+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

// A continuous, one-sided tread spans the openings between interlocked
// links. Follow their sag, but smooth out the alternating high and low hoops.
function chainTread(at,across,count,index,material){
  const vertices=[],indices=[];
  for(let i=0;i<count;i++){
    const t=i/(count-1),p=at(t);
    // The first shackle is sunk into the dais. Ramp up from its cap.
    const crown = .58 + .17 * t + (i % 2 ? .065 : -.065);
    p.y += i === 0 ? .37 : crown;
    // The remaining width of a .85 m half-link is covered by the foot probes.
    for(const side of [-.63,.63]){
      vertices.push(p.x+across.x*side,p.y,p.z+across.z*side);
    }
    const j=2*i;
    if(i)indices.push(j-2,j,j-1,j-1,j,j+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);
  const tread=new T.Mesh(g,material);
  tread.name='决死阵 · 悬索落脚面 '+(index+1);
  tread.visible=false;
  tread.userData.chain=true;
  return tread;
}

function suspend(parent,assets,low,cx,cz){
  const ends=[[-27.7,22.5,-26.8],[28.4,21.7,-26.8],[28.4,22.5,29.2],[-27.7,22.5,29.2]];
  const count=16;
  const iron=new T.MeshStandardMaterial({map:assets.grain,roughness:.48,metalness:.39,
    bumpMap:low?null:assets.grain,bumpScale:.034});
  const links=new T.InstancedMesh(chainLink(low),iron,count*4);
  const treads=[],contact=new T.MeshBasicMaterial({side:T.FrontSide,visible:false});
  links.name='决死阵 · 四方悬索';
  links.castShadow=links.receiveShadow=true;
  for(const [index,xyz] of ends.entries()){
    const b=V(...xyz),a=V(cx+Math.sign(b.x)*7.55,4.39,cz+Math.sign(b.z)*7.55);
    const at=t=>a.clone().lerp(b,t).addScaledVector(V(0,-1,0),7.8*t*(1-t));
    const across=V(b.z-a.z,0,a.x-b.x).normalize();
    treads.push(chainTread(at,across,count,index,contact));
    for(let i=0;i<count;i++){
      const t=i/(count-1),x=at(t+.001).sub(at(t-.001)).normalize();
      const y=across.clone().applyAxisAngle(x,i*PI/2+.27+.065*sin(17*i));
      const mat=new T.Matrix4().makeBasis(x,y,x.clone().cross(y)).setPosition(at(t));
      links.setMatrixAt(index*count+i,mat);
      links.setColorAt(index*count+i,new T.Color(i%5===0?0xffd286:0x7c9295).multiplyScalar(i%5===0?1.94:1.21));
    }
  }
  parent.add(links,...treads);
  return treads;
}

export function buildDais(parent,hull,assets,low){
  const box=hull.geometry.boundingBox,mid=box.getCenter(V()),y=box.max.y;
  const stone=new Batch(),trim=new Batch(),art=new Batch(),frieze=new Batch(),base=frame(mid.x,y,mid.z,0);
  stone.box(base,0,-4.06,0,15.57,3.99,15.57,0x929d9a,5);
  const r=7.99;
  art.quad(base(-r,0,r),base(r,0,r),base(r,0,-r),base(-r,0,-r),0xffffff);
  for(let side=0;side<4;side++){
    const p=frame(mid.x,y,mid.z,side*PI/2);
    // Stepped plinth and a band of carved panels, kept flush to the collision face.
    for(const [h,height,w,c] of [[-4,.34,7.93,ink],[-3.64,.38,7.85,0xaeae9c],
      [-3.2,.32,7.96,0xbcbdb7],[-2.83,2.04,7.82,ink],[-.71,.39,7.93,0xccccbb],[-.29,.26,7.99,ink]]){
      stone.box(p,0,h,w-.125,2*w,height,.25,c,3.76);
    }
    for(const [h,t] of [[-3.72,.09],[-3.24,.084],[-2.9,.105],[-.83,.13],[-.37,.056],[-.083,.067]])
      trim.box(p,0,h,7.934,15.965,t,.114,h<-1?ochre:gilt,2.45);
    // One guardian per elevation, flanked by two recessed sun dials.
    frieze.quad(p(-4.29,-3.35,8.002),p(4.29,-3.35,8.002),p(4.29,-.49,8.002),p(-4.29,-.49,8.002),0xffffff);
    for(const h of [-3.41,-.49])trim.box(p,0,h,7.99,8.68,.06,.066,gilt);
    for(const s of [-1,1]){
      const x=5.74*s;
      art.quad(p(x-1.02,-2.84,7.86),p(x+1.02,-2.84,7.86),p(x+1.02,-.8,7.86),p(x-1.02,-.8,7.86),0xeee8cb);
      for(const k of [4.35,4.67,6.81,7.13])trim.box(p,s*k,-3.39,7.934,.085,2.93,.18,k===4.35?gilt:ochre);
      for(let i=0;i<6;i++){
        const h=-3.18+i*.51;
        trim.pole(p(4.51*s,h,7.85),p(4.51*s,h,8),.118,.071,gilt,8);
      }
    }
    for(const s of [-1,1]){
      trim.box(p,s*7.58,-3.74,7.88,.74,3.59,.226,bronze);
      trim.box(p,s*7.58,-3.74,7.99,.48,3.59,.046,ochre);
      for(let j=0;j<5;j++){
        const x=s*7.58,h=-3.4+j*.726;
        trim.pole(p(x,h,8),p(x,h,8.09),.155,.087,gilt,8);
      }
    }
    trim.pole(p(7.5,-.53,7.5),p(7.5,.12,7.5),.61,.51,ochre,12);
    trim.pole(p(7.5,.12,7.5),p(7.5,.19,7.5),.44,.38,gilt,12);
  }
  for(const [b,n,m] of [[art,'双龙托日',chased(assets,low)],
    [frieze,'兽面衔环',chased(assets,low,assets.relief)],
    [stone,'悬台石座',new T.MeshStandardMaterial({vertexColors:true,map:assets.slate,roughness:.81,
      bumpMap:low?null:assets.slate,bumpScale:.15})],
    [trim,'包铜',new T.MeshStandardMaterial({vertexColors:true,map:assets.grain,roughness:.48,
      metalness:.31,bumpMap:low?null:assets.grain,bumpScale:.035})]]){
    const mesh=b.mesh('决死阵 · '+n,m);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  }
  return suspend(parent,assets,low,mid.x,mid.z);
}
