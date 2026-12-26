import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';

const V=(...a)=>new T.Vector3(...a);
const {sin,cos,PI,min,max,abs,round,floor,hypot}=Math;
const {smoothstep}=T.MathUtils;
const springs=[[-31,-37],[29,-37],[-18,33],[39,33]];
const ox=-1.05,oz=-1.29;
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// Keep deposits out of the stairways, underpasses, both bridges and the
// upper altar. One XZ cell may have several independently walkable floors.
function passages(nodes){
  const cells=new Map(),normal=V(),t=new T.Triangle(),box=new T.Box3();
  const cell=x=>floor(x/6),key=(x,z)=>x*128+z;
  for(const {geometry} of nodes){
    const {attributes:{position:p},index:{array:a}}=geometry;
    for(let i=0;i<a.length;i+=3){
      t.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
      if(t.getNormal(normal).y<=.38)continue;
      box.makeEmpty().expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
      const face={tri:t.clone(),bounds:box.clone()};
      for(let x=cell(box.min.x);x<=cell(box.max.x);x++)for(let z=cell(box.min.z);z<=cell(box.max.z);z++){
        const k=key(x,z);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(face);
      }
    }
  }
  return (x,y,z,r,top=y)=>{
    for(const [cx,cz] of springs)if(hypot(x-cx,z-cz)<r+3.2)return true;
    box.min.set(x-r-.48,y-3.6,z-r-.48);
    box.max.set(x+r+.48,top+.12,z+r+.48);
    for(let i=cell(box.min.x);i<=cell(box.max.x);i++)for(let j=cell(box.min.z);j<=cell(box.max.z);j++){
      const section=cells.get(key(i,j));
      if(section)for(const face of section)if(box.intersectsBox(face.bounds)&&box.intersectsTriangle(face.tri))return true;
    }
    return false;
  };
}

function surface(){
  const p=[],indices=[],wash=[];
  function vertex(x,y,z,w=0){
    p.push(x,y,z);wash.push(w);return wash.length-1;
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
  function mesh(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('carbonate',new T.Float32BufferAttribute(wash,1));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  return {vertex,p,indices,quad,mesh};
}

// Split the longest edge until adjacent faces agree on every shared
// midpoint. Keep contact-bearing ledges flat, with fluting above them.
function limestone(buf,nodes,near,low){
  const welded=new Map(),locked=new Set(),pts=[],tri=new T.Triangle(),normal=V();
  const {vertex,indices,p}=buf,limit=low?4.35:2.65;
  const guide=/^(L19|Box02|Box23|Object0[789]|Object10|room0[23])$/;
  function id(x,y,z){
    const k=round(x*500)+','+round(y*500)+','+round(z*500);
    let i=welded.get(k);
    if(i===undefined){i=vertex(x,y,z);pts.push(V(x,y,z));welded.set(k,i);}
    return i;
  }
  function split(a,b,c,pin){
    const i=pts[a],j=pts[b],k=pts[c],ab=i.distanceToSquared(j),bc=j.distanceToSquared(k),ca=k.distanceToSquared(i);
    const longest=max(ab,bc,ca);
    if(longest<=limit*limit){
      indices.push(a,b,c);
      if(pin){locked.add(a);locked.add(b);locked.add(c);}
      return;
    }
    if(bc===longest){const first=a;a=b;b=c;c=first;}
    else if(ca===longest){const first=c;c=b;b=a;a=first;}
    const u=pts[a],v=pts[b],mid=id((u.x+v.x)*.5,(u.y+v.y)*.5,(u.z+v.z)*.5);
    split(a,mid,c,pin);split(mid,b,c,pin);
  }
  for(const {name,geometry} of nodes){
    if(!guide.test(name))continue;
    const room=name.startsWith('room');
    const {attributes:{position},index:{array:a}}=geometry;
    const ids=Array.from({length:position.count},(_,i)=>id(position.getX(i),position.getY(i),position.getZ(i)));
    for(const {materialIndex,start,count} of geometry.groups){
      if(room&&materialIndex!==1&&materialIndex!==3)continue;
      for(let k=start;k<start+count;k+=3){
        tri.setFromAttributeAndIndices(position,a[k],a[k+1],a[k+2]);
        if(tri.getArea()<.000001)continue;
        split(ids[a[k]],ids[a[k+1]],ids[a[k+2]],tri.getNormal(normal).y>.38);
      }
    }
  }
  for(let i=0;i<pts.length;i++){
    if(locked.has(i))continue;
    const {x,y,z}=pts[i];
    // Pin the whole face even where the edge passes below a stair tread
    // or spans overhead on low detail. Players need 2.4 m of headroom.
    if(y<limit+2.4||near(x,y+1.2-limit,z,limit,y+limit))continue;
    const mt=abs(x)>70?.28:1,amp=mt*(.23+.86*smoothstep(y,8,33));
    const bed=sin(x*.78+z*.29+y*.12)+.4*sin(x*1.36-z*1.28)+.5*cos(y*.85+x*.41);
    p[3*i]+=amp*bed*sin(z*.61+x*.86)*.77;
    p[3*i+1]+=amp*(.47*cos(x*1.3+z*.42)-.44*bed);
    p[3*i+2]+=amp*(sin(.7*x-.3*z)+.55*bed)*cos(x*.51+z*.76);
  }
}

// The old ceiling stops at the rim of the skylight. Raise a broken lip
// around it and let roots spill over it without masking the light shaft.
function aperture(buf,leaf,twig,low){
  const rand=random(8283),n=low?52:108,base=buf.p.length/3;
  const r=a=>15.2+.76*sin(7*a)+.88*cos(5*a)+.47*sin(17*a);
  for(let j=0;j<5;j++)for(let i=0;i<n;i++){
    const a=i*2*PI/n,rough=rand()*.42;
    const radius=r(a)+[5.9,-.24,-.58,.96,3.6][j]+rough;
    const y=[37.6,41.3,46,49.5,52.3][j]+1.35*sin(9*a)+2.5*cos(3*a)+rough*3;
    const k=buf.vertex(ox+radius*cos(a),y,oz+radius*sin(a),.1);
    const next=base+j*n+(i+1)%n;
    if(j)buf.quad(k-n,next-n,next,k);
  }
  for(let i=0;i<(low?46:126);i++){
    const a=rand()*2*PI,rad=r(a)-.35;
    if(cos(a*4)<-.41)continue;
    const x=ox+cos(a)*rad,z=oz+sin(a)*rad,h=47+1.2*sin(9*a)+2.3*cos(3*a);
    const len=4+10*rand()**2,segments=Math.ceil(len*2.05);
    let p=V(x,h,z);
    for(let j=1;j<=segments;j++){
      const u=len*j/segments;
      const q=V(x+.23*sin(u+a)-.11*cos(a)*u,h-u,z+.162*cos(u*1.7)-.11*sin(a)*u);
      twig.pole(p,q,.026,.02,0x584d2d,3);
      const phase=j*2.38+a,sz=(.11+.22*rand())*(1.-.4*j/segments);
      const right=V(-sin(phase),0,cos(phase)).multiplyScalar(sz*.58);
      const reach=V(cos(phase),-.3,sin(phase)).multiplyScalar(sz);
      const m=q.clone().add(reach);
      leaf.quad(q,m.clone().sub(right),m.clone().add(reach).add(V(0,-sz,0)),m.clone().add(right),
        [0x919c50,0x699052,0x839667,0x397054][j%4]);
      p=q;
    }
  }
}

// Broad scalloped drapes where groundwater seeps from joints in the walls,
// with smaller straws lining their lower margins.
function flowstone(buf,nodes,near,low){
  const rand=random(422),tri=new T.Triangle(),n=V(),p=V();
  function flute(x,y,z,r,h,w){
    const sides=low?5:8,steps=low?4:7;
    const seed=rand()*PI*2;
    for(let j=0;j<=steps;j++){
      const t=j/steps,scale=r*(.024+(1-t)*.36+.76*(1-t)**3+.13*sin(t*11+seed)*(1-t));
      for(let k=0;k<sides;k++){
        const a=2*PI*k/sides+seed,rad=scale*(.89+.31*rand()+.12*sin(a*3+t*1.4));
        const i=buf.vertex(x+rad*cos(a)+.17*r*sin(3*t),y-t*h,z+rad*sin(a)+.11*r*t,w*(.36+.64*t));
        if(j){
          const next=k===sides-1?i-sides+1:i+1;
          buf.quad(i-sides,next-sides,next,i);
        }
      }
    }
  }
  for(const side of [-1,1])for(let j=0;j<16;j++){
    const x=-64+j*8.4+rand()*2,z=oz+40*side;
    const half=4+rand()*3.7,phase=rand()*11;
    const teeth=low?13:30,rings=low?6:10;
    // Keep the high ledges on the backs of both walls exposed. The
    // centre bays have room for shorter ribs between those two shelves.
    const bay=abs(x)<43;
    const top=bay?23:41;
    const h=bay?(side<0?12+rand()*4:5+rand()):21+rand()*12;
    if(near(x,top-h-.5,z,half,top))continue;
    const spill=.23+.77*rand()**2;
    for(let k=0;k<=teeth;k++){
      const u=k/teeth,crest=sin(u*PI)**.63;
      const fold=.52+.19*cos(u*23+phase)+.12*sin(u*35)+.13*(k%2)+.11*rand();
      const length=h*(.65+crest*.18+fold*.17);
      for(let row=0;row<=rings;row++){
        const t=row/rings;
        const dx=half*(u*2-1)+.36*sin(t*6+phase);
        // The top and sides are buried in the host rock. Alternate
        // deep, ochre folds and finer, milky-white ribs on the lip.
        const edge=(1.-t**6)*(bay?1.-(1.-t)**6:1.);
        const inward=crest*(3.7+4.1*fold)*edge*(.88+.1*sin(t*7+phase)+.04*rand())-2.35;
        const y=top-length*t;
        const i=buf.vertex(x+dx,y,z-side*inward,.04+spill*(.12+.9*t)*fold);
        if(row&&k)buf.quad(i-rings-2,i-rings-1,i,i-1);
      }
    }
  }
  for(const {name,geometry} of nodes){
    if(name!=='L19'&&!/^room0[23]$/.test(name))continue;
    const {attributes:{position},index:{array:a}}=geometry;
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(position,a[i],a[i+1],a[i+2]);
      if(tri.getNormal(n).y>-.55)continue;
      const count=floor(rand()+tri.getArea()/(low?118:73));
      for(let j=0;j<count;j++){
        const t=Math.sqrt(rand()),s=rand();
        p.copy(tri.a).multiplyScalar(1-t).addScaledVector(tri.b,t*(1-s)).addScaledVector(tri.c,t*s);
        const side=abs(p.x)>71;
        const h=side?2.5+rand()*3:3.4+rand()**2*13;
        const radius=h*(.085+rand()*.115);
        if(p.y-h<(side?20:11)||near(p.x,p.y-h,p.z,radius*1.62,p.y))continue;
        const shade=.36+rand()*.64;
        flute(p.x,p.y+1.65,p.z,radius,h+1.65,shade);
        const phase=rand()*6.28;
        for(let k=0;k<(low?1:3);k++){
          const a=phase+k*2.4,r=radius*(.41+.63*rand());
          flute(p.x+cos(a)*r,p.y+1.7,p.z+sin(a)*r,radius*(.21+.38*rand()),h*(.16+.56*rand())+1.65,shade*.85);
        }
      }
    }
  }
}

// Intergrown six-sided crystals with a smoky root, ice-blue tip and
// highlights seen only on the narrow faces turned towards the skylight.
function spar(nodes,near,low){
  const rand=random(936),pos=[],tint=[];
  const section=(a,b,c,v,w,q)=>{for(const p of [a,b,c])pos.push(p.x,p.y,p.z);tint.push(v,w,q);};
  const normal=V(),mid=V(),tri=new T.Triangle();
  for(const {name,geometry} of nodes){
    if(!/^(L19|Box02|Box23|room0[23])$/.test(name))continue;
    const {attributes:{position},index:{array:a}}=geometry;
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(position,a[i],a[i+1],a[i+2]);
      tri.getNormal(normal);tri.getMidpoint(mid);
      if(abs(normal.y)>.28||mid.y<5.5||mid.y>21||rand()>tri.getArea()/(low?289:182))continue;
      const size=.6+rand()*1.93;
      if(near(mid.x,mid.y-size,mid.z,size*1.54,mid.y+size*1.54))continue;
      const count=low?5:11;
      for(let k=0;k<count;k++){
        const spin=rand()*PI*2;
        const len=size*(k?rand()*.76+.25:1),r=len*(.121+.088*rand());
        const dir=V(normal.x+.69*sin(spin),.15+rand()*1.26,normal.z+.69*cos(spin)).normalize();
        const u=dir.clone().cross(V(0,1,0)).normalize(),v=u.clone().cross(dir);
        const origin=mid.clone().addScaledVector(dir,-.37*len).addScaledVector(u,rand()*r);
        const point=(h,radius,i)=>origin.clone().addScaledVector(dir,len*h)
          .addScaledVector(u,cos(i*PI/3)*radius).addScaledVector(v,sin(i*PI/3)*radius);
        const tip=point(1.31,0,0);
        for(let j=0;j<6;j++){
          const a=point(0,r*1.37,j),b=point(0,r*1.37,j+1),c=point(1,r,j+1),d=point(1,r,j);
          const w=.4+rand()*.46;
          section(a,b,c,0,0,w);section(a,c,d,0,w,w);section(d,c,tip,w,w,1);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('facet',new T.Float32BufferAttribute(tint,1));
  g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({roughness:.16,metalness:.31,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.vertexShader='attribute float facet; varying float clarity;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nclarity=facet;');
    s.fragmentShader='varying float clarity;\n'+s.fragmentShader
      .replace('#include <color_fragment>','diffuseColor.rgb=mix(vec3(.026,.092,.118),vec3(.29,.76,.8),clarity*clarity);')
      .replace('#include <opaque_fragment>',`
        float gleam=1.-abs(dot(normalize(vViewPosition),normal));
        outgoingLight+=vec3(.048,.452,.587)*clarity*clarity*(.51+.9*gleam);
        outgoingLight+=vec3(.47,.81,.88)*pow(gleam,6.)*clarity;
        #include <opaque_fragment>`);
  };
  return new T.Mesh(g,mat);
}

function wallMaterial(assets,clock,low){
  const mat=new T.MeshStandardMaterial({name:'洞天 · 湿青岩',side:T.DoubleSide});
  mat.customProgramCacheKey=()=>low?'karst-rock-mobile':'karst-rock';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{karstTime:clock,calcite:{value:assets.grain},bedding:{value:assets.schist},
      schistVein:{value:assets.rock},lichen:{value:assets.moss}});
    s.vertexShader='attribute float carbonate; varying float ivory; varying vec3 karstP;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nivory=carbonate;karstP=position;');
    s.fragmentShader=`
      uniform float karstTime;
      uniform sampler2D calcite,bedding,schistVein,lichen;
      varying vec3 karstP;
      varying float ivory;
      vec3 kartRock(sampler2D img,vec3 uv,vec3 wt){
        return texture2D(img,uv.zy).rgb*wt.x+texture2D(img,uv.xz).rgb*wt.y+texture2D(img,uv.xy).rgb*wt.z;
      }
    `+s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 q=karstP;
      vec3 wn=inverseTransformDirection(normal,viewMatrix);
      vec3 wt=pow(abs(wn),vec3(3.));
      wt/=max(.0001,dot(wt,vec3(1.)));
      vec2 basin=vec2(q.x+.89,q.z+1.36);
      float aperture=1.-smoothstep(12.,36.,length(basin));
      vec2 uv=vec2(dot(q.xz,vec2(.8,.71)),q.y+.19*q.z);
      float patina=texture2D(lichen,uv*.061,1.45).g;
      float cracks=texture2D(calcite,uv*.125,1.21).g;
      vec3 layer=q*vec3(.097,.133,.097);
      layer.y+=.083*sin(.34*q.x+.39*q.z)+.032*cos(.56*q.z)-.085*patina+.036*cracks;
      layer.xz+=.061*vec2(cos(.26*q.y),sin(.55*q.y));
      float stone=kartRock(bedding,layer,wt).g;
      float thread=kartRock(schistVein,q*vec3(.13,.096,.13)+.061*patina,wt).g;
      float split=${low?'stone':'kartRock(bedding,layer*3.23+vec3(.15,.26,.39),wt).r'};
      float dark=smoothstep(.033,.146,stone+.27*split);
      float powder=smoothstep(.18,.55,.71*patina+.46*cracks+.46*thread);
      float bands=sin(4.62*q.y+1.61*sin(.41*q.z)+q.x*.37+11.*cracks+1.9*stone);
      float salt=smoothstep(.33,.6,stone*.82+thread*.79+split*.5+.075*bands);
      float damp=(1.-smoothstep(.155,.365,patina))*.46+.29*powder+.19*salt;
      float water=1.-smoothstep(0.,6.,q.y+.58*sin(.7*q.x+q.z*.38));
      vec3 deep=mix(vec3(.031,.054,.076),vec3(.212,.254,.272),dark);
      float white=clamp(ivory*1.18+salt*.23+smoothstep(.21,.54,thread)*.24,0.,1.);
      vec3 chalk=mix(vec3(.324,.389,.391),vec3(.714,.652,.517),smoothstep(.063,.227,stone));
      vec3 alb=mix(deep,chalk,white);
      float algae=smoothstep(.35,.462,patina)*(.56+.44*max(0.,wn.y))*(1.-.88*ivory);
      alb=mix(alb,vec3(.097,.153,.076),algae*.81);
      alb*=.216+stone*1.16+split*.82+thread*.87+cracks*.51+.032*bands;
      diffuseColor.rgb=alb*(1.-.42*water);
      roughnessFactor=clamp(.74-.21*damp-.14*water+.13*algae-.08*ivory,.42,.84);
    `).replace('#include <normal_fragment_maps>',`
      float h=.037*stone+.021*thread+.006*split+.003*salt+.002*bands;
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
      vec3 ax=cross(sy,normal),ay=cross(normal,sx);
      float det=dot(sx,ax);
      // Cap the slope of individual mineral grains at grazing angles so
      // nearby hanging rock does not sparkle as the camera moves.
      vec3 slope=sign(det)*(dFdx(h)*ax+dFdy(h)*ay)/max(abs(det),1.e-8);
      normal=normalize(normal-slope*inversesqrt(1.+5.*dot(slope,slope)));
    `).replace('#include <opaque_fragment>',`
      vec3 gn=inverseTransformDirection(normal,viewMatrix);
      float upper=smoothstep(16.,43.,q.y);
      vec3 rimRay=normalize(vec3(-basin.x,46.-q.y,-basin.y));
      float key=max(0.,dot(gn,rimRay));
      float graze=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      float edge=dot(gn,normalize(vec3(.26,.66,.52)));
      float dampLight=smoothstep(.46,.95,edge)*(.53+.63*stone)*damp;
      float glaze=pow(max(0.,dot(normalize(reflect(-normalize(vViewPosition),normal)),mat3(viewMatrix)*rimRay)),9.);
      vec3 glints=vec3(.175,.384,.419)*(dampLight*.21+glaze*damp*.76+graze*.176);
      float ripple=texture2D(calcite,uv*.32+karstTime*vec2(.018,-.035)).r;
      float caustic=1.-smoothstep(.002,.019,abs(ripple+cracks-.894));
      vec3 mirror=water*vec3(.034,.358,.356)*(.54+caustic*.68);
      vec3 day=vec3(.193,.325,.377)*key*(1.+aperture*upper*2.);
      float shade=.47+.39*key+.128*upper;
      outgoingLight=shade*outgoingLight+glints+alb*(mirror+day+vec3(.046,.087,.116));
      outgoingLight+=ivory*key*vec3(.065,.088,.096);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

export function buildCavern(group,nodes,assets,clock,low){
  const buf=surface(),near=passages(nodes),leaf=new Batch(),twig=new Batch();
  limestone(buf,nodes,near,low);
  aperture(buf,leaf,twig,low);
  flowstone(buf,nodes,near,low);
  const rock=new T.Mesh(buf.mesh(),wallMaterial(assets,clock,low));
  rock.name='钟乳洞 · 霜岩石幔';rock.receiveShadow=true;
  const crystal=spar(nodes,near,low);
  crystal.name='钟乳洞 · 青髓晶簇';
  const leafMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.79,side:T.DoubleSide,emissive:0x1b2910});
  group.add(rock,crystal,leaf.mesh('钟乳洞 · 流苏藤',leafMat),twig.mesh('钟乳洞 · 岩须',leafMat));
}
