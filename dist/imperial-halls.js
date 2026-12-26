import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const V=(...a)=>new T.Vector3(...a);
const {PI,cos,sin,min,max,abs,round}=Math;
const gilt=0xd7ac5b,brass=0x936439,jade=0x286061,indigo=0x183740,
  red=0x922d1c,wine=0x531914,umber=0x3c211c;
const options={side:T.DoubleSide,vertexColors:true};

// Each contact surface gets new local coordinates. Keep the planes of the
// balconies, the backs of shutters, and the openings between rooms exact.
// The original drawing meshes, UVs and materials are not used.
const painted=new Set([0,1,6,7,8,9,10,11,18,19,20,21,22,24,25,26,28,36]);
function palaceFinish(assets){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,map:assets.grain,roughness:.64});
  mat.name='皇天城 · 彩画与琉璃';
  mat.onBeforeCompile=s=>{
    for(const key of ['beam','roof','wood','lotus','paper','door'])s.uniforms['palace_'+key]={value:assets[key]};
    s.vertexShader='attribute float finishId; varying float kind;\n'+s.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n kind=finishId;');
    s.fragmentShader=`
      varying float kind;
      uniform sampler2D palace_beam,palace_roof,palace_wood,palace_lotus,palace_paper,palace_door;
      float plStripe(float x,float w){
        float du=max(.002,fwidth(x)*.55);
        return 1.-smoothstep(w-du,w+du,abs(x));
      }
      float plEdge(float x){return abs(fract(x+.5)-.5);}
    `+s.fragmentShader.replace('#include <map_fragment>',`
      float k=floor(kind+.5);
      vec2 p=vMapUv;
      float grain=texture2D(map,p*.55).g;
      float dirt=texture2D(map,p*.13+.36).r;
      float wood=texture2D(palace_wood,p*.24).r;
      float metal=0.;
      float lacquer=0.;
      float gloss=0.;
      vec3 gold=vec3(.71,.37,.087)*(.56+.68*grain);
      vec3 cedar=vec3(.224,.031,.012)*(.57+wood*4.7+.19*grain);
      vec3 teal=vec3(.015,.077,.076)*(.74+grain*.53);
      vec3 ink=vec3(.037,.013,.008);
      vec3 base=cedar,light=vec3(0.);
      float h=.009*grain+.026*wood;
      if(k==9.||k==39.){
        // The covers run down the pitch, broken by horizontal tile joints.
        float roll=plEdge(p.x/.355);
        float roundness=sqrt(max(0.,1.-roll*roll*20.));
        float seam=plStripe(plEdge(p.y/.224),.043);
        float foot=plStripe(plEdge(p.y/.224-.10),.065);
        vec3 tile=texture2D(palace_roof,vec2(p.x/2.14,fract(p.y/4.)*.87+.081)).rgb;
        vec3 enamel=(k==39.?vec3(.46,.183,.024):vec3(.019,.071,.081));
        float glaze=.72+1.43*tile.g+.46*dirt+.19*grain;
        base=enamel*glaze*(.84+.52*roundness+.14*foot-.44*seam);
        h=.082*roundness+.024*tile.g-.013*seam+.005*grain;
        gloss=.48+.24*roundness;
      }else if(k==10.||k==0.){
        float strip=plEdge(p.x/.31);
        float rafters=plStripe(strip,.147);
        base=mix(cedar*.69,teal*1.45,rafters);
        metal=plStripe(strip-.184,.018);
        h+=.044*rafters;
      }else if(k==11.||k==28.){
        base=mix(ink,teal*1.84,.49+wood*2.9);
        metal=.16+plStripe(plEdge(p.y/.55),.046)*.82;
        gloss=.32;
      }else if(k==7.||k==8.||k==20.||k==18.){
        float height=k==18.?1.15:1.01;
        float y=(p.y-(k==7.?(p.y<3.? .56:4.39):.03))/height;
        vec2 uv=vec2(p.x/3.13,fract(1.-y));
        vec3 paint=texture2D(palace_beam,uv).rgb;
        float lip=plEdge(y);
        base=(teal*.71+paint*2.4)*(.84+.32*dirt);
        metal=max(plStripe(lip,.049),smoothstep(.14,.33,paint.r)*.63);
        h+=.043*paint.r+.024*plStripe(lip,.09);
      }else if(k==19.||k==24.||k==36.){
        // Layered lime, high transoms and illuminated paper screens.
        float floorY=p.y<7.33?0.:p.y<14.73?7.4:p.y<22.25?14.88:22.3;
        float y=p.y-floorY;
        float panel=plEdge((p.x+.7)/3.26)*3.26;
        float stile=plStripe(panel,.114);
        float border=plStripe(panel-.125,.018);
        vec3 plaster=vec3(.625,.475,.308)*(.59+.31*grain+.38*dirt);
        float shade=1.-.31*exp(-2.2*panel);
        if(k==36.||k==24.){
          vec2 u=vec2((p.x+.7)/3.26,(y-1.73)/2.89);
          float window=step(1.73,y)*step(y,4.59);
          float sill=min(abs(y-1.73),abs(4.59-y));
          vec3 lattice=texture2D(palace_paper,u).rgb;
          float bar=max(plStripe(plEdge(u.x*2.),.035),plStripe(sill,.077));
          float warm=.56+.44*fract(sin(floor(u.x)+floorY)*32.6);
          float spill=warm*smoothstep(.0,.31,panel)*smoothstep(.0,.38,sill);
          base=mix(cedar*.7,lattice*(.26+.46*spill),window);
          light=lattice*vec3(.95,.76,.42)*(.29+.39*grain)*spill*window;
          base=mix(base,ink,bar);light*=1.-bar;
          metal=plStripe(sill-.104,.014);
          h+=.042*bar+.035*lattice.r*window;
          if(y>4.7){
            vec3 paint=texture2D(palace_beam,vec2(p.x/3.06,(y-4.7)*.89)).rgb;
            base=teal+paint*2.6;
            metal=max(metal,.38*smoothstep(.11,.29,paint.r));
          }
        }else{
          base=plaster*shade;
          // Geometric woven frieze below the ceiling.
          float zone=fract((y-4.72)/1.42);
          vec3 paint=texture2D(palace_beam,vec2(p.x/3.7,1.-zone)).rgb;
          float top=step(4.72,y);
          base=mix(base,teal+paint*2.5,top);
          metal=plStripe(y-4.73,.045)+plStripe(y-6.17,.045);
          h+=.029*paint.r*top;
        }
        base=mix(base,cedar,stile);
        light*=1.-stile;
        h+=.061*stile-.009*border;
        metal=max(metal,border*.8);
      }else if(k==21.){
        float board=plEdge((p.x+8.42)*1.32);
        base=cedar*1.24*(.41+smoothstep(.003,.042,board)*.64);
        h+=.038*smoothstep(.003,.04,board);gloss=.52;
      }else if(k==22.||k==26.||k==6.||k==40.){
        float style=plEdge((p.x+.047)/1.71);
        float y=p.y<7.3?p.y:p.y<14.71?p.y-7.4:p.y<22.1?p.y-14.81:p.y-22.15;
        vec3 carving=texture2D(palace_door,vec2(style*1.02+.434,fract(y/1.78))).rgb;
        float frameWood=plStripe(style,.042);
        base=(cedar*.77+carving*vec3(1.1,.69,.37))*(.69+grain*.51);
        h+=carving.r*.071+frameWood*.047;
        metal=plStripe(style-.069,.006)*.56;
        if(k!=6.)metal=max(metal,plStripe(plEdge(y/1.74),.016)*.68);
        vec2 local=vec2((.5-style)*1.71,y-.86);
        float r=length(local);
        float inside=(k==6.||k==26.)?0.:1.-smoothstep(.344,.356,r);
        vec3 lotus=texture2D(palace_lotus,local*vec2(1.23,.84)+.5).rgb;
        float outline=plStripe(max(local.x,abs(local.y))-.615,.012);
        base=mix(base,lotus*vec3(1.49,1.23,.88),inside);
        if(k==22.||k==40.)metal=max(metal,.67*max(plStripe(r-.38,.013),outline));
        h+=lotus.r*inside*.086+.019*outline;
        lacquer=.28;
      }else{
        lacquer=.66;
      }
      base=mix(base,gold,clamp(metal,0.,1.));
      diffuseColor.rgb=base;
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=clamp(.74-.34*gloss-.21*metal-.24*lacquer+.077*dirt,.32,.85);
    `).replace('#include <normal_fragment_maps>',`
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 ax=cross(dy,normal),ay=cross(normal,dx);
      float det=dot(dx,ax);
      vec3 tilt=sign(det)*(dFdx(h)*ax+dFdy(h)*ay)/max(abs(det),1.e-8);
      normal=normalize(normal-tilt*inversesqrt(1.+1.7*dot(tilt,tilt)));
    `).replace('#include <opaque_fragment>',`
      outgoingLight+=light+base*(vec3(.086,.063,.041)+.13*metal);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

// A single exported mesh can describe disconnected colonnades on several
// floors. Weld its triangle corners before measuring each individual post.
function components(faces){
  const index=new Map(),sets=faces.map((_,i)=>i);
  const find=i=>sets[i]===i?i:(sets[i]=find(sets[i]));
  faces.forEach((f,i)=>{
    for(const p of f){
      const key=round(p.x*500)+','+round(p.y*500)+','+round(p.z*500);
      if(index.has(key))sets[find(i)]=find(index.get(key));
      else index.set(key,i);
    }
  });
  const groups=new Map();
  faces.forEach((f,i)=>{
    const id=find(i);
    if(!groups.has(id))groups.set(id,{box:new T.Box3(),faces:[]});
    const g=groups.get(id);g.faces.push(f);
    for(const p of f)g.box.expandByPoint(p);
  });
  return groups.values();
}

function skin(nodes,assets,details){
  const pos=[],uv=[],kind=[],tri=new T.Triangle(),normal=V(),eaves=[];
  const screens=new Map();
  function face(k,a,b,c,name){
    tri.set(a,b,c);tri.getNormal(normal);
    const {x,y,z}=normal;
    const axis=abs(x)>abs(z),horizontal=abs(y)>.76;
    const golden=name==='Box10'||name==='f4FD'||name==='Box07'||name==='Box82'||name==='Box112';
    if(k===9&&y>.32){
      for(const [u,v,w] of [[a,b,c],[b,c,a],[c,a,b]]){
        if(abs(u.y-v.y)>.14||u.distanceTo(v)<1.65||w.y-u.y<.16)continue;
        eaves.push({name,u,v,n:V(x,0,z).normalize(),golden});
      }
    }
    if(k===6&&!horizontal&&(name==='Box124'||name==='f2FL02'||name==='Object16'))k=40;
    // Slice the actual screen walls through their centres. A doorway splits
    // the sill into separate lengths, even on the irregular upper galleries.
    if((k===24||k===36)&&abs(y)<.04&&(name==='Object38'||name==='Object88'||name==='f4FW')){
      const base=name==='Object38'?14.88:name==='Object88'?7.4:22.3;
      const height=base+2.92;
      const cuts=[];
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        if((u.y>height)!==(v.y>height))cuts.push(V().lerpVectors(u,v,(height-u.y)/(v.y-u.y)));
      }
      if(cuts.length===2){
        const t=axis?'z':'x',r=axis?'x':'z',dir=Math.sign(normal[r]),s=cuts[0][r];
        const id=[base,r,dir,round(s*10)].join(':');
        if(!screens.has(id))screens.set(id,{base,axis,dir,s,ranges:[]});
        screens.get(id).ranges.push(cuts.map(p=>p[t]).sort((a,b)=>a-b));
      }
    }
    for(const p of [a,b,c]){
      pos.push(p.x,p.y,p.z);
      if(k===9||k===10)uv.push(axis?p.z:p.x,(axis?p.x:p.z)*1.09);
      else if(horizontal)uv.push(p.x,p.z);
      else uv.push(axis?p.z:p.x,p.y);
      kind.push(k===9&&y>0&&golden?39:k);
    }
  }
  for(const m of nodes){
    if(m.userData.hidden||m.name==="den11"||m.name==="den12")continue;
    const {index:{array:a},attributes:{position:p},groups}=m.geometry;
    for(const {start,count,materialIndex:k} of groups){
      if(!painted.has(k)&&k!==35)continue;
      const parts=[];
      for(let i=start;i<start+count;i+=3){
        tri.setFromAttributeAndIndices(p,a[i],a[i+1],a[i+2]);
        if(tri.getArea()<1e-6)continue;
        const f=[tri.a.clone(),tri.b.clone(),tri.c.clone()];
        if(k===1||k===35)parts.push(f);
        else face(k,...f,m.name);
      }
      if(parts.length)for(const {faces,box} of components(parts)){
        const d=box.getSize(V());
        if(d.y>1.3&&d.x<1.44&&d.z<1.44){
          if(k===35)details.baluster(box);else details.column(box);
        }else for(const f of faces)face(k,...f,m.name);
      }
    }
  }
  for(const {base,axis,dir,s,ranges} of screens.values()){
    const spans=[];
    for(const next of ranges.sort((a,b)=>a[0]-b[0])){
      const last=spans.at(-1);
      if(last&&next[0]<last[1]+.045)last[1]=max(last[1],next[1]);
      else spans.push(next);
    }
    const P=(u,y,v)=>axis?V(s+v*dir,base+y,u):V(u,base+y,s+v*dir);
    for(const [a,b] of spans)if(b-a>1.54)details.screen(P,a,b);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('finishId',new T.Float32BufferAttribute(kind,1));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,palaceFinish(assets));
  mesh.name='皇天城 · 琉璃覆瓦与雕窗';
  mesh.castShadow=mesh.receiveShadow=true;
  return {mesh,eaves};
}

// Cup-shaped pedestal, shaft and corbelled bracket. The bottom two metres
// stay within the footprint of the original six-sided contact prism.
function joinery(wood,bronze,stone,low){
  function column(box){
    const {x,z}=box.getCenter(V()), y=box.min.y, d=box.getSize(V());
    const r=(d.x+d.z)*.258,h=d.y,P=frame(x,y,z,0),shaft=a=>P(0,a,0);
    const ring=(batch,a,b,u,v,c)=>batch.pole(shaft(a),shaft(b),r*u,r*v,c,low?8:14);
    ring(wood,0,h,.993,.91,red);
    if(h>3){
      ring(stone,0,.22,1.19,1.18,0xb2ada2);
      ring(stone,.22,.39,1.19,1.03,0xd1c9a9);
      ring(bronze,.39,.47,1.07,1.07,brass);
      ring(wood,.47,.91,1.017,1.013,wine);
      ring(bronze,.89,.935,1.046,1.046,gilt);
      if(!low)ring(bronze,.98,1,1.016,1.016,brass);
    }
    const layers=h>3?4:2;
    const base=h-layers*.204;
    ring(bronze,base-.169,base-.12,1.024,1.024,gilt);
    ring(wood,base-.12,base,.985,1.17,indigo);
    for(let i=0;i<layers;i++){
      const s=.42+r*1.47+.375*i,H=base+.204*i;
      wood.box(P,0,H,0,s,.18,.42,i%2?jade:wine);
      wood.box(P,0,H,0,.44,.18,s,i%2?red:indigo);
      if(low&&i%2)continue;
      for(const j of [-1,1]){
        bronze.box(P,j*(s*.5-.07),H+.014,0,.06,.162,.438,gilt);
        bronze.box(P,0,H+.014,j*(s*.5-.07),.464,.162,.06,gilt);
      }
    }
    wood.box(P,0,h-.089,0,2.72*r,.139,2.72*r,red);
  }
  function baluster(box){
    const p=box.getCenter(V()),d=box.getSize(V());
    const P=frame(p.x,box.min.y,p.z,0),w=.96*min(d.x,d.z);
    wood.box(P,0,0,0,w,d.y,w,red,1.7);
    bronze.box(P,0,d.y-.28,0,w+.035,.059,w+.035,brass);
    if(d.y<2.6&&low)return;
    wood.box(P,0,d.y-.13,0,w+.081,.144,w+.081,indigo);
    bronze.pole(P(0,d.y,0),P(0,d.y+.19,0),w*.62,.018,gilt,4);
    if(!low)bronze.box(P,0,.137,0,w+.032,.088,w+.032,brass);
  }
  function screen(P,a,b){
    for(const y of [1.68,4.5]){
      wood.box(P,(a+b)/2,y,.044,b-a,.136,.172,wine,2.6);
      bronze.quad(P(a,y+.088,.137),P(b,y+.088,.137),P(b,y+.109,.137),P(a,y+.109,.137),brass);
    }
    if(low)return;
    for(let j=Math.ceil((a+.86)/3.26);j*3.26-.7<b-.16;j++){
      const u=j*3.26-.7;
      wood.box(P,u,.016,.039,.216,4.911,.152,red,2.1);
      wood.box(P,u,4.61,.121,.428,.23,.236,indigo);
      bronze.box(P,u,4.819,.121,.48,.036,.26,brass);
      wood.box(P,u,4.86,.121,.641,.126,.305,jade);
      bronze.quad(P(u-.019,.037,.122),P(u+.019,.037,.122),
        P(u+.019,4.62,.122),P(u-.019,4.62,.122),brass);
    }
  }
  return {column,baluster,screen};
}

// Gilt return at each external corner. Sweep a crescent up and away
// from the roofline and taper a fan of cover tiles into its spine.
function swallow(wood,metal,x,y,z,s,t,low){
  const point=(u,h,v)=>V(x+s*(u+v),y+h,z+t*(u-v));
  const crest=(u,v=0)=>point(u*2.36-.79,.48+.34*u+1.45*u**3,v);
  const n=low?4:9;
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n;
    const foot=u=>point(u*2.36-.79,.12+.5*u*u+1.57*u**4,0);
    wood.quad(crest(a),crest(b),foot(b),foot(a),jade);
    metal.pole(crest(a),crest(b),.122-.085*a,.122-.085*b,gilt,5);
    for(const v of [-1,1]){
      const wing=u=>point(u*3.47-3,.025+(u**5)*.45,v*(1.-u)*2.55);
      wood.quad(wing(a),wing(b),foot(b*.61),foot(a*.61),indigo);
      metal.pole(wing(a),wing(b),.052,.052,brass,4);
    }
  }
  metal.pole(crest(.79),point(1.37,1.7,.08),.12,.052,brass,5);
  metal.pole(point(1.37,1.7,.08),point(.92,2.07,.09),.067,.004,gilt,5);
}

function roofTrim(edges,wood,metal,ends,low){
  const heights=new Map();
  for(const {u,name} of edges)heights.set(name,min(heights.get(name)??Infinity,u.y));
  for(const {name,u,v,n,golden} of edges){
    if(name==='Object92'||name==='Object93'||u.y>heights.get(name)+.22)continue;
    const dir=v.clone().sub(u),len=dir.length();
    dir.normalize();
    const P=(x,y,z)=>u.clone().addScaledVector(dir,x).addScaledVector(n,z).add(V(0,y,0));
    wood.box(P,len/2,-.32,0,len+.06,.285,.187,golden?wine:indigo);
    metal.quad(P(0,-.053,.097),P(len,-.053,.097),P(len,-.008,.097),P(0,-.008,.097),gilt);
    metal.quad(P(0,-.276,.097),P(len,-.276,.097),P(len,-.244,.097),P(0,-.244,.097),brass);
    if(low)continue;
    // A single strip per eave keeps thousands of small rosettes out of
    // the shadow pass and avoids one cylinder per half-round cover tile.
    ends.quad(P(0,-.127,.12),P(len,-.127,.12),P(len,.127,.12),P(0,.127,.12),
      golden?gilt:0xc6964a,round(len/.357),1);
  }
  for(const [a,b,c,d,y] of [[-63.05,-.83,-42,26.5,6.1],[-58.58,-18.3,-38.62,22.2,13.48],[-54.46,-34.3,-34.19,-14.5,20.9],[-54.78,-23,-14.5,17.55,20.89],
    [-50.17,-34.54,-13.77,13.28,27.83],[-4.21,23.81,-21.71,6.29,8]]){
    for(const x of [a,b])for(const z of [c,d]){
      if(y===6.1&&z===d&&x===b||y===20.9&&z===d||y===20.89&&z===c&&x===a)continue;
      swallow(wood,metal,x,y,z,x===a?-1:1,z===c?-1:1,low);
    }
  }
  // Hip ridges rise from the four eave corners to the finials at either
  // end of the main ridge. The back hall has a shorter break in the pitch.
  for(const [x,h,a,b,left,right,front,rear,y] of [
    [-42.42,31.04,-7.03,6.58,-50.18,-34.53,-13.76,13.32,27.84],
    [-44.8,26.35,-30.04,-14.51,-52.46,-36.2,-32.11,-12.45,22.49]
  ]){
    const P=frame(x,h,(a+b)*.5,0),w=b-a;
    wood.box(P,0,-.16,0,.57,.65,w+.49,indigo);
    metal.box(P,0,.062,0,.606,.052,w+.58,brass);
    metal.pole(V(x,h+.5,a-.48),V(x,h+.5,b+.48),.183,.183,gilt,10);
    const mast=dy=>P(0,dy,0);
    for(const [u,v,r,s,c] of [[.56,.87,.43,.28,brass],[.87,1.17,.23,.39,gilt],[1.17,1.62,.39,.1,brass],[1.62,2.5,.087,.007,gilt]]){
      metal.pole(mast(u),mast(v),r,s,c,8);
    }
    for(const dir of [-1,1]){
      const end=dir<0?a:b,z=dir<0?front:rear;
      const F=(u,v,t)=>V(x+u,h+v,end+dir*t);
      const tail=[[0,.21,.54],[.56,.28,.53],[1.09,.74,.35],[1.43,1.28,.21],[1.48,1.73,.12],[1.27,2.32,.009]];
      for(let j=1;j<tail.length;j++){
        const [t0,y0,r]=tail[j-1],[t1,y1,s]=tail[j];
        wood.pole(F(0,y0,t0),F(0,y1,t1),r,s,indigo,8);
        for(const sign of [-1,1])metal.pole(F(sign*r,y0,t0),F(sign*s,y1,t1),.072,.041,gilt,5);
      }
      for(const side of [left,right]){
        const foot=V(side,y,z),top=V(x,h,end),lip=t=>foot.clone().lerp(top,t).add(V(0,.086,0));
        wood.pole(foot,top,.249,.24,indigo,6);
        metal.pole(lip(0),lip(1),.19,.18,brass,8);
        for(const t of [.135,.24,.345,.45,.555]){
          const base=lip(t);
          metal.pole(base,base.clone().add(V(0,.51-.46*t,0)),.124,.021,gilt,6);
        }
      }
    }
  }
  // Crown gem of the four-sided reception pavilion.
  const p=h=>V(10.05,h,-7.86);
  for(const [a,b,r,s,c] of [[11.91,12.38,1.13,1.05,indigo],[12.38,12.57,1.12,1.22,gilt],
    [12.57,13.05,1.21,.27,brass],[13.05,13.57,.24,.51,gilt],[13.57,14.1,.51,.13,gilt],[14.1,15.08,.146,.002,brass]]){
    metal.pole(p(a),p(b),r,s,c,12);
  }
}

// Recessed octagonal caisson under the reception roof. The upper courses
// are narrower so the entire ornament remains within the vaulted ceiling.
function caisson(wood,bronze,seal,low){
  const f=(a,r,h)=>V(9.94+cos(a)*r,h,-7.74+sin(a)*r);
  for(let j=0;j<8;j++){
    const a=PI*(j-.5)/4,b=a+PI/4;
    const p=(t,r,h)=>f(a+(b-a)*t,r,h);
    for(let level=0;level<5;level++){
      const r=7.72-level*.907,h=7.76+level*.47;
      const plane=(batch,h1,h2,r1,r2,c)=>batch.quad(p(0,r1,h1),p(1,r1,h1),p(1,r2,h2),p(0,r2,h2),c);
      plane(wood,h,h+.437,r,r,level%2?red:indigo);
      plane(bronze,h,h+.074,r-.031,r-.031,gilt);
      plane(wood,h+.418,h+.47,r,r-.941,jade);
      plane(bronze,h+.421,h+.433,r-.462,r-.523,brass);
      const n=low?4:9;
      for(let i=0;i<n;i++){
        const q=(i+.5)/n;
        const middle=(r,h)=>p(0,r,h).lerp(p(1,r,h),q);
        wood.pole(middle(r+.11,h+.32),middle(r-.972,h+.378),.086,.126,level%2?jade:red,4);
        bronze.pole(middle(r-.98,h+.378),middle(r-1.024,h+.384),.131,.096,gilt,4);
      }
    }
    wood.pole(p(.5,7.7,7.91),p(.5,3.49,10.14),.195,.13,wine,6);
    bronze.pole(p(.5,7.7,7.76),p(.5,3.41,10.02),.046,.042,gilt,5);
  }
  seal.quad(V(6.53,10.13,-11.15),V(13.35,10.13,-11.15),V(13.35,10.13,-4.33),V(6.53,10.13,-4.33));
}

function greatGate(wood,metal,low){
  const P=frame(51.85,1.38,-8.42,-PI/2);
  for(const x of [-4.36,4.36,0]){
    wood.box(P,x,0,0,.25,x?7.98:11.3,.22,wine);
    metal.box(P,x,0,.121,.056,x?7.98:11.3,.037,gilt);
  }
  for(const sign of [-1,1]){
    const peg=(x,h,r,d)=>metal.pole(P(x,h,.067),P(x,h,.067+d),r,r*.62,gilt,low?5:8);
    for(let i=0;i<8;i++){
      const x=sign*(.37+.496*i);
      for(let j=0;j<9;j++){
        const h=.58+j*1.16;
        if((h>10&&abs(x)>2.7)||(h>8.6&&abs(x)>3.3))continue;
        peg(x,h,.105,.14);
      }
    }
    const x=sign*.91;
    metal.pole(P(x,3.4,.05),P(x,3.4,.247),.73,.52,brass,8);
    peg(x,3.4,.367,.29);
    const handle=a=>P(x+.385*cos(a),3+.385*sin(a),.417);
    for(let i=0;i<16;i++)metal.pole(handle(i*PI/8),handle((i+1)*PI/8),.075,.075,gilt,6);
  }
}

export function buildImperialHalls(group,nodes,assets,clock,low){
  const wood=new Batch(),metal=new Batch(),stone=new Batch(),seal=new Batch(),ends=new Batch();
  const {mesh,eaves}=skin(nodes,assets,joinery(wood,metal,stone,low));
  group.add(mesh);
  roofTrim(eaves,wood,metal,ends,low);caisson(wood,metal,seal,low);greatGate(wood,metal,low);
  const add=(batch,name,material)=>{
    const m=batch.mesh('皇天城 · '+name,material);
    m.castShadow=m.receiveShadow=true;
    group.add(m);
  };
  const finish=new T.MeshStandardMaterial({...options,map:assets.wood,roughness:.43});
  finish.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 fibres=texture2D(map,vMapUv*vec2(.86,.49)).rgb;
      diffuseColor.rgb*=.68+fibres*3.12;
    `);
  };
  add(wood,'朱漆斗拱',finish);
  add(metal,'错金飞檐',new T.MeshStandardMaterial({...options,roughness:.37,metalness:.34}));
  add(stone,'莲瓣柱础',new T.MeshStandardMaterial({...options,map:assets.paving,roughness:.72}));
  add(seal,'蟠龙藻井',new T.MeshStandardMaterial({...options,map:assets.dragons,roughness:.42,
    emissive:0x6f482c,emissiveMap:assets.dragons}));
  if(ends.pos.length){
    const glazes=new T.MeshStandardMaterial({...options,map:assets.lotus,roughness:.36,metalness:.24});
    glazes.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        vec2 p=vec2((fract(vMapUv.x)-.5)*1.4,vMapUv.y-.5);
        float r=length(p);
        if(r>.49)discard;
        vec3 petal=texture2D(map,p*vec2(1.07,.73)+.5).rgb;
        diffuseColor.rgb*=mix(petal*1.67,vec3(1.),smoothstep(.331,.392,r));
      `);
    };
    const m=ends.mesh('皇天城 · 莲纹瓦当',glazes);
    m.receiveShadow=true;group.add(m);
  }
}
