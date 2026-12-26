import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
import {pengSeal} from './feipeng-hall.js';

const {PI,cos,sin}=Math;
const V=(...xyz)=>new T.Vector3(...xyz),sides=[-1,1],gold=0xe9b66c,brass=0xb48146,
  ink=0x252130,lacquer=0x942f21,teal=0x275158,flint=0x768695;
const world=frame(0,0,0,0);

// Project new courses of masonry onto the contact planes. Separate corners
// keep the mortar level across the cutouts around doors, paths and stairways.
function masonry(parent,nodes,assets,low){
  const data={};
  for(const m of nodes){
    const g=m.geometry;
    for(const {materialIndex:id,start,count} of g.groups){
      let key;
      if(['Object05','Cylinder02'].includes(m.name))key=({22:'brick',23:'skirt',25:'stone',27:'road'})[id];
      if(/^Cylinder0[13]$|^Tube0[35]$/.test(m.name))key='arch';
      if(m.name==='Plane09')key='dais';
      if(!key)continue;
      const b=data[key]??={p:[],uv:[]};
      for(let i=start;i<start+count;i+=3){
        const p=[i,i+1,i+2].map(j=>V().fromBufferAttribute(g.attributes.position,g.index.getX(j)));
        const n=new T.Triangle(...p).getNormal(V());
        const s=key==='brick'?7.6:key==='skirt'?3.3:key==='arch'?4.6:key==='dais'?5.9:5.4;
        for(const v of p){
          b.p.push(v.x,v.y,v.z);
          const top=Math.abs(n.y)>Math.max(Math.abs(n.x),Math.abs(n.z));
          b.uv.push((top||Math.abs(n.z)>Math.abs(n.x)?v.x:v.z)/s,(top?v.z:v.y)/s);
        }
      }
    }
  }
  for(const [key,{p,uv}] of Object.entries(data)){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
    const [name,tint,tex]={
      stone:['院落青石',0xb6bec4,'paving'],road:['御道',0xb4c2cf,'slate'],dais:['校场',0x91a8b6,'slate'],
      brick:['雉堞',0x99a7b0,'brick'],arch:['重关',0xd6d3cc,'brick'],skirt:['须弥座',0x687483,'slate']
    }[key];
    const wet=['stone','road','dais'].includes(key),map=assets[tex];
    const mat=new T.MeshStandardMaterial({map,color:tint,side:T.DoubleSide,roughness:wet?.5:.87,
      bumpMap:low?null:map,bumpScale:wet?.09:.19});
    mat.customProgramCacheKey=()=>key;
    mat.onBeforeCompile=s=>{
      s.uniforms.fpGrain={value:assets.grain};
      s.fragmentShader='uniform sampler2D fpGrain;\n'+s.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          float patina=texture2D(fpGrain,vMapUv*.49).r;
          float wear=texture2D(fpGrain,vMapUv*3.1).b;
          diffuseColor.rgb*=.77+patina*.55+wear*.34;
          ${wet?`
          float slick=1.-smoothstep(.225,.48,patina+.17*wear);
          float edge=min(min(abs(abs(fpWorld.x)-25.1),abs(fpWorld.z-20.55)),abs(fpWorld.z-52.6));
          diffuseColor.rgb*=.6+.4*smoothstep(.04,2.7,edge);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.58+vec3(.008,.013,.019),slick);
          `:`
          float shadow=.7+.3*smoothstep(.0,3.,fpWorld.y);
          float damp=1.-smoothstep(-1.,3.4,fpWorld.y-2.3*patina);
          diffuseColor.rgb*=shadow*mix(vec3(1.),vec3(.4,.53,.52),damp);
          `}`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          ${wet?'roughnessFactor=mix(.64,.215,slick);':''}`);
      if(wet&&!low)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        // Intersect the reflected sightline with the two lantern heights.
        // Use the same volume as the walls. Rough stone breaks up the streaks.
        vec3 eyeRay=normalize(fpWorld-cameraPosition);
        vec3 up=inverseTransformDirection(normal,viewMatrix);
        vec3 reflected=reflect(eyeRay,normalize(mix(vec3(0.,1.,0.),up,.25)));
        float wetMask=smoothstep(.42,.93,up.y)*smoothstep(.03,.16,reflected.y);
        vec2 slope=reflected.xz/max(.09,reflected.y);
        vec2 uv0=fpWorld.xz+vec2(74.5,153.5);
        vec2 uv4=(uv0+slope*(4.-fpWorld.y))/vec2(160.,240.);
        vec2 uv8=(uv0+slope*(8.-fpWorld.y))/vec2(160.,240.);
        float flare=fpRadiance(clamp(uv4,.005,.995),7.)+.72*fpRadiance(clamp(uv8,.005,.995),8.);
        float fresnel=pow(1.-clamp(-eyeRay.y,0.,1.),3.);
        outgoingLight+=wetMask*(.24+.76*slick)*(.14+.86*fresnel)*(.26+wear)
          *(vec3(.026,.060,.103)+vec3(.69,.23,.036)*flare);
        #include <opaque_fragment>
      `);
    };
    const o=new T.Mesh(g,mat);o.name='飞鹏堡 · '+name;
    o.castShadow=key!=='stone'&&key!=='road';o.receiveShadow=true;parent.add(o);
  }
}

function inscribed(text,low){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');c.width=low?512:1024;c.height=c.width*.375;
  const ctx=c.getContext('2d');ctx.scale(c.width/1024,c.width/1024);
  ctx.fillStyle='#151d24';ctx.fillRect(0,0,1024,384);
  ctx.strokeStyle='#cc9959';
  for(const w of [12,27,34]){
    ctx.lineWidth=w===12?9:2;ctx.strokeRect(w,w,1024-w*2,384-w*2);
  }
  const paint=ctx.createLinearGradient(0,65,0,302);
  paint.addColorStop(0,'#f5bd68');paint.addColorStop(.4,'#ffebb2');paint.addColorStop(1,'#cb8034');
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=paint;
  ctx.font='bold 258px "STKaiti","Kaiti SC","KaiTi","Noto Serif CJK SC",serif';
  [...text].forEach((t,i)=>ctx.fillText(t,512+(i-1)*288,205));
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture;
}

export function buildCourt(parent,nodes,assets,_clock,low){
  masonry(parent,nodes,assets,low);
  const stone=new Batch(),timber=new Batch(),metal=new Batch(),roof=new Batch(),silk=new Batch(),lamp=new Batch();
  const inlay=new Batch(),lights=[];
  function lantern(p,x,y,z,k=1){
    const v=h=>p(x,y+h*k,z);
    lights.push(v(0));
    const rings=[[-.66,.28],[-.49,.45],[-.18,.535],[.18,.535],[.49,.45],[.66,.28]];
    const n=low?8:12;
    for(let i=1;i<rings.length;i++){
      const [a,w]=rings[i-1],[b,t]=rings[i];
      lamp.pole(v(a),v(b),w*k,t*k,i===3?0xffebac:0xffb252,n);
    }
    for(const d of sides){
      metal.pole(v(d*.655),v(d*.77),.34*k,.31*k,brass,n);
      metal.pole(v(d*.74),v(d*1.08),.041*k,.03*k,ink,5);
      metal.pole(v(d*.49),v(d*.51),.46*k,.45*k,0x93371d,n);
    }
    for(let i=0;i<(low?0:6);i++){
      const a=i*PI/3;
      for(const d of sides){
        const at=(r,h)=>p(x+cos(a)*r*k,y+h*k*d,z+sin(a)*r*k);
        metal.pole(at(.55,0),at(.45,.5),.011*k,.014*k,0xa44519,3);
      }
    }
    metal.pole(v(-.8),v(-1.41),.043*k,.102*k,lacquer,6);
  }
  function board(p,y,z,w,label){
    const h=w*.375;
    timber.box(p,0,y-h*.53,z-.11,w+.17,h*1.06,.21,ink);
    const plaque=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:inscribed(label,low),color:0xffdfae}));
    plaque.name='玄漆匾 · '+label;
    plaque.position.copy(p(0,y,z+.013));plaque.lookAt(p(0,y,z+1));parent.add(plaque);
  }

  // Curved hip roofs. Each face tapers into the ridge, with a separate
  // underside, scalloped tile rows and swept-up bronze ridge ornaments.
  function eaves(p,h,w,d,rise,detail=true){
    const ridge=w*.54,steps=low?4:7;
    const lip=Math.min(.86,rise*.34);
    const point=(side,u,t)=>{
      const x=w*(1-t)+ridge*t,z=d*(1-t),k=side%2;
      const a=k?1:u,b=k?-u:1;
      const y=h+rise*(.46*t+.54*t*t)+lip*Math.pow(Math.abs(u),4)*(1-t)**2;
      return p((side<2?1:-1)*a*x,y,(side<2?1:-1)*b*z);
    };
    for(let j=0;j<4;j++){
      const count=detail?(low?10:j%2?14:22):8;
      for(let i=0;i<count;i++){
        const u=i*2/count-1,v=(i+1)*2/count-1;
        for(let a=0;a<steps;a++){
          const t=a/steps,b=(a+1)/steps;
          roof.patch(point(j,u,t),point(j,v,t),point(j,v,b),point(j,u,b),0x90a3ae,
            i*.24,t*1.6,(i+1)*.24,b*1.6);
        }
        const A=point(j,u,0),B=point(j,v,0);
        const under=(v,h)=>v.clone().add(V(0,-h,0));
        timber.quad(A,B,under(B,.32),under(A,.32),0x6b2e21);
        timber.quad(under(A,.32),under(B,.32),p(0,h-.29,0),p(0,h-.3,0),0x753222);
        metal.pole(A,B,.046,.046,brass,4);
        if(detail&&!low)metal.pole(A,under(A,.16),.1,.085,0xc09453,6);
      }
      for(let a=0;a<steps;a++){
        const A=point(j,1,a/steps),B=point(j,1,(a+1)/steps);
        metal.pole(A,B,.137,.137,0x364759,6);
      }
      const c=point(j,1,0),out=c.clone().sub(p(0,h+lip,0)).normalize();
      const tip=c.clone().addScaledVector(out,.6).add(V(0,.73,0));
      metal.pole(c,tip,.18,.04,brass,7);
      if(detail)metal.pole(tip,tip.clone().add(V(0,.39,0)),.063,.004,gold,6);
    }
    metal.pole(p(-ridge,h+rise,0),p(ridge,h+rise,0),.18,.18,0x415268,8);
    for(const s of sides){
      const a=p(s*ridge,h+rise,0),b=p(s*(ridge+.46),h+rise+.68,0);
      metal.pole(a,b,.27,.088,brass,7);
      metal.pole(b,p(s*(ridge+.32),h+rise+1.07,0),.106,.012,gold,6);
    }
  }

  function rampart(p,width,high=true){
    for(const [y,h,d,c] of [[25.5,.44,.65,0x495870],[25.95,.35,.83,flint],[24.96,.12,.41,brass],[17.4,.45,.33,flint],[17.9,.13,.47,0x373e4d]]){
      stone.box(p,0,y,.05,width,h,d,c,3);
    }
    const n=Math.max(2,Math.round(width/2.6));
    for(let i=0;i<n;i++){
      const x=((i+.5)/n-.5)*width;
      stone.box(p,x,26.17,-.12,1.51,1.27,.89,flint,2.6);
      stone.box(p,x,27.43,-.12,1.64,.18,1.05,0x424857,2);
      if(high)stone.box(p,x,24.45,.08,.66,.92,.5,0x646d79,2);
      if(i%2&&width>12){
        // Amber light behind narrow, deeply recessed arrow loops.
        const h=high?21.65:22.63;
        stone.box(p,x,h-.18,.19,.83,1.98,.16,0x3a4854,3);
        timber.box(p,x,h-.08,.31,.54,1.71,.13,ink);
        stone.box(p,x,h+1.64,.36,1.16,.2,.5,flint,1.6);
        stone.box(p,x,h-.26,.35,1.04,.17,.43,flint,1.6);
        if(i%6!==1){
          lamp.quad(p(x-.099,h,.39),p(x+.099,h,.39),p(x+.099,h+1.55,.39),p(x-.099,h+1.55,.39),0xe47733);
          timber.box(p,x,h+.97,.42,.41,.108,.085,ink);
        }
      }
    }
  }
  function standard(p,x,y,z,k){
    // Split cloth tips, gold selvedge and chevron embroidery.
    const q=(u,v,d=0)=>p(x+u*k,y-v*k,z+d+.085*cos(u*6)+.055*sin(v*1.8));
    const w=1.24;
    timber.pole(q(-1.65,0),q(1.65,0),.075*k,.075*k,0x703721,6);
    for(const side of sides){
      metal.pole(q(1.58*side,0),q(1.85*side,0),.13*k,.01,brass,7);
      for(let i=0;i<5;i++){
        const a=side*w*i/5,b=side*w*(i+1)/5;
        const strip=(x,v)=>q(x,v*(7.65+.88*Math.abs(x)/w));
        for(let j=0;j<5;j++){
          const A=j/5,B=(j+1)/5;
          silk.patch(strip(a,A),strip(b,A),strip(b,B),strip(a,B),0xa5151e,i*.2,A,(i+1)*.2,B);
        }
        for(const y of [1.2,5.3,5.56,7.18]){
          const line=(u,v)=>q(u,y+v+Math.abs(u)*.68,.021);
          metal.quad(line(a,0),line(b,0),line(b,.06),line(a,.06),gold);
        }
      }
      for(const x of [.97,1.12]){
        const a=x*side,b=a+.047*side;
        for(let i=0;i<8;i++)metal.quad(q(a,i,.021),q(b,i,.021),q(b,i+1,.021),q(a,i+1,.021),brass);
      }
    }
    pengSeal(metal,(u,v,d)=>q(u/k,3.34-v/k,.073+d*.51),.53*k,true);
  }
  function pavilion(x,y,z,yaw,w,d,tiers){
    const p=frame(x,y,z,yaw);
    stone.box(p,0,-1,0,w*2+.6,1.4,d*2+.56,flint,3.1);
    for(let t=0;t<tiers;t++){
      const base=t*4.85;
      timber.box(p,0,base,0,2*w,4.4,2*d,0x73241c,2.5);
      for(const s of sides){
        timber.box(p,0,base+3.43,s*d,2*w+.62,.29,.53,teal);
        for(let i=-2;i<=2;i++){
          const u=i*w*.38;
          const b=w*.29;
          lamp.box(p,u,base+1.12,s*(d+.02),b,1.92,.14,0xff9032);
          for(let j=-2;j<=2;j++)timber.box(p,u+b*.19*j,base+1.1,s*(d+.13),.084,1.98,.07,ink);
          timber.box(p,u,base+2.55,s*(d+.16),b,.12,.12,ink);
          timber.box(p,u+b*.54,base,s*(d+.2),.26,3.95,.34,lacquer);
        }
        for(const sign of sides)lantern(p,sign*w,base+2.83,s*(d+.7),.89);
      }
      eaves(p,base+4.19,w+1.55,d+1.2,t===tiers-1?3.1:2.2,false);
      w-=.69;d-=.54;
    }
  }
  function arch(p,width,base,depth){
    const R=width+.31,height=R*1.105;
    const pt=(r,a,z)=>p((R+r)*cos(a),base+(height+r)*sin(a),z);
    for(const s of sides){
      stone.box(p,s*R,0,depth-.13,.59,base,.48,0xa69c89,2);
      for(const y of [0,base-.25])stone.box(p,s*R,y,depth-.1,.84,.28,.62,flint,1.8);
      metal.box(p,s*(R+.35),0,depth+.04,.049,base,.05,brass);
    }
    const n=21;
    for(let i=0;i<n;i++){
      const a=PI*(i+.014)/n,b=PI*(i+.982)/n;
      const z=depth+(i===10?.16:0),w=i===10?.56:.33;
      stone.quad(pt(-.29,a,z),pt(w,a,z),pt(w,b,z),pt(-.29,b,z),i%2?0xbcb19e:0xa39d94);
      stone.quad(pt(-.29,a,z),pt(-.29,b,z),pt(-.29,b,depth-.44),pt(-.29,a,depth-.44),0x778294);
      stone.quad(pt(w,a,z),pt(w,b,z),pt(w,b,depth-.44),pt(w,a,depth-.44),0x929096);
      metal.pole(pt(.35,a,z),pt(.35,b,z),.045,.045,brass,5);
    }
  }
  function innerGate(z,title){
    const center=frame(-.06,0,z,0);
    timber.box(center,0,8.52,0,12.42,.41,9.37,ink);
    eaves(center,9.11,6.99,5.77,2.9);
    for(const dir of sides){
      const p=frame(-.06,0,z,dir===1?0:PI);
      arch(p,3.16,3.09,4.83);
      for(const s of sides){
        timber.pole(p(s*5.56,.1,4.55),p(s*5.56,8.79,4.55),.29,.26,lacquer,12);
        stone.box(p,s*5.56,0,4.61,.89,1.12,.78,0x697588,1.3);
        for(const h of [.95,1.22,6.87,7.04,7.71])metal.pole(p(s*5.56,h,4.55),p(s*5.56,h+.09,4.55),.326,.326,brass,10);
        lantern(p,s*4.81,6.48,5.42,1.16);
        lantern(p,s*2.69,3.24,.09,.71);
        metal.pole(p(s*2.69,3.89,.09),p(s*2.69,5.8,.09),.024,.024,brass,5);
        metal.pole(p(s*4.81,7.5,5.42),p(s*4.81,8.64,5.42),.034,.034,brass,5);
        for(let j=0;j<3;j++){
          const a=7.58+j*.28;
          timber.box(p,s*5.56,a,4.77,.64+j*.55,.26,.59+j*.54,j===1?teal:lacquer);
        }
      }
      timber.box(p,0,7.69,4.71,12.6,.84,.67,teal);
      for(const y of [7.61,8.28,8.62])metal.box(p,0,y,5.06,12.64,.063,.064,brass);
      for(let i=-9;i<=9;i++){
        timber.box(p,i*.66,8.37,4.89,.19,.36,1.17,0x722220);
        if(Math.abs(i)>3)metal.box(p,i*.57,7.93,5.06,.17,.17,.11,gold);
      }
      board(p,8.04,5.14,3.85,title);
    }
  }
  innerGate(22.66,'凌雲關');innerGate(-27.99,'飛鵬堡');

  // The south approach ends in a deep arched recess. Keep the two stair
  // landings and the middle lane physically separate.
  const entry=frame(-.04,0,39.95,PI);
  arch(entry,5.22,6.61,.27);
  for(const s of sides){
    timber.box(entry,s*2.77,0,-3.27,5.51,12.87,.59,0xae3726,4);
    for(let i=0;i<7;i++){
      timber.box(entry,s*(.26+i*.77),0,-2.94,.704,12.77,.097,0xa13321,3);
      for(let j=0;j<10;j++){
        const y=1.19+j*1.15;
        if(j>7&&i>4)continue;
        metal.pole(entry(s*(.38+i*.76),y,-2.85),entry(s*(.38+i*.76),y,-2.704),.11,.032,gold,8);
      }
    }
    metal.box(entry,s*.096,0,-2.82,.15,12.19,.13,brass);
    for(const y of [.16,6.49,10.97])metal.box(entry,s*2.72,y,-2.8,5.37,.21,.17,ink);
    const at=a=>entry(s*1.27+.45*cos(a),3.95+.46*sin(a),-2.51);
    for(let j=0;j<14;j++)metal.pole(at(2*PI*j/14),at(2*PI*(j+1)/14),.092,.092,gold,7);
    metal.pole(entry(s*1.27,4.42,-2.85),entry(s*1.27,4.42,-2.42),.63,.2,brass,10);
    timber.box(entry,s*8.6,0,.07,.58,17.84,.66,ink);
    standard(entry,s*7.3,15.96,.56,1.02);
    for(const y of [4.63,12.36]){
      timber.box(entry,s*8.6,y+.91,1.02,.22,.21,2.3,ink);
      lantern(entry,s*8.6,y,1.84,1.31);
    }
    lantern(entry,s*4.45,6.73,-1.4,1.2);
    for(const j of [0,1]){
      const p=frame(s*15.53,0,20.57,PI*j);
      if(!j){
        stone.box(p,0,-.13,0,19.22,5.29,2.46,0xcbc7bc,5);
        stone.box(p,0,-.1,3.06,19.22,3.29,3.76,flint,3.2);
        eaves(p,5.55,9.88,1.76,.99,false);
      }
      for(const y of [1.02,4.67,5.03])timber.box(p,0,y,1.24,19.3,.18,.23,0x472f27);
      for(let i=-2;i<=2;i++){
        timber.box(p,i*4.32,.03,1.215,.31,5.2,.19,lacquer);
        if(!j)continue;
        stone.box(p,i*4.32,0,1.28,.44,1.08,.33,flint);
        if(i<2){
          stone.quad(p(i*4.32+.35,1.52,1.245),p(i*4.32+3.96,1.52,1.245),
            p(i*4.32+3.96,4.19,1.245),p(i*4.32+.35,4.19,1.245),0x525665,1,1);
          pengSeal(metal,(x,y,z)=>p(i*4.32+2.15+x,y+2.89,1.26+z*.44),.74,true);
        }
        if(i%2)lantern(p,i*4.32,4.1,1.93,.81);
      }
    }
    stone.box(world,15.5*s,2.99,25.48,19.26,.22,.19,0x949ba3,3);
    for(let k=0;k<=3;k++){
      const x=s*(7.38+4.07*k);
      timber.box(world,x,0,25.49,.37,3.13,.35,0x4a3830);
      for(const y of [.34,2.67])metal.box(world,x,y,25.49,.42,.12,.42,brass);
      if(k<3){
        const u=x+s*2.035;
        stone.box(world,u,.43,25.524,3.24,2.14,.06,0x798594,3.2);
        for(const y of [.38,2.59])metal.box(world,u,y,25.574,3.46,.06,.054,brass);
        pengSeal(metal,(a,b,d)=>world(u+a,1.5+b,25.59+d*.38),.57,true);
      }
    }
    lantern(world,s*18.77,5.23,24.6,.79);
    timber.box(world,s*18.77,6.04,23.03,.16,.19,3.51,0x7c3f26,2.5);
    metal.pole(world(s*18.77,5.11,21.71),world(s*18.77,6.11,23.66),.076,.076,brass,7);
  }
  board(entry,15.33,.29,5.78,'飛鵬堡');
  eaves(entry,17.6,10.2,2.55,1.71,false);
  pavilion(-.03,26.1,44,PI,7.07,3.6,2);
  rampart(entry,20.44);
  for(const s of sides){
    rampart(frame(s*17.6,0,52.67,PI),15.1);
    rampart(frame(s*10.16,0,46.32,s*PI/2),12.74);
    const yaw=-s*PI/2;
    rampart(frame(s*25.16,0,25.9,yaw),53.68);
    for(const z of [6.99,44.59]){
      const p=frame(s*25.13,0,z,yaw);
      timber.box(p,0,4.36,.27,5.17,.21,.93,ink);
      eaves(p,4.71,2.79,1.35,.66,false);
      for(const sign of sides)lantern(p,sign*2.16,4.01,.74,.57);
    }
    for(const z of [1.52,12.84,28.76,38.07,50.48]){
      const p=frame(s*25.14,0,z,yaw);
      // The camera slides against the east wall behind the story spawn.
      // Start its pilaster on a high corbel clear of the spring arm.
      const foot=z===38.07?6.49:0;
      stone.box(p,0,foot,.05,1.28,25.83-foot,.46,0x909ca5,4);
      for(const y of [1.36,6.49,11.93,17.09,24.62])if(y>=foot)stone.box(p,0,y,.18,1.75,.43,.54,0x47576a,2);
      if(z!==28.76){
        const y=z===38.07?7.87:4.61;
        timber.box(p,0,y+.95,.64,.19,.19,1.64,0x653328);
        lantern(p,0,y,1.25,1.02);
      }
    }
    for(const z of [7,20,34,44.6])standard(frame(s*25.14,0,z,yaw),0,17.26,.4,1.17);
    for(const z of [5,45])pavilion(s*28.24,26.06,z,yaw,4.53,3.11,1);
  }
  for(const [x,z,a,w] of [[-40.36,-17.64,PI/2,33.4],[-32.54,-1,PI,15],[-32.5,-34.4,0,15],
      [-24.74,-42.8,PI/2,16.86],[21.32,-51.3,0,92.1],[67.22,-33.3,-PI/2,36],
      [55.23,-15.3,PI,24],[34.16,-8.5,PI,18.09],[43.2,-11.9,-PI/2,6.8],[25.2,-5,-PI/2,6.9]]){
    rampart(frame(x,0,z,a),w,false);
  }
  pavilion(-19.63,26.15,-54.5,0,5.16,3.93,2);
  pavilion(59.25,26.14,-53.8,0,4.7,3.5,1);
  for(const x of [-16,-5,8,21,36,61])standard(frame(x,0,-51.27,0),0,24.57,.45,1.41);
  for(const z of [-24,-8])standard(frame(-40.32,0,z,PI/2),0,23.6,.44,1.57);

  for(const o of nodes){
    if(!/^visi(05|06|13|16)$/.test(o.name))continue;
    const {min,max}=o.geometry.boundingBox;
    const rise=max.y-min.y,width=max.x-min.x,run=max.z-min.z;
    const n=Math.round(rise/.266),north=o.name==='visi05';
    const p=frame((max.x+min.x)/2,min.y,north?min.z:max.z,north?PI:0);
    // Centre the risers on the continuous slope. WP30 is just in front
    // of the first step and the starting guard stance needs toe clearance.
    const step=run/n,lead=step*(run>8?.74:.5);
    stone.box(p,0,-.18,-lead*.5,width,.178,lead+.01,0x8997a6,2.68);
    for(let i=0;i<n;i++){
      const front=lead+i*step,d=Math.min(step,run-front),h=rise*(i+1)/n;
      stone.box(p,0,-.14,-front-d*.5,width,h+.14,d+.004,0xb2b7be,2.68);
      if(!low)metal.box(p,0,h-.048,-front,width,.03,.04,0xa88e66);
    }
    for(const s of sides){
      const u=s*(width*.5-.21);
      stone.pole(p(u,.027,-lead),p(u,rise+.045,-run),.24,.24,0x9fa5ac,6);
      metal.pole(p(u,.25,-lead),p(u,rise+.267,-run),.031,.031,gold,5);
    }
  }
  // Engraved brass compass flush with the top of the raised fighting court.
  const circle=(r,a)=>V(r*cos(a),1.668,-2.97+r*sin(a));
  for(const [r,w] of [[2.94,.052],[3.14,.102],[5.91,.047],[6.09,.11],[6.72,.082],[6.89,.025],[7.38,.037]]){
    const n=low?72:144;
    for(let i=0;i<n;i++){
      const a=2*PI*i/n,b=a+2*PI/n;
      inlay.quad(circle(r,a),circle(r+w,a),circle(r+w,b),circle(r,b),gold);
    }
  }
  for(let i=0;i<72;i++){
    const a=PI*i/36,b=a+.043;
    inlay.quad(circle(6.21,a),circle(6.21,b),circle(6.64,b+.028),circle(6.64,a+.022),brass);
    if(i%3===0){
      const r=i%9===0?5:5.49;
      inlay.quad(circle(5.82,a-.073),circle(r,a),circle(5.82,a+.073),circle(5.65,a),gold);
    }
  }
  pengSeal(inlay,(x,y,z)=>V(x,1.675+z*.055,-2.97-y),2.61,low);
  for(const s of sides){
    for(const x of [6.12,6.32])metal.box(world,x*s,.007,31.63,.068,.017,15.95,brass);
    for(const x of [8.66,8.94])metal.box(world,x*s,1.655,-2.97,.06,.015,26.84,brass);
    for(const z of [10.62,-16.52]){
      stone.box(world,7.25*s,1.654,z,4.52,.016,.13,0xd2c9aa);
      stone.box(world,7.25*s,.47,z+Math.sign(z)*.56,4.52,.49,.11,flint,2);
    }
  }

  const standardMat=(map,params={})=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,
    roughness:.72,...(!low&&map?{bumpMap:map,bumpScale:.07}:{}),...params});
  for(const [b,name,material] of [
    [stone,'城垣石阶',standardMat(assets.slate)],
    [roof,'鸱吻瓦脊',standardMat(assets.roof,{roughness:.44})],
    [timber,'朱梁斗拱',standardMat(assets.wood)],
    [metal,'错金铜饰',standardMat(null,{roughness:.39,metalness:.18})],
    [silk,'绛罗战旗',standardMat(assets.paper)],
    [inlay,'金鹏校场',standardMat(null,{roughness:.32,metalness:.23,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})],
    [lamp,'宫灯',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map:assets.paper,toneMapped:false})]
  ]){
    const mesh=b.mesh('飞鹏堡 · '+name,material);
    mesh.castShadow=b!==inlay&&b!==lamp;mesh.receiveShadow=b!==lamp;parent.add(mesh);
  }
  return lights;
}
