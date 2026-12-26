// 水坞外街。All frontage frames face local +Z. The two banks, eaves and
// overhead strings are measured from the water's edge, outside combat space.
import * as T from './vendor/three.module.js';
import { Batch, frame } from './snow-city-craft.js';

const { PI, cos, sin } = Math;
const V = (x,y,z) => new T.Vector3(x,y,z);
const both = [-1,1];
const ink=0x242737, ash=0x485269, copper=0xb38142, brass=0xffcb74;
const chestnut=0xd5966e, cypress=0x976f59, red=0x8c2c23, deep=0x341e20;
const lamps=[0xffb456,0xffd487,0xffdfae,0xff983d,0xd56836];

function pane(batch,P,x,y,z,w,h,color,u=1,v=1) {
  batch.quad(P(x-w/2,y,z),P(x+w/2,y,z),P(x+w/2,y+h,z),P(x-w/2,y+h,z),color,u,v);
}

// Vary the silk temperature across and between ribs. Geometry uses a
// common light material, so the entire town's lanterns fit in one draw.
function lantern(b,top,r,length,cream=false,close=false){
  const {silk,trim,glows}=b;
  const x=top.x,z=top.z,y=top.y-length-1.27*r;
  const n=b.low?6:close?14:9;
  const p=(i,h,d)=>V(x+r*d*cos(2*PI*i/n),y+h*r,z+r*d*sin(2*PI*i/n));
  const ring=b.low?[[-1.05,.58],[0,1],[1.05,.58]]
    :[[-1.05,.49],[-.76,.85],[0,1],[.76,.85],[1.05,.49]];
  const colors=cream?[0xdc6b2e,0xffb95e,0xffe599]:[0x941317,0xf7341d,0xff9949];
  if(length>.015)trim.pole(top,p(0,1.28,0),r*.035,r*.035,deep,4);
  for(let j=0;j<n;j++){
    for(let k=0;k<ring.length-1;k++){
      const [a,s]=ring[k],[c,t]=ring[k+1];
      silk.quad(p(j,a,s),p(j,c,t),p(j+1,c,t),p(j+1,a,s),colors[0]);
      const first=silk.colors.length-12;
      for(let i=0;i<4;i++){
        const q=(k+Number(i===1||i===2))*(b.low?2:1);
        const tone=silk.tint.setHex(colors[Math.min(q,4-q)]);
        const warm=1+.12*sin(j*5.27);
        silk.colors[first+i*3]=tone.r*warm;
        silk.colors[first+i*3+1]=tone.g*warm;
        silk.colors[first+i*3+2]=tone.b;
      }
      if(close&&!b.low){
        trim.quad(p(j,a,s+.012),p(j,c,t+.012),p(j+.048,c,t+.012),p(j+.048,a,s+.012),red);
      }
    }
    if(b.low)continue;
    for(const side of both){
      trim.quad(p(j,side*1.05,.53),p(j,side*1.25,.49),p(j+1,side*1.25,.49),p(j+1,side*1.05,.53),copper);
      if(!close&&side>0)continue;
      silk.quad(p(j,side*1.25,.49),p(j,side*1.25,0),p(j+1,side*1.25,0),p(j+1,side*1.25,.49),colors[1]);
    }
  }
  if(b.low){
    silk.quad(p(0,-1.05,.59),p(1.5,-1.05,.59),p(3,-1.05,.59),p(4.5,-1.05,.59),colors[0]);
    silk.pole(p(0,-1.05,0),p(0,-2.34,0),r*.085,r*.18,0xd12e19,3);
  }else{
    trim.pole(p(0,-1.25,0),p(0,-1.59,0),r*.078,r*.11,brass,5);
    silk.pole(p(0,-1.59,0),p(0,-2.34,0),r*.072,r*.17,0xd12e19,6);
  }
  glows.push([x,y,z,r*2.1]);
}

function crossing(b,z,skew,peak,sag,count){
  const point=t=>V(-26.75+t*53.5,peak-4*sag*t*(1-t),z+skew*(t-.5));
  for(const a of [0,1]){
    const f=point(a);
    b.trim.pole(V(f.x,-2.2,f.z),f.clone().add(V(0,.5,0)),.15,.091,deep,7);
    b.trim.pole(f,f.clone().add(V(0,.39,0)),.18,.1,copper,6);
  }
  for(let i=0;i<count;i++){
    const p=point((i+.5)/count);
    b.trim.pole(point(i/count),p,.029,.028,deep,4);
    b.trim.pole(p,point((i+1)/count),.029,.028,deep,4);
    lantern(b,p,.422+.11*(i%3===0),.19+.24*(i%2),i%4===1,true);
  }
}

// Two sloping concave surfaces, with the tiled drip edges and the white
// gable parapet independent of the body of each house.
function gable(b,P,width,depth,eave,rise,parapet,distant){
  const {roof,trim,wall}=b;
  const w=width/2+.28, d=depth/2+1.08;
  const n=distant?2:b.low?4:8;
  for(const side of both){
    const v=(u,t,drop=0)=>P(u*w,eave+rise*(1-t)**1.44+.45*t**3*u**6-drop,side*t*d-depth/2);
    for(let i=0;i<n;i++){
      const a=i*2/n-1,c=a+2/n;
      for(let k=0;k<3;k++){
        const j=k/3,l=(k+1)/3;
        roof.patch(v(a,j),v(c,j),v(c,l),v(a,l),0xdcf5ff,a*w/3.08,1-j,c*w/3.08,1-l);
      }
      trim.quad(v(a,1),v(c,1),v(c,1,.22),v(a,1,.22),ash);
      if(!distant)trim.quad(v(a,1,.22),v(c,1,.22),v(c,.68,.68),v(a,.68,.68),deep);
    }
    const at=(t,h=0)=>v(side,t,-h);
    if(distant){
      for(const s of both){
        const x=side*w;
        wall.quad(P(x,eave-.22,-depth/2),P(x,eave-.22,s*d-depth/2),
          P(x,eave+.81,s*d*.67-depth/2),P(x,eave+rise,-depth/2),0xb2b6b8);
      }
    }else{
      const peak=at(0);
      trim.pole(peak,peak.clone().add(V(side*.13,.65,0)),.22,.028,ash,5);
      // Horse-head firewalls are stepped above the actual roof slope.
      const planes=parapet?3:5;
      for(let k=0;k<planes;k++){
        const t=k/planes,u=(k+1)/planes;
        const h=at(t).y-eave+(parapet?.31:-.06);
        for(const a of both){
          const x=side*w*.99,z0=-depth/2+a*t*d,z1=-depth/2+a*u*d;
          wall.quad(P(x,eave-.22,z0),P(x,eave-.22,z1),
            P(x,eave+(parapet?h:at(u).y-eave-.06),z1),P(x,eave+h,z0),0xd5d5c7);
          if(parapet)trim.box(P,x,eave+h-.04,(z0+z1)/2,.34,.14,d/planes+.25,ink);
        }
      }
    }
  }
  trim.box(P,0,eave+rise-.08,-depth*.5,width+.82,.28,.28,ash);
}

function rail(b,P,x,y,z,width,far){
  const {trim}=b;
  trim.box(P,x,y+.12,z,width,.105,.15,deep);
  trim.box(P,x,y+.91,z,width,.12,.15,deep);
  const n=Math.ceil(width/(far?.94:.51));
  for(let i=0;i<=n;i++){
    const u=x+(i/n-.5)*width,post=i%4===0;
    const r=post?.14:.07;
    if(far&&!post)pane(trim,P,u,y,z,r,.93,deep);
    else trim.box(P,u,y,z,r,post?1.09:.93,r,post?0x693c2b:deep);
    if(post&&!far)trim.box(P,u,y+1.06,z,.16,.08,.16,copper);
  }
}

function gallery(b,P,W,levels,variant,far=false){
  const {wood,wall,stone,trim,glass,roof}=b;
  const d=7.9+variant%3,base=.46,story=4.17,H=base+story*levels;
  const bays=Math.max(2,Math.round(W/3.8)),pitch=W/bays,half=W/2;
  const tone=[0xccc9bc,0xe7ddc8,0xd1cac0,0xbac7c6][variant%4];
  const ornate=variant%3===0;
  stone.box(P,0,-3.85,-d/2+.44,W+.25,4.25,d+1.7,0xb8c3cd,4);
  wall.box(P,0,.4,-d/2,W,H-.23,d,tone,4);
  trim.box(P,0,H-.46,-d/2,W+.3,.52,d+.8,ink);
  gable(b,P,W,d,H,2.96+.47*(variant%3),variant%4===1,far);
  // Return the wooden galleries around the four exposed canal corners.
  // The party walls elsewhere are deliberately plain.
  const center=P(0,0,0);
  if(!far&&Math.abs(center.z)<17){
    const side=Math.sign(-center.z*(P(1,0,0).z-center.z));
    const Q=(u,h,v)=>P(side*(half+v),h,-d/2-side*u);
    for(let floor=0;floor<levels;floor++){
      const y=base+story*floor;
      trim.box(Q,0,y,.04,d,.28,.32,deep);
      for(const a of both){
        const x=a*d*.2,width=d*.261;
        wood.box(Q,x,y+.92,.065,width+.28,2.28,.14,chestnut,2.6);
        pane(glass,Q,x,y+1.03,.151,width,2.05,lamps[(variant+floor+a)%5]);
        trim.box(Q,x,y+.71,.21,width+.48,.25,.52,ink);
        trim.box(Q,x,y+3.22,.22,width+.42,.18,.6,deep);
        trim.box(Q,x,y+1,.162,.09,2.17,.09,deep);
        wood.box(Q,a*(d/2-.06),y,.06,.18,story,.17,cypress);
      }
    }
  }
  if(!far){
    // Deep overhanging dock, bronze-shod piers and wood-framed loggia.
    wood.box(P,0,.21,1.14,W+.35,.25,2.79,chestnut,3);
    for(let i=0;i<=bays;i++){
      const x=i*pitch-half;
      wood.box(P,x,-2,2.24,.26,2.25,.26,cypress);
      trim.box(P,x,.02,2.24,.32,.16,.32,ash);
    }
  }
  for(let floor=0;floor<levels;floor++){
    const y=base+story*floor, balcony=!far&&(floor===1||floor>0&&ornate);
    const eave=balcony?1.2:floor===0?1.88:.28;
    trim.box(P,0,y+.04,.015,W+.04,.28,.3,deep);
    trim.box(P,0,y+3.46,.06,W+.17,.38,.48,deep);
    if(far){
      pane(glass,P,0,y+1,.19,W*.82,2,lamps[(floor+variant)%5],bays,1);
      continue;
    }
    if(balcony){
      wood.box(P,0,y-.18,.95,W+.28,.24,1.98,cypress,3);
      rail(b,P,0,y,1.78,W-.22,b.low);
    }
    for(let i=0;i<=bays;i++){
      const x=(i-bays/2)*pitch;
      wood.box(P,x,y,eave,.225,3.95,.23,ornate?0xff7455:chestnut,2);
      if(!b.low){
        trim.box(P,x,y,eave,.33,.31,.31,ash);
        trim.box(P,x,y+3.16,eave,.31,.12,.33,copper);
      }
      trim.box(P,x,y+3.48,eave,.53,.29,.44,deep);
      if(!b.low)trim.box(P,x,y+3.75,eave*.5,.23,.23,eave+1.1,deep);
      if(!b.low)for(const a of both)if((i||a>0)&&(i<bays||a<0)){
        trim.pole(P(x,y+3.12,eave),P(x+a*.54,y+3.74,eave),.083,.085,0x633627,4);
      }
      if(i===bays)break;
      const mid=x+pitch/2,door=floor===0&&i===variant%bays;
      const dark=(i+3*variant+floor)%7===0;
      const windows=door?.8:.71,span=pitch*windows;
      const paneBottom=door?.85:1;
      wood.box(P,mid,y+.48,.075,span+.26,2.79,.13,chestnut,2.54);
      if(door){
        wood.box(P,mid,y,.2,span,3.19,.11,0xca9477,3.14);
        trim.box(P,mid,y,.27,.059,3.21,.068,deep);
        for(const a of both)trim.box(P,mid+.17*a,y+1.43,.32,.094,.21,.07,brass);
      }else{
        pane(glass,P,mid,y+paneBottom,.16,span,2.09,dark?0x5d4e49:lamps[(i+variant+2*floor)%5]);
        for(const k of b.low?[0]:[-1,0,1])trim.box(P,mid+span*k*.49,y+paneBottom,.193,.084,2.16,.103,deep);
        trim.box(P,mid,y+.82,.205,span+.32,.15,.37,deep);
      }
      if(!b.low&&floor>0)pane(glass,P,mid,y+3.21,.163,span,.22,dark?0x563833:0xefa854,1,.14);
      if(floor===0&&(i===0||i===bays-1)){
        lantern(b,P(mid,y+3.63,2.09),.409,.19,variant%4===0);
      }else if(floor===1&&i===variant%bays){
        lantern(b,P(mid,y+3.65,eave+.22),.36,.31,false);
      }
    }
    trim.box(P,0,y+3.67,eave,W+.35,.22,.25,deep);
    if(floor===0||balcony){
      for(let j=0;j<2;j++){
        const z=2.55,t=j/2,u=t+.5;
        const v=(x,a)=>P(x*half,y+4.73-.98*a+.21*a*a,z*a);
        roof.patch(v(-1,t),v(1,t),v(1,u),v(-1,u),0xebf1ff,0,1-t,W/3.5,1-u);
      }
      trim.box(P,0,y+3.78,2.5,W+.13,.2,.16,0x584237);
    }
  }
}

// A glazed seven-storey beacon on the island beyond the north wharf.
function pagoda(b){
  const {trim,roof,wood,glass}=b;
  const x=6,z=-82;
  const at=(i,r,y)=>V(x+sin((i-.5)*PI/4)*r,y,z+cos((i-.5)*PI/4)*r);
  for(let floor=0;floor<7;floor++){
    const y=.05+6.04*floor, radius=7.75-.65*floor;
    const rim=radius+3.42-.16*floor;
    for(let side=0;side<8;side++){
      const pillar=at(side,radius,y);
      const A=at(side,radius,y+4.24),B=at(side+1,radius,y+4.24);
      // The timber drum reaches through the roof of the storey below it.
      wood.quad(at(side,radius,y-1.21),at(side+1,radius,y-1.21),B,A,0xffad81,2,1);
      trim.quad(at(side,radius+.31,y-.22),at(side+1,radius+.31,y-.22),
        at(side+1,radius+.31,y+.16),at(side,radius+.31,y+.16),copper);
      const P=frame(x+sin(side*PI/4)*radius*.924,y,z+cos(side*PI/4)*radius*.924,side*PI/4);
      const width=radius*.76537;
      if(side<3||side>5){
        pane(glass,P,0,.81,.08,width*.84,2.84,floor%2?0xffdf86:0xffae53,2,1);
        for(const f of [-1,0,1])trim.box(P,width*f*.22,.5,.161,.129,3.53,.12,red);
        trim.box(P,0,3.59,.13,width,.25,.23,copper);
        trim.box(P,0,1,.18,width,.155,.14,red);
      }
      trim.pole(pillar,A,.247,.21,red,6);
      trim.pole(A,B,.31,.3,deep,5);
      const sheet=(u,t,h=0)=>{
        const r=floor===6?rim*t:radius*.61*(1-t)+rim*t;
        const base=y+4.42+(floor===6?6.2:2.21)*Math.max(0,1-t)**1.9;
        const curl=1.25*t**3*Math.abs(u*2-1)**4;
        return at(side,r,base+curl+h).lerp(at(side+1,r,base+curl+h),u);
      };
      const n=b.low?4:6;
      for(let k=0;k<n;k++){
        const a=k/n,c=(k+1)/n;
        for(let i=0;i<4;i++){
          const t=i/4,l=(i+1)/4;
          roof.patch(sheet(a,t),sheet(c,t),sheet(c,l),sheet(a,l),0xcaceff,a*3,1-t,c*3,1-l);
        }
        trim.quad(sheet(a,1),sheet(c,1),sheet(c,1,-.44),sheet(a,1,-.44),deep);
        trim.quad(sheet(a,1,-.44),sheet(c,1,-.44),sheet(c,.61,-.79),sheet(a,.61,-.79),red);
        if(!b.low)trim.pole(sheet(a,1),sheet(c,1),.085,.085,copper,4);
      }
      for(let j=0;j<4;j++)trim.pole(sheet(0,j/4,.09),sheet(0,(j+1)/4,.09),.14,.149,copper,5);
      trim.pole(sheet(0,1,.07),sheet(0,1.06,.36),.18,.01,brass,5);
      if(side<3||side>5)lantern(b,sheet(0,.946,-.35),.328,.3,floor%2===0);
    }
  }
  const top=46.42;
  trim.pole(V(x,top,z),V(x,top+6.8,z),.61,.023,brass,7);
  for(let i=0;i<7;i++){
    const h=top+.45+i*.57;
    trim.pole(V(x,h,z),V(x,h+.29,z),1.32-i*.133,.36,copper,10);
  }
  b.glows.push([x,top+5.76,z,1.7]);
}

export function buildHouses(model,assets,low){
  const b={low,glows:[],trim:new Batch(),wall:new Batch(),stone:new Batch(),
    silk:new Batch(),glass:new Batch(),wood:new Batch(),roof:new Batch()};
  const town=(x,z,yaw,width,levels,index,far)=>gallery(b,frame(x,0,z,yaw),width,levels,index,far);
  for(const s of both){
    const direction=-s*PI/2;
    for(const [j,zc] of [-31.5,31].entries()){
      for(let i=0;i<4;i++){
        const id=i+4*j+(s>0?8:0),z=zc+(i-1.5)*11.45;
        town((28.74+.77*cos(id*1.7))*s,z,direction,11.28,[2,3,2,2,3,2,2,3,2,2,3][id%11],id,false);
      }
      // Sunken alley roofs, behind the painted screen walls.
      for(let i=-2;i<=2;i++){
        const id=43+i+j*7+s;
        town((41+.72*cos(id))*s,zc+12*i,direction+.045*sin(id),12.18,3+(id%3),id,true);
      }
    }
    for(let i=-3;i<=3;i++){
      const id=71+i+5*s;
      const levels=s<0&&Math.abs(i)<2?1:2+(id%2);
      town(i*11.4,s*(s>0?62:66)+sin(id)*1.25,s>0?PI:0,11.26,levels,id,Math.abs(i)>2);
      if(s===1||Math.abs(i)>1){
        town(i*14.7,s*88,s>0?PI:0,14.75,3+(id%3),id+13,true);
      }
    }
  }
  pagoda(b);
  crossing(b,37.6,4.8,12.8,4.25,18);
  crossing(b,25.9,-7.3,13.75,4.79,21);
  const surface=(map,roughness,value=1)=>{
    const m=new T.MeshStandardMaterial({map,roughness,side:T.DoubleSide,vertexColors:true});
    m.color.setScalar(value);
    return m;
  };
  const emit=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide,vertexColors:true,toneMapped:false});
  const lime=surface(null,.94);
  // Plaster borrows fine aggregate from the cliff map at low contrast.
  lime.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:assets.rock};
    shader.vertexShader='varying vec2 limeUv;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nlimeUv=uv;');
    shader.fragmentShader='uniform sampler2D grain;varying vec2 limeUv;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=.74+.42*texture2D(grain,limeUv*.49).r;');
  };
  const panes=emit(assets.paper); panes.color.setRGB(1.78,1.82,1.6);
  const surfaces={
    wall:['粉墙',lime],wood:['木廊',surface(assets.wood,.63,2.22)],
    stone:['石岸',surface(assets.brick,.87,1.19)],trim:['梁枋',surface(null,.55)],
    roof:['脊瓦',surface(assets.roof,.43,2.65)],
    glass:['窗棂',panes],silk:['灯市',emit(null)]
  };
  for(const [id,[name,material]] of Object.entries(surfaces)){
    const mesh=b[id].mesh('千灯水坞 · '+name,material);
    mesh.receiveShadow=!low&&!material.isMeshBasicMaterial;
    mesh.castShadow=!low&&(id==='wall'||id==='roof');
    model.add(mesh);
  }
  return b.glows;
}
