import * as T from './vendor/three.module.js';
import {raiseRange,rimCut,ridgeHeight} from './gorge-range.js';

// Render the stone as continuous beds, welding the retail UV splits. Only
// these new buffers are displaced. The DES collision grid keeps its own copy.
const V=(...p)=>new T.Vector3(...p);
const {sin,cos}=Math;
const cliffs=/^(Box06|mou01|mou2|Object0[1]|Object11|Object39|Object40|Line(07|09))$/;
const boulders=/^(Line\d+|stone.*|moustone|tone01|nder39|Object(1[2-9]|2[0-7]))$/;

// Rasterise the fixed ledges and arches into a height field. This gives the
// trails contact shade and richer ground cover at the cliff foot on both tiers.
function reliefField(nodes,low){
  const n=low?256:512,h=new Uint8Array(n*n);
  const v=[V(),V(),V()];
  for(const mesh of nodes){
    if(!mesh.visible||/^(Sphere01|Object01|Object11|Box06|Object39|Object40)$/.test(mesh.name)||/^(Btf|gree|inder|Shape|glass|trere)/.test(mesh.name))continue;
    const {index,attributes:{position}}=mesh.geometry;
    for(let i=0;i<index.count;i+=3){
      for(let j=0;j<3;j++){
        const p=v[j].fromBufferAttribute(position,index.array[i+j]);
        p.x=(p.x+200)*n/400;p.z=(p.z+230)*n/400;
      }
      const [a,b,c]=v,dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z;
      const det=dx*ez-dz*ex;
      if(Math.abs(det)<.0001)continue;
      const left=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),right=Math.min(n,Math.ceil(Math.max(a.x,b.x,c.x)));
      const top=Math.max(0,Math.floor(Math.min(a.z,b.z,c.z))),bottom=Math.min(n,Math.ceil(Math.max(a.z,b.z,c.z)));
      for(let j=top;j<bottom;j++) for(let k=left;k<right;k++){
        const x=k+.5-a.x,z=j+.5-a.z,u=(ez*x-ex*z)/det,w=(dx*z-dz*x)/det;
        if(u>=0&&w>=0&&u+w<=1){
          const cell=j*n+k;
          h[cell]=Math.min(255,Math.max(h[cell],Math.round((a.y+u*(b.y-a.y)+w*(c.y-a.y))*3)));
        }
      }
    }
  }
  const tex=new T.DataTexture(h,n,n,T.RedFormat);
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}

// Test stone relief against *all* walkable levels. A single height map
// cannot express the steps beneath an overhang or the low road below a bridge.
function passageClearance(nodes){
  const cells=new Map(),tri=new T.Triangle(),box=new T.Box3(),n=V();
  const cell=x=>Math.floor(x/8),key=(x,z)=>x*128+z;
  for(const {geometry,userData} of nodes){
    if(!userData.collidable)continue;
    const {index:{array:a},attributes:{position:p}}=geometry;
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
      if(tri.getNormal(n).y<=.38)continue;
      const face=tri.clone();
      box.makeEmpty().expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c);
      for(let x=cell(box.min.x);x<=cell(box.max.x);x++)for(let z=cell(box.min.z);z<=cell(box.max.z);z++){
        const k=key(x,z);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(face);
      }
    }
  }
  return (x,y,z,r,down,up)=>{
    box.min.set(x-r,y-down-2.55,z-r);box.max.set(x+r,y+up+.12,z+r);
    for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
      const faces=cells.get(key(i,j));
      if(faces)for(const t of faces)if(box.intersectsTriangle(t))return true;
    }
    return false;
  };
}

function erode(batch,low,nearPath){
  const positions=[],idx=[],keys=new Map();
  function id(x,y,z){
    const key=Math.round(x*500)+','+Math.round(y*500)+','+Math.round(z*500);
    let i=keys.get(key);
    if(i===undefined){i=positions.length/3;keys.set(key,i);positions.push(x,y,z)}
    return i;
  }
  const mid=(i,j)=>id((positions[3*i]+positions[3*j])*.5,(positions[3*i+1]+positions[3*j+1])*.5,(positions[3*i+2]+positions[3*j+2])*.5);
  // Pin the original walkable slopes, including the shared vertices on
  // their edges. Only steep faces and upper scenery receive relief.
  const fixed=new Set(),tri=new T.Triangle(),nrm=V();
  let source,pin;
  function split(i,j,k,depth){
    if(!depth){
      const cut=b=>rimCut(source,positions[b*3],positions[b*3+1],positions[b*3+2]);
      const verts=[i,j,k],ds=[cut(i),cut(j),cut(k)],kept=[];
      for(let n=0;n<3;n++){
        const m=(n+1)%3,a=verts[n]*3,b=verts[m]*3;
        if(ds[n]<=0)kept.push(verts[n]);
        if((ds[n]<=0)!==(ds[m]<=0)){
          const t=ds[n]/(ds[n]-ds[m]),p=d=>positions[a+d]+(positions[b+d]-positions[a+d])*t;
          kept.push(id(p(0),p(1),p(2)));
        }
      }
      if(pin)for(const v of kept)fixed.add(v);
      for(let n=2;n<kept.length;n++)idx.push(kept[0],kept[n-1],kept[n]);
      return;
    }
    const a=mid(i,j),b=mid(j,k),c=mid(k,i);
    split(i,a,c,depth-1);split(a,j,b,depth-1);split(c,b,k,depth-1);split(a,b,c,depth-1);
  }
  for(const m of batch){
    source=m.name;
    const {attributes:{position:p},index:{array:a}}=m.geometry;
    const lut=Array.from({length:p.count},(_,i)=>id(p.getX(i),p.getY(i),p.getZ(i)));
    const n=(/^(mou01|mou2|Box06|Object39|Object40)$/.test(m.name)?3:2)-(low?1:0);
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
      const bottom=Math.min(tri.a.y,tri.b.y,tri.c.y);
      if(source==='Box06'&&bottom>47)continue;
      // A pair of near-vertical lips adjoins the high path at 25 metres.
      const lip=(source==='Object39'||source==='Object40')&&bottom>22&&bottom<28;
      pin=lip||(bottom<33&&Math.abs(tri.getNormal(nrm).y)>.36);
      split(lut[a[i]],lut[a[i+1]],lut[a[i+2]],n);
    }
  }
  for(let i=0;i<positions.length;i+=3){
    if(fixed.has(i/3))continue;
    const x=positions[i],y=positions[i+1],z=positions[i+2];
    // The ridge walk and the chimney both have tall, nearly vertical
    // faces spanning several levels in low detail. Pin the entire face
    // so a high vertex cannot pull the middle of a wall across a path.
    if(Math.abs(x+4)<6&&z>-85&&z<-5&&y<18)continue;
    if(Math.abs(x+4)<73&&z>-6&&z<25&&y<33)continue;
    if(y<36&&nearPath(x,y,z,1.35,.45,.45))continue;
    const limit=T.MathUtils.smoothstep(y,2,20)*(.24+.43*T.MathUtils.smoothstep(Math.abs(x+4),4,24));
    const lift=T.MathUtils.smoothstep(y,34,43);
    const flutes=sin(x*1.89+z*.673+y*.115)+.6*cos(.67*x-z*2.7+.32*sin(y*.77));
    const seam=cos(y*1.78+sin(x*.43)+z*.31);
    const size=(.085+limit+lift*.57)*(.66*flutes+.45*seam);
    positions[i]+=size*sin(x*.34+z*.5);
    positions[i+2]+=size*cos(z*.31+x*.3);
    positions[i+1]=ridgeHeight(x,y,z)+limit*.19*seam+lift*(1.4*sin(.113*x+z*.08)+1.4*cos(z*.318-x*.067)+flutes*.51);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();return geo;
}

// Interlocking flakes follow the near vertical seams. Their depth is
// limited to a few centimetres in the narrow mission corridor.
function shelves(rocks,low,nearPath){
  const xyz=[],indices=[];
  let seed=2401;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const tri=new T.Triangle(),normal=V(),p=V();
  function shard(x,y,z,dx,dz,height,width,radius){
    const start=xyz.length/3,count=low?5:7,tilt=(rand()-.5)*width*.65;
    for(const [f,t] of [[0,.52],[.21,1],[.79,.85],[1,.28]]){
      for(let j=0;j<count;j++){
        const a=j*Math.PI*2/count;
        const u=width*t*(.75+.37*rand())*cos(a)+f*tilt;
        const v=radius*t*sin(a)*(.76+rand()*.34);
        const k=xyz.length/3,l=j===count-1?k-count+1:k+1;
        xyz.push(x+dx*v+dz*u,y+height*(f-.47)+rand()*height*.12,z+dz*v-dx*u);
        if(k>=start+count)indices.push(k-count,l-count,l,k-count,l,k);
      }
    }
    for(let j=1;j<count-1;j++){
      indices.push(start,start+j+1,start+j);
      const k=start+3*count;
      indices.push(k,k+j,k+j+1);
    }
  }
  for(const m of rocks){
    if(!/^(mou01|mou2|Object39|Object40|Box06)$/.test(m.name))continue;
    const {index:{array:a},attributes:{position}}=m.geometry;
    for(let i=0;i<a.length;i+=3){
      tri.setFromAttributeAndIndices(position,a[i],a[i+1],a[i+2]);
      tri.getNormal(normal);
      if(Math.abs(normal.y)>.52)continue;
      const n=Math.floor(rand()+tri.getArea()/(low?95:43));
      for(let j=0;j<n;j++){
        const u=rand(),v=(1-u)*rand();
        p.copy(tri.a).multiplyScalar(u).addScaledVector(tri.b,v).addScaledVector(tri.c,1-u-v);
        if(p.y>35||p.y<1.5||rimCut(m.name,p.x,p.y+3,p.z)>0)continue;
        const width=.56+rand()*1.58,h=Math.min(.9+p.y*.87,2.8+rand()*7.4);
        const r=(p.y<6 || Math.abs(p.x+4)<7) ? .19 : .39+rand()*.51;
        // Finish sampling each shard before culling. Otherwise the RNG
        // shifts every subsequent shelf, including distant overhangs.
        const y=ridgeHeight(p.x,p.y,p.z),start=xyz.length,first=indices.length;
        shard(p.x,y,p.z,normal.x,normal.z,h,width,r);
        if(nearPath(p.x,y,p.z,width*1.35+.34,h*.47,h*.65)){
          xyz.length=start;indices.length=first;
        }
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

// All masonry, including the stair risers, is rebuilt from contact planes.
// Split sharp edges, discard hidden undersides only for the inlay pass and
// calculate the paving in each rotated fort's own metre grid.
function fortGeometry(nodes){
  const p=[],tile=[],tri=new T.Triangle(),n=V();
  const terraces=[
    [-112.70,32.66,.914,.405], [98.07,32.61,.914,-.405],
    [-84.5,-13.35,.914,.405], [76.91,-13.05,.914,-.405],
    [-39.15,-76.7,.675,.738], [37.1,-71.8,.675,-.738]
  ];
  for(const mesh of nodes){
    const {index,attributes:{position}}=mesh.geometry;
    for(let i=0;i<index.count;i+=3){
      tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
      tri.getNormal(n);
      if(n.lengthSq()<.1)continue;
      const {x,z}=tri.getMidpoint(V());
      const [cx,cz,u,v]=terraces.reduce((a,b)=>(x-b[0])**2+(z-b[1])**2 < (x-a[0])**2+(z-a[1])**2 ? b:a);
      for(const q of [tri.a,tri.b,tri.c]){
        p.push(q.x,q.y,q.z);
        tile.push((q.x-cx)*u+(q.z-cz)*v,(q.z-cz)*u-(q.x-cx)*v);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(tile,2));
  geo.computeVertexNormals();return geo;
}

const rock= /* glsl */ `
  vec3 p=site;
  vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
  vec3 w=pow(abs(n),vec3(3.5));w/=max(dot(w,vec3(1.)),.001);
  vec3 r=p*vec3(.081,.069,.081);
  r.xz+=.011*sin(p.y*.81+p.zx*.51)+.047*sin(.13*p.y+p.xz*.09);
  r.y+=.04*sin(p.z*.29+p.x*.45);
  vec3 face=texture2D(strata,r.zy).rgb*w.x+texture2D(strata,r.xz).rgb*w.y+texture2D(strata,r.xy).rgb*w.z;
  vec2 plane=abs(n.y)>.7?p.xz:vec2(abs(n.x)>.68?p.z:p.x,p.y);
  float grit=texture2D(granite,plane*.38).r;
  float shade=texture2D(lime,plane*.068).g;
  vec3 fern=texture2D(green,plane*.118).rgb;
  float wet=1.-smoothstep(.8,5.,abs(p.y)+.85*sin(p.z));
  float ledge=smoothstep(.12,.61,n.y+shade*.42-.18*face.r);
  float moss=smoothstep(.37,.72,fern.g*.41+.06*wet+.32*ledge+.17*shade-.12*face.g);
  vec3 base=face*mix(vec3(.65,.78,.92),vec3(1.12,1.,.87),shade+.29*grit);
  base*=.72+.35*grit+.15*shade;
  diffuseColor.rgb=mix(base,fern*vec3(.49,.63,.32)+base*.21,moss*.46);
  diffuseColor.rgb*=mix(.95,1.16,smoothstep(2.,20.,p.y));
  float height=face.g*.064+grit*.006+shade*.013;
  float rough=.8-.23*wet;
`;

const road= /* glsl */ `
  vec3 p=site;
  float roof=texture2D(topography,(p.xz+vec2(200.,230.))*.0025).r*85.;
  float silt=texture2D(lime,p.xz*.043).r;
  vec3 gravel=texture2D(path,p.xz*.16+.013*sin(.51*p.zx)).rgb;
  vec3 stones=texture2D(path,mat2(.78,.626,-.626,.78)*p.xz*.059+.541).rgb;
  vec3 fern=texture2D(green,p.xz*.17+.07).rgb;
  float grit=texture2D(lime,p.xz*.84).g;
  float pool=(1.-smoothstep(.135,.208,silt+.07*stones.r+.13*grit))*(1.-smoothstep(.33,.84,abs(p.y)));
  float cover=smoothstep(.29,.62,.53*fern.g+.46*silt+.09*grit);
  vec3 track=mix(stones,gravel,.39+.53*smoothstep(.12,.6,silt));
  vec3 clay=mix(track*vec3(.82,.93,1.04),track*.39+fern*vec3(.32,.42,.26),cover);
  diffuseColor.rgb=clay*(1.-pool*.56)*(1.-.3*smoothstep(1.,9.,roof-p.y));
  float height=(.066*track.g+.022*fern.g+.018*grit)*(1.-.96*pool);
  float rough=.83-.55*pool;
  float sheen=pool*.16;
`;

const rampart= /* glsl */ `
  vec3 p=site;
  vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
  vec2 wallCoord=vec2(dot(p.xz,normalize(vec2(n.z,-n.x)+.00001)),p.y);
  vec3 wall=texture2D(brick,wallCoord/6.6).rgb;
  float top=smoothstep(.6,.92,n.y);
  vec2 plane=mix(wallCoord,deck,top);
  vec3 stone=texture2D(slate,plane/7.1).rgb;
  float grit=texture2D(lime,plane*.49).r;
  float cloud=texture2D(lime,plane*.083+.43).g;
  vec3 fern=texture2D(green,plane*.136).rgb;
  float moss=smoothstep(.29,.69,.58*fern.g+.28*cloud+.2*(1.-smoothstep(.03,2.2,abs(p.y))));
  float weather=mix(.7,1.17,cloud+.46*grit);
  vec3 block=mix(wall*vec3(1.54,1.74,1.86),fern*.64+wall*.6,moss)*weather;
  vec3 face=stone*vec3(1.23,1.46,1.52)*weather;
  float wet=1.-smoothstep(.2,.45,cloud*.73+grit*.13+stone.g*.13);
  float joint=smoothstep(.025,.115,stone.g);
  vec3 tile=mix(face,face*.61,wet);
  float metal=0.;
  float motif=0.;
  if(top>.7&&abs(p.y-7.79)<.17){
    // A bronze solar rosette set into blue-grey schist: two braided borders,
    // eight paired feathers, incised dark channels, and studs on the axis.
    float radius=length(deck),phi=atan(deck.y,deck.x);
    float stage=1.-smoothstep(2.31,2.34,radius);
    float trim=abs(abs(deck.y)-2.495);
    float spoke=abs(fract(phi*1.27323954+.5)-.5);
    float petal=abs(radius-.924-.745*pow(max(1.-spoke*2.,0.),1.9));
    float line=min(min(abs(radius-2.22),abs(radius-1.86)),abs(radius-.65));
    line=min(line,abs(radius-2.04-.063*cos(phi*32.)));
    line=min(line,min(trim,abs(trim-.115)));
    float ray=abs(abs(deck.y)-2.44);
    float studs=length(vec2(fract(deck.x*.5+.5)-.5,ray*.56));
    float aa=clamp(fwidth(radius)*.57,.004,.085);
    float filigree=min(line-.021,min(petal-.031,studs-.068));
    float groove=1.-smoothstep(.022,.03+aa,filigree);
    float alloy=1.-smoothstep(-aa,aa,filigree);
    float disk=1.-smoothstep(.51-aa,.51+aa,radius);
    float center=1.-smoothstep(.35,.37,radius);
    alloy=max(alloy,disk*(1.-.93*center));
    metal=alloy*mix(.51,1.,joint)*smoothstep(.015,.236,grit+cloud*.28);
    motif=groove;
    vec3 jade=vec3(.027,.094,.099)*(.65+grit+stone.g);
    vec3 gold=mix(vec3(.32,.145,.035),vec3(.96,.63,.205),clamp(cloud+.69*grit,0.,1.));
    tile=mix(tile,jade,.58*stage+.32*center);
    tile=mix(tile,tile*.19,groove);
    tile=mix(tile,gold,metal);
  }
  diffuseColor.rgb=mix(block,tile,top);
  float height=mix(.13*wall.g,.04*stone.g+.016*joint-.013*motif+.025*metal,top)+grit*.012;
  float rough=mix(.79,clamp(.7-.32*wet-.19*metal,.25,.77),top);
  float sheen=top*joint*(.048+.165*wet+.135*metal);
`;

const wood= /* glsl */ `
  vec3 p=site;
  vec3 grain=texture2D(woodMap,p.xz*.21+vec2(p.y*.08,0.)).rgb;
  diffuseColor.rgb=grain*1.75;
  float height=.042*grain.g;
  float rough=.58;
`;

const materials={rock,road,rampart,wood};
function surface(kind,uniforms){
  const mat=new T.MeshStandardMaterial({name:'一线天 · '+kind,side:T.DoubleSide});
  mat.defines={['RAVINE_'+kind.toUpperCase()]:1};
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    const vary='varying vec3 site;varying vec2 deck;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsite=position;deck=uv;');
    shader.fragmentShader=vary+`
      uniform sampler2D lime,green,granite,strata,path,slate,brick,woodMap,topography,mountainSky;
      uniform float windTime;
    `+shader.fragmentShader
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n'+materials[kind])
      .replace('#include <normal_fragment_maps>',`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 r1=cross(dy,normal),r2=cross(normal,dx);
        float det=dot(dx,r1);
        normal=normalize(max(abs(det),1e-8)*normal-sign(det)*(dFdx(height)*r1+dFdy(height)*r2));
        roughnessFactor=rough;
        #ifdef RAVINE_RAMPART
          metalnessFactor=.43*metal;
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        #if defined(RAVINE_ROAD) || defined(RAVINE_RAMPART)
          vec3 incident=normalize(vViewPosition);
          vec3 mirror=inverseTransformDirection(reflect(-incident,normal),viewMatrix);
          float glancing=pow(1.-clamp(dot(normal,incident),0.,1.),3.);
          vec3 cloudLight=texture2D(mountainSky,vec2(.5+.29*mirror.x,.38+.32*mirror.y)).rgb;
          outgoingLight+=cloudLight*sheen*(.36+glancing);
          #ifdef RAVINE_RAMPART
            outgoingLight+=vec3(.185,.087,.021)*metal;
          #endif
        #endif
        #ifdef RAVINE_ROCK
          outgoingLight+=diffuseColor.rgb*vec3(.069,.126,.164);
        #endif
        #include <opaque_fragment>
      `);
  };
  return mat;
}

export function dressGorgeStone(model,nodes,assets,low,clock){
  const field=reliefField(nodes,low),uniforms={windTime:clock};
  for(const [key,value] of Object.entries({lime:assets.grain,green:assets.moss,granite:assets.rock,
    strata:assets.schist,path:assets.shale,slate:assets.slate,brick:assets.brick,woodMap:assets.wood,
    mountainSky:assets.horizon,topography:field}))uniforms[key]={value};
  const layers={ridge:[],rampart:[],road:[],wood:[]};
  for(const mesh of nodes){
    const show=mesh.visible;
    mesh.visible=false;
    if(!show||/^(Sphere01|Btf16|Btf18|Object01|Object11|Line13|Line14)$/.test(mesh.name))continue;
    const key=cliffs.test(mesh.name)||boulders.test(mesh.name)?'ridge':
      mesh.name==='nder01'?'wood':/^(ground|Object54)$/.test(mesh.name)?'road':'rampart';
    layers[key].push(mesh);
  }
  const group=new T.Group();group.name='一线天 · 云栈山关';model.add(group);
  function add(name,geo,mat,cast=true){
    const m=new T.Mesh(geo,mat);m.name=name;m.castShadow=cast;m.receiveShadow=true;group.add(m);
  }
  const stone=surface('rock',uniforms);
  const nearPath=passageClearance(nodes);
  add('一线天 · 层岩',erode(layers.ridge,low,nearPath),stone);
  add('一线天 · 岩脊',shelves(layers.ridge,low,nearPath),stone,false);
  raiseRange(group,stone,low);
  for(const [key,name] of [['rampart','错金日轮'],['wood','古木栈桥'],['road','雨后关道']]){
    if(layers[key].length)add(name,fortGeometry(layers[key]),surface(key,uniforms),key!=='road');
  }
  return ()=>field.dispose();
}
