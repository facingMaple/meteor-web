import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';

const V=(...xyz)=>new T.Vector3(...xyz);
const up=V(0,1,0);

// A single stamped die, 4 m across by 12 m long. The channels carry
// gilding, blackened recesses and hot cuts, so the same die can take
// different illumination and wear on each link. Mips filter the fine work.
function die(low){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');
  c.width=low?256:512;c.height=c.width*3;
  const g=c.getContext('2d');
  g.scale(c.width/400,c.width/400);
  const brass='#db0000',dim='#680000',cut='#00ef00',heat='#0000ff';
  g.fillStyle='black';g.fillRect(0,0,400,1200);
  g.translate(200,600);g.lineJoin='round';
  function trace(d,w,color){
    g.lineWidth=w;g.strokeStyle=color;g.stroke(new Path2D(d));
  }
  function circle(x,y,r,w,color){
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);
    if(w){g.lineWidth=w;g.strokeStyle=color;g.stroke();}
    else{g.fillStyle=color;g.fill();}
  }
  // Flanking runner plates with mortised copper keys, inset pins and
  // narrow slits exposing the light from the forge.
  for(const sign of [-1,1]){
    g.save();g.scale(sign,1);
    g.fillStyle=cut;g.fillRect(140,-600,55,1200);
    for(const x of [135,145,189]){
      g.fillStyle=x===145?brass:dim;
      g.fillRect(x,-600,x===145?3.6:1.7,1200);
    }
    for(let y=-600;y<600;y+=200){
      g.save();g.translate(0,y);
      trace('M156 30 L156 69 L167 80 L178 69 L178 32 L168 22 L157 33 L157 49 L167 59 L167 41 M156 170 L156 131 L167 120 L178 131 L178 168 L168 178 L157 167 L157 151 L167 141 L167 159',3,dim);
      trace('M167 85 L180 100 L167 115 L154 100 Z',3,brass);
      for(const cy of [0,100,200]){
        circle(167,cy,8,0,'#190000');circle(167,cy,5.3,0,brass);circle(165.7,cy-1.6,2.3,0,'red');
      }
      trace('M129 48 V151',4,cut);trace('M129 54 V145',1.5,heat);
      g.restore();
    }
    g.restore();
  }
  // A four-part furnace seal. Opposed flame scrolls share a diamond eye.
  g.save();g.rotate(Math.PI/4);
  for(const [r,w,k] of [[110,10,cut],[110,2,brass],[95,3,dim],[74,1.6,dim],[21,6,cut],[21,2,brass]])circle(0,0,r,w,k);
  trace('M-13 0 L0 13 L13 0 L0 -13 Z',4,heat);
  for(let j=0;j<4;j++){
    g.rotate(Math.PI/2);
    const flame='M-46 -50 L-20 -56 L-28 -37 Q-12 -38 -9 -60 L0 -69 L10 -56 L6 -44 Q24 -48 27 -56 L41 -40 Q16 -42 7 -25 L-12 -29 Q-28 -26 -46 -50 Z';
    trace(flame,9,cut);trace(flame,3,brass);
    for(let i=-3;i<=3;i++){
      g.save();g.rotate(i*Math.PI/16);trace('M0 -82 L0 -90',i===0?7:3,dim);g.restore();
    }
  }
  g.restore();
  for(const a of [-1,1])for(const b of [-1,1]){
    g.save();g.scale(a,b);
    const scroll='M2 135 H30 L70 95 H103 L116 82 V41 L101 58 M99 95 L65 129 L72 138 H113 V109 L98 119 H104';
    trace(scroll,6,cut);trace(scroll,2,brass);
    trace('M3 148 H117 V181 H93 L72 160 H39 L28 172 H57',2,dim);
    for(let i=0;i<3;i++){
      g.save();g.translate(0,i*200);
      trace('M5 198 H100 L118 180 V150',2,dim);
      circle(111,175,6.5,0,cut);circle(111,175,3.7,0,brass);
      g.restore();
    }
    g.restore();
  }
  const stamp=new T.CanvasTexture(c);
  stamp.wrapS=stamp.wrapT=T.RepeatWrapping;stamp.anisotropy=low?2:6;
  return stamp;
}

function foundry(assets,clock,low){
  const m=new T.MeshStandardMaterial({map:die(low),side:T.DoubleSide});
  m.customProgramCacheKey=()=>'iron-die-'+low;
  m.onBeforeCompile=s=>{
    s.uniforms.ironTime=clock;
    s.uniforms.scaleMap={value:assets.grain};
    s.uniforms.millMap={value:assets.rock};
    const io='varying vec4 dieSite;varying float ironY;\n';
    s.vertexShader='attribute vec4 course;\n'+io+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndieSite=course;ironY=position.y;');
    s.fragmentShader=io+'uniform float ironTime; uniform sampler2D scaleMap,millMap;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 plate=dieSite.xy;
      vec2 st=plate+vec2(2.13,4.75)*dieSite.w;
      float slag=texture2D(scaleMap,st*.126).r;
      float grit=texture2D(scaleMap,st*.624).g;
      float scale=texture2D(millMap,st*vec2(.169,.208)).r;
      float stria=texture2D(millMap,st*vec2(.193,1.18)).g;
      float flake=smoothstep(.062,.22,.72*scale+.28*stria);
      float soot=1.-smoothstep(.05,.174,scale*.83+.12*stria+.046*slag);
      float worn=.37+.69*grit+.27*slag+.82*stria;
      float coating=.0;
      float gilt=0.,groove=0.,fire=0.,seam=0.,reveal=0.;
      vec3 alloy=vec3(.089,.112,.128)*worn;
      if(dieSite.z>.5){
        vec3 stamp=texture2D(map,vMapUv).rgb;
        gilt=stamp.r*(.52+.48*flake);groove=stamp.g;fire=stamp.b*(.17+.37*flake);
        float edge=2.-abs(plate.y);
        float gap=abs(fract(plate.x*.5)*2.-1.);
        float aa=min(.16,fwidth(plate.x));
        float field=1.-smoothstep(1.,1.29,abs(plate.y));
        float seal=1.-smoothstep(1.11,1.37,abs(mod(plate.x+6.,12.)-6.));
        // Broad plate joints continue around the die rather than cutting it.
        seam=(1.-smoothstep(.006,.027+aa,gap))*(1.-field*seal);
        reveal=1.-smoothstep(.004,.032+aa,abs(gap-.052));
        reveal*=1.-field*seal;
        alloy*=.64+.41*flake+.19*fract(floor(plate.x*.5+.5)*.372);
        alloy*=mix(.35,1.,smoothstep(0.,.43,edge));
        float burn=soot*(1.-.52*field)+.51*soot*(1.-smoothstep(.03,.62,gap));
        alloy=mix(alloy,vec3(.016,.013,.014)*worn,clamp(burn,.0,.83));
        alloy+=vec3(.024,.03,.034)*reveal*flake;
      }else{
        // Hot-forged billets sit in overlapping collars. The ribs on the
        // underside run across the full span and turn up behind each link.
        vec2 q=abs(vec2(mod(plate.x+2.,4.)-2.,plate.y));
        float aa=min(.09,.44*(fwidth(plate.x)+fwidth(plate.y)));
        float joint=2.-q.x;
        float collar=1.-smoothstep(.143,.185+aa,joint);
        float recess=min(1.69-q.x,1.21-q.y);
        recess=min(recess,2.59-q.x-q.y);
        groove=smoothstep(.006,.095+aa,recess);
        reveal=1.-smoothstep(.007,.038+aa,abs(recess+.05));
        float line=min(abs(joint-.182),abs(q.y-1.48));
        float rivet=length(vec2(joint,q.y-.83));
        seam=1.-smoothstep(.005,.032+aa,min(line,abs(rivet-.096)));
        float stud=1.-smoothstep(.051,.083+aa,rivet);
        coating=collar*.64+reveal*.34+stud;
        gilt=(.21*reveal+.52*stud)*(.37+.63*flake);
        float hot=1.-smoothstep(.0,.038+aa,abs(q.y-.62));
        fire=hot*groove*smoothstep(.54,.89,soot)*.084;
        float oxide=smoothstep(.12,.21,stria)*(.18+.7*soot);
        alloy=mix(vec3(.036,.049,.056),vec3(.112,.060,.026),oxide);
        alloy*=worn*(.47+.76*flake+.25*collar+.63*reveal);
        alloy+=vec3(.016,.014,.012)*stud;
      }
      vec3 bronze=mix(vec3(.18,.107,.054),vec3(.63,.379,.14),flake)*worn;
      diffuseColor.rgb=mix(alloy,bronze,gilt)*(1.-.42*groove)*(1.-.63*seam);
      float relief=.016*gilt-.023*groove-.018*seam+.018*coating+.012*grit+.021*slag+.061*scale+.009*stria;
    `).replace('#include <normal_fragment_maps>',`
      ${low?'':`
        vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
        vec3 ta=cross(b,normal),tb=cross(normal,a);
        float det=dot(a,ta);
        normal=normalize(max(1.e-8,abs(det))*normal-sign(det)*(ta*dFdx(relief)+tb*dFdy(relief)));`}
      roughnessFactor=clamp(.73-.21*flake-.14*gilt+.16*seam+.095*soot,.37,.88);
      metalnessFactor=.43+.16*gilt;
    `).replace('#include <opaque_fragment>',`
      float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float bank=1.-smoothstep(0.,52.,ironY);
      float pulse=.82+.18*sin(ironTime*1.56+.51*dieSite.x+dieSite.w);
      outgoingLight+=vec3(1.,.148,.018)*fire*(.56+.42*bank)*pulse;
      outgoingLight+=vec3(.78,.306,.117)*gilt*(.036+.069*bank);
      outgoingLight+=vec3(.058,.089,.13)*grazing*grazing*(.25+.57*flake)*(1.-seam)*(.42+.58*step(.5,dieSite.z));
      outgoingLight+=diffuseColor.rgb*mix(vec3(.15,.21,.28),vec3(.6,.21,.082),.5-.5*dieSite.z);
      #include <opaque_fragment>
    `);
  };
  return m;
}

// Read each cross section from the walkable and lower triangles. The teeth
// at the top and the bends below have different counts and spacing. Some
// landings flare sideways, so projecting an unbent box leaves holes there.
function profile(hull){
  const {position:p}=hull.attributes,idx=hull.index;
  const points=Array.from({length:p.count},(_,i)=>V().fromBufferAttribute(p,i));
  const faces=[],roof=new Set(),underside=new Set(),cross=V();
  for(let i=0;i<idx.count;i+=3){
    const tri=[points[idx.getX(i)],points[idx.getX(i+1)],points[idx.getX(i+2)]];
    const [a,b,c]=tri;
    const n=V().subVectors(b,a).cross(V().subVectors(c,a)).normalize();
    const side=Math.abs(n.y)>.6?Math.sign(n.y):0;
    faces.push({tri,side});
    if(!side)continue;
    for(let k=0;k<3;k++){
      (side>0?roof:underside).add(tri[k]);
      // The repeatedly occurring 4 m edges give a stable deck axis, even
      // at the two skew abutments where a bounding-box fit would drift.
      const d=tri[(k+1)%3].clone().sub(tri[k]);
      if(Math.abs(d.y)<.04&&Math.abs(d.length()-4)<.01)
        cross.addScaledVector(d.setY(0).normalize(),d.dot(cross)<0?-1:1);
    }
  }
  cross.normalize();
  const axis=cross.clone().cross(up);
  const offsets=[...roof].map(p=>p.dot(cross)).sort((a,b)=>a-b);
  const mid=offsets[Math.floor(offsets.length*.25)]+2;
  function row(set,sign){
    return [...set].filter(p=>Math.sign(p.dot(cross)-mid)===sign).sort((a,b)=>a.dot(axis)-b.dot(axis));
  }
  function sample(points,x){
    let k=1;
    while(k<points.length-1&&points[k].dot(axis)<x)k++;
    const a=points[k-1],b=points[k];
    const f=T.MathUtils.clamp((x-a.dot(axis))/Math.max(.001,b.dot(axis)-a.dot(axis)),0,1);
    return a.clone().lerp(b,f);
  }
  const rims=[-1,1].map(sign=>{
    const top=row(roof,sign),foot=row(underside,sign);
    return {top,foot,dir:cross.clone().multiplyScalar(sign),upper:x=>sample(top,x),lower:x=>sample(foot,x)};
  });
  return {axis,cross,mid,faces,rims};
}

function bindings(batch,rim,axis,low){
  const {top,foot,upper,lower,dir}=rim;
  // Projecting iron faces and two bevels, all below the walking surface.
  function rail(points,sections){
    for(let i=1;i<points.length;i++){
      const section=(p,k)=>p.clone().addScaledVector(dir,sections[k][0]).addScaledVector(up,sections[k][1]);
      const a=points[i-1],b=points[i];
      for(let k=1;k<sections.length;k++)
        batch.quad(section(a,k-1),section(b,k-1),section(b,k),section(a,k),sections[k][2]);
    }
  }
  rail(top,[[-.021,-.013],[.082,-.069,0x997958],[.098,-.187,0x5d5550],[.09,-.231,0x74614d],[-.065,-.26,0x493f36]]);
  rail(foot,[[-.043,.046],[.066,.092,0x786550],[.077,.20,0x5b5650],[-.077,.24,0x705942]]);
  // Half-recessed links pass alternately over and under their neighbours.
  // Follow both profiles rather than adding full toruses through the lanes.
  const start=Math.max(top[0].dot(axis),foot[0].dot(axis))+2;
  const end=Math.min(top.at(-1).dot(axis),foot.at(-1).dot(axis))-2;
  const count=Math.round((end-start)/7.45),pitch=(end-start)/count;
  const n=low?3:4;
  function point(x,h,d){
    return lower(x).lerp(upper(x),.452+.225*h).addScaledVector(dir,d);
  }
  for(let i=0;i<count;i++){
    const cx=start+pitch*(i+.5);
    const cycle=[];
    const colors=i%2?[0x484747,0x988778,0x736457,0x454142]:[0x5c4940,0xb9996f,0x98714e,0x584a41];
    const depth=i%2?.123:.271;
    const bevel=[[.11,.025],[.11,depth],[-.115,depth+.082],[-.23,depth],[-.23,.006]];
    for(const sign of [1,-1]){
      for(let k=0;k<=n;k++){
        const angle=(k/n-.5)*Math.PI;
        const a=sign*Math.cos(angle),b=sign*Math.sin(angle);
        const root=cx+sign*(pitch*.5-.41);
        cycle.push(bevel.map(([r,d])=>point(root+(.97+r)*a,(1+r)*b,d)));
      }
    }
    for(let j=0;j<cycle.length;j++){
      const a=cycle[j],b=cycle[(j+1)%cycle.length];
      for(let k=0;k<4;k++)batch.quad(a[k],b[k],b[k+1],a[k+1],colors[k]);
    }
    if(low)continue;
    for(const sign of [-1,1]){
      const base=point(cx+sign*pitch*.237,0,.04);
      batch.pole(base,base.clone().addScaledVector(dir,.129),.205,0,0xba8852,6);
    }
  }
}

// Give the projecting links the same broken patina as the plated deck.
// World projection keeps it continuous across the shallow cap bevels.
function patina(assets){
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.56,metalness:.43});
  m.customProgramCacheKey=()=>'wrought-link';
  m.onBeforeCompile=s=>{
    s.uniforms.scaleMap={value:assets.rock};
    const io='varying vec2 millSite;\n';
    s.vertexShader=io+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      millSite=vec2(position.x-.53*position.z+.36*position.y,position.y+.71*position.z+.23*position.x);
    `);
    s.fragmentShader=io+'uniform sampler2D scaleMap;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float chip=texture2D(scaleMap,millSite*.65).g;
      float wash=texture2D(scaleMap,millSite*.19).r;
      diffuseColor.rgb*=.32+2.46*chip+1.74*wash;
    `).replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*vec3(.18,.22,.25);
      #include <opaque_fragment>
    `);
  };
  return m;
}

export function buildIronWalk(parent,nodes,assets,clock,low){
  const pos=[],uv=[],course=[],hardware=new Batch();
  const bridges=nodes.filter(n=>/^Box\d+$/.test(n.name));
  for(const [id,bridge] of bridges.entries()){
    const {axis,cross,mid,faces,rims}=profile(bridge.geometry);
    // Keep the exact native triangulation, including the shallow transverse
    // slope between the two sides of each ridge and the skewed endcaps.
    for(const {tri,side} of faces)for(const p of tri){
      const x=p.dot(axis),sign=p.dot(cross)>mid?1:-1;
      const rim=rims[sign>0?1:0];
      const y=side?2*sign:p.y>(rim.lower(x).y+rim.upper(x).y)*.5?2:-2;
      pos.push(p.x,p.y,p.z);
      uv.push(.5+.25*y,.5+x/12);
      course.push(x,y,side,id);
    }
    for(const rim of rims)bindings(hardware,rim,axis,low);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('course',new T.Float32BufferAttribute(course,4));
  g.computeVertexNormals();
  const walk=new T.Mesh(g,foundry(assets,clock,low));
  walk.name='炼铁狱 · 玄铁锁桥';
  walk.castShadow=walk.receiveShadow=true;
  const links=hardware.mesh('炼铁狱 · 鎏铜衔扣',patina(assets));
  links.receiveShadow=true;
  parent.add(walk,links);
}
