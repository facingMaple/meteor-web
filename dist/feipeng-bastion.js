import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,sin,cos,abs}=Math;
const both=[-1,1],gold=0xebb55f,bronze=0xb58950,ink=0x291f24,
  red=0x983528,patina=0x2c5357,blue=0x566679,basalt=0x868d99;
const solid={side:T.DoubleSide,vertexColors:true};
const towerWalls=/^(Plane(04|05|08|29|30)|Cylinder02|Object(01|3[0-6]|140)|Box(02|20|21|23|93|21293|21306))$/;

// Project continuous masonry courses across the irregular landings. The two
// Cylinder02 objects share a name; only the terrace uses groups 1 and 2.
function northernWalks(nodes,stone,path){
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
  for(const {name,geometry:g} of nodes){
    if(!towerWalls.test(name))continue;
    const read=(v,i)=>v.fromBufferAttribute(g.attributes.position,g.index?g.index.getX(i):i);
    for(const {materialIndex:slot,start,count} of g.groups){
      if(name==='Cylinder02'&&slot!==1&&slot!==2||slot===10)continue;
      for(let j=start;j<start+count;j+=3){
        read(a,j);read(b,j+1);read(c,j+2);
        T.Triangle.getNormal(a,b,c,n);
        const flat=abs(n.y)>.78,batch=flat?path:stone;
        const offset=batch.pos.length/3;
        batch.tint.setHex(flat?0xc9d3df:slot===2?0xb9c1c5:0xadb4b8);
        for(const v of [a,b,c]){
          batch.pos.push(v.x,v.y,v.z);
          batch.colors.push(batch.tint.r,batch.tint.g,batch.tint.b);
          if(flat)batch.uv.push(v.x/6.4,v.z/6.4);
          else batch.uv.push((abs(n.x)>abs(n.z)?v.z:v.x)/8.1,v.y/6.4);
        }
        batch.index.push(offset,offset+1,offset+2);
      }
    }
  }
}

function weathered(map,assets,deck){
  const mat=new T.MeshStandardMaterial({...solid,map,roughness:deck?.57:.79,
    bumpMap:map,bumpScale:deck?.046:.088});
  mat.onBeforeCompile=s=>{
    s.uniforms.patina={value:assets.grain};
    s.fragmentShader='uniform sampler2D patina;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 block=texture2D(map,vMapUv).rgb;
      float grain=texture2D(patina,vMapUv*2.89).r;
      float trails=texture2D(patina,vMapUv*vec2(1.51,.23)).r;
      float seams=smoothstep(.1,.48,trails+.21*grain);
      diffuseColor.rgb*=mix(vec3(.58,.68,.63),vec3(1.),seams)
        *(.76+.43*trails+.47*grain)*mix(block,vec3(block.r),.49);
    `);
  };
  return mat;
}

function painted(map,roughness){
  const m=new T.MeshStandardMaterial({...solid,map,roughness,bumpMap:map,bumpScale:.024});
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
    'diffuseColor.rgb*=.5+2.6*texture2D(map,vMapUv).rgb;');};
  return m;
}

// Each hanging silk carries the same swept-wing insignia as the gate lintel.
// The warp is anchored at the crossbar, with more movement at the split hem.
function brocade(clock){
  const m=new T.MeshStandardMaterial({...solid,roughness:.74});
  m.onBeforeCompile=s=>{
    s.uniforms.watchTime=clock;
    const decl='varying vec2 silkUv;\n';
    s.vertexShader=decl+'uniform float watchTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      silkUv=uv;
      float gust=watchTime*2.28-position.y*.93+position.x*.43;
      transformed.xz+=vec2(.17+.14*sin(gust),.086*cos(gust+uv.x*16.))*uv.y;
      transformed.y+=.071*sin(gust+uv.x*9.)*uv.y;
    `);
    s.fragmentShader=decl+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vec2(abs(silkUv.x-.5),(.43-silkUv.y)*2.6);
      float hem=min(.5-p.x,2.6*min(silkUv.y,1.-silkUv.y));
      float line=min(abs(hem-.042),abs(hem-.071));
      float wing=p.y-.73*p.x;
      float mark=abs(p.x*1.8+abs(p.y+.055)-.216);
      if(p.x<.395 && p.x>.05) {
        mark=min(mark,abs(wing+.047));
        if(p.x<.326)mark=min(mark,abs(wing+.131));
        if(p.x<.253)mark=min(mark,abs(wing+.205));
      }
      float edge=max(.0015,fwidth(hem));
      float wire=max(1.-smoothstep(.007,.008+edge,line),1.-smoothstep(.021,.024+edge,mark));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.53,.141),wire)*(.84+.16*cos(silkUv.x*25.));
    `);
  };
  return m;
}

function riceSilk(){
  const m=new T.MeshBasicMaterial({...solid,toneMapped:false});
  m.onBeforeCompile=s=>{
    const decl='varying vec2 silkUv;\n';
    s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsilkUv=uv;');
    s.fragmentShader=decl+s.fragmentShader.replace('#include <color_fragment>',`
      float core=pow(max(0.,sin(3.14159*silkUv.y)),2.2);
      float rib=smoothstep(.00,.074,min(silkUv.x,1.-silkUv.x));
      diffuseColor.rgb=mix(vec3(.58,.021,.005),vec3(1.54,.39,.068),core)
        *(.64+.36*rib)*(.955+.045*cos(114.*silkUv.y));
    `);
  };
  return m;
}

// The visible edge strips do not span the tread. Take the high and low ends
// from the actual walkable ramp so landings still meet after a turn.
function stairs(nodes,stone,path,trim,low){
  for(const {name,geometry:g} of nodes){
    if(!/^visi(0[1-47-9]|1[0-2]|3[67])$/.test(name))continue;
    const points=Array.from({length:g.attributes.position.count},(_,i)=>
      new T.Vector3().fromBufferAttribute(g.attributes.position,i)).sort((a,b)=>a.y-b.y);
    const ends=[points[0],points.at(-1)].map(pt=>{
      const end=points.filter(p=>abs(p.y-pt.y)<.3);
      const bounds=new T.Box3().setFromPoints(end);
      return {mid:bounds.getCenter(new T.Vector3()),span:bounds.getSize(new T.Vector3())};
    });
    const [lo,hi]=ends,up=hi.mid.clone().sub(lo.mid);
    const run=Math.hypot(up.x,up.z),count=Math.round(up.y/.18),rise=up.y/count,d=run/count;
    const ax=abs(up.x)>abs(up.z)?'z':'x',rail=run>10?1.36:.45;
    const base=frame(lo.mid.x,lo.mid.y,lo.mid.z,Math.atan2(up.x,up.z));
    const p=(x,y,z)=>base(x*(1+(hi.span[ax]/lo.span[ax]-1)*z/run),y,z);
    const w=lo.span[ax],sloped=(x,y,z)=>p(x,y+z*up.y/run,z);
    for(let i=0;i<count;i++){
      const y=rise*(i+.57),z=d*(i+.5);
      path.box(p,0,y-rise-.21,z,w-rail*2+.09,rise+.21,d+.003,i%3?0xc9ced6:0xbfc7d3,3.2);
      if(!low)trim.box(p,0,y-.058,z-d*.5,w-rail*2+.04,.053,.035,0x96988f);
    }
    for(const s of both){
      const x=s*(w-rail)*.5;
      stone.box(sloped,x,-.35,run*.5,rail,.395,run,basalt,3.6);
      path.box(sloped,x,.045,run*.5,rail+.035,.052,run,0xd0cbbf,4.6);
      trim.box(sloped,x+s*rail*.32,.097,run*.5,.032,.01,run,bronze);
    }
  }
}

export function buildFeipengBastion(parent,nodes,assets,clock,low){
  const stone=new Batch(),path=new Batch(),wood=new Batch(),tile=new Batch(),metal=new Batch(),
    silk=new Batch(),lights=new Batch(),paper=new Batch(),warm=[];
  const beam=(p,x,y,z,w,h,d,color=ink)=>wood.box(p,x,y,z,w,h,d,color,2.9);
  const trim=(p,x,y,z,w,h,d,color=bronze)=>metal.box(p,x,y,z,w,h,d,color);
  northernWalks(nodes,stone,path);
  stairs(nodes,stone,path,metal,low);

  function lantern(p,x,y,z,r=.32){
    const q=(t)=>p(x,y+t*r,z);
    wood.pole(q(-.73),q(0),.034,.034,ink,4);
    const radii=[.59,.92,1,1,.92,.59];
    for(let i=0;i<5;i++)lights.pole(q(-.73-.494*i),q(-1.224-.494*i),
      r*radii[i],r*radii[i+1],0xffffff,low?6:10,[i/5,(i+1)/5]);
    for(const t of [-.78,-3.28])metal.pole(q(t),q(t+.21),.65*r,.65*r,bronze,8);
    wood.pole(q(-3.25),q(-4.15),.032,.064,red,5);
    warm.push(q(-1.97));
  }
  function banner(p,x,y,z,w,h){
    beam(p,x,y,z,w+.31,.094,.10);
    for(const s of both)metal.pole(p(x+s*w*.5,y+.047,z),p(x+s*(w*.5+.26),y+.047,z),.079,.026,gold,6);
    const cols=low?4:8,rows=low?6:12;
    const point=(u,t)=>p(x+w*(u-.5),y-t*h+Math.pow(t,9)*w*.22*(1-abs(2*u-1)),z+.044*sin(18*u));
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const a=i/cols,b=(i+1)/cols,t=j/rows,k=(j+1)/rows;
      silk.patch(point(a,t),point(b,t),point(b,k),point(a,k),0xbf3023,a,t,b,k);
    }
  }

  // A full hip roof narrows to the ridge. A waist roof terminates on the
  // storey above, leaving the playable wall and roof profiles unchanged.
  function roof(p,w,d,y,h,ridge,rise,apron=0){
    const bands=low?3:5,gable=!apron&&rise>.35;
    for(const side of both){
      function pt(u,t,dy=0,end=false){
        const flare=abs(u)**5*(1-t)**2;
        // At the break in pitch, return the hip to a steep gable. Keeping
        // the ridge above the end wall makes both ends safe to land on.
        const turn=gable?Math.min(1,t*2.25):t;
        const X=w+(ridge-w)*turn+flare*rise*.54*(1-turn),Z=d+(apron-d)*t+flare*rise*.4;
        return p(side*X*(end?1:u),y+h*t*(.24+.76*t)+flare*rise+dy,side*Z*(end?u:1));
      }
      for(const end of [true,false]){
        const span=end?d:w,cols=Math.max(8,Math.ceil(span*(low?1.7:3.2)));
        const f=(u,t,v)=>pt(u,t,v,end);
        for(let i=0;i<cols;i++){
          const a=2*i/cols-1,b=2*(i+1)/cols-1;
          for(let k=0;k<bands;k++){
            const t=k/bands,q=(k+1)/bands;
            const gableFace=end&&gable&&t>=.44;
            (gableFace?wood:tile).patch(f(a,t),f(b,t),f(b,q),f(a,q),gableFace?red:blue,
              span*a/3.4,t*d/3.3,span*b/3.4,q*d/3.3);
            if(!low&&!end&&!apron&&i%2===0)tile.pole(f(a,t,.025),f(a,q,.025),.055,.052,0x7f939a,4);
          }
          tile.quad(f(a,0),f(b,0),f(b,0,-.14),f(a,0,-.14),patina);
          metal.quad(f(a,0,-.14),f(b,0,-.14),f(b,0,-.189),f(a,0,-.189),gold);
          wood.quad(f(a,0,-.19),f(b,0,-.19),f(b,.78,-h*.66-.34),f(a,.78,-h*.66-.34),ink);
        }
      }
      for(const s of both){
        for(let j=0;j<bands;j++){
          const a=j/bands,b=(j+1)/bands;
          tile.pole(pt(s,a,.075),pt(s,b,.075),.126,.126,patina,5);
          if(!low)metal.pole(pt(s,a,.195),pt(s,b,.195),.024,.027,gold,4);
        }
        const A=pt(s,0,.07),B=A.clone().add(p(side*s*.18,.23,side*.12).sub(p(0,0,0)));
        const C=B.clone().add(p(side*s*.09,.31,side*.07).sub(p(0,0,0)));
        metal.pole(A,B,.11,.12,bronze,5);
        metal.pole(B,C,.12,.013,gold,5);
      }
    }
    if(apron)return;
    beam(p,0,y+h-.11,0,2*ridge+.36,.29,.33,patina);
    trim(p,0,y+h+.18,0,2*ridge+.42,.067,.35,gold);
    for(const s of both){
      const q=(dx,dy)=>p(s*(ridge+dx),y+h+dy,0);
      metal.pole(q(-.23,.18),q(.19,.44),.24,.18,bronze,6);
      metal.pole(q(.19,.44),q(.27,.85),.182,.019,gold,6);
      if(!low&&rise>.36)for(let j=0;j<3;j++){
        const x=-.37-j*.25;
        metal.pole(q(x,.21),q(x-.18,.47-.05*j),.11,.025,gold,5);
      }
    }
  }

  function bracket(p,x,h){
    beam(p,x,h-.75,.23,.53,.17,.59,ink);
    beam(p,x,h-.58,.28,.91,.18,.63,patina);
    beam(p,x,h-.4,.29,.41,.21,.84,red);
    if(!low){
      trim(p,x,h-.51,.595,.81,.046,.03,gold);
      for(const s of both)beam(p,x+s*.34,h-.42,.36,.17,.24,.48,red);
    }
  }

  function gallery(p,width,bottom,top,bays){
    const gap=width/bays;
    beam(p,0,top-.32,.14,width+.38,.32,.39,patina);
    beam(p,0,bottom,.065,width+.22,.31,.22,ink);
    trim(p,0,top-.23,.346,width+.4,.056,.05,gold);
    trim(p,0,bottom+.27,.186,width+.23,.052,.04,bronze);
    for(let i=0;i<=bays;i++){
      const x=i*gap-width*.5;
      beam(p,x,bottom,.092,.264,top-bottom-.2,.32,red);
      trim(p,x,bottom+.36,.1,.291,.11,.34);
      bracket(p,x,top);
      if(i===bays)break;
      const y=bottom+(top-bottom)*.23,H=top-.81-y;
      const l=x+.27,r=x+gap-.27;
      beam(p,x+gap*.5,y-.14,.089,gap-.16,.17,.24);
      beam(p,x+gap*.5,y+H,.095,gap-.16,.17,.24);
      paper.quad(p(l,y,.067),p(r,y,.067),p(r,y+H,.067),p(l,y+H,.067),
        (i+Math.floor(top))%4===1?0x825445:i%2?0xf2ad72:0xffc27a);
      const cols=low?3:6;
      for(let j=0;j<=cols;j++){
        const t=j/cols;
        beam(p,l+(r-l)*t,y,.104,t===.5?.111:.067,H,.082);
      }
      if(!low){
        for(const t of [.15,.78])beam(p,x+gap*.5,y+H*t,.131,r-l,.063,.079);
        for(const s of both){
          const cx=x+gap*.5+s*(r-l)*.246;
          wood.pole(p(cx-.25,y+H*.78,.125),p(cx,y+H*.78-.32,.125),.044,.044,ink,4);
          wood.pole(p(cx+.25,y+H*.78,.125),p(cx,y+H*.78-.32,.125),.044,.044,ink,4);
        }
      }
    }
  }

  function faces(cx,cz,dx,dz,fn){
    for(const s of both){
      fn(frame(cx,0,cz+s*dz,s>0?0:PI),dx*2,s>0?'front':'rear');
      fn(frame(cx+s*dx,0,cz,s*PI/2),dz*2,s>0?'east':'west');
    }
  }

  // The highest tower has a long windowless defensive skirt, then two
  // lantern galleries separated by a projecting ring of blue glazed tile.
  faces(44,-33.3,6,6,(p,w,face)=>{
    gallery(p,w,21.77,27.84,4);
    beam(p,0,27.82,0,w+.24,.44,.28,patina);
    gallery(p,w,16.48,20.77,4);
    for(const y of [10.05,15.68]){
      stone.box(p,0,y,0,w+.36,.31,.38,0xbac2c2,3.2);
      trim(p,0,y+.28,.187,w+.38,.057,.053);
    }
    for(const s of both){
      lantern(p,s*4.5,27.53,.64,.42);
      if(face==='west')continue;
      banner(p,s*3.52,15.56,.236,1.87,4.67);
      lantern(p,s*4.5,20.46,.64);
    }
    if(face!=='west')for(let j=-1;j<=1;j++){
      const x=j*1.08;
      beam(p,x,12.14,.016,.34,1.86,.065,0x171518);
      stone.box(p,x,12.09,.055,.64,.112,.15,basalt,2);
    }
  });
  const main=frame(44,0,-33.26,PI/2);
  roof(main,6.83,7.42,28.39,2.42,5.73,.54);
  roof(main,7.12,7.12,20.94,.79,5.94,.57,5.94);
  roof(main,6.75,6.75,15.73,.74,5.96,.42,5.96);

  // West watch and stepped east annex. The west passage behind the lower
  // landing is open below 6.1 m, so the gallery starts above its lintel.
  for(const [cx,cz,dx,dz,top,annex] of [
    [-13.1,-34.9,3,7.6,12.7,false],[33.96,-33.3,4.03,6,14.6,true]
  ]){
    faces(cx,cz,dx,dz,(p,w,face)=>{
      if(annex&&face==='east')return;
      const foot=annex?10.23:8.46;
      gallery(p,w,foot,top+.13,Math.max(2,Math.round(w/3.3)));
      beam(p,0,top+.11,0,w+.34,.46,.41,patina);
      if(face==='front'||!annex&&face==='east')for(const s of both){
        lantern(p,s*(w/2-.73),top-.11,.54,.355);
        banner(p,s*(w/2-1.08),foot-.15,.18,1.26,4.28);
      }
      if(!annex&&face==='rear')return;
      stone.box(p,0,foot-.42,0,w+.11,.23,.21,0xc6c7bd,3.8);
      if(annex&&face==='rear'||!annex&&face==='west')return;
      for(const s of both)stone.box(p,s*(w*.5-.24),annex?3.1:0,0,.46,foot-(annex?3.1:0),.22,0xc3c0b8,3.2);
    });
    roof(frame(cx,0,cz,PI/2),dz+.87,dx+.86,top+.71,2.38,dz-(annex?.31:.21),.43);
  }

  function insignia(p,y,z,k){
    for(const s of both){
      const v=(x,h,t=0)=>p(s*x*k,y+h*k,z+t*k);
      for(let i=0;i<4;i++){
        const u=i*.137,x=1-i*.16;
        metal.quad(v(.07,.17-u),v(x,.58-u*1.55),v(x-.16,.36-u*1.55),v(.11,.065-u),i%2?bronze:gold);
      }
      metal.quad(v(.0,.41),v(.179,.18),v(.109,-.16),v(.0,-.54),gold);
      metal.quad(v(.0,.32,.015),v(.103,.18,.017),v(.069,-.09,.019),v(.0,-.31,.02),0x713023);
    }
  }

  // Wall caps at the two sides of the entrance follow the wall06/07
  // ridgeline. Keep the centre clear for the gate's own pillars and roof.
  for(const [x0,x1,h,bays] of [[-10.1,-5.69,5,1],[5.7,20,5,4],[20,29.93,11.1,3]]){
    const x=(x0+x1)*.5,w=x1-x0,origin=frame(x,0,-28.05,0);
    if(h>6)roof(origin,w*.5+.62,1.2,h+.225,1.27,w*.5+.15,.202);
    else roof(origin,w*.5+.2,1.14,h+.48,1.02,w*.5-.13,.202);
    beam(origin,0,h-.03,0,w+.16,.37,1.66,patina);
    for(const s of both){
      const p=frame(x,0,-28.05+s*.75,s>0?0:PI);
      const cap=h>6?5.61:h;
      if(h>6)gallery(p,w,6.02,11.15,3);
      for(const yy of [.12,cap-.35])stone.box(p,0,yy,0,w,.25,.19,0xc8c1b6,3.6);
      trim(p,0,cap-.14,.11,w,.05,.065,gold);
      const bay=w/bays;
      for(let j=0;j<=bays;j++){
        const cx=bay*j-w*.5;
        if(j!==bays||x1!==20){
          beam(p,cx,.03,.04,.245,cap-.16,.24,red);
          stone.box(p,cx,.0,.03,.37,.49,.32,0xcac1b3,2.1);
          bracket(p,cx,cap);
        }
        if(j===bays)continue;
        if(j%2===0&&w>5)banner(p,cx+bay*.5,cap-.46,.152,1.24,3.45);
        else{
          const q=frame(p(cx+bay*.5,0,0).x,0,p(cx+bay*.5,0,0).z,s>0?0:PI);
          beam(q,0,cap*.52-.67,.015,1.76,1.34,.115,patina);
          for(const sign of both)trim(q,0,cap*.52+.563*sign,.083,1.76,.036,.037);
          insignia(q,cap*.52,.084,.786);
        }
      }
      if(w>5)for(const offset of [-.5,.5]){
        const pos=offset*(w-1.1);
        beam(p,pos,cap-.37,.357,.104,.11,.63);
        lantern(p,pos,cap-.34,.631,.275);
      }
    }
  }
  // Iron-bound sally door reached from the inner stair.
  {
    const p=frame(29.9,0,-32.87,-PI/2);
    beam(p,0,.0,.065,4.51,5.65,.164,ink);
    for(let i=0;i<14;i++)beam(p,(i-6.5)*.305,.0,.15,.297,5.29,.09,i%3?0x773e2f:0x663226);
    for(const s of both){
      beam(p,s*2.22,.0,.119,.31,5.64,.35,red);
      for(const y of [.36,1.2,3.73,4.72]){
        trim(p,s*1.13,y,.21,2.07,.13,.063,0x363239);
        if(!low)for(let k=0;k<6;k++){
          const x=s*(.23+.361*k);
          metal.pole(p(x,y+.068,.237),p(x,y+.068,.28),.042,.023,gold,6);
        }
      }
      const ring=t=>p(s*.43+.188*cos(t),2.44+.188*sin(t),.27);
      for(let j=0;j<12;j++)metal.pole(ring(j*PI/6),ring((j+1)*PI/6),.026,.026,gold,4);
    }
    beam(p,0,5.17,.11,4.89,.49,.38,patina);
    trim(p,0,5.5,.32,4.92,.053,.077);
  }

  for(const s of both){
    const p=frame(9.899,3.19,s>0?-51.13:-59.53,s>0?0:PI);
    path.box(p,0,0,0,8.16,.117,.53,0xdbd2b4,3.8);
    for(const sign of both){
      const x=sign*4.01;
      beam(p,x,0,0,.495,8.18,.497,red);
      stone.box(p,x,.0,.017,.63,.76,.59,0xc7bcaa,2.7);
      for(const y of [.69,.95,7.05,7.55])trim(p,x,y,.02,.55,.095,.555);
      bracket(p,x,7.92);
      lantern(p,x,7.33,.55,.37);
    }
    beam(p,0,7.84,.05,8.57,.5,.59,patina);
    trim(p,0,7.86,.35,8.66,.051,.056);
    beam(p,0,7.61,.38,2.95,.97,.14,ink);
    insignia(p,8.08,.481,.804);
    if(s>0)roof(p,4.86,.803,8.61,.61,4.29,.175);
  }

  const batches=[
    [stone,'雉墙',weathered(assets.brick,assets,false)],
    [path,'登城道',weathered(assets.paving,assets,true)],
    [tile,'青瓦飞檐',painted(assets.roof,.51)],
    [wood,'漆梁斗拱',painted(assets.wood,.71)],
    [metal,'铜饰',new T.MeshStandardMaterial({...solid,metalness:.22,roughness:.36})],
    [silk,'金鹏战幡',brocade(clock)],
    [lights,'绛纱灯',riceSilk()],
    [paper,'箭楼窗火',new T.MeshBasicMaterial({...solid,map:assets.paper,toneMapped:false})]
  ];
  for(const [batch,name,material] of batches){
    const mesh=batch.mesh('飞鹏北堡 · '+name,material);
    mesh.receiveShadow=material.isMeshStandardMaterial;
    mesh.castShadow=!low&&(batch===stone||batch===wood||batch===tile||batch===path);
    parent.add(mesh);
  }
  return warm;
}
