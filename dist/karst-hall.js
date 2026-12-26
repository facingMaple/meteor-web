import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {PI,sin,cos}=Math, tau=2*PI;
const V=(...a)=>new T.Vector3(...a);
const gold=0xdcad6c, brass=0xa47743, patina=0x4e827a, dark=0x204042;
const lacquer=0x722b20, jade=0x5acce1, honey=0xffb556, stone=0x819097;

// Derive a new cut-stone shell from the two levels of the deck. The low
// passages are vaulted, so a height map would seal off the room below.
function terraces(node){
  const {index,attributes:{position}}=node.geometry;
  const xyz=[],uv=[],colors=[],tri=new T.Triangle(),n=V();
  for(let i=0;i<index.count;i+=3){
    tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
    tri.getNormal(n);
    if(!n.lengthSq())continue;
    const color=n.y>.85?0x52676e:n.y<-.5?0x575f63:stone;
    const tint=new T.Color(color);
    for(const v of [tri.a,tri.b,tri.c]){
      xyz.push(v.x,v.y,v.z);colors.push(tint.r,tint.g,tint.b);
      if(Math.abs(n.y)>.65)uv.push(v.x/6.7,v.z/6.7);
      else uv.push((Math.abs(n.x)>.65?v.z:v.x)/7.2,(v.y-4.4)/6.1);
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  g.computeVertexNormals();
  return g;
}

// Surface weathering stays in metre space across the dressed stone, relief
// panels and cast ornaments. Reflect a soft cool skylight along bevels.
function patinated(assets,kind,low){
  const alloy=kind==='metal',paving=kind==='paving';
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:alloy ? .38 : .64,metalness:alloy ? .5 : .06,
    side:T.DoubleSide,map:alloy?null:paving?assets.slate:assets.relief});
  m.customProgramCacheKey=()=>kind+(low?'-fast':'-full');
  m.onBeforeCompile=s=>{
    s.uniforms.hallGrain={value:assets.grain};
    s.uniforms.hallWeather={value:assets.moss};
    s.vertexShader='varying vec3 hallSite;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhallSite=position;');
    s.fragmentShader='uniform sampler2D hallGrain,hallWeather; varying vec3 hallSite;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 stoneN=normalize(cross(dFdx(hallSite),dFdy(hallSite)));
        vec2 site=abs(stoneN.y)>.66?hallSite.xz:vec2(abs(stoneN.x)>.71?hallSite.z:hallSite.x,hallSite.y);
        float grain=texture2D(hallGrain,site*.83).r;
        float bloom=texture2D(hallWeather,site*.123).g;
        float age=smoothstep(.24,.67,grain*.36+bloom*.88);
        ${alloy?`
          vec3 pigment=vec3(.51+grain*1.07);
          float oxide=smoothstep(.095,.49,bloom*1.18+grain*.46);
          float lift=.009*grain+.021*bloom;
        `:`
          vec3 atlas=texture2D(map,vMapUv).rgb;
          vec3 pigment=atlas*${paving?'4.85':'5.45'}*(.81+.68*grain);
          float lift=atlas.g*.094+.013*grain;
          ${paving?`
            float frost=smoothstep(.047,.31,bloom+.33*grain);
            float seams=smoothstep(.072,.163,atlas.g);
            pigment*=mix(vec3(.56,.69,.77),vec3(1.29,1.19,1.09),frost);
            pigment*=.92+.28*seams;
            lift+=.014*seams;
          `:''}
          float tide=1.-smoothstep(.12,1.35,hallSite.y+.39*bloom);
          pigment*=mix(vec3(1.),vec3(.23,.52,.55),tide+age*.13);
        `}
        diffuseColor.rgb*=pigment;
      `)
      .replace('#include <color_fragment>',`
        #include <color_fragment>

        ${alloy?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.123,.106),oxide*.61);':''}
        ${paving?`
          // Hammered inlays follow the actual edges of the multi-tier court.
          vec2 delta=abs(hallSite.xz+vec2(.8864,1.369));
          float extent=max(delta.x,delta.y);
          float across=min(delta.x,delta.y);
          float deck=step(11.775,hallSite.y)*step(hallSite.y,11.81);
          float rim=13.725-extent;
          float goldLine=1.-smoothstep(.014,.054,min(abs(rim-.12),abs(rim-.71)));
          float tick=abs(fract(across/.79)-.5)*.79;
          float motif=1.-smoothstep(.019,.053,abs(abs(rim-.402)+tick-.23));
          float centralTie=1.-smoothstep(.012,.038,abs(rim-.407));
          float border=(1.-smoothstep(.66,.7,rim))*smoothstep(.12,.16,rim);
          float edge=1.-smoothstep(.008,.026,abs(extent-4.41));
          float seam=1.-smoothstep(.015,.037,min(abs(hallSite.y-12.225),abs(hallSite.y-11.88)));
          float lip=step(11.82,hallSite.y)*step(extent,4.59);
          float inlay=deck*(goldLine+motif+centralTie*step(.21,tick));
          inlay+=lip*max(edge,seam);
          float bevel=1.-smoothstep(.02,.073,abs(hallSite.y-4.26));
          inlay=clamp(inlay+bevel,0.,1.);
          vec3 band=vec3(.025,.073,.071)*(.64+grain);
          diffuseColor.rgb=mix(diffuseColor.rgb,band,max(border*deck,lip*.31));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.339,.081)*(.46+grain),inlay);
          lift+=.017*inlay;
        `:''}
      `)
      .replace('#include <normal_fragment_maps>',low?'':`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 a=cross(dy,normal),b=cross(normal,dx);
        float det=dot(dx,a);
        normal=normalize(max(abs(det),.000001)*normal-sign(det)*(dFdx(lift)*a+dFdy(lift)*b));
      `)
      .replace('#include <opaque_fragment>',`
        float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        vec3 reflectDir=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float shine=smoothstep(.04,.91,reflectDir.y);
        ${alloy?`
          outgoingLight+=diffuseColor.rgb*(.15+.53*shine+.076*sin(reflectDir.z*20.))*(.74+grain*.53);
          outgoingLight+=vec3(.072,.15,.166)*grazing*(.46+shine);
        `:`
          outgoingLight+=vec3(.074,.17,.19)*(.27+age)*(.062+grazing)*(.41+shine);
          ${paving?'outgoingLight+=vec3(.142,.076,.017)*inlay;':''}
        `}
        #include <opaque_fragment>
      `);
  };
  return m;
}

function archway(f,metal,carved){
  const wall=(x,y)=>f(x,y,.018);
  const strip=[[3.98,4.4],[3.98,7.56],[3.41,8.61],[1.69,9.70],[.97,9.96],[0,9.96]];
  for(const sign of [-1,1]){
    for(let i=0;i<strip.length-1;i++){
      const [x,y]=strip[i],[u,v]=strip[i+1];
      const at=(x,y,e)=>wall(sign*(x+Math.min(1,x/3.98)*e),y+Math.max(0,Math.min(1,(y-6.8)*.4))*e);
      carved.quad(at(x,y,.012),at(u,v,.012),at(u,v,.49),at(x,y,.49),0xcacbb5);
      metal.pole(at(x,y,.51),at(u,v,.51),.048,.048,gold,5);
      metal.pole(at(x,y,.075),at(u,v,.075),.077,.077,dark,5);
    }
    for(const x of [4.66,7.21]){
      metal.box(f,x*sign,4.4,.02,.19,7.19,.14,patina);
      for(const y of [4.4,7.45,10.65])metal.box(f,x*sign,y,.043,.28,.135,.157,gold);
    }
  }
  carved.box(f,0,10.81,.043,15.14,.72,.13,0x9b947c,2.8);
  for(const y of [10.77,11.5])metal.box(f,0,y,.076,15.2,.077,.119,brass);
  metal.box(f,0,11.62,.05,15.19,.139,.133,dark);
}

function basePlinth(x,z,metal,carved){
  const axis=frame(x,0,z,0);
  carved.box(axis,0,.005,0,8,15.99,8,0x777d78,4);
  for(const [y,width,h,color] of [[0,8.14,.23,patina],[.32,8.11,.12,brass],[3.98,8.15,.27,dark],
    [4.25,8.17,.086,gold],[11.43,8.14,.23,dark],[11.66,8.16,.084,gold],[14.78,8.14,.24,brass],
    [15.15,8.19,.25,dark],[15.4,8.22,.09,gold],[15.76,8.13,.24,patina]]){
    metal.box(axis,0,y,0,width,h,width,color);
  }
  for(let j=0;j<4;j++){
    const p=frame(x,0,z,j*PI*.5);
    for(const s of [-1,1]){
      metal.box(p,3.71*s,.25,4.008,.25,15.09,.098,brass);
      metal.box(p,3.43*s,.25,4.011,.057,15.09,.074,gold);
    }
    for(const y of [1.21,5.4,10.1,13.1]){
      metal.box(p,0,y-.63,4.021,6.39,1.26,.078,dark);
      for(const h of [-.53,.53])metal.box(p,0,y+h,4.043,6.41,.048,.075,brass);
      for(let k=-3;k<=3;k++){
        const top=p(.86*k,y+.42,4.069),bottom=p(.86*k,y-.42,4.069);
        const side=.86*k, z=4.069;
        const L=p(side-.396,y,z), R=p(side+.396,y,z);
        const c=p(side,y,z+.053);
        for(const [a,b] of [[top,L],[L,bottom],[bottom,R],[R,top]])metal.quad(a,b,c,c,k%2?0x486261:0x826f56);
        for(const sign of [-1,1]){
          metal.quad(p(side+sign*.29,y,z+.063),p(side,y+.31,z+.063),p(side,y+.21,z+.063),
            p(side+sign*.188,y,z+.063),dark);
          metal.quad(p(side+sign*.29,y,z+.063),p(side,y-.31,z+.063),p(side,y-.21,z+.063),
            p(side+sign*.188,y,z+.063),dark);
        }
      }
    }
  }
}

// Wrought sections with a raised midrib. Opposing facets catch the coloured
// sky fill differently, even on the thin tips of the bird's crown.
function feather(metal,p,coords,ridge,edge){
  let prev;
  for(const [x,y,z,w,h] of coords){
    const row=[p(x-w,y+h,z),p(x,y,z+.13),p(x+w,y-h,z),p(x,y,z-.125)];
    if(prev)for(let j=0;j<4;j++){
      const k=(j+1)%4;
      metal.quad(prev[j],prev[k],row[k],row[j],j===1?ridge:edge);
    }
    prev=row;
  }
}

function guardian(x,z,metal,lit,low){
  const a=Math.atan2(-Math.sign(x),-Math.sign(z));
  const place=frame(x,16,z,a);
  const p=(u,h,v)=>place(u,h,v+Math.max(0,Math.min(1,v))*(.31+Math.max(0,Math.min(.61,(h-7.22)*.45))));
  const band=(y,z,w,d,rise,color)=>{
    const r=.78;
    const coords=[[w*r,d],[w,d*r],[w,-d*r],[w*r,-d],[-w*r,-d],[-w,-d*r],[-w,d*r],[-w*r,d]];
    for(let j=0;j<8;j++){
      const [x0,z0]=coords[j],[x1,z1]=coords[(j+1)%8];
      metal.quad(p(x0,y,z+z0),p(x1,y,z+z1),p(x1,y+rise,z+z1),p(x0,y+rise,z+z0),color);
      metal.quad(p(x0,y+rise,z+z0),p(x1,y+rise,z+z1),p(0,y+rise,z),p(0,y+rise,z),color);
    }
  };
  band(.014,-.24,2.07,1.38,.34,dark);
  band(.353,-.24,1.99,1.33,.13,gold);
  band(.47,-.24,1.88,1.29,.24,patina);
  band(1.58,-.24,1.65,1.22,.113,brass);
  const spine=[[.71,1.67,1.24],[1.22,1.54,1.16],[3.84,1.78,1.37],[5.96,1.23,1.15],[6.36,1.28,1.18],
    [8.09,2.03,1.41],[8.42,2.33,1.51],[9.11,2.16,1.49],[10.36,1.66,1.29],[10.88,1.13,.89],[11.42,.69,.57],[11.64,0,0]];
  const n=12;
  function on(i,t){
    const [y,w,d]=spine[i],angle=t*tau/n;
    return p(sin(angle)*w,y,cos(angle)*d-.24);
  }
  for(let i=1;i<spine.length;i++)for(let j=0;j<n;j++)
    metal.quad(on(i-1,j),on(i-1,j+1),on(i,j+1),on(i,j),j%3===1?0x335952:0x41665d);
  for(const [y,w,d] of [[.71,1.71,1.26],[1.14,1.58,1.18],[3.66,1.76,1.35],[3.94,1.74,1.35],[5.86,1.23,1.16],[6.29,1.29,1.18],[7.82,1.93,1.45]]){
    band(y,-.24,w,d,.093,brass);
    band(y+.092,-.24,w-.036,d-.022,.061,gold);
  }
  for(const sign of [-1,1]){
    const f=(u,h,v)=>p(sign*u,h,v);
    // Folded wings and the long chest quills follow the tapered altar body.
    feather(metal,f,[[.11,4.77,1.3,.023,.016],[.37,5.19,1.26,.082,-.092],[.91,5.42,1.17,.109,-.103],
      [1.32,6.01,.74,.081,-.066],[1.64,7.66,.91,.012,.024]],gold,brass);
    for(let j=0;j<4;j++){
      const t=j*.35;
      feather(metal,f,[[.12,1.8+t,1.38,.019,.042],[.45,1.95+t,1.36,.018,.066],
        [.72,2.13+t,1.23,.025,.085],[1.12,2.68+t,.94,.011,.036]],brass,gold);
    }
    for(let j=0;j<5;j++){
      const d=j*.24;
      feather(metal,f,[[.29+d,1.18+d*.83,.98-d*.59,.012,0],[.38+d,2.08+d*.47,1.11-d*.54,.13,.19],
        [.33+d,3.52,1.21-d*.5,.16,.083],[.22+d*.79,5.71,1.03-d*.58,.12,0]],brass,j%2?dark:patina);
    }
    for(let j=0;j<4;j++){
      const d=.48*j;
      feather(metal,f,[[1.38-d*.47,4.59-d*.26,.79+d*.27,.016,0],[1.49-d*.5,6,.56+d*.39,.18,-.14],
        [1.95-d*.58,7.03,.6+d*.34,.26,-.19],[2.23-d*.62,8.23,.72+d*.36,.22,-.05],
        [2.64-d*.71,8.72,.73+d*.39,.11,.1]],j%2?patina:brass,j%2?dark:gold);
    }
    // Rising scrollwork sweeps around the eyes and curls back into the crown.
    feather(metal,f,[[.13,9.49,1.87,.18,.03],[1.18,9.81,1.69,.11,.22],[2.31,10.12,1.02,.14,.26],
      [2.68,10.27,.48,.18,.22],[3.14,10.88,-.23,.01,.01]],gold,brass);
    for(let j=0;j<3;j++){
      const b=j*.48;
      feather(metal,f,[[1.23-b*.4,9.52,1.24-b*.43,.25,.11],[2.32-b*.88,10.19,.72-b*.48,.32,.028],
        [2.17-b*.96,11.01+b,-.02-b*.36,.23,-.14],[2.69-b*1.45,11.69+b,-.97,.01,0]],j===1?gold:patina,brass);
    }
    // Stepped ear plaques and pairs of hanging enamel drops.
    for(let j=0;j<3;j++){
      const bottom=6.97+j*.46,top=8.89+j*.25,u=2.12+j*.36;
      metal.pole(f(u,bottom,.41),f(u,top,.41),.042,.053,gold,5);
      feather(metal,f,[[u,bottom-.53,.41,.01,0],[u,bottom,.41,.124,0],[u,bottom+.51,.41,.01,0]],gold,patina);
    }
    const center=f(1.07,9.12,1.55),dir=f(1.33,9.02,2.15).sub(center);
    const eye=k=>center.clone().addScaledVector(dir,k);
    for(const [i,start,end,r,s] of [[dark,-.83,.04,.94,.84],[gold,.04,.22,.83,.83],
      [patina,.22,.32,.76,.52],[brass,.32,.67,.46,.37],[gold,.67,.79,.42,.42]])
      metal.pole(eye(start),eye(end),r,s,i,low?8:16);
    metal.pole(eye(.787),eye(.841),.42,.001,dark,12);
    lit.pole(eye(.82),eye(.987),.248,.172,jade,12);
    metal.pole(eye(.982),eye(1.03),.172,.001,dark,12);
    // Overlapping brow plates continue into swept temple feathers.
    feather(metal,f,[[.21,8.87,2.19,.11,.084],[.87,9.36,2.23,.078,.18],[1.52,9.61,2.06,.124,.21],
      [2.19,9.66,1.59,.093,.143],[2.71,10.14,1.01,.01,.014]],gold,brass);
    feather(metal,f,[[.23,8.96,2.12,.051,.061],[.69,8.61,2.08,.072,.092],[1.46,8.49,2.03,.11,.089],
      [2.09,8.95,1.68,.089,.114],[2.59,9.49,1.19,.012,.015]],brass,patina);
    for(let j=0;j<5;j++){
      const t=(j-2)*.187;
      const pos=k=>f(1.1+.725*cos(t),9.07+.725*sin(t),1.79+k);
      metal.pole(pos(0),pos(.19),.06,.001,gold,5);
    }
    for(let j=0;j<(low?2:4);j++){
      const d=j*.32;
      feather(metal,f,[[1.42-d*.44,7.28-d*.61,.95+d*.48,.035,0],[1.92-d*.29,8.45,1.05+d*.61,.147,-.052],
        [2.86-d*.18,9.01-d*.66,.67+d*.62,.012,0]],j%2?patina:gold,brass);
    }
  }
  // The hooked bill is visible from either bridge, even when backlit.
  feather(metal,p,[[0,6.92,1.97,.01,0],[0,7.65,2.54,.31,0],[0,8.51,2.23,.51,0],
    [0,9.68,1.93,.39,0],[0,10.37,1.14,.12,0]],gold,brass);
  feather(metal,p,[[0,9.94,1.21,.39,0],[0,11.63,1.19,.71,0],[0,12.25,.71,.78,0],[0,13.56,.48,.66,0],[0,13.97,-.08,.006,0]],patina,gold);
  feather(lit,p,[[0,10.19,1.39,.01,0],[0,10.89,1.31,.17,0],[0,11.72,1.26,.25,0],[0,12.37,.81,.19,0],[0,13.49,.58,.013,0]],honey,honey);
  feather(metal,p,[[0,1.26,1.11,.01,0],[0,2.33,1.25,.23,0],[0,4.12,1.27,.32,0],[0,6.66,1.08,.048,0]],patina,gold);
  const seal=h=>p(0,6.11,h);
  metal.pole(seal(.78),seal(1.14),.56,.52,brass,8);
  metal.pole(seal(1.13),seal(1.23),.48,.43,gold,8);
  lit.pole(seal(1.22),seal(1.41),.29,.163,honey,8);
  metal.pole(seal(1.39),seal(1.53),.173,.007,dark,8);
}

// The four outlying capitals are roofed as octagonal watchtowers, with a
// tiled skirt falling from the ridge and a short turned-up hip on each corner.
function pillar(x,z,metal,carved,lit,low){
  const p=frame(x,0,z,0);
  const at=(j,h,r)=>p(sin(j*PI/4)*r,h,cos(j*PI/4)*r);
  const drum=(batch,y,y1,r,s,tint)=>{
    for(let j=0;j<8;j++)batch.quad(at(j,y,r),at(j+1,y,r),at(j+1,y1,s),at(j,y1,s),tint,1,(y1-y)/4.15);
  };
  const body=[[-.13,2.446],[2.18,2.446],[2.31,1.92],[3.47,1.92],[3.98,1.476],[24.57,1.476],
    [25.02,1.53],[25.29,2.324],[25.63,2.324],[25.639,2.054],[25.023,1.53],[25.023,.001]];
  for(let j=1;j<body.length;j++){
    const [y,r]=body[j-1],[t,s]=body[j];
    drum(carved,y,t,r,s,0xbdbda5);
  }
  for(const [y,r] of [[.51,2.52],[2,2.51],[3.29,1.99],[3.91,1.61],[5.71,1.53],[9.94,1.53],
    [17.81,1.53],[21.76,1.53],[24.44,1.53],[25.38,2.377]]){
    drum(metal,y,y+.109,r,r,brass);
    drum(metal,y+.109,y+.144,r+.033,r+.022,gold);
  }
  for(let j=0;j<8;j++){
    metal.pole(at(j,4.07,1.47),at(j,24.55,1.47),.079,.069,brass,5);
    const sign=j%2?1:-1;
    for(const [y,t] of [[4.18,5.52],[10.26,17.45],[22.09,24.28]]){
      const point=(u,h)=>at(j,h,1.52).lerp(at(j+1,h,1.52),u);
      const width=y===10.26 ? .36 : .23;
      metal.quad(point(.5,y),point(.5+width,(y+t)/2),point(.5,t),point(.5-width,(y+t)/2),sign===1?0x586d69:0x947a5c);
      if(y===10.26){
        const out=(u,h)=>at(j,h,1.53).lerp(at(j+1,h,1.53),u);
        lit.quad(out(.5,12.25),out(.577,13.83),out(.5,15.41),out(.423,13.83),jade);
      }
    }
    const eave=(u,r,y,h)=>at(j,y+h*(2*u-1)**4,r).lerp(at(j+1,y+h*(2*u-1)**4,r),u);
    const count=low?4:8;
    for(let i=0;i<count;i++){
      const u=i/count,v=(i+1)/count;
      const rows=[[1.49,24.47,0],[1.83,24.14,.11],[2.35,23.88,.28],[2.81,23.83,.61]];
      for(let k=1;k<rows.length;k++){
        const a=rows[k-1],b=rows[k];
        metal.quad(eave(u,...a),eave(v,...a),eave(v,...b),eave(u,...b),dark);
        metal.pole(eave(u,...a),eave(u,...b),.031,.038,i===0?gold:patina,4);
      }
      metal.pole(eave(u,...rows[3]),eave(v,...rows[3]),.07,.07,gold,5);
    }
    metal.pole(at(j,24.42,2.79),at(j,24.83,3.01),.099,.023,gold,6);
    metal.pole(at(j,24.41,2.75),at(j,23.15,2.75),.026,.024,brass,4);
    lit.pole(at(j,23.17,2.75),at(j,22.72,2.75),.18,.05,honey,6);
    metal.pole(at(j,22.74,2.75),at(j,22.14,2.75),.06,.094,lacquer,5);
  }
}

export function buildHall(group,nodes,assets,clock,low){
  const stonework=new T.Group();
  stonework.name='钟乳洞 · 神鸟守阙';group.add(stonework);
  const metal=new Batch(),lit=new Batch(),carved=new Batch();
  const deck=nodes.find(m=>m.name==='Object01');
  const mesh=new T.Mesh(terraces(deck),patinated(assets,'paving',low));
  mesh.name='钟乳洞 · 叠台与水门';
  mesh.receiveShadow=mesh.castShadow=true;stonework.add(mesh);
  for(const [x,z,a] of [[-.98,-15.095,PI],[-.98,12.356,0],[-14.612,-1.27,-PI/2],[12.839,-1.27,PI/2]])
    archway(frame(x,0,z,a),metal,carved);
  // Keep the collision envelope at the back of the crown so jumping onto
  // the crest does not leave the player standing on air.
  for(const node of nodes.filter(m=>/^np(?:069|7[012])$/.test(m.name))){
    const {index,attributes:{position}}=node.geometry;
    const tri=new T.Triangle();
    for(let i=0;i<index.count;i+=3){
      tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
      if(Math.max(tri.a.y,tri.b.y,tri.c.y)<24)continue;
      metal.quad(tri.a,tri.b,tri.c,tri.c,0x29413e);
    }
  }
  for(const [x,z,u,w] of [[-17.105,-18.5,-.29,-.22],[-18.042,15.674,.04,-.31],[16.157,15.674,-.33,-.39],[17.094,-18.5,.02,-.17]]){
    basePlinth(x,z,metal,carved);
    const angle=Math.atan2(-Math.sign(x),-Math.sign(z));
    guardian(x+u*cos(angle)+w*sin(angle),z-u*sin(angle)+w*cos(angle),metal,lit,low);
  }
  for(const x of [-27.882,24.881])for(const z of [-28.093,25.052])pillar(x,z,metal,carved,lit,low);
  for(const [batch,name,material] of [[metal,'鎏金纵目与羽冠',patinated(assets,'metal',low)],
    [carved,'八棱云柱与雷纹石座',patinated(assets,'carved',low)],
    [lit,'神鸟 · 绿玉嵌金',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})]]){
    const result=batch.mesh('钟乳洞 · '+name,material);
    result.receiveShadow=result.castShadow=batch!==lit;
    stonework.add(result);
  }
}
