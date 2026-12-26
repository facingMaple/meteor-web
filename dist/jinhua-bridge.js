import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';

// Work in bridge metres. X runs along the deck towards the south-east gate.
const P=(u,y,v)=>new T.Vector3((u-v)*Math.SQRT1_2,y,(u+v)*Math.SQRT1_2);
const C=53.36;

// Two carp around the moon. This is a material mask, so the inlay stays
// on the individual voussoirs during the original rigid fracture sequence.
function carp(low){
  if(typeof document==='undefined')return new T.Texture();
  const c=document.createElement('canvas');c.width=c.height=low?512:1536;
  const g=c.getContext('2d');
  g.scale(c.width/1024,c.height/1024);g.translate(512,512);
  const ink='#000',brass='#f00',bronze='#900',jade='#0f0';
  const path=(d,a,width=0)=>{
    const p=new Path2D(d);
    if(width){g.strokeStyle=a;g.lineWidth=width;g.stroke(p);}
    else{g.fillStyle=a;g.fill(p);}
  };
  function ring(r,w,color,x=0,y=0){
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);
    if(w){g.strokeStyle=color;g.lineWidth=w;g.stroke();}
    else{g.fillStyle=color;g.fill();}
  }
  g.fillStyle=ink;g.fillRect(-512,-512,1024,1024);
  for(const r of [470,448,394,373,84,58])ring(r,5,brass);
  for(let i=0;i<24;i++){
    g.save();g.rotate(i*Math.PI/12);
    path('M-52 -417L-29 -437L0 -415L29 -437L52 -417L25 -409L0 -400L-25 -409Z',bronze);
    path('M-51 -421L-29 -431L0 -411L29 -431L51 -421',brass,5);
    if(i%3===0){
      path('M-24 -456L0 -497L24 -456L0 -427Z',brass);
      path('M-13 -456L0 -483L13 -456L0 -436Z',jade);
    }g.restore();
  }
  for(let i=0;i<2;i++){
    g.rotate(Math.PI);
    const body='M-212 -84C-265 -125 -263 -229 -170 -271C-58 -320 98 -268 152 -133Q191 -39 230 -67Q258 -81 307 -139Q309 -77 252 -30Q302 -20 334 27C299 40 214 29 166 -17C97 -84 64 -160 -42 -114Q-157 -37 -212 -84Z';
    path(body,i===0?jade:bronze);path(body,brass,7);
    path('M-162 -272C-128 -240 -62 -176 -100 -85M-199 -256Q-106 -176 -145 -70M-103 -287Q84 -288 150 -91M-199 -143Q-225 -112 -254 -126Q-308 -154 -285 -201M-184 -122Q-178 -35 -254 -48Q-305 -48 -301 -87',brass,5);
    path('M-96 -131Q-122 -72 -32 -65Q-19 -123 4 -127M-134 -282Q-109 -340 -26 -328Q-60 -313 -55 -289M93 -214Q115 -250 166 -243L130 -172Z',brass);
    ring(18,0,brass,-176,-186);ring(9,0,ink,-176,-186);
    for(let j=0;j<8;j++){
      g.save();g.translate(-40,-190);g.rotate(j*.174);g.translate(40,190);
      path('M-55 -261Q-20 -235 -55 -219Q-22 -194 -55 -181Q-24 -157 -55 -147',brass,3);
      g.restore();
    }
    path('M196 -24Q248 -31 290 -89M202 -16Q261 14 300 14M-316 -145Q-264 -359 8 -352M-324 -105Q-288 -302 -119 -341M-351 -85Q-357 -182 -296 -197',brass,4);
  }
  for(let i=0;i<8;i++){g.rotate(Math.PI/4);path('M0 -52Q30 -17 0 -6Q-30 -17 0 -52Z',brass);}
  const map=new T.CanvasTexture(c);map.anisotropy=low?2:8;
  return map;
}

function deckMaterial(assets,low,reflection){
  const m=new T.MeshStandardMaterial({name:'金华 · 双鱼衔月',side:T.DoubleSide});
  m.carp=carp(low);
  m.customProgramCacheKey=()=>'jinhua-bridge-wet-stone';
  m.onBeforeCompile=s=>{
    for(const [key,value] of Object.entries({carpMask:m.carp,riverSlab:assets.slate,riverRock:assets.brick,riverStain:assets.grain,riverHills:assets.peaks}))s.uniforms[key]={value};
    // Share the street mirror. Its owner also switches out the sampler
    // during the reflected pass, so the bridge cannot read its own target.
    s.uniforms.rainMap=reflection.rainMap??{value:assets.peaks};
    s.uniforms.rainView=reflection.rainView??{value:new T.Matrix4()};
    s.uniforms.reflectGain=reflection.reflectGain??{value:0};
    const d='varying vec3 archSite,faceUV;\n';
    s.vertexShader='attribute vec3 stoneUV;\n'+d+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\narchSite=position;faceUV=stoneUV;');
    s.fragmentShader=d+'uniform sampler2D carpMask,riverSlab,riverRock,riverStain,riverHills,rainMap;uniform mat4 rainView;uniform float reflectGain;\n'+s.fragmentShader
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec2 lane=faceUV.xy;
        float grain=texture2D(riverStain,lane*.147).r;
        float grit=texture2D(riverStain,lane*.77).r;
        float worn=.33+.82*grain+.34*grit;
        float chisel, joint=0., inlay=0., sheen=0.;
        float lantern=0.;
        if(faceUV.z>.5){
          vec3 slab=texture2D(riverSlab,lane*.132).rgb;
          joint=smoothstep(.019,.083,slab.r);
          vec2 disk=vec2(lane.x-46.8,lane.y)/6.3;
          vec2 koi=texture2D(carpMask,.5+disk*.5).rg;
          float inside=1.-smoothstep(.91,.939,length(disk));
          float dist=abs(lane.y);
          float stripe=min(abs(dist-5.28),abs(dist-5.66));
          float trim=1.-smoothstep(.018,.048+fwidth(dist),stripe);
          float margin=1.-smoothstep(.2,.23,abs(dist-5.47));
          slab*=mix(vec3(1.14,1.04,.98),vec3(.29,.51,.53),max(inside,margin));
          inlay=max(trim*(1.-inside),koi.r)*(.37+.63*joint);
          slab=mix(slab,vec3(.029,.172,.153),koi.g*.68);
          slab=mix(slab,vec3(.69,.381,.128),inlay);
          diffuseColor.rgb=slab*worn;
          chisel=.041*slab.r+.024*joint+.002*inlay;
          sheen=smoothstep(.128,.421,grain);
        }else if(faceUV.z<-.5){
          // The barrel is laid in staggered stone courses. Three transverse
          // ribs have a paired bronze edge and a band of lozenge carvings.
          float span=abs(lane.x);
          float rib=min(span,abs(span-14.85));
          float aa=min(.15,max(fwidth(lane.x),fwidth(lane.y)));
          vec2 unit=vec2(2.12,1.06);
          vec2 cell=lane/unit+.5;
          cell.x+=.5*mod(floor(cell.y),2.);
          vec2 edge=(.5-abs(fract(cell)-.5))*unit;
          float cut=min(edge.x,edge.y)+.042*(grain-.33)+.029*(grit-.33);
          float stone=smoothstep(.004,.044+aa,cut);
          float course=fract(dot(floor(cell),vec2(.367,.821)));
          float trim=1.-smoothstep(.4,.46+aa,rib);
          float line=abs(abs(rib-.31)-.045);
          float fret=abs(rib+abs(fract(lane.y/.53+.5)-.5)*.53-.211);
          float brass=1.-smoothstep(.012,.028+aa,min(line,fret));
          brass*=1.-smoothstep(.03,.14,aa);
          vec3 ashlar=vec3(.17,.195,.204)*(.80+.31*course)*(.42+.58*stone);
          vec3 band=mix(vec3(.048,.098,.094),vec3(.56,.33,.117),brass);
          vec3 block=mix(ashlar,band*(.65+.35*stone),trim);
          float opening=smoothstep(5.,16.,span);
          float damp=smoothstep(-15.3,-10.9,archSite.y+grain);
          block*=mix(vec3(.33,.56,.48),vec3(1.),damp)*(.67+.45*opening);
          diffuseColor.rgb=block*worn;
          chisel=.012*stone+.025*trim+.005*brass;
          vec3 delta=vec3((archSite.x+archSite.z)*.70710678-7.92,archSite.y+9.5,span-7.41);
          float d2=dot(delta,delta);
          lantern=max(0.,1.-d2/16.)/(1.+.9*d2);
        }else{
          vec3 block=texture2D(riverRock,lane/vec2(7.,5.)).rgb;
          block*=mix(vec3(.52,.64,.64),vec3(1.34,1.36,1.42),smoothstep(-15.,-2.,archSite.y+grain));
          diffuseColor.rgb=block*worn;
          chisel=.097*block.r;
        }
        chisel+=.018*grit;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 da=dFdx(-vViewPosition),db=dFdy(-vViewPosition);
        vec3 ta=cross(db,normal),tb=cross(normal,da);
        float det=dot(da,ta);
        normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(dFdx(chisel)*ta+dFdy(chisel)*tb));
        roughnessFactor=.82-.39*sheen-.12*inlay;
      `)
      .replace('#include <opaque_fragment>',`
        if(faceUV.z>.5){
        vec3 viewDir=normalize(vViewPosition);
        vec3 skyDir=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
        vec3 sky=texture2D(riverHills,vec2(.5+.46*skyDir.x,.29+.61*skyDir.y)).rgb;
        float edge=pow(clamp(1.-dot(viewDir,normal),0.,1.),3.);
        vec3 mirror=sky*.44;
        if(reflectGain>.5){
          vec4 clipPos=rainView*vec4(archSite,1.);
          vec2 screenUV=clipPos.xy/max(.001,clipPos.w)*.5+.5;
          vec2 jitter=(vec2(grain,grit)-.32)*.019;
          vec3 rainSample=texture2D(rainMap,screenUV+jitter).rgb;
          float fade=smoothstep(.41,.51,max(abs(screenUV.x-.5),abs(screenUV.y-.5)));
          mirror=mix(rainSample,mirror,fade);
        }
        outgoingLight+=min(mirror,vec3(1.6))*(.103+.55*edge)*sheen*joint;
        outgoingLight+=inlay*vec3(.19,.087,.021)*worn;
        }else{
          outgoingLight+=diffuseColor.rgb*vec3(3.96,1.36,.32)*lantern;
        }
        #include <opaque_fragment>
      `);
  };
  return m;
}

// Keep the contact geometry and its rigid tracks untouched. A child using
// the inverse rest transform follows the same pose, down to each fragment.
function fit(mesh,anchor){
  if(anchor){
    mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(anchor.matrixWorld).invert();
    anchor.add(mesh);
  }
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
function masonry(parent,contact,material,animated){
  const g=contact.geometry.toNonIndexed();
  for(const key of Object.keys(g.attributes))if(key!=='position')g.deleteAttribute(key);
  if(animated)g.applyMatrix4(contact.matrixWorld);
  g.computeVertexNormals();
  // Unroll both barrel vaults in the rest pose. The last component selects
  // deck, façade or soffit per triangle, including on detached fragments.
  const {position:p,normal:n}=g.attributes;
  const coords=new Float32Array(3*p.count),k=Math.SQRT1_2;
  const along=i=>(p.getX(i)+p.getZ(i))*k;
  for(let t=0;t<p.count;t+=3){
    const a=(n.getX(t)+n.getZ(t))*k,b=(n.getZ(t)-n.getX(t))*k;
    const mid=(along(t)+along(t+1)+along(t+2))/3;
    const center=mid<31.3?16.46:46.16;
    const top=n.getY(t)>.999&&p.getY(t)>.067;
    const vault=Math.abs(b)<.1&&Math.max(p.getY(t),p.getY(t+1),p.getY(t+2))<0&&
      Math.abs(mid-center)<10.1&&a*(mid-center)<=0;
    for(let i=t;i<t+3;i++){
      const u=along(i),v=(p.getZ(i)-p.getX(i))*k-C,y=p.getY(i);
      if(top)coords.set([u,v,1],3*i);
      else if(vault){
        const du=u-center,rise=y+13.13,theta=Math.atan2(du,Math.max(0,rise));
        const arc=9.66*theta-Math.sign(du)*Math.min(0,rise);
        coords.set([v,arc,-1],3*i);
        if(rise>0)n.setXYZ(i,-Math.sin(theta)*k,-Math.cos(theta),-Math.sin(theta)*k);
      }else if(Math.abs(n.getY(t))>Math.max(Math.abs(a),Math.abs(b)))coords.set([u,v,0],3*i);
      else coords.set([Math.abs(a)>Math.abs(b)?v:u,y,0],3*i);
    }
  }
  g.setAttribute('stoneUV',new T.BufferAttribute(coords,3));
  const body=new T.Mesh(g,material);
  body.name='双溪桥 · '+contact.name;
  if(animated)fit(body,contact);
  else parent.add(fit(body));
}

function rail(parent,assets,lights,low,from,to,v,intervals,anchor){
  const stone=new Batch(),metal=new Batch(),fire=new Batch();
  const grid=anchor?0x78837e:0x80877a,brass=0xb98946,dark=0x423d35;
  const s=v>C?1:-1,span=(to-from)/intervals;
  const x=(from+to)*.5;
  for(const [y,w,h,c]of [[.07,.71,.21,grid],[1.09,.33,.143,0x9da59f]]){
    stone.box(P,x,y,v,to-from+.1,h,w,c,3.7);
  }
  metal.box(P,x,1.22,v,to-from+.1,.042,.271,brass);
  stone.box(P,x,-.32,v+s*.45,to-from+.3,.37,.53,0x94a49b,4);
  for(let i=0;i<=intervals;i++){
    const u=from+span*i;
    for(const [y,w,h,c]of [[.22,.62,.17,0xd1cec3],[.39,.443,.88,0xa5b2b4],[1.27,.57,.168,0xcdcdbd],[1.43,.438,.159,0xbebbae]])stone.box(P,u,y,v,w,h,w,c,2.11);
    metal.box(P,u,1.34,v,.59,.05,.59,brass);
    if(!anchor && (i===0||i===intervals)){
      // Twin bronze lantern standards, with the tall parts outboard of
      // the railing. They frame the passage without closing the deck.
      const z=v+s*.83;
      for(const [y,w,h] of [[.02,1.48,.24],[.26,1.22,.24],[.5,.96,1.56],[2.06,1.16,.15]])stone.box(P,u,y,z,w,h,w,0xc0bbb2,3);
      const rod=(a,b,r,t,c)=>metal.pole(P(u,a,z),P(u,b,z),r,t,c,8);
      rod(2.21,5.96,.217,.137,dark);
      for(const y of [2.21,2.35,4.87,5.77])rod(y,y+.103,.258,.258,brass);
      rod(5.97,6.17,.39,.89,dark);rod(6.17,6.24,.89,.78,brass);
      fire.pole(P(u,6.22,z),P(u,7.52,z),.563,.73,0xffad48,8);
      for(let j=0;j<8;j++){
        const q=j*Math.PI/4,a=Math.cos(q),b=Math.sin(q);
        metal.pole(P(u+a*.56,6.21,z+b*.56),P(u+a*.74,7.54,z+b*.74),.045,.052,dark,4);
      }
      rod(7.52,7.63,.89,1.08,brass);rod(7.63,8.25,1.108,.21,dark);
      rod(8.25,8.71,.21,.01,brass);
      lights.push(P(u,6.9,z));
    }else{
      metal.pole(P(u,1.58,v),P(u,1.8,v),.26,.114,brass,8);
      if(i%3===0)fire.pole(P(u,1.599,v),P(u,1.74,v),.275,.188,0xffb054,8);
    }
    if(i===intervals)break;
    const a=u+span*.5;
    for(const sign of [-1,1]){
      const side=a+sign*(span*.5-.29);
      metal.box(P,side,.26,v,.088,.88,.14,dark);
      metal.pole(P(a,.719,v),P(side,1.07,v),.064,.064,dark,4);
      metal.pole(P(a,.719,v),P(side,.339,v),.064,.064,dark,4);
      if(!low){
        metal.pole(P(a,.316,v),P(a+.423*sign,.719,v),.043,.043,brass,4);
        metal.pole(P(a,1.09,v),P(a+.423*sign,.719,v),.043,.043,brass,4);
      }
    }
    metal.box(P,a,.36,v,.15,.697,.15,dark);
  }
  for(const [b,m,key]of [[stone,assets.stone,'望柱'],[metal,assets.metal,'铜花栏'],[fire,assets.fire,'渔灯']]){
    if(!b.pos.length)continue;
    const mesh=fit(b.mesh('双溪桥 · '+key,m),anchor);
    if(!anchor)parent.add(mesh);
  }
}

function garland(parent,finish,lights,low){
  const cord=new Batch(),silk=new Batch();
  // Span the two fixed lamp standards, never either of the two moving
  // sections. A clear middle leaves the skyline visible down the axis.
  const top=v=>P(14.96,6.68+1.32*(v/16.32)**2,C+v);
  for(let i=-16;i<16;i++)cord.pole(top(i*1.02),top((i+1)*1.02),.038,.038,0x503320,5);
  for(const v of [-13,-8,-3,3,8,13]){
    const start=top(v);
    const at=h=>start.clone().add(new T.Vector3(0,h,0));
    const n=low?8:14;
    cord.pole(start,at(-.31),.035,.036,0xb37734,5);
    for(const y of [-.31,-1.32]){
      cord.pole(at(y),at(y+.107),.276,.276,0x8e2717,n);
      cord.pole(at(y),at(y+.04),.294,.294,0xf4b459,n);
    }
    const profile=[.22,.399,.487,.517,.487,.399,.22];
    for(let i=0;i<6;i++){
      const a=i/6,b=(i+1)/6;
      silk.pole(at(-1.22+.91*a),at(-1.22+.91*b),profile[i],profile[i+1],0xffffff,n,[a,b]);
    }
    cord.pole(at(-1.46),at(-1.32),.063,.112,0xe2a349,7);
    cord.pole(at(-1.69),at(-1.455),.109,.058,0xc23d25,7);
    lights.push(at(-.745));
  }
  const glow=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false});
  glow.onBeforeCompile=s=>{
    const uv='varying vec2 weave;\n';
    s.vertexShader=uv+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nweave=uv;');
    s.fragmentShader=uv+s.fragmentShader.replace('#include <color_fragment>',`
      float light=pow(max(.0,sin(weave.y*3.14159)),2.25);
      float paper=.674+.326*smoothstep(.007,.091,min(weave.x,1.-weave.x));
      diffuseColor.rgb=mix(vec3(.78,.028,.004),vec3(1.27,.336,.031),light)
                      *paper*(.95+.05*cos(weave.y*111.));
    `);
  };
  parent.add(cord.mesh('双溪桥 · 铜铃灯索',finish.metal),silk.mesh('双溪桥 · 六盏明灯',glow));
}

// The two bridge rewards are carried by the item root, so their activation,
// pickup radius, spin and respawn remain under the mission's control.
function ritualVessels(props,clock,low){
  const ding=new Batch(),ember=new Batch();
  const gold=0xe7b561,copper=0x967049,green=0x30655d,black=0x222f31;
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const p=(x,y,z)=>new T.Vector3(x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a));
    const box=(x,y,z,w,h,d,t)=>ding.box(p,x,y,z,w,h,d,t);
    // Hollow taper, foot, key-pattern frieze and stepped bail handles.
    ding.quad(p(-4.68,2.4,4.68),p(4.68,2.4,4.68),p(5.61,8.8,5.61),p(-5.61,8.8,5.61),green);
    ding.quad(p(-4.4,8.6,4.4),p(4.4,8.6,4.4),p(4,3,4),p(-4,3,4),black);
    box(0,2.13,4.52,9.9,.7,.86,copper);
    box(0,2.78,4.83,9.9,.21,.39,gold);
    box(0,8.36,5.17,11.69,.72,1.72,copper);
    box(0,8.82,5.2,11.96,.33,1.58,gold);
    box(0,7.94,5.55,11.35,.25,.43,gold);
    box(0,7.04,5.47,11.26,.18,.35,copper);
    for(let j=-4;j<=4;j++)box(j*1.18,7.39,5.64,.27,.28,.25,gold);
    for(const d of [-1,1]){
      const q=(x,y)=>p(x*d,y,4.69+.145*(y-2.4)+.12);
      for(const [x,y,u,v] of [[0,3,2.7,5],[2.7,5,0,6.9],[2.4,3.1,3.63,4.6],[3.63,4.6,3.63,6.58],[3.63,6.58,2.31,6.58]]){
        ding.pole(q(x,y),q(u,v),.156,.156,gold,low?4:6);
      }
      if(i%2===0)box(2.36*d,8.86,5.24,.61,2.36,.97,copper);
    }
    if(i%2===0)box(0,10.94,5.24,5.32,.59,1.01,gold);
    ding.pole(p(4.04,.03,4.04),p(3.72,2.47,3.72),.54,.86,copper,8);
    ding.pole(p(4.04,.12,4.04),p(4.04,.43,4.04),.67,.67,gold,8);
    ding.pole(p(0,5,5),p(0,5,5.49),1.38,1.1,gold,8);
    ember.pole(p(0,5,5.47),p(0,5,5.68),.95,.97,0xffbd54,8);
    ember.quad(p(0,5,5.69),p(-.91,5,5.69),p(0,5.91,5.69),p(.91,5,5.69),0xffc052);
    ember.quad(p(0,5,5.69),p(-.91,5,5.69),p(0,4.09,5.69),p(.91,5,5.69),0xffc052);
    ember.quad(p(0,7.45,0),p(4.6,7.45,4.6),p(-4.6,7.45,4.6),p(0,7.45,0),0xff8632);
  }
  const bronze=ding.mesh('双溪桥 · 盘螭方鼎',new T.MeshStandardMaterial({
    vertexColors:true,metalness:.24,roughness:.37,side:T.DoubleSide
  }));
  const light=ember.mesh('鼎火',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  light.material.onBeforeCompile=s=>{
    s.uniforms.jinTime=clock;
    s.fragmentShader='uniform float jinTime;\n'+s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb*=1.05+.27*sin(jinTime*3.6);');
  };
  const rewards=[];
  for(const id of ['d_itbridge01','d_itbridge02']){
    const source=props.instances.get(id)?.model;
    if(!source)continue;
    for(const child of source.children){
      for(const material of Array.isArray(child.material)?child.material:[child.material])if(material)material.visible=false;
    }
    const meshes=[bronze,light].map(template=>{
      const m=template.clone();
      m.material=template.material.clone();
      m.material.onBeforeCompile=template.material.onBeforeCompile;
      m.material.transparent=true;
      return m;
    });
    source.add(...meshes);
    rewards.push({meshes,position:source.parent.position});
  }
  // A floating pickup can sit directly between the third-person camera
  // and the fighter. Fade only its replacement meshes, never the item.
  return camera=>{
    for(const {meshes,position} of rewards){
      const opacity=camera?.position?T.MathUtils.smoothstep(camera.position.distanceTo(position),4.4,5.82):1;
      for(const m of meshes){
        m.visible=opacity>0;
        m.material.opacity=opacity;
        m.material.depthWrite=opacity>.96;
      }
    }
  };
}

export function jinhuaBridge(parent,nodes,assets,lights,low,props,reflection,clock){
  const update=ritualVessels(props,clock,low);
  const deck=deckMaterial(assets,low,reflection);
  const finish={
    stone:new T.MeshStandardMaterial({map:assets.grain,bumpMap:assets.grain,bumpScale:.17,side:T.DoubleSide,vertexColors:true,roughness:.73}),
    metal:new T.MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.41,side:T.DoubleSide}),
    fire:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide})
  };
  masonry(parent,nodes.find(n=>n.name==='bridge03'),deck,false);
  for(const side of [1,-1])rail(parent,finish,lights,low,-6.54,14.96,C+side*15.49,9);
  garland(parent,finish,lights,low);
  const rails={bridge0111:[39.1,60.55,-1,9],bridge0112:[38.95,60.4,1,9],bridge0201:[17.47,36.64,-1,8],bridge0202:[17.32,36.49,1,8]};
  for(const id of ['d_bridge01','d_bridge02']){
    const o=props.instances.get(id);
    if(!o)continue;
    o.root.updateWorldMatrix(true,true);
    for(const fragment of o.model.children){
      if(!fragment.isMesh)continue;
      for(const m of Array.isArray(fragment.material)?fragment.material:[fragment.material])m.visible=false;
      const r=rails[fragment.name];
      if(r)rail(parent,finish,lights,low,r[0],r[1],C+r[2]*15.49,r[3],fragment);
      else masonry(parent,fragment,deck,true);
    }
  }
  return update;
}
