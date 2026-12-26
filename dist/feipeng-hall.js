import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,PI}=Math, tau=2*PI;
const red=0x98261b, wine=0x541720, fir=0x462323, ink=0x12292c, jade=0x165055;
const gold=0xdea650, gilt=0xffd889, patina=0x9a602e, stone=0x80878c;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const sides=[-1,1],world=frame(0,0,0,0);
const surface={side:T.DoubleSide,vertexColors:true};

// The portal, landings and changes of grade share a single collision
// hull. Keep its cut lines, but project the new finishes in metres.
function lining(nodes,batches){
  for(const o of nodes){
    if(o.name!=='Box44'&&o.name!=='Plane07')continue;
    const g=o.geometry,pos=g.getAttribute('position');
    for(const group of g.groups){
      const [batch,scale,tint]=batches[group.materialIndex]||[];
      if(!batch)continue;
      batch.tint.setHex(tint);
      for(let k=group.start;k<group.start+group.count;k+=3){
        const pts=[0,1,2].map(i=>V().fromBufferAttribute(pos,g.index?g.index.getX(k+i):k+i));
        const normal=new T.Triangle(...pts).getNormal(V());
        const i=batch.pos.length/3;
        for(const p of pts){
          batch.pos.push(p.x,p.y,p.z);
          batch.colors.push(batch.tint.r,batch.tint.g,batch.tint.b);
          batch.uv.push((Math.abs(normal.x)>.7?p.z:p.x)/scale,(Math.abs(normal.y)>.7?p.z:p.y)/scale);
        }
        batch.index.push(i,i+1,i+2);
      }
    }
  }
}

// Narrow brass lines, interlaced diamonds and repeated eight-petal
// medallions. Coordinates run continuously across the ramp in the rug.
const brocade=`
  vec2 uv=abs(hallP.xz-vec2(9.66,-110.0));
  float hem=min(5.94-uv.x,26.34-uv.y);
  float d=abs(hem-.64);
  float band=1.-smoothstep(.034,.054,min(d,abs(d-.45)));
  float edge=abs(fract((uv.x+uv.y-hem)*1.36)-.5);
  float knots=1.-smoothstep(.043,.068,abs((hem-.64)*2.6+edge-.84));
  vec2 q=vec2(uv.x,mod(uv.y+5.,10.)-5.);
  float r=length(q);
  float a=atan(q.y,q.x+.0001);
  float petals=abs(r-1.41-.78*cos(8.*a));
  float stamp=min(abs(r-2.81-.14*cos(a*16.)),min(abs(r-3.23),petals));
  float line=1.-smoothstep(.03,.08,stamp);
  float weave=sin(uv.y*310.)*sin(uv.x*223.);
  vec3 silk=mix(vec3(.38,.017,.024),vec3(.092,.008,.011),smoothstep(.2,.43,d));
  silk*=.82+.18*cos(a*8.)+.05*weave;
  silk=mix(silk,vec3(.87,.41,.083),max(max(band,knots),.67*line));
  diffuseColor.rgb*=silk;
`;
const flagstone=`
  vec2 t=hallP.xz/vec2(1.84,1.22);
  t.x+=.5*mod(floor(t.y),2.);
  vec2 grout=abs(fract(t)-.5);
  float e=max(grout.x,grout.y);
  float hue=fract(sin(dot(floor(t),vec2(7.83,5.31)))*338.13);
  diffuseColor.rgb*=(.82+.28*hue)*(1.+.19*smoothstep(.46,.49,e)-.78*smoothstep(.488,.5,e));
  vec2 wallDist=min(hallP.xz-vec2(-10.,-139.2),vec2(30.,-59.3)-hallP.xz);
  float contact=min(wallDist.x,abs(wallDist.y));
  vec2 posts=abs(hallP.xz-vec2(9.65,-115.82))-vec2(8.35,5.73);
  contact=min(contact,length(posts)-.9);
  vec2 shade=abs(hallP.xz-vec2(10.,-91.75))-vec2(7.4,.64);
  contact=min(contact,max(shade.x,shade.y));
  diffuseColor.rgb*=.36+.64*smoothstep(-.1,1.86,contact);
`;

function finish(map,gain,roughness,low,pattern=''){
  const m=new T.MeshStandardMaterial({...surface,map,roughness,
    bumpMap:low?null:map,bumpScale:roughness>.64?.064:.021});
  m.customProgramCacheKey=()=> 'peng-hall-'+pattern;
  m.onBeforeCompile=s=>{
    s.uniforms.hallGain={value:gain};
    const decl='varying vec3 hallP;\n';
    s.vertexShader=decl+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nhallP=position;');
    s.fragmentShader=decl+'uniform float hallGain;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`{
        diffuseColor.rgb*=.44+hallGain*texture2D(map,vMapUv).rgb;
        ${pattern}
      }`);
  };
  return m;
}

// Shallow relief. Each quill has two differently sloped facets on a
// single ridge. Facing frames put the same casting on both screen faces.
export function pengSeal(b,p,r,low){
  const pt=(x,y,z)=>p(r*x,r*y,z);
  function ring(rad,width,z,color,n){
    const v=(i,s)=>pt(s*cos(i*tau/n),s*sin(i*tau/n),z);
    for(let i=0;i<n;i++)b.quad(v(i,rad-width),v(i,rad),v(i+1,rad),v(i+1,rad-width),color);
  }
  const n=low?32:64;
  ring(.93,.93,.012,0x60181b,n);
  ring(.99,.048,.024,patina,n);ring(.94,.015,.029,gilt,n);
  ring(.82,.034,.033,gold,n);
  if(!low)for(let i=0;i<32;i++){
    const a=i*tau/32;
    const v=(t,s)=>pt(s*cos(t),s*sin(t),.042);
    b.quad(v(a,.849),v(a+.075,.885),v(a,.922),v(a-.075,.885),gold);
  }
  function feather(x,y,u,v,w,d,top,under){
    const a=Math.atan2(v-y,u-x),xx=x+(u-x)*.38,yy=y+(v-y)*.38;
    const start=pt(x,y,d),end=pt(u,v,d+.004),ridge=pt(xx,yy,d+.047);
    const left=pt(xx-sin(a)*w,yy+cos(a)*w,d),right=pt(xx+sin(a)*w,yy-cos(a)*w,d);
    b.quad(ridge,start,left,end,top);
    b.quad(ridge,end,right,start,under);
  }
  for(const s of sides){
    for(let i=0;i<8;i++){
      const f=i/7;
      feather(s*(.41+.5*f),.19-.37*f,s*(2.69-.88*f),.92-1.29*f,.079,.071+.01*i,gold,patina);
      if(!low)feather(s*(.23+.42*f),.18-.31*f,s*(1.6-.48*f),.54-.88*f,.055,.18+.008*i,gilt,gold);
    }
    feather(s*.04,.16,s*1.68,.53,.121,.263,gilt,gold);
    feather(s*.02,.01,s*.73,-.52,.146,.275,gold,patina);
    feather(0,-.12,s*.38,-.82,.087,.292,gold,patina);
    feather(.02,.37,s*.43,.66,.071,.31,gilt,gold);
  }
  feather(0,.5,0,-.92,.18,.329,gilt,gold);
  b.quad(pt(-.17,.28,.388),pt(.08,.54,.388),pt(.37,.45,.388),pt(.03,.24,.388),gilt);
  b.quad(pt(.23,.35,.39),pt(.37,.45,.39),pt(.46,.36,.39),pt(.46,.24,.39),gold);
  b.quad(pt(.04,.397,.4),pt(.23,.439,.4),pt(.125,.36,.4),pt(.1,.357,.4),ink);
}

export function buildFeipengHall(parent,nodes,assets,clock,low){
  const floor=new Batch(),wall=new Batch(),timber=new Batch(),trim=new Batch(),silk=new Batch();
  const rug=new Batch(),light=new Batch(),window=new Batch(),lights=[];
  const root=new T.Group();root.name='飞鹏堡 · 堡主殿';
  lining(nodes,{
    33:[floor,4.8,0x8792a1],34:[timber,5.6,fir],35:[wall,6.2,0x778699],37:[floor,4.8,0x889397],
    52:[rug,3.2,0xffffff],53:[rug,3.2,0xffffff],
  });
  function diamond(p,x,y,z,w,h,c=gold){
    trim.quad(p(x-w,y,z),p(x,y-h,z),p(x+w,y,z),p(x,y+h,z),c);
  }
  function lamp(x,y,z,r,top){
    const pole=(batch,l,h,a,b,c)=>batch.pole(V(x,y+r*l,z),V(x,y+r*h,z),a*r,b*r,c,low?6:10,[l,h]);
    if(top>y+1.25*r)trim.pole(V(x,y+r,z),V(x,top,z),.026,.034,patina,5);
    pole(trim,.89,1.1,.8,.64,gold);
    pole(timber,1.09,1.39,1.08,.32,fir);
    pole(trim,1.36,1.52,.32,.04,gilt);
    pole(trim,-1.12,-.94,.56,.76,gold);
    pole(trim,-1.26,-1.11,.21,.6,patina);
    pole(light,-1,-.59,.65,.88,0xff8d3c);
    pole(light,-.59,.59,.88,.88,0xffd68b);
    pole(light,.59,1,.88,.65,0xff9b44);
    if(top)pole(silk,-1.9,-1.24,.105,.065,red);
    if(!low){
      for(let i=0;i<10;i++){
        const a=i*tau/10,q=(u,t)=>V(x+r*u*cos(a),y+r*t,z+r*u*sin(a));
        trim.pole(q(.88,-.61),q(.88,.61),.016,.016,patina,4);
      }
      for(const s of sides)pole(trim,.56*s,.615*s,.894,.894,patina);
    }
    lights.push(V(x,y,z));
  }
  function screen(){
    const p=frame(10.04,-5.73,-91.75,0);
    wall.box(p,0,0,0,15.06,.41,1.31,stone,2.3);
    timber.box(p,0,.39,0,14.12,6.42,.91,ink,3);
    for(const [h,w,t,c] of [[.38,14.69,.17,patina],[1.02,14.5,.17,gold],[6.31,14.45,.16,gold],[6.49,14.75,.39,red],[6.89,14.92,.17,patina]])
      trim.box(p,0,h,0,w,t,1.16,c);
    for(const x of [-6.83,6.83]){
      timber.box(p,x,.47,0,.55,6.19,1.12,red);
      for(const h of [.51,5.96])trim.box(p,x,h,0,.63,.35,1.19,gold);
    }
    for(const s of sides){
      const face=frame(10.04,-2.0,-91.75+.46*s,s===1?0:PI);
      for(const t of sides){
        trim.box(face,0,t*2.36,0,12.9,.055,.03,gold);
        trim.box(face,t*6.25,-2.36,0,.058,4.72,.03,gold);
        for(let i=0;i<13;i++)diamond(face,i-6,t*2.08,.03,.072,.071,patina);
        for(const u of sides){
          diamond(face,t*5.83,u*1.66,.04,.28,.47);
          diamond(face,t*5.83,u*1.66,.046,.19,.32,ink);
        }
      }
      pengSeal(trim,face,2.04,low);
    }
  }
  screen();
  // Side stair treads sit on either side of the continuous central ramp.
  // Keep its carpet unbroken, including the lip at both ends.
  for(const [x,w] of [[-6.13,7.5],[26.4,7.27]]){
    for(let i=0;i<12;i++){
      const y=-5.79+(i+1)*2.55/12,z=-99.06-(i+.5)*4.29/12;
      wall.box(world,x,y-.39,z,w,.39,.37,stone,2.5);
      trim.box(world,x,y-.053,z+.186,w,.047,.023,i%3===2?patina:ink);
    }
    for(const end of sides){
      const a=x+end*(w/2-.26);
      wall.quad(V(a-.26,-5.75,-99),V(a+.26,-5.75,-99),V(a+.26,-3.21,-103.36),V(a-.26,-3.21,-103.36),0xafabad,.34,3);
    }
  }

  function lattice(p,bottom,w,h,color){
    const corner=(s,y,d)=>p(s*w/2,y,d),y=bottom+h;
    window.quad(corner(-1,bottom,.08),corner(1,bottom,.08),corner(1,y,.08),corner(-1,y,.08),color);
    const n=low?4:8;
    for(let i=0;i<=n;i++)timber.box(p,w*(i/n-.5),bottom,.133,i%2?.058:.128,h,.11,fir);
    for(const v of [bottom,y]){
      timber.box(p,0,v-.13,.12,w+.47,.26,.43,wine,3.1);
      trim.box(p,0,v-.042,.348,w+.28,.08,.036,patina);
    }
    for(const s of sides){
      const Y=bottom+h/2+s*h*.327;
      timber.box(p,0,Y-.054,.131,w,.108,.102,ink,2.7);
      if(!low)for(let j=0;j<4;j++){
        const x=(j-1.5)*w/4;
        const X=(a,b)=>p(x+w*.083*a,Y+b*h*.127,.202);
        trim.quad(X(-1,0),X(0,-1),X(1,0),X(0,1),fir);
        diamond(p,x,Y,.207,.174,.259,gold);
      }
    }
  }
  function longWall(side){
    const p=frame(side===1?29.95:-9.91,0,-99.23,-side*PI/2);
    for(const h of [5.77,7.15,16.48]){
      timber.box(p,0,h,0,79.86,.45,.76,wine,3.4);
      trim.box(p,0,h+.038,.395,79.86,.072,.044,patina);
    }
    for(let i=0;i<10;i++){
      const z=-63.3-i*7.985;
      const bay=frame(side===1?29.95:-9.91,0,z,-side*PI/2);
      lattice(bay,8.43,6.31,6.67,i%3===1?0xa67b52:0x42688e);
      if(i>=3)lattice(bay,i<5?-3.49:-1.42,5.64,i<5?7.24:5.13,i%3===0?0x944725:0x456584);
      const f=i===0?3.2:i<5?-5.79:-3.24;
      if(i!==1&&i!==2){
        timber.box(bay,0,f,.055,7.96,1.03,.17,fir,2.8);
        trim.box(bay,0,f+.86,.152,7.96,.055,.03,patina);
      }
      timber.box(bay,-3.98*side,f,0,.56,17.81-f,.63,red,4.8);
      for(const h of [5.32,6.82,15.91])trim.box(bay,-3.98*side,h,0,.78,.31,.92,patina);
    }
  }
  for(const s of sides){
    longWall(s);
    lattice(frame(10+12*s,0,-59.44,PI),5.02,11.54,8.9,0x4a7298);
    lattice(frame(9.65+14.33*s,0,-139.11,0),-1.69,7.52,6.44,0xa9522c);
    lattice(frame(9.65+14.33*s,0,-139.11,0),8.53,7.52,7.01,0x385677);
    // Recessed architrave. The playable doorway is eight metres wide.
    for(let i=0;i<4;i++){
      const z=-59.17+i*2.55;
      timber.box(world,10+4.01*s,3.17,z,.29,8.06,.46,red,3.5);
      trim.box(world,10+4.01*s,10.34,z,.51,.53,.59,gold);
      if(s===1)timber.box(world,10,10.91,z,8.42,.34,.46,fir,3.3);
    }
    lamp(10+s*5.11,7.97,-60.27,.72,11.71);
    lamp(10+s*3.37,8.79,-54.97,.47,11.16);
  }
  timber.box(world,10,11.42,-59.61,12.24,.75,.94,red,4.1);
  trim.box(world,10,11.56,-60.1,12.32,.093,.047,gold);
  pengSeal(trim,frame(10,14.64,-59.47,PI),1.93,low);

  function pillar(x,z){
    const p=frame(x,-3.28,z,0);
    const part=(b,y,h,r,t,c)=>b.pole(p(0,y,0),p(0,y+h,0),r,t,c,low?8:16);
    wall.box(p,0,0,0,1.82,.32,1.82,0xa7a59a,2.4);
    part(wall,.3,.41,.91,.74,stone);
    part(trim,.7,.29,.78,.72,patina);
    part(timber,.99,8.64,.709,.64,red);
    for(const h of [.96,1.37,7.43,7.85,8.04]){
      const r=h>2?.671:.736;
      part(trim,h,.078,r,r,gold);
    }
    part(trim,8.29,.39,.69,.84,patina);
    // Interlocking dougong arms support the longitudinal and cross girders.
    for(let i=0;i<4;i++){
      const a=i%2?1.17:1.83+i*.49,b=i%2?2.17+i*.36:1.14,h=8.47+i*.297;
      timber.box(p,0,h,0,a,.314,b,i%2?ink:red,2.2);
      for(const s of sides)trim.box(p,s*(a-.178)/2,h+.027,0,.18,.24,b+.028,gold);
    }
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      for(const h of [1.13,7.68])diamond(frame(x+.715*sin(a),h-3.28,z+.715*cos(a),a),0,0,0,.115,.161);
    }
  }
  for(const z of [-110.07,-121.55])for(const x of [1.31,18.01])pillar(x,z);

  function fald(z,x0,x1,y,drop){
    const n=low?12:32;
    // Gathered folds across the top of the bay, with a narrow selvedge.
    const point=(i,v)=>{
      const t=i/n,s=sin(PI*t),a=t*9*PI;
      return V(x0+(x1-x0)*t,y-drop*s-.96*v-.125*s*cos(a),z+.17*cos(a)+.58*s+.13*v);
    };
    for(let i=0;i<n;i++){
      silk.patch(point(i,0),point(i,.97),point(i+1,.97),point(i+1,0),i%5===2?0xae3021:red,i/n,0,(i+1)/n,1);
      trim.quad(point(i,.97),point(i,1.03),point(i+1,1.03),point(i+1,.97),gold);
    }
  }
  for(const z of [-97.51,-110.07,-121.55,-134.28]){
    timber.box(world,10,5.72,z,40.08,1.16,1.14,red,4.9);
    for(const y of [5.69,6.84]){
      timber.box(world,10,y,z,40.05,.19,1.31,ink,4.7);
      trim.box(world,10,y+.046,z,40.05,.05,1.33,patina);
    }
    for(const s of sides){
      for(const t of sides){
        const p=frame(9.65,6.36,z+t*.582,t===1?0:PI);
        for(const x of [2,4,6,10,12,14,16,18]){
          diamond(p,x*s,0,.001,.43,.329,patina);
          diamond(p,x*s,0,.013,.33,.246,ink);
          diamond(p,x*s,0,.019,.14,.094,gilt);
        }
      }
      lamp(9.65+s*(z===-110.07?6.07:11.6),4.29,z,.689,5.77);
      if(z!==-134.28)fald(z,9.65+8.26*s,9.65+19.03*s,6.03,1.26);
    }
    if(z===-97.51||z===-134.28)fald(z,1.29,18.01,6.18,1.04);
  }
  // Raised roof coffers and gold strips run all the way back into the
  // gate bay. No posts or new railings in the upper landing's paths.
  for(let i=0;i<=10;i++){
    const z=-59.5-7.93*i;
    timber.box(world,10,16.88,z,39.9,1.38,.62,wine,4.3);
    trim.box(world,10,16.85,z,39.9,.082,.38,patina);
    if(i%2===1&&i<5)for(const s of sides)lamp(10+11*s,10.56,z,.91,16.95);
  }
  for(let i=0;i<7;i++){
    const x=10+6.52*(i-3);
    timber.box(world,x,17.44,-99.23,.53,.87,79.81,ink,3.7);
    trim.box(world,x,17.4,-99.23,.27,.071,79.81,patina);
  }

  function pennant(x,y,z,w,h){
    const n=low?9:22;
    const point=(i,v,d=0)=>{
      const t=i/n-.5;
      return V(x+w*t,y-h*v+.9*v*Math.abs(t),z+d+.153*cos(t*8*PI)-.27*v*v);
    };
    for(let i=0;i<n;i++){
      const c=i===0||i===n-1?patina:red;
      silk.patch(point(i,0),point(i,1),point(i+1,1),point(i+1,0),c,i/n,0,(i+1)/n,3.2);
      for(const v of [.024,.932,.952])trim.quad(point(i,v,.011),point(i,v+.008,.011),point(i+1,v+.008,.011),point(i+1,v,.011),gold);
    }
    const p=frame(x,y-h*.48,z+.14,0);
    for(const s of sides){
      diamond(p,0,s*.27*h,.022,w*.094,h*.148);
      diamond(p,0,s*.27*h,.036,w*.053,h*.104,wine);
    }
    diamond(p,0,0,.041,w*.414,h*.175,patina);
    diamond(p,0,0,.064,w*.376,h*.157,ink);
    pengSeal(trim,frame(x,y-h*.48,z+.233,0),w*.124,true);
  }
  function throne(){
    const p=frame(9.65,-3.26,-137.06,0);
    timber.box(p,0,.03,-1.82,18.2,12.4,.35,ink,3.3);
    for(const s of sides){
      for(const k of [7.73,8.69]){
        timber.box(p,s*k,.05,-1.51,.65,12.48,.48,red,2.4);
        trim.box(p,s*k,.05,-1.258,.107,12.48,.052,gold);
      }
      pennant(9.65+6.04*s,12.37,-137.98,2.69,7.38);
      lamp(9.65+4.22*s,1.68,-137.22,.723,8.57);
    }
    for(const v of [2.1,8.74,10.25,12.42]){
      timber.box(p,0,v,-1.54,18.71,.45,.56,v>8?red:wine,4.5);
      trim.box(p,0,v+.08,-1.244,18.71,.092,.04,gold);
    }
    // The golden circular field is above the chair, clear of its
    // collision box. The low lacquer footstool and armrests follow sob26.
    pengSeal(trim,frame(9.65,2.33,-138.55,0),2.61,low);
    timber.box(p,0,0,-1.56,6.46,2.72,.91,wine,2.2);
    trim.box(p,0,2.64,-1.56,6.55,.18,1.04,gold);
    timber.box(p,0,0,0,3.48,1.03,1.97,fir,1.64);
    trim.box(p,0,.23,0,3.53,.24,2.02,patina);
    trim.box(p,0,.91,0,3.54,.14,2.01,gold);
    silk.box(p,0,1.04,0,3.13,.215,1.84,red,1.2);
    for(const s of sides){
      for(const z of [-.74,.73]){
        timber.box(p,1.6*s,1.04,z,.244,.71,.26,red);
        trim.box(p,1.6*s,1.57,z,.27,.16,.31,gold);
      }
      trim.box(p,1.6*s,1.68,0,.352,.153,1.98,gold);
      const q=frame(9.65+2.89*s,-3.31,-137.04,0);
      timber.box(q,0,0,0,1.89,.28,1.51,ink,1.6);
      timber.box(q,0,.27,0,1.55,1.29,1.21,red,1.5);
      for(const y of [.29,1.37])trim.box(q,0,y,0,1.62,.128,1.33,gold);
      diamond(q,0,.911,.611,.466,.379);
      diamond(q,0,.911,.619,.296,.247,wine);
      trim.pole(q(0,1.54,0),q(0,1.92,0),.44,.794,patina,10);
      trim.pole(q(0,1.91,0),q(0,2.02,0),.816,.811,gold,10);
      lamp(9.65+2.89*s,-1.39,-137.04,.428,0);
    }
  }
  throne();
  for(const x of [-8.98,28.97]){
    for(const z of [-137.88,-104.99]){
      const p=frame(x,-3.26,z,0),h=z<-120?2.11:1.69;
      wall.box(p,0,0,0,.84,.31,.84,stone);
      trim.pole(p(0,.3,0),p(0,h,0),.301,.165,patina,8);
      for(const t of [.59,h-.39])trim.pole(p(0,t,0),p(0,t+.21,0),.321,.322,gold);
      lamp(x,h-3.24,z,.421,0);
    }
  }
  for(const x of [-3.06,22.46]){
    const p=frame(x,-3.27,-138.17,0);
    const rings=[[0,.28],[.18,.31],[.65,.44],[1.19,.48],[1.61,.35],[1.78,.18],[2.08,.18],[2.19,.25]];
    for(let i=1;i<rings.length;i++){
      const [y,r]=rings[i-1],[v,t]=rings[i];
      trim.pole(p(0,y,0),p(0,v,0),r,t,i===1||i===7?gold:jade,low?7:14);
    }
    for(const h of [.773,1.07])trim.pole(p(0,h,0),p(0,h+.05,0),.481,.483,gold,14);
    if(!low)for(let i=0;i<7;i++){
      const a=(i-3)*.329,y=3.83-.51*Math.abs(a)+sin(71*i)*.37;
      const tip=p(a,y,.31*cos(i)),fork=p(.414*a,y*.69,.1);
      timber.pole(p(0,2.1,0),fork,.031,.021,fir,4);
      timber.pole(fork,tip,.028,.014,fir,4);
      for(let j=0;j<4;j++){
        const q=tip.clone().lerp(fork,j*.19);
        silk.pole(q,q.clone().add(V(.069,.11,.05)),.094,.04,j%2?0xc62727:0xffab7d,5);
      }
    }
  }
  // The shallow console by the east wall is static. Breakable tables
  // and the rest of the encounter props are owned by the mission layer.
  const table=frame(28.74,-3.26,-132.74,-PI/2);
  timber.box(table,0,.976,0,3.87,.213,1.37,red,2.1);
  trim.box(table,0,.952,0,3.92,.088,1.41,patina);
  for(const t of sides)for(const s of sides)timber.box(table,s*1.73,0,t*.504,.213,.99,.21,fir);
  trim.pole(table(1.02,1.19,0),table(1.02,1.54,0),.345,.237,jade,10);
  trim.pole(table(1.02,1.54,0),table(1.02,1.62,0),.262,.04,gold,10);
  for(const x of [-1.03,-.72,-.41])trim.pole(table(x,1.19,0),table(x,1.36,0),.079,.116,gilt,7);

  const glow=new T.MeshBasicMaterial({...surface,toneMapped:false});
  glow.onBeforeCompile=s=>{
    s.uniforms.pengTime=clock;
    s.vertexShader='varying float reed;uniform float pengTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      reed=1.03-.29*abs(uv.y)+.06*sin(pengTime*3.1+position.x+position.z);
    `);
    s.fragmentShader='varying float reed;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb*=vec3(1.4,.93,.55)*reed;
    `);
  };
  const paper=new T.MeshBasicMaterial({...surface,toneMapped:false});
  paper.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 latticeUV;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlatticeUV=uv;');
    s.fragmentShader='varying vec2 latticeUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 panel=fract(latticeUV*vec2(16.,12.));
      float fine=smoothstep(.017,.046,min(panel.x,panel.y));
      diffuseColor.rgb*=(.48+.52*fine)*(.23+1.05*sin(3.14159*latticeUV.y)*sin(3.14159*latticeUV.x));
    `);
  };
  for(const [batch,name,material] of [
    [wall,'石砌殿壁',finish(assets.brick,2.73,.79,low)],
    [floor,'磨石甬道',finish(assets.slate,3.73,.48,low,flagstone)],
    [rug,'八瓣团花地衣',finish(assets.grain,.83,.93,low,brocade)],
    [timber,'朱梁与斗拱',finish(assets.wood,4.29,.53,low)],
    [silk,'朱缎绣幔',finish(assets.grain,.92,.81,low)],
    [trim,'金鹏影壁与鎏金座屏',new T.MeshStandardMaterial({...surface,roughness:.39,metalness:.29})],
    [window,'绢纱透月',paper],[light,'八角宫灯',glow],
  ]){
    const mesh=batch.mesh(name,material);
    mesh.receiveShadow=!low&&material.isMeshStandardMaterial===true;
    root.add(mesh);
  }
  parent.add(root);
  return lights;
}
