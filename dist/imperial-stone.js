import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {abs,min,max,round,hypot,PI}=Math;
const V=(...args)=>new T.Vector3(...args);
const paving=new Set([2,15,16,17,27,29,31,37]);
const treads=/^(lt0[12367]|Box286)$/;
const ramps=/^Box(05|28[9]|29[0-3])$/;

// Rasterise the wall intersections at four different floor heights. The
// resulting channels keep the courtyard light independent of upper storeys.
function shadows(nodes,low){
  const size=low?256:512,scale=size/160,half=size/2,mask=new Uint8Array(size*size*4);
  const h=[.87,8.03,15.47,22.9],tri=new T.Triangle(),n=V(),a=V(),b=V();
  const radius=low?4:9;
  const feather=[];
  for(let z=-radius;z<=radius;z++)for(let x=-radius;x<=radius;x++){
    const r=hypot(x,z)/radius;
    if(r<1)feather.push([(x+z*size)*4,round(164*(1-r)**3)]);
  }
  for(const m of nodes){
    if(m.userData.hidden)continue;
    const {index:{array:ii},attributes:{position:p}}=m.geometry;
    for(let j=0;j<ii.length;j+=3){
      tri.setFromAttributeAndIndices(p,ii[j],ii[j+1],ii[j+2]);
      if(abs(tri.getNormal(n).y)>.34)continue;
      for(let k=0;k<4;k++){
        const y=h[k];
        if(min(tri.a.y,tri.b.y,tri.c.y)>y||max(tri.a.y,tri.b.y,tri.c.y)<=y)continue;
        let hit=0;
        for(const [u,v] of [[tri.a,tri.b],[tri.b,tri.c],[tri.c,tri.a]]){
          if((u.y>y)!==(v.y>y))(hit++?b:a).lerpVectors(u,v,(y-u.y)/(v.y-u.y));
        }
        if(hit!==2)continue;
        const count=max(1,Math.ceil(a.distanceTo(b)*scale));
        for(let r=0;r<=count;r++){
          const x=round((a.x+(b.x-a.x)*r/count)*scale+half);
          const z=round((a.z+(b.z-a.z)*r/count)*scale+half);
          if(min(x,z)<radius||max(x,z)>=size-radius)continue;
          const i=(x+z*size)*4+k;
          for(const [off,w] of feather)if(mask[i+off]<w)mask[i+off]=w;
        }
      }
    }
  }
  const out=new T.DataTexture(mask,size,size);
  out.magFilter=out.minFilter=T.LinearFilter;out.needsUpdate=true;
  return out;
}

function masonry(assets,shade){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,map:shade});
  mat.name='皇天城 · 御窑砖与螺钿';
  mat.onBeforeCompile=s=>{
    for(const key of ['grain','garden','paving','slate','brick','beam','wood','dragons','lotus','relief']){
      s.uniforms['court_'+key]={value:assets[key]};
    }
    const vary='varying vec3 courtP; varying float finish;\n';
    s.vertexShader=vary+'attribute float surfaceId;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncourtP=position;finish=surfaceId;');
    s.fragmentShader=vary+`
      uniform sampler2D court_grain,court_garden,court_paving,court_slate,court_brick;
      uniform sampler2D court_beam,court_wood,court_dragons,court_lotus,court_relief;
      float courtLine(float p,float w){
        float edge=clamp(fwidth(p)*.57,.002,.091);
        return 1.-smoothstep(w-edge,w+edge,abs(p));
      }
      float courtRandom(vec2 tile){
        vec3 u=fract(tile.xyx*vec3(.1031,.103,.0973));
        u+=dot(u,u.yzx+33.33);
        return fract((u.x+u.y)*u.z);
      }
      float courtBox(vec2 p,vec2 s){return max(abs(p.x)-s.x,abs(p.y)-s.y);}
      float courtMeander(float s,float t){
        vec2 a=abs(vec2(fract(s)-.5,t));
        float d=max(a.x,a.y);
        return courtLine(d-.384,.038)+courtLine(d-.18,.036);
      }
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      float zone=floor(finish+.5),alt=courtP.y;
      vec3 dust=texture2D(court_grain,p*.71).rgb;
      float weather=texture2D(court_grain,p*.122+.71).g;
      float grit=.32*dust.g+.68*weather;
      vec3 gilt=vec3(.76,.423,.112)*(.59+.77*grit);
      float copper=0.,glaze=0.,relief=.0001;
      vec3 col=vec3(.24,.216,.187);
      if(zone==15.){
        // Orchard lawn, patchy dry grass and the stone approach to the gate.
        vec3 grass=texture2D(court_garden,p*.269).rgb;
        vec3 paths=texture2D(court_paving,p*.214).rgb;
        float dry=smoothstep(.285,.6,weather+grass.g*.78);
        vec3 turf=mix(grass*vec3(1.94,2.4,1.31),grass*vec3(4.5,3.7,2.22),dry);
        vec2 avenue=abs(p-vec2(22.98,-8.2));
        float road=max(avenue.x-25.61,avenue.y-3.27);
        float walk=1.-smoothstep(-.11,.18,road+grit*.38-.11);
        float border=courtLine(road+.33,.19);
        vec3 stones=paths.g*vec3(.71,.82,.86)*(.71+.67*dust.r);
        col=mix(turf,mix(stones,stones*1.61,border),walk);
        relief=mix(grass.g*.246,paths.r*.085,walk);
        glaze=.21*walk;
      }else if(zone==17.){
        // Pale lime over deep blue ashlar, with a carved belt below the eaves.
        float cornice=courtP.y<0.?0.:floor(abs(finish-floor(finish)) * 100.+.5);
        float y=p.y;
        float baseHeight=cornice>10.?2.54:1.17;
        vec2 uv=p*vec2(.145,.205);
        uv.y=fract(uv.y)*.76+.098;
        vec3 brick=texture2D(court_brick,uv).rgb;
        vec3 mortar=brick.g*vec3(.92,1.17,1.32)*(.68+.78*grit);
        vec3 plaster=mix(vec3(.42,.352,.269),vec3(.88,.819,.657),smoothstep(.19,.67,grit));
        plaster*=.91+.18*dust.g;
        float streak=texture2D(court_grain,vec2(p.x*.28,p.y*.047)).r;
        plaster*=.64+.36*smoothstep(baseHeight-.08,baseHeight+1.28,y+streak*.84);
        float toe=1.-smoothstep(baseHeight-.06,baseHeight+.008,y);
        float lintel=step(cornice-.73,y);
        float eave=cornice>10.?cornice-1.4:5.6;
        plaster*=.49+.51*smoothstep(.0,2.63,eave-y+.32*streak);
        float band=courtLine(y-baseHeight-.085,.118);
        float rail=courtLine(y-cornice+1.09,.29);
        float cut=mod(p.x+2.75,6.5)-3.25;
        float pier=courtLine(cut,.172)*step(baseHeight,y);
        vec3 tile=texture2D(court_relief,vec2(p.x/2.46,(y-cornice+1.44)/.71)).rgb;
        float moulding=clamp(max(max(band,lintel),max(rail,pier)),0.,1.);
        col=mix(mix(plaster,mortar,toe),vec3(.16,.039,.019)*(.6+grit),max(lintel,pier));
        col=mix(col,tile*vec3(1.24,1.43,1.61),max(rail,band));
        float line=max(courtLine(y-cornice+.765,.041),courtLine(y-cornice+1.41,.034));
        copper=max(line,courtLine(y-baseHeight-.205,.029));
        relief=mix(.013*grit,.081*brick.g,toe)+.069*moulding+tile.g*.081*rail;
        // Recessed lime panels with gilt-edged tile medallions in alternate bays.
        vec2 panel=vec2(mod(p.x+6.,6.5)-3.25,y-(baseHeight+eave)*.5);
        float innerH=(eave-baseHeight)*.5-.47;
        float bevel=courtBox(panel,vec2(2.76,innerH));
        float edge=courtLine(bevel,.046)+courtLine(bevel+.127,.012);
        col*=1.-.42*edge-.25*exp(-5.*abs(bevel-.397));
        float emboss=1.-step(.5,mod(floor((p.x+6.)/6.5),2.));
        float radius=length(panel);
        float inset=(1.-smoothstep(.925,.943,radius))*emboss;
        vec3 bud=texture2D(court_lotus,panel*vec2(.479,.326)+.5).rgb;
        col=mix(col,vec3(.021,.071,.083)+bud*vec3(.81,.76,.53),inset);
        float rim=emboss*max(courtLine(radius-.96,.041),courtLine(radius-1.101,.019));
        copper=max(copper,rim);
        relief+=.103*rim+.128*bud.r*inset-.041*edge;
        col*=.73+.27*smoothstep(.12,.62,abs(cut));
      }else if(zone==29.){
        // Painted coffers and recessed lotus bosses viewed from below.
        vec2 grid=(p-vec2(-43.06,-8.1))/2.36;
        vec2 f=fract(grid)-.5;
        float edge=.5-max(abs(f.x),abs(f.y));
        vec3 disk=texture2D(court_lotus,f*1.21+.5).rgb;
        float r=length(f);
        float petal=1.-smoothstep(.381,.407,r);
        float beam=1.-smoothstep(.048,.062,edge);
        vec3 core=vec3(.048,.113,.105)*(.62+.79*grit);
        col=mix(core,disk*vec3(.81,.86,.79),petal);
        col=mix(col,vec3(.28,.062,.016)*(.41+.91*grit),beam);
        copper=.66*max(courtLine(edge-.062,.009),courtLine(edge-.092,.007));
        relief=beam*.04+.062*disk.r*petal;
      }else if(zone==27.||zone==31.){
        vec3 wood=texture2D(court_wood,p*vec2(.3,.35)).rgb;
        col=wood*vec3(1.62,.97,.71);
        if(zone==31.)col=texture2D(court_beam,p*vec2(.31,.62)).rgb*1.83;
        copper=.41*courtLine(mod(p.y+.38,.76)-.38,.025);
        glaze=.45;
        relief=wood.r*.041;
      }else{
        // Imperial paving follows the exact footprint of each terrace.
        vec2 q=p-vec2(9.81,-8.218);
        float wet=smoothstep(.34,.71,weather*.76+dust.r*.24);
        vec2 slabs=vec2(1.62,1.055);
        vec2 f=q/slabs;
        f.x+=mod(floor(f.y),2.)*.5;
        float diff=courtRandom(floor(f));
        vec2 seam=(.5-abs(fract(f)-.5))*slabs;
        float gap=min(seam.x,seam.y);
        vec3 flag=texture2D(court_slate,q/6.33).rgb;
        vec3 marble=mix(vec3(.196,.208,.198),vec3(.63,.57,.45),smoothstep(.19,.61,grit));
        float lightness=(.82+.32*diff)*(.68+.64*dust.r);
        vec3 cool=flag.g*vec3(.94,1.097,1.13)*(.69+grit*.76);
        col=mix(cool,marble*lightness,zone==16.?.67:.26);
        col*=.49+.51*smoothstep(.001,.026,gap);
        relief=.038*flag.g+.006*dust.r+.018*smoothstep(0.,.043,gap);
        glaze=.31+.44*wet;
        float r=length(q);
        if(zone==37.||zone==16.){
          // A narrow red brocade runner leads from the doors to the inner hall.
          vec2 c=p-vec2(-38.25,-8.078);
          float aisle=abs(c.y);
          float carpet=max(aisle-2.204,abs(c.x)-22.);
          vec3 fibre=texture2D(court_wood,p*vec2(.17,.67)).rgb;
          if(zone==37.){
            col=fibre*vec3(2.13,1.74,1.18);
            relief=.045*fibre.r;
          }
          vec2 seal=vec2(mod(c.x+2.44,4.88)-2.44,c.y);
          float sealR=length(seal);
          vec3 embroidery=texture2D(court_lotus,seal/2.9+.5).rgb;
          float edge=1.-smoothstep(-.012,.022,carpet);
          vec3 red=vec3(.33,.018,.011)*(.72+fibre.r+.47*grit);
          red=mix(red,embroidery*vec3(1.24,.61,.223),.58*(1.-smoothstep(1.29,1.39,sealR)));
          col=mix(col,red,edge);
          copper=edge*.72*max(courtLine(carpet+.09,.022),max(courtLine(carpet+.51,.024),
            courtMeander(c.x*2.5,(aisle-1.9)*2.42)));
          relief+=.008*edge;
          glaze*=1.-.74*edge;
        }else if(zone==2.&&alt<1.){
          vec3 dragon=texture2D(court_dragons,q.yx/14.26+.5).rgb;
          float rim=courtLine(r-7.25,.26);
          col=mix(col,dragon*vec3(1.25,1.28,1.21),1.-smoothstep(6.9,6.97,r));
          col=mix(col,vec3(.023,.049,.052),rim);
          float angle=atan(q.y,q.x);
          float etch=courtMeander(angle*15.278875,(r-7.25)*2.);
          float trim=abs(abs(q.y)-2.48);
          copper=max(max(courtLine(r-6.96,.046),courtLine(r-7.52,.046)),rim*etch);
          copper=max(copper,(1.-step(.045,trim))*step(7.57,r)*step(7.,q.x));
          relief=mix(relief,.145*dragon.r,1.-smoothstep(6.91,7.14,r));
          glaze+=.15*rim;
        }
      }
      vec4 shade=texture2D(map,courtP.xz/160.+.5);
      float occ=alt<6.?shade.r:(alt<13.?shade.g:(alt<20.?shade.b:shade.a));
      if(zone==17.)occ=.47*(1.-smoothstep(0.,1.22,alt));
      if(zone==29.)occ=.14;
      copper=clamp(copper,0.,1.);
      diffuseColor.rgb=mix(col,gilt,copper)*(1.-occ);
      float bevel=relief+.009*copper;
    `).replace('#include <normal_fragment_maps>',`
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 du=cross(dy,normal),dv=cross(normal,dx);
      float det=dot(dx,du);
      vec3 slopes=sign(det)*(dFdx(bevel)*du+dFdy(bevel)*dv)/max(1.e-8,abs(det));
      normal=normalize(normal-slopes*inversesqrt(1.+2.7*dot(slopes,slopes)));
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=clamp(.795-.52*glaze-.34*copper,.28,.91);
    `).replace('#include <metalnessmap_fragment>',`
      float metalnessFactor=.27*copper;
    `).replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*(vec3(.14,.078,.032)*copper+vec3(.24,.17,.127)*float(zone==29.));
      #include <opaque_fragment>
    `);
  };
  return mat;
}

// Archways remain holes in the masonry. Project each face to a world-space
// plane, so consecutive triangles share tile joints and the same relief.
function pavement(nodes,assets,low){
  const xyz=[],uv=[],finishes=[],tri=new T.Triangle(),n=V();
  for(const m of nodes){
    if(m.userData.hidden||m.name==='Plane07'||treads.test(m.name))continue;
    const {index:{array:a},attributes:{position:p},groups,boundingBox:b}=m.geometry;
    for(const {start,count,materialIndex:k} of groups){
      if(!paving.has(k))continue;
      for(let j=start;j<start+count;j+=3){
        tri.setFromAttributeAndIndices(p,a[j],a[j+1],a[j+2]);tri.getNormal(n);
        if(tri.getArea()<1.e-6)continue;
        const horizontal=abs(n.y)>.65;
        const zone=k===17?(horizontal?2:17+round(b.max.y)*.01):k;
        for(const v of [tri.a,tri.b,tri.c]){
          xyz.push(v.x,v.y,v.z);
          uv.push(horizontal||abs(n.z)>.69?v.x:v.z,horizontal?v.z:v.y);
          finishes.push(zone);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('surfaceId',new T.Float32BufferAttribute(finishes,1));
  g.computeVertexNormals();g.computeBoundingBox();
  return new T.Mesh(g,masonry(assets,shadows(nodes,low)));
}

// The six contact ramps are skew quadrilaterals. Interpolate each stringer
// separately, leaving the gaps above and below the flights open.
function flight(mesh,wood,trim,low){
  const p=mesh.geometry.attributes.position,corners=[];
  for(let i=0;i<p.count;i++){
    const p0=V().fromBufferAttribute(p,i);
    if(!corners.some(q=>q.distanceToSquared(p0)<.001))corners.push(p0);
  }
  corners.sort((a,b)=>a.y-b.y);
  if(corners.length!==4)throw new Error('皇天城楼梯定位不完整 '+mesh.name);
  const [a,b]=corners;
  let c=corners[2],d=corners[3];
  if(a.distanceToSquared(c)>a.distanceToSquared(d))[c,d]=[d,c];
  const rise=(c.y+d.y-a.y-b.y)*.5;
  const steps=round(rise/.224),width=a.distanceTo(b);
  const narrow=mesh.name==='Box05',first=mesh.name==='Box292'||mesh.name==='Box293';
  const x0=V(),x1=V();
  function at(u,h,t){
    x0.lerpVectors(a,c,t);x1.lerpVectors(b,d,t);
    const pt=V().lerpVectors(x0,x1,u/width);
    pt.y+=h;return pt;
  }
  for(let i=0;i<steps;i++){
    const l=i/steps,r=(i+1)/steps,m=(l+r)*.5;
    const point=(u,t,h=0)=>{
      const q=at(u,h,t);
      q.y=at(u,h,m).y;
      return q;
    };
    const lip=.031/steps,coating=i%3===0?0xbd7950:0xa76243;
    wood.quad(point(0,l),point(width,l),point(width,r),point(0,r),coating,width/2,.127);
    wood.quad(point(0,l),point(0,l,-.263),point(width,l,-.263),point(width,l),0x773620,width/2,.104);
    trim.quad(point(0,l-lip,.005),point(width,l-lip,.005),point(width,l-lip,-.049),point(0,l-lip,-.049),0xb6813b);
    for(const u of [0,width]){
      const s=u===0?1:-1;
      wood.quad(point(u,l),point(u,r),point(u,r,-.25),point(u,l,-.25),0x713921);
      if(!low||i%2===0)trim.quad(point(u+s*.096,l,.004),point(u+s*.139,l,.004),
        point(u+s*.139,r,.004),point(u+s*.096,r,.004),0xe6b161);
    }
  }
  wood.quad(at(0,-.312,0),at(width,-.312,0),at(width,-.312,1),at(0,-.312,1),0x6d3825,width/2,4);
  for(const side of [0,width]){
    wood.quad(at(side,.037,0),at(side,.037,1),at(side,-.315,1),at(side,-.315,0),0x7b3520,6,.16);
    trim.pole(at(side,-.24,0),at(side,-.24,1),.052,.053,0xc18e4a);
  }
  if(first||!narrow){
    const trimWidth=width*.247;
    for(const u of [trimWidth,width-trimWidth]){
      wood.pole(at(u,-.3,0),at(u,-.3,1),.102,.102,0x793520);
    }
  }
}

export function buildImperialStone(group,nodes,assets,clock,low){
  const pavementMesh=pavement(nodes,assets,low);
  pavementMesh.name='皇天城 · 白石御道与藻井';
  pavementMesh.castShadow=pavementMesh.receiveShadow=true;
  group.add(pavementMesh);
  const wood=new Batch(),trim=new Batch();
  for(const m of nodes)if(ramps.test(m.name))flight(m,wood,trim,low);
  const install=(batch,name,options)=>{
    const mesh=batch.mesh('皇天城 · '+name,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...options}));
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  };
  install(wood,'乌木重阶',{map:assets.grain,roughness:.5});
  install(trim,'错金踏步',{roughness:.45,metalness:.42});
}
