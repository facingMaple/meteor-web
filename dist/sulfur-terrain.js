import * as T from './vendor/three.module.js';

const {sin,cos,PI,min,max,abs,hypot,floor}=Math;
const {smoothstep}=T.MathUtils;
const lavaY=-11.45;
const land=/^Plane(0[1-9]|1[1-689]|2[012]|35|36|53|6[1-5])$/;
const pillars=/^Plane1[2-5]$/;
const farBank=/^Plane(21|22|36|61|63|64|65)$/;

// Bake sky exposure and lava proximity at the contact surface. Higher
// terraces eclipse the sky at the base of the cliff, but an open view
// across an inlet lets the red light penetrate the cooled shoreline.
function exposure(nodes,low){
  const n=low?128:256,mid=n/2,step=176/n;
  const height=new Float32Array(n*n).fill(lavaY),shadow=new Float32Array(n*n),shore=new Float32Array(n*n);
  const tri=new T.Triangle();
  for(const {geometry} of nodes){
    const {index:{array:a},attributes:{position:p}}=geometry;
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
      const {a:u,b:v,c:w}=tri;
      const x0=max(0,Math.ceil(min(u.x,v.x,w.x)/step+mid)),x1=min(n-1,floor(max(u.x,v.x,w.x)/step+mid));
      const z0=max(0,Math.ceil(min(u.z,v.z,w.z)/step+mid)),z1=min(n-1,floor(max(u.z,v.z,w.z)/step+mid));
      const dx=v.x-u.x,dz=v.z-u.z,ex=w.x-u.x,ez=w.z-u.z,det=dx*ez-dz*ex;
      if(abs(det)<1e-6)continue;
      for(let j=z0;j<=z1;j++)for(let k=x0;k<=x1;k++){
        const x=(k-mid)*step-u.x,z=(j-mid)*step-u.z;
        const b=(x*ez-z*ex)/det,c=(z*dx-x*dz)/det;
        if(b>=0&&c>=0&&b+c<=1){
          const t=j*n+k;
          height[t]=max(height[t],u.y+b*(v.y-u.y)+c*(w.y-u.y));
        }
      }
    }
  }
  const diagonal=step*Math.SQRT2;
  for(let i=0;i<n*n;i++)shore[i]=height[i]<=lavaY+.16?0:40;
  // Chamfer distance to both banks of the molten river.
  for(let i=n+1;i<n*n-n-1;i++){
    shore[i]=min(shore[i],min(shore[i-1],shore[i-n])+step,min(shore[i-n-1],shore[i-n+1])+diagonal);
  }
  for(let i=n*n-n-2;i>n;i--){
    shore[i]=min(shore[i],min(shore[i+1],shore[i+n])+step,min(shore[i+n-1],shore[i+n+1])+diagonal);
  }
  for(const dir of [-1,1,n,-n,n+1,n-1,1-n,-n-1]){
    const scale=abs(dir)===1||abs(dir)===n?step:diagonal;
    for(let i=0;i<n*n;i++){
      let rise=0;
      for(let radius=2;radius<=16;radius*=2){
        const y=height[i+dir*radius];
        if(y>height[i])rise=max(rise,(y-height[i])/(radius*scale));
      }
      shadow[i]+=.115*rise/Math.sqrt(1+rise*rise);
    }
  }
  return (out,x,y,z)=>{
    const i=Math.round(z/step+mid)*n+Math.round(x/step+mid);
    const local=abs(z)<80&&abs(x)<80;
    const ao=local?min(.5,shadow[i]):.08;
    const lip=local?1-smoothstep(shore[i],1,17):0;
    const hot=max(1-smoothstep(y,lavaY,1),.58*lip*(1-smoothstep(y,0,8)));
    out.push(1-ao,hot);
  };
}

function geometryBuffer(){
  const position=[],indices=[];
  function point(x,y,z){
    position.push(x,y,z);
    return position.length/3-1;
  }
  function emit(group,name,material,field,cast=true){
    if(!indices.length)return;
    const climate=[];
    for(let i=0;i<position.length;i+=3)field(climate,position[i],position[i+1],position[i+2]);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geo.setAttribute('climate',new T.Float32BufferAttribute(climate,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material);
    mesh.name=name;mesh.castShadow=cast;mesh.receiveShadow=true;
    group.add(mesh);
  }
  return {position,indices,point,emit};
}

// Protect the three streams where the thin sheet of lava runs over the lip.
function chute(x,z){
  return (x<-83&&x>-124&&abs(z+.446*x+39.1)<7.8)||
    (x<-97&&x>-134&&abs(z-.614*x-107.7)<8.4)||
    (x<-192&&x>-222&&abs(z-1.86*x-255)<13);
}

// Weld contact triangles and subdivide steep rocks into fluted ribs.
// Island, stepping stones and southern shelf stay on their exact surfaces.
function bedrock(nodes,low){
  const mesh=geometryBuffer(),{point,position:p,indices}=mesh;
  const welded=new Map(),fixed=new Set();
  const tri=new T.Triangle(),normal=new T.Vector3();
  function vertex(x,y,z){
    const key=Math.round(x*10000)+','+Math.round(y*10000)+','+Math.round(z*10000);
    let id=welded.get(key);
    if(id===undefined){id=point(x,y,z);welded.set(key,id);}
    return id;
  }
  function splitEdge(a,b){
    a*=3;b*=3;
    return vertex(.5*(p[a]+p[b]),.5*(p[a+1]+p[b+1]),.5*(p[a+2]+p[b+2]));
  }
  function split(a,b,c,depth,pin){
    if(!depth){
      indices.push(a,b,c);
      if(pin){fixed.add(a);fixed.add(b);fixed.add(c);}
      return;
    }
    const d=splitEdge(a,b),e=splitEdge(b,c),f=splitEdge(c,a);
    split(a,d,f,depth-1,pin);split(d,b,e,depth-1,pin);
    split(f,e,c,depth-1,pin);split(d,e,f,depth-1,pin);
  }
  for(const {name,geometry} of nodes){
    const {attributes:{position},index:{array:a}}=geometry;
    const keep=/^Plane(01|1[2-6])$/.test(name);
    const depth=(keep||farBank.test(name)?2:3)-(low?1:0);
    const ids=Array.from({length:position.count},(_,i)=>vertex(position.getX(i),position.getY(i),position.getZ(i)));
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(position,a[i],a[i+1],a[i+2]);
      if(tri.getArea()<1e-6)continue;
      const pin=keep||tri.getNormal(normal).y>.38;
      split(ids[a[i]],ids[a[i+1]],ids[a[i+2]],depth,pin);
    }
  }
  for(let j=0;j<p.length;j+=3){
    if(fixed.has(j/3))continue;
    const x=p[j],y=p[j+1],z=p[j+2];
    if(chute(x,z))continue;
    const pressure=sin(x*.832+z*1.54+.081*y)+.56*cos(z*.84-2.06*x+.214*y);
    const joint=sin(1.61*y+.19*x+.033*z)+.37*cos(y*3.64-z*.29);
    const width=.39+.52*smoothstep(y,-4,24);
    const r=width*(.61*pressure+.29*joint);
    p[j]+=r*sin(x*.29+z*.213);
    p[j+1]+=width*(.22*joint+.135*pressure);
    p[j+2]+=r*cos(z*.32-x*.155);
  }
  return mesh;
}

// Keep basalt ribs behind the walking surface, even when their slanted
// bases reach across to an adjacent triangle or another island. This is
// only a placement check during construction, never an extra collider.
function walkingClearance(nodes){
  const normal=new T.Vector3(),box=new T.Box3(),point=new T.Vector3();
  const floors=nodes.map(({geometry})=>{
    const {index:{array:a},attributes:{position:p}}=geometry;
    const faces=[];
    for(let i=0;i<a.length;i+=3){
      const tri=new T.Triangle().setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
      if(tri.getNormal(normal).y<=.38)continue;
      const bounds=new T.Box3().setFromPoints([tri.a,tri.b,tri.c]);
      if(bounds.max.y>=lavaY-.3)faces.push({tri,bounds});
    }
    return {bounds:geometry.boundingBox,faces};
  });
  const below=new T.Vector3(.42,2.5,.42),above=new T.Vector3(.42,.02,.42);
  return (vertices,start)=>{
    box.makeEmpty();
    for(let j=start;j<vertices.length;j+=3)box.expandByPoint(point.fromArray(vertices,j));
    box.min.sub(below);box.max.add(above);
    for(const floor of floors){
      if(!box.intersectsBox(floor.bounds))continue;
      for(const {tri,bounds} of floor.faces){
        if(box.intersectsBox(bounds)&&box.intersectsTriangle(tri))return false;
      }
    }
    return true;
  };
}

// Polygonal cooling columns with battered caps. Small fragments use
// the same cuts at a different scale and sit on the actual surface.
function joints(nodes,low){
  const columns=geometryBuffer(),chips=geometryBuffer();
  const clear=walkingClearance(nodes);
  const tri=new T.Triangle(),v=new T.Vector3(),normal=new T.Vector3();
  let seed=33781;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function prism(buf,x,y,z,r,h,leanX,leanZ,chip){
    const {point,indices}=buf;
    const count=chip?5:6,angle=rand()*2*PI;
    const rings=chip?[[0,1.18],[1,.83]]:[[0,1.29],[.67,1.03],[.95,1],[1,.82]];
    const slope=(rand()-.5)*(chip ? .46 : .62),narrow=.74+.28*rand();
    const radius=Array.from({length:count},()=>.86+.23*rand());
    const start=buf.position.length/3,firstIndex=indices.length;
    for(const [t,size] of rings){
      for(let i=0;i<count;i++){
        const u=angle+i*PI*2/count;
        const dx=cos(u)*r*radius[i]*size,dz=sin(u)*r*radius[i]*size*narrow;
        const j=point(x+dx+(1-t)*leanX,y-(1-t)*h+slope*dx+rand()*r*.075,z+dz+(1-t)*leanZ);
        if(!t)continue;
        const k=i===count-1?j-count+1:j+1;
        indices.push(j-count,j,k-count,k-count,j,k);
      }
    }
    // Discard the complete prism after drawing the random samples so a
    // rejected rock does not rearrange the rest of the seeded landscape.
    if(!chip&&!clear(buf.position,start*3)){
      buf.position.length=start*3;indices.length=firstIndex;return;
    }
    const top=start+(rings.length-1)*count;
    for(let i=1;i<count-1;i++)indices.push(top,top+i+1,top+i);
  }
  function sample(){
    const a=Math.sqrt(rand()),b=rand();
    return v.copy(tri.a).multiplyScalar(1-a).addScaledVector(tri.b,a*(1-b)).addScaledVector(tri.c,a*b);
  }
  for(const {name,geometry} of nodes){
    const island=name==='Plane01',step=pillars.test(name);
    const {index:{array:a},attributes:{position:p}}=geometry;
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
      tri.getNormal(normal);
      const area=tri.getArea();
      if(island&&normal.y>.88){
        // Wind piles the cinders in drifts; leave the centre of the path clear.
        const n=floor(area/(low?17:6.1)+rand());
        for(let k=0;k<n;k++){
          const {x,y,z}=sample();
          if(y<-8.5||sin(.47*x+.51*z)+cos(.73*x-.37*z)<.5)continue;
          if(hypot(x+40.28,z+41.29)<5.9||hypot(x-17.3,z+48.5)<7.9||hypot(x-7,z+5)<17.3)continue;
          const scale=.032+.125*rand()**2;
          for(let j=0;j<(low?2:4);j++){
            const r=scale/(1+.53*j);
            const dx=j*scale*(rand()-.5)*3.6,dz=j*scale*(rand()-.5)*3.6;
            const dy=-(normal.x*dx+normal.z*dz)/normal.y;
            prism(chips,x+dx,y+dy+r*.31,z+dz,r,r*1.03,0,0,true);
          }
        }
      }
      if(abs(normal.y)>.51)continue;
      const freq=island||step?13:farBank.test(name)?159:64;
      const count=floor(area/(low?freq*2.4:freq)+rand());
      for(let k=0;k<count;k++){
        const {x,y,z}=sample();
        if(y<lavaY-1.5||chute(x,z))continue;
        if(island&&y>-7.2)continue;
        const r=(island||step ? .79 : 2.1)*(.48+rand()*.74);
        const tangent=normal.x*cos(x*.76)+normal.z*sin(z*.55);
        const cluster=low?1:3;
        for(let j=0;j<cluster;j++){
          const u=j===0?0:(j===1?1.21:-1.37)*r;
          const s=r*(j ? .58+.18*rand() : 1);
          const px=x+u*normal.z-.13*normal.x*s,pz=z-u*normal.x-.13*normal.z*s;
          const top=y+s*(.41+rand()*1.03);
          const h=s*(3.4+1.25*rand());
          const lean=s*(island||step ? .68 : 1.09);
          if(step&&top>-4)continue;
          prism(columns,px,top,pz,s,h,-lean*normal.x+.42*tangent*s,-lean*normal.z-.23*tangent*s,false);
        }
      }
    }
  }
  // Dissolve the hard distant silhouette behind the north and west
  // inlets with broken stacks of columnar basalt at different depths.
  for(const [x,z,cap,base] of [[-34,-91,8,3.1],[-31,-102,11,3],[-81,-79,11,4.5],[-106,-96,23,7],
    [-134,-75,21,6],[-175,-105,15,8],[96,41,10,5],[79,79,27,5],[104,-52,24,6],[-21,94,27,6]]){
    for(let j=0;j<(low?5:12);j++){
      const a=2.4*j,r=base*(.33+.71*rand()),h=cap*(1-j*.041)*(.83+rand()*.24);
      prism(columns,x+cos(a)*base,h,z+sin(a)*base,r,h+17,(rand()-.5)*5,(rand()-.5)*3,false);
    }
  }
  return [columns,chips];
}


// Use metre-space projections on the new surface. The fractured basalt
// carries the wide fissures; fine scoria and sulphur settle on flatter faces.
// Keep the metal inlay hooks separate from the broad light off the lava.
function volcanicStone(assets,clock,low,faceted,plate=false){
  const mat=new T.MeshStandardMaterial({
    name:plate?'炎硫岛 · 金乌台':faceted?'炎硫岛 · 柱状节理':'炎硫岛 · 火山岩',
    map:assets.basalt,side:T.DoubleSide,flatShading:faceted,roughness:.82
  });
  mat.customProgramCacheKey=()=>`volcanic-stone-${low}-${faceted}-${plate}`;
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{
      ashTex:{value:assets.shale},veinTex:{value:assets.schist},
      variationTex:{value:assets.grain},heatTime:clock
    });
    const vars='varying vec3 cinderSite,cinderNormal; varying vec2 cinderClimate;\n';
    s.vertexShader=vars+'attribute vec2 climate;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cinderSite=position;cinderNormal=normal;cinderClimate=climate;
    `);
    s.fragmentShader=vars+`
      uniform sampler2D ashTex,veinTex,variationTex;
      uniform float heatTime;
    `+s.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <normal_fragment_maps>',`
        float weldHeat,glassWet;
        {
          vec3 p=cinderSite;
          vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
          vec3 w=pow(abs(n),vec3(4.));
          w/=max(.0001,w.x+w.y+w.z);
          vec2 warp=texture2D(variationTex,p.xz*.038+vec2(p.y*.021,-p.y*.032)).rg;
          vec3 q=p+.13*sin(p.zxy*.54+p.yzx*.23)+.6*vec3(warp.x,warp.y,warp.x);
          vec2 ground=mat2(.948,.318,-.318,.948)*q.xz;
          vec3 joint=texture2D(map,ground*.123).rgb;
          vec3 column=texture2D(veinTex,q.zy*vec2(.101,.058)).rgb*w.x
                    +texture2D(veinTex,q.xy*vec2(.101,.058)+vec2(.19,.47)).rgb*w.z;
          vec2 detailUV=vec2(p.x+.645*p.z,.83*p.z-.35*p.x+.94*p.y);
          float lode=texture2D(variationTex,detailUV*.084+vec2(.63,.27)).g;
          float sand=texture2D(ashTex,detailUV*.274+.08*warp).g;
          float grit=${low?'sand':'texture2D(variationTex,detailUV*1.24).r'};
          float ash=smoothstep(.407,.708,.71*warp.g+.41*lode+.24*sand);
          float iron=smoothstep(.45,.76,.84*lode+.57*sand);
          float seams=1.-smoothstep(.006,.035,joint.g+.004*grit);
          float face=smoothstep(.59,.95,n.y);
          float graphite=.61+.76*warp.x+.22*grit;
          vec3 stone=column*mix(vec3(.444,.528,.689),vec3(.731,.562,.436),iron);
          stone+=joint*w.y*vec3(.89,1.055,1.253);
          stone*=graphite;
          stone=mix(stone,sand*vec3(.72,.696,.679),.35*face*ash);
          stone+=vec3(.19,.086,.009)*iron*ash*smoothstep(.16,.41,sand);
          float ochre=smoothstep(.585,.79,lode+.28*grit);
          stone+=vec3(.089,.051,.014)*ochre*(.23+.77*face);
          float glow=cinderClimate.y;
          float pool=smoothstep(.134,.37,.53*lode+.36*warp.r+.31*joint.g);
          glassWet=(1.-pool)*(.39+.26*face)+.11*glow;
          diffuseColor.rgb=stone*cinderClimate.x*(1.-.42*glassWet);
          float height=.079*column.g+.064*joint.g*w.y-.016*seams*w.y+.013*sand+.004*grit;
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 r1=cross(dy,normal),r2=cross(normal,dx);
          float det=dot(dx,r1);
          normal=normalize(max(abs(det),1.e-7)*normal-sign(det)*(dFdx(height)*r1+dFdy(height)*r2));
          roughnessFactor=clamp(.78-.66*glassWet+.21*sand,.297,.91);
          metalnessFactor=.057+.083*glassWet;
          float wave=.89+.067*sin(heatTime*1.8+p.x*.64+lode*2.)+.043*cos(p.z*.53+heatTime*2.14);
          float molten=(1.-smoothstep(.017,.056,column.g+.32*w.y));
          float bed=seams*w.y*smoothstep(.22,.53,lode+.34*warp.g);
          float bank=glow*glow;
          weldHeat=wave*(.247*glow+bank*(.31+1.47*molten+1.62*bed)+bed*(.105+.29*iron));
        }
      `)
      .replace('#include <lights_physical_fragment>',`
        // SOLAR_BRASS
        #include <lights_physical_fragment>
      `)
      .replace('#include <opaque_fragment>',`
        {
          vec3 eye=normalize(vViewPosition);
          float edge=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
          vec3 mirrored=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          float sky=clamp(mirrored.y*.89+.11,0.,1.);
          vec3 sheen=mix(vec3(.237,.062,.021),vec3(.26,.326,.461),sky);
          outgoingLight+=sheen*(edge+.141)*glassWet*cinderClimate.x;
          outgoingLight+=vec3(1.,.135,.014)*weldHeat+vec3(.37,.225,.048)*max(0.,weldHeat-.89);
        }
        // SOLAR_INLAY
        #include <opaque_fragment>
      `);
  };
  return mat;
}

export function buildTerrain(parent,nodes,assets,clock,low){
  const group=new T.Group();
  group.name='炎硫岛 · 熔山';
  const terrain=nodes.filter(m=>land.test(m.name));
  const field=exposure(terrain,low);
  const plateau=volcanicStone(assets,clock,low,false,true);
  const rock=volcanicStone(assets,clock,low,false);
  const facets=volcanicStone(assets,clock,low,true);
  const districts=[
    ['金乌 · 玄武岩台地',/^Plane01$/,plateau],
    ['炎硫岛 · 海蚀跳岩',/^Plane1[2-6]$/,rock],
    ['炎硫岛 · 北崖',/^Plane(02|09|1[189])$/,rock],
    ['炎硫岛 · 东岬',/^Plane(03|08|35)$/,rock],
    ['炎硫岛 · 南岸',/^Plane(0[67]|20|6[45])$/,rock],
    ['炎硫岛 · 西壑',/^Plane(0[45]|53|62)$/,rock],
    ['炎硫岛 · 西北岭',/^Plane(2[12]|36|61|63)$/,rock]
  ];
  for(const [name,pattern,material] of districts){
    const stratum=terrain.filter(m=>pattern.test(m.name));
    bedrock(stratum,low).emit(group,name,material,field);
  }
  const [columns,chips]=joints(terrain,low);
  columns.emit(group,'炎硫岛 · 冷凝石柱',facets,field,!low);
  chips.emit(group,'炎硫岛 · 火山砾',facets,field,false);
  parent.add(group);
  return group;
}
