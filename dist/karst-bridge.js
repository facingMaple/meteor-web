import * as THREE from './vendor/three.module.js';
import { Batch } from './snow-city-craft.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const {sin,cos,PI}=Math;
const iron=0x3b3734, patina=0x536a60, copper=0xb68046, brass=0xe0ae68;
const poles=0x53241c, timber=0x432527, cord=0x776146;

// The two stretches are separate strips in one collision mesh. Read the upper
// surface at each section, including the asymmetric grades near the shrine.
function sections(mesh){
  const columns=new Map(),pos=mesh.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    // Weld duplicated export vertices differing by a few micrometres.
    const x=Math.round(pos.getX(i)*1000)/1000,y=pos.getY(i),z=pos.getZ(i);
    let c=columns.get(x);
    if(!c)columns.set(x,c={x,y,lo:z,hi:z});
    c.y=Math.max(c.y,y);c.lo=Math.min(c.lo,z);c.hi=Math.max(c.hi,z);
  }
  const ordered=[...columns.values()].sort((a,b)=>a.x-b.x);
  return [ordered.filter(p=>p.x<0),ordered.filter(p=>p.x>0)];
}

function wetWood(assets){
  const mat=new THREE.MeshStandardMaterial({
    map:assets.wood,vertexColors:true,roughness:.46,side:THREE.DoubleSide
  });
  mat.onBeforeCompile=s=>{
    s.uniforms.woodGrain={value:assets.grain};
    s.fragmentShader='uniform sampler2D woodGrain;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        // Narrow horizontal bands of the timber atlas avoid baked board joints.
        vec2 grainUV=vMapUv*vec2(1.7,8.8);
        float weather=texture2D(woodGrain,grainUV).r;
        float lines=texture2D(woodGrain,grainUV*vec2(.48,3.8)).g;
        float pools=texture2D(woodGrain,grainUV*vec2(.78,.31)).g;
        vec3 fibres=texture2D(map,vMapUv).rgb;
        float edge=1.-smoothstep(.35,.50,abs(vMapUv.x-.5));
        diffuseColor.rgb*=vec3(.24+.36*weather+.20*lines)+fibres*vec3(3.42,3.65,3.8);
        diffuseColor.rgb*=vec3(.61,.78,.9)*(.75+.25*edge);
        float pool=exp(-.17*abs(abs(siteWorld.x+.89)-63.7))+
                   exp(-.19*abs(abs(siteWorld.x+.89)-14.8));
        float glow=pool*(.54+.35*abs(siteWorld.z+1.3));
        diffuseColor.rgb*=1.+.48*glow;
      `)
      .replace('#include <opaque_fragment>',`
        outgoingLight+=diffuseColor.rgb*(vec3(.14,.21,.28)+vec3(.79,.33,.104)*glow);
        #include <opaque_fragment>
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=mix(.57,.25,smoothstep(.14,.54,pools))+.06*lines;
      `);
  };
  return mat;
}

// Raised arrises read as separate hard boards even at a grazing angle.
// Interpolate y from the collision plane, not from a second catenary.
function plank(wood,metal,p,x,w,rand,low){
  const a=-2.04-.056*rand(),b=2.04+.056*rand();
  const h=.139+rand()*.047,bevel=low?0:.018;
  const tone=[0x935e47,0x714739,0x875441,0x80584a,0x744536][Math.floor(rand()*5)];
  const l=x-w*.5,r=x+w*.5;
  const u=.025+rand()*.092,v=[.124,.301,.464,.74,.92][Math.floor(rand()*5)];
  const span=.715+rand()*.102;
  const across=(x0,y0,x1,y1,c,v0,v1)=>wood.patch(
    p(x0,y0,a),p(x0,y0,b),p(x1,y1,b),p(x1,y1,a),c,u,v0,u+span,v1);
  across(l+bevel,0,r-bevel,0,tone,v-.027,v+.027);
  if(bevel){
    across(l,-bevel,l+bevel,0,0x986047,v-.031,v-.027);
    across(r-bevel,0,r,-bevel,0x76473b,v+.027,v+.031);
  }
  across(l,-h,l,-bevel,timber,.11,.136);
  across(r,-bevel,r,-h,timber,.245,.276);
  across(r,-h,l,-h,0x8b5035,.27,.33);
  for(const s of [-1,1]){
    const z=s<0?a:b;
    wood.patch(p(l,-h,z),p(r,-h,z),p(r,-bevel,z),p(l,-bevel,z),poles,.34,.16,.45,.19);
    // Bronze inlays follow individual boards across both changes of slope.
    for(const [offset,width] of [[1.45,.049],[1.34,.017]]){
      const line=s*offset;
      metal.quad(p(l+bevel,.005,line-width),p(l+bevel,.005,line+width),
        p(r-bevel,.005,line+width),p(r-bevel,.005,line-width),width>.02?patina:brass);
    }
    // Fasteners sit directly above the load-bearing side cables.
    if(!low){
      metallicStud(metal,p,x+.042*(rand()-.5),s*(1.68+.05*rand()),rand()>.26?copper:patina);
    }else{
      metal.pole(p(x,-.004,s*1.7),p(x,.026,s*1.7),.054,.019,copper,5);
    }
  }
}

// Each pendant is anchored to the underside of the bridge. Keep its full
// length outside the walkable width so the stairs and deck stay clear.
function pendant(metal,rope,p,x,side,low){
  const P=(h,dx=0)=>p(x+dx,h,side*2.09);
  metal.pole(p(x,-.19,side*1.67),P(-.19),.08,.068,iron);
  rope.pole(P(-.18),P(-.54),.032,.034,cord,5);
  const joint=P(-.72);
  for(const s of [-1,1]){
    const corner=P(-.72,s*.146);
    metal.pole(P(-.48),corner,.029,.022,brass,4);
    metal.pole(corner,P(-.96),.022,.029,copper,4);
  }
  metal.pole(P(-.6),joint,.019,.091,0x76cab0,5);
  metal.pole(joint,P(-.84),.091,.019,0x3f9986,5);
  metal.pole(P(-.94),P(-1.04),.047,.071,brass);
  for(const s of (low?[0]:[-1,0,1])){
    const edge=P(-1.28,.055*s);
    rope.pole(P(-1.035),edge,.032,.038,0xb2311d,4);
    rope.pole(edge,P(-1.66+.13*s*s,.073*s+.026),.038,.022,0x902016,4);
  }
}
function metallicStud(metal,p,x,z,tint){
  metal.pole(p(x,-.004,z),p(x,.01,z),.067,.068,iron,7);
  metal.pole(p(x,.01,z),p(x,.026,z),.069,.036,tint,7);
  metal.pole(p(x,.026,z),p(x,.034,z),.036,0,brass,7);
}

// Hexagonal oiled paper on a bronze post cap. The upturned roof and ribbing
// are physical geometry so the lamp silhouette works from above and below.
function lantern(metal,paper,P,low){
  const h=1.64,n=6;
  const spindle=(a,b,r,s,color)=>metal.pole(P(a),P(b),r,s,color,n);
  spindle(1.01,1.15,.215,.227,iron);
  spindle(1.15,1.21,.225,.365,patina);
  spindle(1.21,1.245,.365,.368,copper);
  spindle(1.245,1.29,.325,.301,iron);
  const point=(i,y,r)=>P(y).add(V(r*cos(i*PI/3),0,r*sin(i*PI/3)));
  for(let i=0;i<n;i++){
    const a=point(i,1.29,.286),b=point(i+1,1.29,.286);
    const c=point(i+1,1.98,.321),d=point(i,1.98,.321);
    paper.quad(a,b,c,d,0xffffff);
    metal.pole(a,d,.021,.025,iron,low?4:6);
    if(!low){
      for(const row of [.09,.91]){
        metal.pole(a.clone().lerp(d,row),b.clone().lerp(c,row),.013,.013,copper,4);
      }
      // A diamond pierced into each frame.
      const bead=t=>a.clone().lerp(d,t).lerp(b.clone().lerp(c,t),.5);
      const pts=[bead(.22),a.clone().lerp(d,.5),bead(.78),b.clone().lerp(c,.5)];
      for(let j=0;j<4;j++)metal.pole(pts[j],pts[(j+1)%4],.01,.01,iron,4);
    }
    const left=point(i,2.063,.501),right=point(i+1,2.063,.501);
    const middle=left.clone().lerp(right,.5);middle.y-=.071;
    const l=point(i,2.157,.139),r=point(i+1,2.157,.139);
    const m=l.clone().lerp(r,.5);
    metal.quad(left,middle,m,l,patina);
    metal.quad(middle,right,r,m,0x394c47);
    metal.pole(left,middle,.018,.018,copper,4);
    metal.pole(middle,right,.018,.018,copper,4);
    metal.pole(left,l,.021,.014,i%2?copper:brass,4);
  }
  spindle(1.966,2.027,.341,.34,iron);
  spindle(2.123,2.18,.165,.12,copper);
  spindle(2.18,2.274,.086,.115,copper);
  spindle(2.274,2.425,.115,0,brass);
  return P(h);
}

function lanternSilk(){
  const mat=new THREE.MeshBasicMaterial({toneMapped:false,side:THREE.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 lanternUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n lanternUV=uv;');
    s.fragmentShader='varying vec2 lanternUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      vec2 offset=(lanternUV-.5)*vec2(.53,1.68);
      float flame=1.-smoothstep(.04,.92,length(offset));
      float paper=1.-.071*smoothstep(.34,.5,abs(fract(14.*lanternUV.y)-.5));
      diffuseColor.rgb=mix(vec3(.68,.071,.009),vec3(1.,.62,.18),flame)*paper;
    `);
  };
  return mat;
}

export function buildBridges(model,assets,low){
  const native=model.children.find(m=>m.isMesh&&m.name==='T');
  if(!native)return [];
  const spans=sections(native);
  if(spans.some(points=>points.length<2))return [];
  const wood=new Batch(),metal=new Batch(),rope=new Batch(),paper=new Batch();
  const lights=[];
  let state=957;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
  for(const path of spans){
    const start=path[0].x,end=path[path.length-1].x;
    const p=(x,y,z)=>{
      let i=1;
      while(i<path.length-1&&path[i].x<x)i++;
      const a=path[i-1],b=path[i],t=(x-a.x)/(b.x-a.x);
      return V(x,a.y+(b.y-a.y)*t+y,(a.lo+a.hi+(b.lo+b.hi-a.lo-a.hi)*t)*.5+z);
    };
    const n=108,step=(end-start)/n;
    for(let i=0;i<n;i++)plank(wood,metal,p,start+(i+.5)*step,step-.019-.011*rand(),rand,low);
    for(const side of [-1,1]){
      const z=side*1.97;
      for(let i=1;i<path.length;i++){
        const a=path[i-1].x,b=path[i].x;
        rope.pole(p(a,-.232,side*1.7),p(b,-.232,side*1.7),.123,.123,cord,low?6:9);
        rope.pole(p(a,-.223,side*.59),p(b,-.223,side*.59),.091,.091,0x735030,6);
      }
      const bays=9;
      const post=i=>start+step*.5+i*(end-start-step)/bays;
      for(let i=0;i<=bays;i++){
        const x=post(i),P=h=>p(x,h,z);
        const last=i===0||i===bays,r=last ? .182 : .109;
        wood.pole(P(-.42),P(1.065),r,r*.91,poles,low?6:8);
        metal.pole(P(-.375),P(-.29),r*1.09,r*1.09,iron,8);
        metal.pole(P(1.015),P(1.097),r*1.04,r*1.07,copper,8);
        if(last)lights.push(lantern(metal,paper,P,low));
        else{
          metal.pole(P(1.096),P(1.166),r*1.076,.045,patina,8);
          metal.pole(P(1.166),P(1.245),.063,0,brass,6);
          pendant(metal,rope,p,x,side,low);
        }
        for(const h of [.02,.838]){
          const limit=low?1:3;
          for(let j=0;j<limit;j++){
            const a=h+.127*j/limit;
            rope.pole(P(a),P(a+.121/limit),r+.024,r+.024,j===1?0xb68b57:cord,8);
          }
        }
        if(i===bays)continue;
        const count=low?5:10;
        const sag=t=>p(x+(post(i+1)-x)*t,.91-.249*(4*t*(1-t)),z);
        for(let j=0;j<count;j++){
          rope.pole(sag(j/count),sag((j+1)/count),.052,.052,0xb2885b,low?5:7);
        }
        if(!low){
          for(const t of [.25,.75]){
            const knot=sag(t);
            rope.pole(knot,p(knot.x,-.241,z),.023,.027,cord,5);
            rope.pole(p(knot.x,-.241,z),p(knot.x,-.324,side*1.632),.031,.031,cord,5);
          }
        }
      }
    }
  }
  const group=new THREE.Group();group.name='钟乳洞 · 双悬索桥';
  const add=(batch,name,mat,opaque=true)=>{
    const m=batch.mesh(name,mat);m.castShadow=m.receiveShadow=opaque;group.add(m);
  };
  add(wood,'湿木桥板与桥桩',wetWood(assets));
  add(metal,'铜钉与鎏金灯架',new THREE.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.41,side:THREE.DoubleSide}));
  add(rope,'承重索与麻绳',new THREE.MeshStandardMaterial({vertexColors:true,bumpMap:assets.grain,bumpScale:.003,side:THREE.DoubleSide,roughness:.81}));
  add(paper,'琥珀纱灯',lanternSilk(),false);
  native.visible=false;
  model.add(group);
  return lights;
}
