import * as T from './vendor/three.module.js';
import { Batch, frame } from './snow-city-craft.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const {PI,cos,sin}=Math, tau=2*PI, both=[-1,1];
const cedar=0xa65733, red=0xa62b1b, wine=0x541b15, dark=0x382427, jade=0x166362;
const gold=0xf6bd65, brass=0xb67d41, iron=0x343039, bronze=0x875532;
const wheelX=-14.85, wheelY=5.16, raised=7.4;

function batches(){
  return { wood:new Batch(), trim:new Batch(), roof:new Batch(), light:new Batch(), paper:new Batch(), stone:new Batch() };
}

function join(node, parts, materials, low){
  for(const [key,part] of Object.entries(parts)){
    if(!part.pos.length)continue;
    const mesh=part.mesh(node.name+' · '+key,materials[key]);
    mesh.receiveShadow=!low&&!mesh.material.isMeshBasicMaterial;
    mesh.castShadow=mesh.receiveShadow&&(key==='wood'||key==='roof');
    node.add(mesh);
  }
}

// Turn a local frame upright, for wheel spokes, turned copper trim and pulleys.
const spoke=(angle,x=0,y=0,z=0)=>(r,t,d)=>v(x+r*cos(angle)-t*sin(angle),y+r*sin(angle)+t*cos(angle),z+d);
function annulus(b,P,inner,outer,z,depth,n,color){
  const p=(i,r,d)=>P(r*cos(i*tau/n),r*sin(i*tau/n),z+d*depth/2);
  for(let i=0;i<n;i++){
    for(const side of both)b.quad(p(i,inner,side),p(i,outer,side),p(i+1,outer,side),p(i+1,inner,side),color);
    for(const r of [inner,outer])if(r)b.quad(p(i,r,-1),p(i+1,r,-1),p(i+1,r,1),p(i,r,1),color);
  }
}

// Split-rim noria: the large rings and buckets rotate on the same axle.
function wheel({wood,trim},low){
  const n=low?32:48, paddles=low?24:32;
  for(const side of both){
    const z=side*.92;
    annulus(wood,v,6.72,7.22,z,.32,n,0xc28248);
    annulus(wood,v,4.85,5.04,z-.14*side,.2,n,cedar);
    for(const r of [6.8,7.1])annulus(trim,v,r,r+.063,z+side*.174,.036,n,brass);
    annulus(trim,v,.86,1.33,z,.39,24,bronze);
    annulus(trim,v,.97,1.1,z+side*.2,.045,24,gold);
    for(let i=0;i<16;i++){
      const P=spoke(i*tau/16);
      wood.box(P,3.78,-.115,z,6,.23,.26,i%2?0xc0824d:0x945128,3);
      trim.box(P,6.97,-.185,z,.65,.37,.38,i%2?bronze:iron);
      trim.pole(P(6.97,0,z),P(6.97,0,z+side*.23),.098,.082,gold,6);
      const Q=spoke((i+1)*tau/16);
      if(!low)wood.pole(P(2.89,0,z),Q(5.82,0,z),.071,.075,0xc6854d,5);
      trim.pole(P(6.02,0,z),Q(6.02,0,z),.045,.045,brass,4);
    }
  }
  for(let i=0;i<paddles;i++){
    const P=spoke(i*tau/paddles);
    wood.box(P,7.07,-.04,0,.91,.14,2.41,i%3?0x9d5533:0xc88d51,2.1);
    wood.box(P,7.4,-.255,0,.135,.32,2.4,cedar);
    trim.box(P,7.41,-.265,0,.153,.056,2.43,brass);
    wood.pole(P(6.59,0,-1.12),P(6.59,0,1.12),.09,.092,cedar,5);
  }
  annulus(wood,v,0,.86,0,3.38,24,0xb45b30);
  annulus(trim,v,0,.405,0,6.12,16,bronze);
  for(const side of both){
    annulus(trim,v,0,.54,side*3.1,.21,12,gold);
    annulus(trim,v,0,.35,side*3.21,.045,8,iron);
    annulus(trim,v,0,.19,side*3.24,.04,8,brass);
  }
}

function bearings({wood,trim,stone},low){
  for(const side of both){
    const z=side*2.3;
    for(const k of both){
      const x=wheelX+3.47*k;
      stone.box(v,x,-4,z,1.24,3.56,1.36,0xb0b5bc,2);
      stone.box(v,x,-.6,z,1.39,.25,1.49,0xbebfc2,2);
      wood.pole(v(x,-.42,z),v(wheelX,wheelY+.32,z),.38,.34,0xb76e42,8);
      wood.box(v,x,-.35,z,.74,1.27,.73,cedar);
      trim.box(v,x,.7,z,.76,.15,.76,brass);
      if(!low)wood.pole(v(x,-.32,z),v(wheelX+1.3*k,1.15,z),.147,.147,cedar);
    }
    wood.box(v,wheelX,.78,z,8.2,.36,.65,0xbf7142,3);
    wood.box(v,wheelX,4.39,z,3.2,.36,.92,0xd5763e,3);
    trim.box(v,wheelX,4.74,z,1.29,.97,.75,iron);
    for(const d of both)trim.box(v,wheelX+d*.52,4.32,z,.15,1.49,.97,brass);
    for(let j=0;j<7;j++)trim.pole(v(wheelX-2.82+j*.94,.96,z),v(wheelX-2.82+j*.94,.96,z+side*.38),.086,.092,gold,6);
  }
  // Flume and its braced stilts. Its lip feeds the outer buckets.
  for(const x of [-25.1,-22.75]){
    for(const z of [-.73,.73]){
      wood.box(v,x,-3,z,.32,13.4,.34,cedar,3);
      for(const h of [.41,4.9,9.27])trim.box(v,x,h,z,.36,.16,.38,bronze);
    }
    for(const h of [.36,4.84,9.2])wood.box(v,x,h,0,.36,.31,2.14,cedar);
  }
  for(const z of [-.73,.73])for(const h of [.64,5.13]){
    wood.pole(v(-25.1,h,z),v(-22.75,h+4.1,z),.11,.11,0xb07a45);
    wood.pole(v(-22.75,h,z),v(-25.1,h+4.1,z),.11,.11,0xb07a45);
  }
  wood.box(v,-25.71,9.64,0,9.4,.22,1.52,cedar,2);
  for(const z of [-.79,.79]){
    wood.box(v,-25.71,9.72,z,9.4,.54,.18,0xaf6d35,2);
    trim.box(v,-25.71,10.25,z,9.43,.055,.21,brass);
  }
}

function lantern({trim,light},lights,x,y,z,r,drop,low){
  const n=low?8:12;
  const p=(i,h,w)=>v(x+w*r*cos(i*tau/n),y+h*r,z+w*r*sin(i*tau/n));
  trim.pole(p(0,1.16,0),v(x,y+drop,z),.024,.024,bronze,4);
  for(const k of both){
    for(let i=0;i<n;i++){
      const band=(a,b,start,end)=>{
        light.quad(p(i,...a),p(i+1,...a),p(i+1,...b),p(i,...b),start);
        const j=light.colors.length-6;
        light.tint.setHex(end).toArray(light.colors,j);
        light.tint.toArray(light.colors,j+3);
        if(!low)trim.quad(p(i,a[0],a[1]+.01),p(i+.055,a[0],a[1]+.01),p(i+.055,b[0],b[1]+.01),p(i,b[0],b[1]+.01),wine);
      };
      const mid=i%2?0xf35a1b:0xff6927;
      band([0,1],[.68*k,.91],i%2?0xffb442:0xffbf56,mid);
      band([.68*k,.91],[1.12*k,.48],mid,0xbf220f);
    }
    trim.pole(p(0,1.08*k,0),p(0,1.31*k,0),r*.55,r*.56,brass,n);
  }
  trim.pole(p(0,-1.27,0),p(0,-2.13,0),r*.1,r*.19,red,6);
  lights.push([x,y,z,r*2.45]);
}

// A swept hip roof with sprung corners, separate tile courses and a rolled ridge.
function roof({roof,wood,trim},P,w,d,y,h,low){
  const rows=low?4:7, span=w-d;
  for(let i=0;i<4;i++){
    const side=i%2,k=i<2?1:-1;
    const line=(u,t,lift=0)=>{
      const a=span+t*d,b=t*d;
      const height=y+lift+h*Math.max(0,1-t)**1.75+(Math.abs(u)**5)*1.06*t*t;
      return side?P(k*a,height,-k*u*b):P(k*a*u,height,k*b);
    };
    const n=2*Math.ceil((side?d:w)/(low?.85:.46));
    for(let j=0;j<n;j++){
      const a=j*2/n-1,b=(j+1)*2/n-1;
      for(let row=0;row<rows;row++){
        const t=row/rows,s=(row+1)/rows;
        roof.patch(line(a,t),line(b,t),line(b,s),line(a,s),0xc9e5f2,j*.13,1-t,(j+1)*.13,1-s);
        if(!low&&!(j%2))trim.pole(line(a,t,.025),line(a,s,.025),.064,.064,0x537378,5);
      }
      wood.quad(line(a,1),line(b,1),line(b,1,-.32),line(a,1,-.32),wine);
      trim.pole(line(a,1,-.02),line(b,1,-.02),.056,.056,brass,5);
      trim.pole(line(a,1,-.27),line(b,1,-.27),.035,.035,gold,5);
      wood.pole(line(a,.61,-.17),line(a,1.01,-.22),.094,.087,red,5);
      wood.quad(line(a,1,-.32),line(b,1,-.32),line(b,.28,-.32),line(a,.28,-.32),wine,2,1);
    }
    const tip=t=>line(1,t,.19+.5*t**9);
    for(let j=0;j<rows;j++)trim.pole(tip(j/rows),tip((j+1)/rows),.16,.14,bronze,6);
    trim.pole(tip(1),line(1.014,1.062,1.01),.16,.015,gold,7);
  }
  trim.pole(P(-span,y+h+.15,0),P(span,y+h+.15,0),.16,.16,brass,8);
  for(const k of both){
    trim.pole(P(k*(span-.14),y+h+.15,0),P(k*(span+.44),y+h+.43,0),.21,.175,brass,6);
    trim.pole(P(k*(span+.44),y+h+.43,0),P(k*(span+.56),y+h+.92,0),.18,.01,gold,6);
  }
}

// Paper hung on bamboo frames beneath the wheel's supply trough. Each
// sheet is bent independently to catch a slightly different silhouette.
function dryingLoft(parts,lights,low){
  const P=frame(-26.67,0,0,0);
  const {wood,paper,trim,stone}=parts;
  for(const side of both){
    const z=1.83*side;
    for(const x of [-3.12,3.12]){
      stone.box(P,x,-3,z,.84,2.7,.84,0xa9adb4);
      wood.box(P,x,-.33,z,.41,11.25,.41,cedar,2.6);
      for(const y of [0,4.28,9.49])trim.box(P,x,y,z,.455,.14,.45,brass);
      wood.pole(P(x,.49,z),P(x*.46,4.28,z),.137,.137,cedar);
      wood.pole(P(x,8.86,z),P(x*.57,10.52,z),.134,.134,red);
    }
    for(const y of [.07,4.28,10.44])wood.box(P,0,y,z,7.31,.33,.38,cedar,2.7);
    wood.pole(P(-3.46,8.5,z),P(3.46,8.5,z),.094,.094,0xd6975b);
    lantern(parts,lights,-26.67+side*3.13,8.85,2.33*side,.39,1.68,low);
    for(let j=0;j<5;j++){
      const x=(j-2)*1.1,len=2.05+.32*sin(j*3.6+side);
      const point=(u,t)=>P(x+u*.967+t*.06,8.5-t*len-.055*u*u,
        z+side*(.09+.13*sin(6*u+j)*t+.18*t*t));
      const n=low?2:5;
      for(let a=0;a<n;a++){
        const t=a/n,b=(a+1)/n;
        for(let k=0;k<3;k++){
          const l=k/3,r=(k+1)/3;
          paper.patch(point(t-.5,l),point(b-.5,l),point(b-.5,r),point(t-.5,r),j%2?0x98939a:0xb7a698,t,l,b,r);
        }
      }
      for(const offset of [-.34,.34])trim.box(P,x+offset,8.37,z+side*.09,.066,.21,.12,bronze);
    }
  }
  for(const x of [-3.12,3.12])wood.box(P,x,10.39,0,.48,.28,4.36,red);
  wood.box(P,0,4.54,0,6.63,.19,3.74,cedar,1.9);
  roof(parts,P,4.19,2.56,10.76,1.04,true);
}

function tower(parts,lights,low){
  const {wood,trim,stone,light}=parts,P=frame(0,0,5,0);
  for(const s of both){
    const x=s*6.3;
    stone.box(P,x,-.02,0,1.29,.48,1.3,0xbfc5c6,2);
    stone.box(P,x,.45,0,1.19,.43,1.23,0x9ba6ab,2);
    wood.box(P,x,.85,0,1.21,9.38,1.2,red,3.8);
    for(const y of [.89,1.23,5.77,6.42,7.1]){
      trim.box(P,x,y,0,1.26,.14,1.26,bronze);
      trim.box(P,x,y+.059,0,1.265,.039,1.265,gold);
    }
    for(let i=0;i<4;i++){
      const size=1.34+i*.63;
      wood.box(P,x,6.92+i*.27,0,size,.26,1.4,red);
      wood.box(P,x,7.08+i*.27,0,1.21,.165,size,jade);
    }
    for(const k of both){
      const q=(dx,y,z)=>P(x+s*dx,y,k*z);
      trim.box(P,x,1.45,k*.612,.51,4.14,.045,wine);
      for(const a of [-.22,.22])trim.box(P,x+a,1.52,k*.642,.027,4,.025,brass);
      wood.pole(q(-.37,5.89,.43),q(-2.03,7.53,.43),.17,.17,red,6);
      trim.pole(q(-.3,5.76,.51),q(-2.04,7.51,.51),.063,.063,brass,5);
      for(const y of [1.7,2.13,4.8,5.23]){
        const knot=i=>q(.18*cos(PI*i/2),y+.2*sin(PI*i/2),.661);
        for(let i=0;i<4;i++)trim.pole(knot(i),knot(i+1),.019,.018,gold,4);
      }
      lantern(parts,lights,x,5.58,5+1.28*k,.55,2.44,low);
    }
  }
  for(const [y,w,h,d,color] of [[7.33,14.2,.47,1.23,red],[7.8,15.8,.37,1.7,jade],[8.17,16.1,.13,2.13,red],[8.3,14.8,1.13,1.52,wine],[9.43,13.7,1.82,2.41,red],[11.25,14.6,.36,2.66,jade]])
    wood.box(P,0,y,0,w,h,d,color,3);
  for(const k of both){
    const F=frame(0,0,5,k<0?PI:0);
    for(const y of [7.5,7.72,7.98,8.2])trim.box(F,0,y,1.16,13.25,.043,.09,brass);
    // Backlit geometric fretwork rises above the lower eave.
    for(let i=-3;i<=3;i++){
      const x=i*1.88;
      parts.paper.quad(F(x-.855,9.51,1.26),F(x+.855,9.51,1.26),F(x+.855,11.16,1.26),F(x-.855,11.16,1.26),0xffb653);
      for(const dx of [-.85,-.46,0,.46,.85])wood.box(F,x+dx,9.47,1.32,.085,1.76,.08,dark);
      for(const y of [9.68,10.91,11.11])wood.box(F,x,y,1.33,1.77,.07,.11,wine);
      for(const s of both){
        wood.pole(F(x,9.78,1.34),F(x+s*.51,10.35,1.34),.054,.054,wine,4);
        wood.pole(F(x+s*.51,10.35,1.34),F(x,10.91,1.34),.054,.054,wine,4);
      }
      if(i!==0)lantern(parts,lights,x,7.49,5+k*2.21,.34,1.12,low);
    }
    // The child always hides a star below the awning.
    const disk=(x,y,z)=>F(x,7.91+y,1.42+z);
    annulus(trim,disk,0,.83,0,.19,24,jade);
    annulus(trim,disk,.72,.79,.13,.081,24,gold);
    const D=(x,y)=>disk(x,y,.168);
    light.quad(D(-.56,-.16),D(.57,-.16),D(.31,-.36),D(-.3,-.36),0xffba55);
    light.quad(D(-.51,.19),D(.51,.19),D(.29,.405),D(-.29,.405),0xffc86c);
    for(const s of both)light.quad(D(.31*s,-.16),D(.37*s,-.16),D(.37*s,.19),D(.31*s,.19),0xffc86c);
    for(let j=0;j<4;j++){
      const a=j*PI/2,b=a+PI/2;
      light.quad(D(0,.01),D(.164*cos(a),.01+.164*sin(a)),D(.055*cos(a+.785),.01+.055*sin(a+.785)),D(.164*cos(b),.01+.164*sin(b)),0xfff8cf);
    }
  }
  roof(parts,P,8.86,2.52,8.58,1.04,low);
  roof(parts,P,8.46,2.91,11.74,2.18,low);
}

// This lattice slides between the two faces of the tower. The frame and
// crossbars stay together even when the same map is reused after a restart.
function portcullis({wood,trim}){
  const P=frame(0,0,5,0);
  for(let i=-7;i<=7;i++){
    const x=i*.78;
    wood.box(P,x,0,0,.29,7.37,.31,i%2?0x8a4532:0x78351d,2.6);
    trim.box(P,x,0,0,.315,.51,.337,iron);
    for(const y of [.37,3.61,6.59])trim.box(P,x,y,0,.33,.093,.36,brass);
  }
  for(const y of [.6,3.09,6.09]){
    wood.box(P,0,y,0,11.48,.42,.49,wine,4);
    for(let i=-7;i<=7;i++)for(const s of both){
      const point=z=>P(i*.78,y+.21,s*z);
      trim.pole(point(.24),point(.286),.073,.055,gold,6);
    }
  }
  for(const s of both){
    const crest=(x,y,z)=>P(x,3.29+y,(.29+z)*s);
    annulus(trim,crest,0,1.09,0,.065,24,iron);
    annulus(trim,crest,.96,1.1,.048,.058,24,brass);
    annulus(trim,crest,.37,.53,.048,.064,16,bronze);
    for(let i=0;i<8;i++){
      const p=r=>crest(r*cos(i*PI/4),r*sin(i*PI/4),.078);
      trim.pole(p(.51),p(.974),.069,.065,brass,5);
    }
  }
}

function windingGear(parts,rotor){
  const P=frame(-12,0,8.4,0);
  const {wood,trim}=rotor;
  parts.stone.box(P,0,0,0,1.7,.27,1.64,0xd1bfa8,2);
  parts.trim.box(P,0,.25,0,1.61,.08,1.57,bronze);
  for(const dx of [-.69,.69]){
    parts.wood.box(P,dx,.28,0,.21,.78,.46,cedar);
    parts.trim.box(P,dx,.81,0,.27,.26,.51,iron);
    parts.trim.pole(P(dx,.93,0),P(dx*1.27,.93,0),.094,.094,brass,8);
  }
  // Local axis X. A single hand pin is inserted between the two rims.
  const axial=(x,y,z)=>v(z,x,y);
  annulus(wood,axial,0,.323,0,1.12,16,cedar);
  for(const side of both){
    annulus(trim,axial,0,.509,side*.514,.087,16,bronze);
    annulus(trim,axial,.42,.465,side*.565,.04,16,gold);
    for(let i=0;i<8;i++){
      const p=r=>axial(r*cos(i*PI/4),r*sin(i*PI/4),side*.57);
      trim.pole(p(.19),p(.42),.04,.04,brass,4);
    }
  }
  for(let j=-5;j<=5;j++)annulus(trim,axial,.31,.36,j*.082,.071,16,0xcd9b63);
  trim.pole(v(-.53,.43,0),v(.53,.43,0),.047,.047,gold);
  for(const x of [-12.24,-11.76]){
    parts.trim.pole(v(x,1.27,8.4),v(x,1.39,6.94),.059,.059,0xcc9b63);
    parts.trim.pole(v(x,1.39,6.94),v(wheelX,wheelY,2.93),.057,.057,0xc8995c);
  }
  parts.wood.box(P,0,-2.1,-1.47,.82,3.48,.26,cedar);
  parts.trim.pole(v(-12.46,1.2,6.94),v(-11.54,1.2,6.94),.152,.152,brass,8);
}

// Drops leave each paddle tangentially, then fall back into the canal.
// Their attribute seeds never change and no per-frame geometry is allocated.
function spray(model,low){
  const seed=[],count=low?180:480;
  for(let i=0;i<count;i++)seed.push((i*.618034)%1,(i*.43713)%1,(i*.103918)%1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(seed,3));
  const time={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time;
      varying float alpha;
      void main(){
        float t=fract(time*1.51+position.x);
        float x=3.68+position.y*.44;
        float y=position.z*2.-1.;
        vec3 p=vec3(x+t*(1.3+position.y),t*(3.2+position.z*2.8)-6.2*t*t,y*(1.2+t*1.5));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((28.+position.y*63.)/-eye.z,1.,6.);
        alpha=(1.-t)*.7;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.52,.81,1.,alpha*(1.-smoothstep(.16,.5,r)));
      }`
  });
  const drops=new T.Points(g,material);
  drops.name='水车 · 飞沫';
  drops.frustumCulled=false;
  drops.position.set(wheelX,-1.36,0);
  model.add(drops);
  return (running,dt)=>{drops.visible=running; if(running)time.value+=dt;};
}

export function buildMill(model,assets,low=false){
  const finish=props=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...props});
  const materials={
    wood:finish({map:assets.wood,roughness:.57,emissive:0x140805}),
    trim:finish({roughness:.39,metalness:.19,emissive:0x110802}),
    stone:finish({map:assets.slate,roughness:.77}),
    roof:finish({map:assets.roof,roughness:.41}),
    paper:new T.MeshBasicMaterial({map:assets.paper??null,vertexColors:true,toneMapped:false,side:T.DoubleSide}),
    light:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide})
  };
  materials.wood.color.setScalar(2.35);
  materials.roof.color.setScalar(2.65);
  materials.paper.color.setRGB(1.84,1.8,1.6);
  function node(name,parts,x=0,y=0,z=0){
    const group=new T.Group();
    group.name=name;
    group.position.set(x,y,z);
    join(group,parts,materials,low);
    model.add(group);
    return group;
  }
  const house=batches(),rim=batches(),shutter=batches(),winch=batches(),lights=[];
  bearings(house,low);
  dryingLoft(house,lights,low);
  tower(house,lights,low);
  windingGear(house,winch);
  wheel(rim,low);
  portcullis(shutter);
  node('千灯水坞 · 纸坊过街楼',house);
  const rotor=node('千灯水坞 · 桨轮',rim,wheelX,wheelY,0);
  const crank=node('千灯水坞 · 卷扬轴',winch,-12,.93,8.4);
  const gate=node('千灯水坞 · 栅闸',shutter);
  const ripple=spray(model,low);
  let stage,travel=1,angle=0;
  // The shutter feeds into a drum behind the lintel. Only retract the
  // already concealed vertices so the top never pokes through the tiles.
  const slats=gate.children.map(m=>{
    const pos=m.geometry.attributes.position;
    pos.setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false;
    return {pos,rest:pos.array.slice()};
  });
  function slide(t){
    const lift=raised*t*t*(3-2*t);
    gate.position.y=lift;
    gate.visible=t<1;
    for(const {pos,rest} of slats){
      for(let i=1;i<rest.length;i+=3)pos.array[i]=Math.min(rest[i],7.61-lift);
      pos.needsUpdate=true;
    }
    crank.rotation.x=-lift/.36;
  }
  function setStoryStage(next){
    if(stage===next)return;
    stage=next;
    if(next<2){
      angle=0;
      rotor.rotation.z=0;
      slide(travel=next===-1?1:0);
    }
    ripple(next===-1||next>=2,0);
  }
  function update(dt){
    const running=stage<0||stage>=2;
    if(!running)return;
    if(travel<1)slide(travel=Math.min(1,travel+dt/1.64));
    angle=(angle+dt*.33*Math.min(1,travel*3))%tau;
    rotor.rotation.z=angle;
    ripple(true,dt);
  }
  setStoryStage(-1);
  return {setStoryStage,update,lights,get gateLift(){return gate.position.y;}};
}
