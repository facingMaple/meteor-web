import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';
import {jinhuaBridge} from './jinhua-bridge.js';

const Y=-15.4226;
const xyz=(x,y,z)=>new T.Vector3(x,y,z);
const east=(u,h,v)=>xyz(u,h,34.19+v);
const south=(u,h,v)=>xyz(-42.78+v,h,u);
const lamps=[[-42.67,73.4],[-42.67,101.2],[-42.67,129],[-42.67,161],
             [3,34.17],[30.75,34.17],[58.65,34.17],[86.35,34.17]];

// The channel follows two perpendicular quays. Evaluate ripples in city
// space so the reflection doesn't turn a corner at the texture seam.
function water(guide,assets,clock,low){
  const g=guide.geometry.toNonIndexed();
  const material=new T.ShaderMaterial({
    uniforms:{
      riverTime:clock,ridge:{value:assets.peaks},ripples:{value:assets.grain},
      quays:{value:lamps.map(([x,z])=>new T.Vector2(x,z))}
    },
    side:T.DoubleSide,fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 positionW;
      void main(){
        positionW=position;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 positionW;
      uniform float riverTime;
      uniform sampler2D ridge,ripples;
      uniform vec2 quays[8];

      void main(){
        vec2 p=positionW.xz;
        vec3 eye=normalize(cameraPosition-positionW);
        float t=riverTime;
        vec2 a=p*vec2(.092,.22)+vec2(.035,-.12)*t;
        vec2 b=vec2(p.y-.37*p.x,p.x+.51*p.y)*vec2(.11,.39)+vec2(.016,.15)*t;
        float f=texture2D(ripples,a).r;
        float h=texture2D(ripples,b).r;
        float m=texture2D(ripples,.032*p+.009*t).r;
        vec2 wind=vec2(f-h,.34-f-h);
        wind+=.14*vec2(sin(2.8*p.x+1.68*p.y-1.55*t+h*7.),cos(6.2*p.y+.49*p.x-2.55*t+f*7.));
        ${low?'':'wind+=.35*vec2(texture2D(ripples,b*3.+a).r-.22,.18-texture2D(ripples,a*3.-b).r);'}
        vec3 n=normalize(vec3(.266*wind.x,1.,.196*wind.y));
        vec3 r=reflect(-eye,n);
        vec3 sun=normalize(vec3(-.82,.55,-.58));
        float fres=pow(1.-clamp(dot(eye,n),0.,1.),3.);
        float glitter=pow(max(0.,dot(r,sun)),84.);
        vec3 sky=texture2D(ridge,vec2(.52+.42*r.x,.42+.57*r.y)).rgb;
        float v=(p.y-p.x)*.70710678;
        float bank=max(.0,min(min(p.x+42.73,p.y-34.17),min(-1.45-p.x,40.98)));
        if(p.y<75.3&&p.x>-1.45)bank=min(p.y-34.18,75.3-p.y);
        if(p.x<10.&&p.y<86.)bank=min(p.y-34.18,p.x+42.7);
        float shallows=smoothstep(.0,8.,bank+.58*m);
        float shade=smoothstep(13.8,27.,abs(v-54.)+m*2.);
        vec3 current=mix(vec3(.024,.064,.062),vec3(.029,.173,.158),shallows);
        current*=vec3(.86,.86,.91)+.74*m;
        vec3 reflection=mix(vec3(.08,.129,.135),sky,clamp(.26+.96*r.y,.0,1.));
        vec3 waterColor=mix(current,reflection,.27+.71*fres);
        waterColor+=vec3(1.,.52,.13)*(1.45*glitter+.23*pow(max(0.,dot(r,sun)),13.));
        waterColor*=.46+.54*shade;
        float crest=(1.-smoothstep(.02,.53,bank+.4*wind.x))*(.13+.33*h);
        waterColor+=vec3(.21,.39,.37)*crest;
        float fire=0.;
        for(int i=0;i<8;i++){
          vec3 d=vec3(quays[i].x,quays[i].y,0.);
          float height=i==3||i==7?16.4:5.06;
          vec3 toward=vec3(d.x-p.x,height,d.y-p.y);
          float inv=inversesqrt(dot(toward,toward));
          float spec=clamp(dot(r,toward)*inv,0.,1.);
          fire+=pow(spec,112.)*min(.76,6.*inv);
        }
        waterColor+=vec3(1.57,.534,.081)*fire*(.4+f+h);
        gl_FragColor=vec4(waterColor,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  Object.assign(material.uniforms,T.UniformsUtils.clone(T.UniformsLib.fog));
  const surface=new T.Mesh(g,material);
  surface.name='婺江 · 暮潮碎金';surface.renderOrder=800;
  return surface;
}

// The flood wall and the playable path share a contact mesh, but need
// different stone, UVs and roughness. Keep all ramps at their physical height.
function wharf(guide,assets,contact){
  const g=guide.geometry.toNonIndexed();
  g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({side:T.DoubleSide});
  m.customProgramCacheKey=()=>'jinhua-wet-quay';
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{quayBlock:{value:assets.brick},quaySlab:{value:assets.slate},quayLime:{value:assets.grain},quayContact:contact});
    const vars='varying vec3 quayPos,quayUV;\n';
    s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      quayPos=position;
      vec2 tangent=vec2(normal.z,-normal.x);
      quayUV=vec3(dot(position.xz,tangent),position.y,abs(normal.y));
    `);
    s.fragmentShader=vars+'uniform sampler2D quayBlock,quaySlab,quayLime;uniform vec3 quayContact;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec2 p=quayPos.xz;
        vec2 lane=vec2(p.x+p.y,p.y-p.x)*.70710678;
        float sheen=0.,brass=0.,pool=0.,relief,shade=0.,glint=0.;
        if(quayUV.z>.65){
          // Long courses follow the diagonal cut through the bridge. A dark
          // coping with two bronze fillets and a running wave marks the drop.
          vec3 border=vec3(16.13-lane.x,34.22-p.y,-42.75-p.x);
          float lip=max(border.x,max(border.y,border.z));
          float foot=min(lane.x-6.85,min(p.y-21.38,p.x+54.02));
          vec2 paving=lane.yx;
          if(border.y>=max(border.x,border.z))paving=vec2(20.85-p.x,p.y-18.09);
          else if(border.z>=border.x)paving=p.yx+vec2(11.04,58.88);
          float ash=texture2D(quaySlab,paving*vec2(.123,.128)).r;
          float noise=texture2D(quayLime,p*.118).r;
          float grit=texture2D(quayLime,p*.63).g;
          float seam=smoothstep(.015,.103,ash);
          float openSky=smoothstep(7.,20.,abs(lane.y-53.36));
          float edge=smoothstep(.0,1.65,foot+.23*grit);
          vec3 flagstone=vec3(.81,.955,1.)*(ash*.87+.015)*(.63+.36*noise+.42*grit);
          float aa=min(.19,fwidth(lip)+.003);
          float band=1.-smoothstep(.18,.2+aa,abs(lip-.75));
          float trim=abs(abs(lip-.75)-.15);
          float wave=abs(lip-.75-.075*sin(5.2*paving.x));
          brass=(1.-smoothstep(.009,.023+aa,min(trim,wave)))*(1.-smoothstep(.024,.075,aa))*seam;
          flagstone*=mix(vec3(1.),vec3(.19,.42,.43),band);
          flagstone=mix(flagstone,vec3(.58,.34,.12)*(.44+grit),brass);
          vec2 light=vec2(lane.x-7.92,abs(lane.y-53.36)-7.41);
          pool=max(0.,1.-dot(light,light)*.043);
          pool*=pool;
          sheen=smoothstep(.26,.49,noise*.82+grit*.27)*seam;
          // A broken pool of lamplight on damp slabs. Reflect the two
          // fixed light centers analytically, without a second scene pass.
          vec3 viewRay=cameraPosition-quayPos;
          vec2 bounce=-viewRay.xz*(2.75/max(.25,viewRay.y));
          vec2 image=lane+vec2(bounce.x+bounce.y,bounce.y-bounce.x)*.70710678;
          vec2 gap=vec2(image.x-7.92,abs(image.y-53.36)-7.41)+.74*(grit-.44);
          glint=sheen/(1.+dot(gap,gap)*1.85);
          vec3 contact=quayPos-quayContact;
          contact.xz*=vec2(1.09,1.36);
          float penumbra=max(0.,1.-dot(contact,contact)*.74);
          shade=.68*penumbra*penumbra;
          diffuseColor.rgb=flagstone*(.69+.31*openSky)*(.45+.55*edge)*(1.-.33*sheen);
          relief=.041*ash+.016*seam+.013*grit+.004*brass;
        }else{
          vec3 stone=texture2D(quayBlock,quayUV.xy*vec2(.131,.167)).rgb;
          float tide=smoothstep(-15.56,-13.75,quayPos.y+stone.r);
          diffuseColor.rgb=stone*mix(vec3(.32,.58,.51),vec3(.91,1.06,1.09),tide);
          relief=.084*stone.r;
        }
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 a=cross(dy,normal),b=cross(normal,dx);
        float det=dot(dx,a);
        normal=normalize(max(1.e-8,abs(det))*normal-sign(det)*(a*dFdx(relief)+b*dFdy(relief)));
        roughnessFactor=.78-.38*sheen-.21*brass;
      `)
      .replace('#include <opaque_fragment>',`
        float grazing=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
        outgoingLight+=vec3(.083,.139,.183)*sheen*grazing*grazing;
        outgoingLight+=vec3(1.,.408,.10)*(.081*brass+pool*(diffuseColor.r*1.76+.12*sheen));
        outgoingLight+=vec3(.97,.42,.11)*glint;
        outgoingLight*=1.-shade;
        #include <opaque_fragment>
      `);
  };
  const mesh=new T.Mesh(g,m);mesh.name='婺江 · 埠岸';
  mesh.receiveShadow=mesh.castShadow=true;
  return mesh;
}

// Mount two octagonal oil lanterns on the sloping spring of the arch.
// All fittings share the existing quay batches, including the light cores.
function archLanterns(metal,flame,lights){
  const site=(u,h,v)=>xyz((u-v)*Math.SQRT1_2,h,(u+v)*Math.SQRT1_2);
  for(const v of [45.95,60.77]){
    const center=site(7.92,-9.5,v);
    const at=(h,r=0,a=0)=>site(7.92+r*Math.cos(a),-9.5+h,v+r*Math.sin(a));
    const band=(h,dh,r,s,color,b=metal)=>b.pole(at(h),at(h+dh),r,s,color,8);
    const copper=0xbe8946,patina=0x49544a;
    metal.box(site,7.56,-10.1,v,.22,1.16,.38,patina);
    metal.box(site,7.73,-9.96,v,.59,.09,.19,copper);
    band(-.55,.12,.11,.34,patina);band(-.43,.06,.34,.34,copper);
    band(-.37,.12,.32,.26,patina);band(-.25,.52,.244,.244,0xffbf64,flame);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      metal.pole(at(-.27,.247,a),at(.31,.247,a),.018,.018,patina,4);
    }
    band(.27,.07,.28,.32,copper);band(.34,.04,.42,.42,patina);
    band(.38,.16,.42,.108,patina);band(.54,.085,.108,.052,copper);
    lights.push(center);
  }
}

function quays(parent,assets,lights,low){
  const stone=new Batch(),metal=new Batch(),flame=new Batch();
  archLanterns(metal,flame,lights);
  // Use the same longitudinal profiles as the landing ramps. Each visible
  // stair crosses the sloping contact surface at the middle of its tread.
  for(const [p,base,head,crest,w,stop] of [[east,59.8,88.5,-.722,12.68,97.4],[south,134.7,162.7,-.578,11.16,175.75]]){
    const bottom=-12.25;
    const N=50,step=(head-base)/N;
    const level=u=>bottom+(crest-bottom)*T.MathUtils.clamp((u-base)/(head-base),0,1);
    for(let i=0;i<N;i++){
      const u=base+(i+.5)*step;
      stone.box(p,u,level(u)-.296,-w*.5,step+.006,.325,w-1.36,i%3?0xd2c9b5:0xbbbaa9,3.7);
    }
    for(const [a,b]of [[base-69.65,base],[base,head],[head,stop]]){
      const count=Math.round((b-a)*.5);
      for(let i=0;i<count;i++){
        const u=a+(b-a)*(i+.5)/count;
        const slope=(level(b)-level(a))/(b-a);
        const local=(x,y,z)=>p(x,y+slope*(x-u),z);
        stone.box(local,u,level(u)-.19,-.258,(b-a)/count-.014,.288,.704,0x99988a,2.8);
        if(a===base)stone.box(local,u,level(u)-.19,-w+.29,(b-a)/count-.014,.288,.64,0xb1ac95,2.8);
      }
    }
    // Mooring rings and low bronze lanterns outboard of the walkway.
    for(const [x,z] of lamps){
      if((p===south)!==(x<0))continue;
      const u=p===east?x:z,y=level(u);
      stone.box(p,u,y-.51,.34,.86,.74,.92,0xaaa996,2.5);
      stone.box(p,u,y+.23,.34,.63,.69,.68,0xa9a28e,2);
      metal.box(p,u,y+.92,.34,.86,.096,.84,0xb78241);
      flame.box(p,u,y+1.018,.34,.574,.792,.573,0xffb14e);
      for(const a of [-1,1])for(const b of [-1,1])metal.box(p,u+a*.29,y+1.,.34+b*.29,.061,.83,.061,0x60422a);
      metal.box(p,u,y+1.81,.34,.87,.09,.87,0x8b6443);
      metal.pole(p(u,y+1.9,.34),p(u,y+2.34,.34),.59,.07,0x624738,8);
      lights.push(p(u,y+1.398,.34));
      if(!low)for(let j=0;j<12;j++){
        const ring=k=>p(u+.251*Math.cos(k*Math.PI/6),y-.55+.25*Math.sin(k*Math.PI/6),.843);
        metal.pole(ring(j),ring(j+1),.04,.04,0xa47643,5);
      }
    }
  }
  const lime=new T.MeshStandardMaterial({vertexColors:true,map:assets.grain,roughness:.6,bumpMap:assets.grain,bumpScale:.16,side:T.DoubleSide});
  const bronze=new T.MeshStandardMaterial({vertexColors:true,metalness:.31,roughness:.42,side:T.DoubleSide});
  const lamp=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide});
  for(const [batch,m,name]of [[stone,lime,'泊舟石阶'],[metal,bronze,'码头铜灯'],[flame,lamp,'岸灯']]){
    const mesh=batch.mesh('婺江 · '+name,m);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  }
}

// Shallow clusters tucked into the margins, never obstructing a landing.
function lotuses(parent,clock,low){
  let seed=13249;
  const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const petals=new Batch();
  for(const p of [south,east]){
    for(let i=0;i<8;i++){
      const u=(p===south?72:4)+i*13+rnd()*5;
      for(let j=0;j<(low?9:17);j++){
        const h=u+rnd()*7,v=.71+rnd()**2*4.2,r=.24+rnd()*.501;
        const y=Y+.067+rnd()*.095;
        const a=rnd()*Math.PI*2;
        const tint=[0x526c2a,0x477448,0x859841,0x314b32][j%4];
        const rim=k=>p(h+Math.cos(a+k)*r,y+.038*Math.cos(k*3),v+Math.sin(a+k)*r*.8);
        for(let k=0;k<7;k++){
          const t=k*.856;
          petals.quad(p(h,y,v),rim(t),rim(t+.43),rim(t+.856),tint);
        }
        if(rnd()<.193){
          for(let k=0;k<8;k++){
            const t=a+k*2.39996,w=.15+.21*k/8;
            const tip=(s,z,b)=>p(h+Math.cos(t+s)*w*b,y+z,v+Math.sin(t+s)*w*b);
            petals.quad(p(h,y,v),tip(-.56,.182,.66),tip(0,.49-.027*k,1),tip(.56,.182,.66),k<4?0xffdcb9:0xeb8676);
          }
        }
      }
    }
  }
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.customProgramCacheKey=()=>'jinhua-floating-leaves';
  material.onBeforeCompile=s=>{
    s.uniforms.eddyTime=clock;
    s.vertexShader='uniform float eddyTime;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.y+=.035*sin(position.x+position.z*.53+eddyTime*1.41);');
  };
  const mesh=petals.mesh('婺江 · 藕花汀',material);
  mesh.receiveShadow=true;parent.add(mesh);
}

export function buildJinhuaRiver(parent,nodes,assets,clock,low,props,reflection={}){
  const group=new T.Group();group.name='金华城 · 婺江双溪桥';
  parent.add(group);
  const lights=[],contact={value:xyz(0,1000,0)};
  group.add(water(nodes.find(n=>n.name==='Plane06'),assets,clock,low),
    wharf(nodes.find(n=>n.name==='Plane04'),assets,contact));
  quays(group,assets,lights,low);
  lotuses(group,clock,low);
  const update=jinhuaBridge(group,nodes,assets,lights,low,props,reflection,clock);
  return {lights,contact,update};
}
