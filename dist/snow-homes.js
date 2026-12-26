import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,PI,abs}=Math;
const lacquer=0x973e2a, ink=0x47302a, pine=0x845038, gold=0xc29151, teal=0x38535a;
const ice=0xe3f0fc, slate=0x525967, dark=0x28232a;
const faces=['长风镖局','青梅酒肆','听雪堂','万春药铺','寒山书肆','百炼坊','关山茶舍','望雪楼','朔风客栈','照月楼'];
const signs=[0x4c2120,0x673226,0x1b363c,0x25443c,0x1e393e,0x392224,0x394439,0x6d261d,0x183439,0x652b23];
const sides=[-1,1];
// Local depth is always outward, including the two re-entrant sides of an inn.
function turn(p,x,y,z,a){
  const u=cos(a),v=sin(a);
  return (i,h,k)=>p(x+u*i+v*k,y+h,z+u*k-v*i);
}

function plaqueAtlas(low){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');
  const size=low ? .5 : 1;
  c.width=1536*size;c.height=1280*size;
  const g=c.getContext('2d');
  g.scale(size,size);
  faces.forEach((text,i)=>{
    const x=i%2*768,y=Math.floor(i/2)*256;
    g.save();g.translate(x,y);
    const wash=g.createLinearGradient(0,0,0,256);
    wash.addColorStop(0,'#100f12');wash.addColorStop(.45,'#'+signs[i].toString(16));
    wash.addColorStop(1,'#1c110f');g.fillStyle=wash;g.fillRect(0,0,768,256);
    for(let j=0;j<170;j++){
      g.fillStyle='rgba(255,207,143,0.038)';
      g.fillRect(360+390*sin(j*12.13),126+124*cos(j*14.7),80+85*sin(j*4.19),1.44);
    }
    g.strokeStyle='#daad66';
    for(const r of [12,20]){
      g.lineWidth=r===12?4:2;g.strokeRect(r,r,768-2*r,256-2*r);
    }
    for(const a of sides)for(const b of sides){
      g.save();g.translate(a===1?748:20,b===1?236:20);g.scale(-a,-b);
      g.strokeRect(0,0,37,37);g.strokeRect(11,11,15,15);g.restore();
    }
    g.textBaseline='middle';g.textAlign='center';g.shadowColor='#160a04';
    g.shadowBlur=6;g.shadowOffsetY=5;
    g.font='bold 149px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
    g.fillStyle='#f7d087';
    [...text].forEach((ch,j)=>g.fillText(ch,384+((text.length-1)/2-j)*164,131));
    g.restore();
  });
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function finishes(assets,clock,low){
  const shared={vertexColors:true,side:T.DoubleSide};
  function surface(name,map,code,roughness=.83,metalness=0){
    const m=new T.MeshStandardMaterial({...shared,map,roughness,metalness});
    m.customProgramCacheKey=()=>'snow-house-'+name;
    m.onBeforeCompile=s=>{
      s.uniforms.lime={value:assets.grain};
      s.vertexShader='varying vec3 homePoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nhomePoint=position;');
      s.fragmentShader='varying vec3 homePoint;uniform sampler2D lime;\n'+s.fragmentShader
        .replace('#include <map_fragment>','')
        .replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          vec3 normalWorld=inverseTransformDirection(normal,viewMatrix);
          vec3 P=homePoint;
          vec2 plane=abs(normalWorld.y)>.69?P.xz:vec2(abs(normalWorld.z)>.69?P.x:P.z,P.y);
          float age=texture2D(lime,plane*.185).r;
          float fine=texture2D(lime,plane*1.34).g;
          float height=0.;
          ${code}
        `)
        .replace('#include <normal_fragment_maps>',`
          vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
          vec3 c=cross(b,normal),e=cross(normal,a);
          float det=dot(a,c);
          normal=normalize(max(1.e-8,abs(det))*normal-sign(det)*(dFdx(height)*c+dFdy(height)*e));
        `);
    };
    return m;
  }
  const wood=surface('timber',assets.wood,`
    vec2 grainUV=vec2(plane.y+.04*age,plane.x)*vec2(.17,.14);
    vec3 timber=texture2D(map,grainUV).rgb;
    float wear=.62+2.8*timber.g+.29*age+.15*fine;
    diffuseColor.rgb*=wear*(.71+.29*smoothstep(.03,.97,P.y));
    height=.041*timber.g+.005*fine;
  `,.69);
  const wall=surface('lime',assets.brick,`
    vec3 brick=texture2D(map,plane*.197).rgb;
    float joint=1.-smoothstep(.55,.59,P.y+.12*age);
    float water=1.-smoothstep(.51,1.65,P.y+.67*age);
    float shade=.53+.47*smoothstep(0.,1.56,min(P.y,5.72-P.y)+.47*age);
    float weather=.59+.41*age+.27*fine;
    vec3 pigment=diffuseColor.rgb*weather*mix(vec3(1.),vec3(.64,.59,.53),water);
    diffuseColor.rgb=mix(pigment,brick.rrr*vec3(.72,.84,1.),joint)*shade;
    height=.021*age+.013*fine+joint*.098*brick.g;
  `);
  const tile=surface('roof',assets.roof,`
    vec3 glaze=texture2D(map,vMapUv).rgb;
    float drift=texture2D(lime,P.xz*.101).r;
    float amount=.29*age+.33*drift+.081*fine+.57*normalWorld.y+.26*glaze.r;
    float powder=smoothstep(.62,.84,amount);
    vec3 blue=vec3(.021,.041,.061)+glaze*vec3(.49,.59,.66);
    diffuseColor.rgb=mix(blue,vec3(.69,.81,.94)*(.69+.34*age+.14*fine+.39*glaze.r),powder);
    height=.108*glaze.r+.056*powder+.007*fine;
    roughnessFactor=.42+.449*powder;
  `);
  const stone=surface('stone',assets.slate,`
    vec3 slate=texture2D(map,plane*.259).rgb;
    diffuseColor.rgb*=.59+.69*slate.g+.29*age+.22*fine;
    height=.05*slate.g+.009*fine;
  `);
  const trim=surface('bronze',assets.grain,`
    diffuseColor.rgb*=.57+.57*age+.45*fine;
    height=.005*fine;
  `,.45,.28);
  const window=new T.MeshBasicMaterial({...shared,map:assets.paper,toneMapped:false});
  window.onBeforeCompile=s=>{
    s.uniforms.candle=clock;
    s.vertexShader='varying vec3 lightPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlightPoint=position;');
    s.fragmentShader='varying vec3 lightPoint; uniform float candle;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 q=vMapUv;
        float paper=texture2D(map,q).r;
        vec2 edge=min(q,1.-q);
        float light=.34+.66*smoothstep(.0,.19,min(edge.x,edge.y));
        float flame=sin(dot(lightPoint.xz,vec2(.71))+.42*lightPoint.y+.12*sin(candle*2.3));
        diffuseColor.rgb*=light*(.19+.93*paper)*(.88+.16*flame);
      `);
  };
  const lamp=new T.MeshBasicMaterial({...shared,toneMapped:false});
  lamp.onBeforeCompile=s=>{
    s.uniforms.flameClock=clock;
    s.vertexShader='varying vec2 panel;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npanel=uv;');
    s.fragmentShader='varying vec2 panel; uniform float flameClock;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        float hot=sin(3.14159*panel.y);
        float rib=.61+.39*smoothstep(.008,.081,min(panel.x,1.-panel.x));
        vec3 red=mix(vec3(.53,.016,.003),vec3(1.05,.124,.016),hot);
        diffuseColor.rgb=rib*(red+vec3(.33,.28,.066)*pow(max(0.,hot),6.));
        diffuseColor.rgb*=.94+.054*sin(panel.y*164.)+.033*sin(flameClock*3.4);
      `);
  };
  const plaque=new T.MeshStandardMaterial({...shared,map:plaqueAtlas(low),roughness:.57,emissive:0x857769});
  plaque.emissiveMap=plaque.map;
  return {wood,stone,wall,tile,trim,window,lamp,plaque};
}

export function buildHomes(parent,nodes,assets,clock,low){
  const bins={},glows=[];
  for(const kind of ['wood','stone','wall','tile','trim','window','lamp','plaque'])bins[kind]=new Batch();
  const {wood,stone,wall,tile,trim,window,lamp,plaque}=bins;
  let state=11991;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);

  function lantern(p,x,y,r){
    const z=.73,pt=h=>p(x,y+r*h,z);
    glows.push(pt(0));
    wood.box(p,x,y+r*2.1,.415,.106,.108,.96,ink);
    trim.pole(pt(1.13),pt(2.23),.018,.021,gold,4);
    for(const s of sides){
      trim.pole(pt(s*1.04),pt(s*1.24),r*.58,r*.57,gold,8);
      wood.pole(pt(s*.99),pt(s*1.11),r*.65,r*.65,ink,8);
    }
    const profile=[[-1.01,.56],[-.79,.83],[-.38,.985],[.36,.985],[.78,.837],[1.01,.56]];
    for(let i=1;i<profile.length;i++){
      const [a,u]=profile[i-1],[b,v]=profile[i];
      lamp.pole(pt(a),pt(b),u*r,v*r,0xffffff,low?7:12,[.5+.49*a,.5+.49*b]);
    }
    trim.pole(pt(-1.24),pt(-1.73),.027,.026,gold,4);
    wood.pole(pt(-1.61),pt(-2.37),.046,.089,0xbc3020,6);
  }
  function door(p,id){
    wood.box(p,0,.05,.055,3.32,4.43,.15,dark);
    for(const sign of sides){
      const mid=.728*sign;
      wood.box(p,mid,.124,.137,1.414,3.947,.108,id%2?0x864127:0x743929);
      for(const y of [.42,1.78,3.22,3.87]){
        wood.box(p,mid,y,.195,1.432,.14,.076,ink);
        if(!low)for(const dx of [-.52,0,.52])
          trim.pole(p(mid+dx,y+.078,.225),p(mid+dx,y+.078,.26),.042,.026,gold,6);
      }
      for(const dx of [-.62,.62])wood.box(p,mid+dx,.18,.193,.11,3.86,.051,ink);
      if(!low)for(const dx of [-.31,0,.31])wood.box(p,mid+dx,.18,.191,.011,3.8,.014,dark);
      const ring=a=>p(sign*.277+.14*cos(a),1.94+.157*sin(a),.287);
      trim.pole(p(sign*.277,2.1,.21),p(sign*.277,2.1,.286),.151,.131,gold,8);
      trim.pole(p(sign*.277,2.1,.28),p(sign*.277,2.1,.351),.073,.052,ink,6);
      for(let j=0;j<10;j++)trim.pole(ring(j*PI/5),ring((j+1)*PI/5),.021,.021,gold,4);
      wood.box(p,sign*1.571,.05,.095,.207,4.38,.248,lacquer);
      lantern(p,sign*1.97,3.85,.392);
    }
    stone.box(p,0,.016,.082,3.68,.137,.496,slate);
    wood.box(p,0,4.092,.119,3.77,.204,.32,ink);
    wood.box(p,0,4.223,.233,3.321,1.098,.12,signs[id]);
    trim.box(p,0,4.314,.295,3.193,.929,.044,gold);
    const q=(x,y)=>p(x,y,.32);
    const u=(id%2)/2,v=1-Math.floor(id/2)/5;
    plaque.patch(q(-1.56,4.34),q(1.56,4.34),q(1.56,5.215),q(-1.56,5.215),0xffffff,
      u+.002,v-.198,u+.498,v-.002);
    stone.box(p,0,5.27,.26,3.45,.078,.236,ice);
  }

  function shutter(p,x,w,top){
    const y=top ? .71 : 1.39,h=top?1.73:2.24;
    const c=rand()>.23?(rand()>.47?0xffaf57:0xffcd86):0xb97645;
    wood.box(p,x,y-.063,.045,w+.16,h+.14,.113,ink);
    const q=(u,t)=>p(x+u,y+t,.106);
    window.quad(q(-w/2,0),q(w/2,0),q(w/2,h),q(-w/2,h),c);
    wood.box(p,x,y-.138,.127,w+.443,.189,.339,pine);
    stone.box(p,x,y+.052,.215,w+.415,.046,.193,ice);
    wood.box(p,x,y+h,.094,w+.39,.139,.257,ink);
    const n=top?3:4;
    for(let i=0;i<=n;i++)wood.box(p,x+w*(i/n-.5),y,.127,.061,h,.064,ink);
    if(!low){
      for(const k of [.16,.83])wood.box(p,x,y+h*k,.143,w,.039,.063,ink);
      for(const s of sides)trim.box(p,x+s*(w*.5+.08),y-.1,.199,.091,.098,.032,gold);
    }
  }

  function facade(p,w,id,kind='back'){
    const top=kind==='top',front=kind==='front',h=top?3.32:5.55;
    const tint=[0xc6b7a0,0xd0c2ae,0xb8b7af,0xcab697][id%4];
    wall.quad(p(-w/2,-.042,0),p(w/2,-.042,0),p(w/2,h,0),p(-w/2,h,0),top?0x9c6750:tint);
    wood.box(p,0,h-.102,-.051,w+.026,.31,.201,ink);
    stone.box(p,0,.018,.038,w+.06,.276,.135,slate);
    stone.box(p,0,.278,.07,w+.079,.078,.191,ice);
    wood.box(p,0,h-.249,.065,w+.165,.297,.273,ink);
    trim.box(p,0,h-.27,.153,w+.17,.049,.14,gold);
    const post=x=>{
      wood.box(p,x,.18,.054,.213,h-.326,.211,top?lacquer:ink);
      stone.box(p,x,.03,.067,.331,.57,.264,slate);
      if(!low||top){
        wood.box(p,x,h-.51,.096,.349,.232,.339,lacquer);
        wood.box(p,x,h-.378,.193,.72,.164,.346,ink);
        trim.box(p,x,h-.348,.317,.49,.066,.132,teal);
      }
    };
    for(const s of sides)post(s*(w/2-.127));
    if(front){
      door(p,id);
      const bays=Math.max(1,Math.floor((w-3.6)/7.3));
      const width=(w/2-2.38)/bays;
      for(let j=0;j<bays;j++)for(const s of sides){
        shutter(p,s*(2.12+width*(j+.5)),Math.min(3.15,width-.61),false);
        post(s*(2.12+width*j));
      }
    }else{
      const n=top?Math.max(1,Math.round(w/3.65)):Math.max(1,Math.floor(w/4.6));
      const step=(w-.48)/n;
      for(let j=0;j<n;j++){
        if(j)post(-w/2+.24+j*step);
        const x=(j+.5-n*.5)*step;
        if(top||n===1||j%2===0||j===n-1)shutter(p,x,Math.min(step-.65,top?2.75:2.19),top);
        else{
          wood.box(p,x,1.7,.036,2.27,1.42,.113,pine);
          for(let k=-3;k<=3;k++)wood.box(p,x+k*.309,1.66,.11,.063,1.52,.064,ink);
        }
      }
      if(top&&w>9)for(const s of sides)lantern(p,s*(w/2-.47),2.27,.306);
    }
  }
  // Snow builds up on the upward surfaces and melts into small cornices
  // under the eaves. Keep the swept tips outboard of the roof contact strip.
  function slope(at,w,run,lift,ridge=false){
    const cols=Math.ceil(w/(low?1.32:.72)),rows=low?3:5;
    for(let i=0;i<cols;i++){
      const u=i/cols,v=(i+1)/cols;
      for(let j=0;j<rows;j++){
        const t=j/rows,b=(j+1)/rows;
        const a=at(u,t),d=at(v,t),e=at(v,b),f=at(u,b);
        tile.patch(a,d,e,f,0xffffff,u*w/2.85,t*run/4.1,v*w/2.85,b*run/4.1);
        if(!i||i===cols-1){
          const top=i?d:a,next=i?e:f;
          wood.pole(top,next,.114,.119,teal,6);
          stone.pole(top.clone().add(new T.Vector3(0,.1,0)),
            next.clone().add(new T.Vector3(0,.1,0)),.081,.082,ice,5);
        }
        if(!low&&j===0){
          const s=at(u,0),o=at(u,.38);
          s.y-=.208;o.y-=.196;
          wood.pole(s,o,.081,.078,pine,5);
          trim.pole(s,at(u,.01,-.201),.053,.053,gold,5);
        }
      }
      const eave=(y,c)=>wood.quad(at(u,0,y-.11),at(v,0,y-.11),at(v,0,y),at(u,0,y),c);
      const cornice=(x)=>.027+.024*sin(18*x);
      eave(-.126,ink);eave(-.233,lacquer);
      stone.quad(at(u,0,-.14),at(v,0,-.14),at(v,0,.008),at(u,0,.008),teal);
      stone.quad(at(u,-.006,-.041),at(v,-.006,-.041),at(v,-.006,cornice(v)),at(u,-.006,cornice(u)),ice);
      stone.quad(at(u,-.006,cornice(u)),at(v,-.006,cornice(v)),at(v,.065,.016),at(u,.065,.016),ice);
      if(!low)for(let j=0;j<3;j++){
        const t=u+(v-u)*(j+.5)/3;
        stone.pole(at(t,-.031,-.074),at(t,.081,-.074),.073,.079,slate,6);
        if(rand()<.59){
          const a=at(t,-.005,-.018),b=a.clone();
          b.y-=.127+rand()**2*.57;
          stone.pole(a,b,.019+rand()*.037,.001,0xbad4e2,4);
        }
      }
      if(ridge){
        const a=at(u,1,.033),b=at(v,1,.033);
        wood.pole(a,b,.167,.169,teal,7);
        stone.pole(at(u,1,.155),at(v,1,.155),.097,.097,ice,5);
      }
    }
    // Dark soffit behind the timber edging. Do not show daylight through
    // the corner where the lifted eave meets a straight wall.
    for(let i=0;i<cols;i++){
      const u=i/cols,v=(i+1)/cols;
      wood.quad(at(u,0,-.339),at(v,0,-.339),at(v,1,-.23),at(u,1,-.23),ink);
    }
    for(const u of [0,1]){
      const a=at(u,0,0),b=at(u,0,.11+lift*.26);
      trim.pole(a,b,.086,.024,gold,6);
    }
  }

  function gable(p,w,d,base,peak,tips=.38){
    for(const s of sides){
      const r=turn(p,0,0,0,s===1?0:PI);
      const at=(u,t,dy=0)=>{
        const bend=abs(u*2-1)**7;
        return r((u-.5)*w,base+(peak-base)*t+tips*bend*(1-.71*t)-.34*t*(1-t)+dy,
          d*.5*(1-t)*(1+.033*bend));
      };
      slope(at,w,d*.5,tips,s===1);
      const end=turn(p,s*(w/2-.21),0,0,s*PI/2);
      const top=peak-.045;
      wall.quad(end(-d*.49,base-.29,0),end(d*.49,base-.29,0),end(.001,top,0),end(-.001,top,0),0xb2a088);
      wood.box(end,0,base-.33,0,d-.02,.234,.275,ink);
      for(let j=-2;j<=2;j++){
        const u=d*.118*j;
        wood.box(end,u,base-.232,.077,.143,(peak-base)*(1-.236*abs(j))+.195,.18,pine);
      }
      for(const sign of sides){
        wood.pole(end(d*.494*sign,base-.207,.15),end(0,top-.061,.15),.118,.121,ink,5);
        wood.pole(end(d*.503*sign,base+.133,.14),end(0,peak+.1,.14),.101,.078,teal,5);
      }
      trim.pole(end(0,peak,.185),end(0,peak+.291,.276),.129,.035,gold,7);
    }
  }

  // Seven narrow houses are registered to the same oriented footprints as
  // streetSolids. Recess the plaster behind the corner piers and shutters.
  function bounds(id){
    const g=nodes.find(o=>o.name===id).geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    return g.boundingBox;
  }
  for(const [id,key,a] of [[0,'Box01',-PI/2],[1,'Box59',PI],[2,'Box57',PI/2],
    [3,'Box58',PI/2],[4,'Box61',PI],[5,'Box60',0],[6,'Box56',-PI/2]]){
    const b=bounds(key),c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
    const w=Math.max(s.x,s.z),d=Math.min(s.x,s.z),width=w-.51,depth=d-.968;
    const p=frame(c.x,0,c.z,a);
    for(const side of sides){
      facade(turn(p,0,0,side*depth/2,side>0?0:PI),width,id,side>0?'front':'back');
      facade(turn(p,side*width/2,0,0,side*PI/2),depth,id);
    }
    gable(p,w+.094,d+.058,5.69,7.591);
  }

  // The tall inns have an L footprint, a hipped skirt joining a raised
  // upper floor, and a lower wing at one end. Measurements are in metres
  // along the contact planes. The corner alleys remain open on both tiers.
  for(const [id,x,z,a,w,d,side,wing,h,upper] of [
    [7,-8.655,-23.45,PI/2,23.09,6.5,-1,8.01,7.388,'Box66'],
    [8,31.795,-33.22,PI/2,15.02,6.4,1,8.056,7.109,'Box65'],
    [9,21.34,14.51,PI,15.04,6.416,1,8.086,7.101,'Box67']
  ]){
    const p=frame(x,0,z,a),end=w*.5*side,arm=6.6;
    const at=(x,z,angle)=>turn(p,x,0,z,angle);
    facade(at(0,d*.5,0),w,id,'front');
    facade(at(-side*arm/2,-d/2,PI),w-arm,id);
    facade(at(-end,0,-side*PI/2),d,id);
    facade(at(end,-wing*.5,side*PI/2),d+wing,id,'front');
    facade(at(end-side*arm,-(d+wing)*.5,-side*PI/2),wing,id);
    facade(at(end-side*arm*.5,-d*.5-wing,PI),arm,id);

    const wingP=at(end-side*arm*.5,-.5*(d+wing)+.934,-side*PI/2);
    gable(wingP,wing+2.16,arm+.62,5.864,h,.247);
    const b=bounds(upper),c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3());
    const center=frame(c.x,0,c.z,a);
    const length=Math.max(s.x,s.z),depth=Math.min(s.x,s.z);
    const e=w/2+.717,r=d/2+.68;
    for(let i=0;i<4;i++){
      const angle=i*PI/2,main=turn(p,0,0,0,angle),loft=turn(center,0,0,0,angle);
      const out=i%2?e:r,span=i%2?2*r:2*e;
      const inner=i%2?(length-.369)/2:(depth-1.004)/2;
      const front=i%2?depth-1.004:length-.369;
      const at=(u,t,offset=0)=>{
        const tip=.192*abs(2*u-1)**6;
        return main((u-.5)*span,5.874+offset+tip,out)
          .lerp(loft((u-.5)*front,7.114+offset,inner),t);
      };
      slope(at,span,out-inner,.12);
      facade(turn(loft,0,7.036,inner,0),front,id,'top');
    }
    gable(center,length-.095,depth-.066,10.334,12.341,.201);
  }
  const group=new T.Group();group.name='炽雪城 · 霜瓦灯街';
  const mats=finishes(assets,clock,low);
  const names={wood:'梁枋与街门',stone:'积雪与冰凌',trim:'门环与铜饰',wall:'粉壁青砖',
    plaque:'市招',tile:'覆雪瓦垄',window:'暖窗',lamp:'绢灯'};
  for(const [key,batch] of Object.entries(bins)){
    const mesh=batch.mesh('灯街 · '+names[key],mats[key]);
    mesh.castShadow=key==='wood'||key==='wall'||key==='tile';
    mesh.receiveShadow=mats[key].isMeshStandardMaterial;
    group.add(mesh);
  }
  parent.add(group);
  return glows;
}
