import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const V=(...a)=>new T.Vector3(...a),TAU=2*Math.PI;
const bronze=0xc88943,iron=0x535563,black=0x272631,bright=0xf3b959;
const polar=(r,y,a)=>V(r*Math.sin(a),y,r*Math.cos(a));

// The floor is playable. Use the actual upper face of the poison contact,
// with shallow incandescent seams and a solid cold crust between them.
function crucible(guide,assets,clock,low){
  const base=guide.geometry.boundingBox.max.y;
  const m=new T.MeshStandardMaterial({roughness:.67,side:T.DoubleSide});
  m.customProgramCacheKey=()=>'crucible-'+low;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{flowTime:clock,seal:{value:assets.mask},slag:{value:assets.rock},
      ironFlow:{value:assets.current},oxide:{value:assets.grain}});
    const vars='varying vec2 hearth;\n';
    s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhearth=position.xz;');
    s.fragmentShader=vars+'uniform sampler2D seal,slag,ironFlow,oxide; uniform float flowTime;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec2 p=hearth;
        float r=length(p),a=atan(p.y,p.x+.00001);
        float grit=texture2D(oxide,p*.219).r;
        vec3 stone=texture2D(slag,p*.088).rgb;
        vec2 drift=vec2(sin(.49*flowTime+p.x*.77),cos(.41*flowTime+p.y*.53));
        vec3 liquid=texture2D(ironFlow,p*.043+drift*.003).rgb;
        float vein=liquid.g+.088*liquid.r;
        float channel=abs(r-11.96);
        float bend=(grit-.48)*.72+.29*sin(r*1.32)+.18*sin(r*2.72);
        float spoke=abs(sin(1.5*(a+1.5707963)+bend/max(r*.68,1.)))*r*.68;
        float key=min(abs(r-13.12),abs(r-10.93));
        float edge=1.-smoothstep(.048,.099+fwidth(r),key);
        float line=1.-smoothstep(.31,.59,channel);
        float stream=1.-smoothstep(.09,1.49,spoke+(.43-grit)*.61);
        float lava=max(max(stream,line),smoothstep(32.7,35.7,r+grit));
        float glow=smoothstep(.116,.456,vein)*.46+lava*(.17+.56*vein+.28*grit);
        vec3 crust=stone*vec3(.87,.85,.88)*(.62+grit);
        vec3 heat=vec3(1.55,.074,.008)*glow+vec3(1.65,.56,.034)*glow*glow;
        float relief=stone.r*.107+.018*grit;
        if(r<13.27){
          vec3 die=texture2D(seal,.5-vec2(p.y,p.x)/21.66).rgb;
          float hot=smoothstep(.22,.64,die.r-1.6*die.g);
          float inside=1.-smoothstep(10.64,10.81,r);
          float segment=abs(sin(24.*a));
          vec3 surround=mix(vec3(.034,.047,.065),vec3(.49,.27,.074),edge)*(.4+grit);
          crust=mix(surround*(.65+.35*smoothstep(.0,.15,segment)),die*.85,inside);
          relief=mix(.025*edge,.045*die.r,inside)+.006*grit;
          heat=mix(heat*(.016+line),vec3(2.41,.27,.021)*hot*(.87+.13*drift.x),inside);
        }
        diffuseColor.rgb=crust;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 b=cross(dy,normal),c=cross(normal,dx);
        float det=dot(dx,b);
        normal=normalize(max(1.e-8,abs(det))*normal-sign(det)*(dFdx(relief)*b+dFdy(relief)*c));
      `)
      .replace('#include <opaque_fragment>','outgoingLight+=heat;\n#include <opaque_fragment>');
  };
  const g=new T.CircleGeometry(36.8,80).rotateX(-Math.PI/2);
  const floor=new T.Mesh(g,m);
  floor.position.y=base+.006;floor.name='炼铁狱 · 饕餮镇炉盘';floor.receiveShadow=true;
  return floor;
}

export function buildFurnace(parent,nodes,assets,clock,low){
  const get=name=>nodes.find(n=>n.name===name);
  const metal=new Batch(),lit=new Batch(),hot=[];
  parent.add(crucible(get('Virus'),assets,clock,low),ledge(get('Tube04'),assets));
  outlets(parent,nodes,assets,clock,metal,lit,hot);
  oculus(parent,metal,lit,assets,clock,low);
  if(!low)moonbeams(parent);
  cinders(parent,hot,clock,low);
  const patina=new T.MeshStandardMaterial({vertexColors:true,map:assets.grain,color:new T.Color(1.74,1.74,1.74),
    side:T.DoubleSide,metalness:.36,roughness:.52});
  const fixtures=metal.mesh('炼铁狱 · 天锁铜炉',patina);
  fixtures.receiveShadow=true;
  parent.add(fixtures,lit.mesh('炼铁狱 · 炉芯',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})));

}

// An 18-sided service ledge is the surviving route around the lower wall.
// Its three spillways sit below the tread, not on top of the path.
function ledge(guide,assets){
  const geo=guide.geometry.toNonIndexed();
  geo.computeVertexNormals();
  const {position:p,normal:n}=geo.attributes;
  const uv=[],colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    const side=Math.abs(n.getY(i))<.72;
    const span=x*n.getZ(i)-z*n.getX(i);
    uv.push(side?span/6:x*.14,side?y*.17:z*.14);
    const shade=side?.78:1.34;
    colors.push(shade,shade*.92,shade*.86);
  }
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const m=new T.MeshStandardMaterial({map:assets.slate,vertexColors:true,side:T.DoubleSide,
    roughness:.66,bumpMap:assets.slate,bumpScale:.081});
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsite=position;');
    s.fragmentShader='varying vec3 site;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      float face=atan(site.x+.19,site.z-.05);
      float ring=length(site.xz+vec2(.19,-.05))*cos(mod(face+.174533,.349066)-.174533);
      float reveal=min(abs(ring-35.74),abs(ring-38.43));
      float band=1.-smoothstep(.032,.058+fwidth(ring),reveal);
      outgoingLight=mix(outgoingLight,vec3(.305,.154,.041),band*step(.0,site.y));
      outgoingLight+=vec3(.235,.044,.005)*smoothstep(.42,4.9,-site.y)*(.21+4.*diffuseColor.r);
      #include <opaque_fragment>
    `);
  };
  const o=new T.Mesh(geo,m);o.name='炼铁狱 · 巡炉道';o.receiveShadow=o.castShadow=true;return o;
}

// Laminar iron spilling from the three original pipe mouths. The strips
// narrow then spread at impact. The same time source drives their hot cores.
function spillMaterial(clock,assets){
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{time:clock,noise:{value:assets.grain},flow:{value:assets.current}},fog:true,
    vertexShader:`varying vec2 st;
      #include <fog_pars_vertex>
      void main(){
        st=uv;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D noise,flow;uniform float time;
      #include <fog_pars_fragment>
      void main(){
        vec2 p=vec2(1.68*st.x,.38*st.y-time*.37);
        float streak=texture2D(noise,p).r;
        float f=texture2D(noise,p*vec2(3.7,1.32)).r;
        float fissure=texture2D(flow,p*vec2(.42,.69)+.019*streak).g;
        float heat=smoothstep(.13,.72,.49*streak+.24*f+.67*fissure);
        float r=abs(st.x-.5)+.12*(f-.43);
        if(r>.48)discard;
        vec3 melt=mix(vec3(.59,.021,.002),vec3(2.9,.93,.074),heat*heat);
        melt+=vec3(1.15,.31,.021)*(1.-smoothstep(.01,.24,st.y));
        gl_FragColor=vec4(melt*(1.-.82*smoothstep(.31,.49,r)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}

function outlets(parent,nodes,assets,clock,metal,lit,hot){
  const pours=new Batch(),up=V(0,1,0);
  const center=n=>n.geometry.boundingBox.getCenter(V());
  const axis=p=>V(-p.x,0,-p.z).normalize();
  for(const [i,n] of nodes.filter(n=>/^Tube(05|08|10)$/.test(n.name)).entries()){
    const c=center(n),inward=polar(1,0,-TAU*i/3);
    const side=V(inward.z,0,-inward.x);
    const at=(d=0,w=0,h=0)=>c.clone().addScaledVector(inward,d).addScaledVector(side,w).addScaledVector(up,h);
    metal.pole(at(-1),at(3.93),.94,.94,0x53443b,10);
    for(const d of [2.1,3.12,3.94]){
      metal.pole(at(d-.16),at(d),1.11,1.14,black,12);
      metal.pole(at(d),at(d+.082),1.14,.981,bronze,12);
    }
    const crown=(a,r,d)=>at(d,Math.cos(a)*r,Math.sin(a)*r);
    for(let j=0;j<16;j++){
      const a=j*TAU/16,b=(j+1)*TAU/16;
      metal.quad(crown(a,1.12,4.03),crown(b,1.12,4.03),crown(b,.67,4.03),crown(a,.67,4.03),iron);
      metal.quad(crown(a,.67,4.03),crown(b,.67,4.03),crown(b,.60,3.87),crown(a,.60,3.87),0xb74213);
      lit.quad(crown(a,.60,3.87),crown(b,.60,3.87),at(3.87),at(3.87),0xff7319);
      const mid=(a+b)*.5;
      metal.pole(crown(mid,.87,4.029),crown(mid,.87,4.13),.092,.067,bronze,6);
    }
    for(const r of [1.075,.698])metal.pole(at(4.024),at(4.063),r+.047,r,bronze,16);
    // Parabolic free fall to the iron crust. Keep the silhouette inside
    // the service platform edge so it never obstructs a walking route.
    const point=(k,s)=>{
      const t=k/12;
      return at(3.87+t*1.48,s*(.54-.18*t+.69*t**9),-.09-3.08*t*t-.23*s*s*(1.-t));
    };
    for(let j=0;j<12;j++)pours.patch(point(j,-1),point(j,1),point(j+1,1),point(j+1,-1),0xffffff,0,j/12,1,(j+1)/12);
    hot.push(point(12,0).addScaledVector(up,.41));
  }
  const m=spillMaterial(clock,assets);
  Object.assign(m.uniforms,T.UniformsUtils.clone(T.UniformsLib.fog));
  parent.add(pours.mesh('炼铁狱 · 三道流金',m));
  for(const n of nodes.filter(n=>/^Hp/.test(n.name))){
    const c=center(n),away=axis(c).negate();
    const at=(h)=>c.clone().addScaledVector(up,h);
    const side=V(away.z,0,-away.x);
    metal.pole(at(-.55),at(-.53).addScaledVector(away,1.53),.16,.22,iron,8);
    metal.pole(at(-.87),at(-.23),.17,.74,bronze,10);
    metal.pole(at(-.28),at(.65),.71,1.13,iron,12);
    metal.pole(at(.54),at(.78),1.16,1.16,bronze,12);
    lit.pole(at(.715),at(.795),1.014,.91,0xff9c28,12);
    for(let j=0;j<10;j++){
      const p=at(.776).addScaledVector(away,.94*Math.sin(j*TAU/10)).addScaledVector(side,.94*Math.cos(j*TAU/10));
      metal.pole(p,p.clone().addScaledVector(up,.26),.094,.051,bronze,5);
    }
    hot.push(at(1.06));
  }
}

// A hollow forged ring link, represented by a swept hexagonal bar. The
// alternating planes keep the chain open against the aperture overhead.
function chain(batch,start,end,sag,low){
  const line=end.clone().sub(start),side=V(-line.z,0,line.x).normalize();
  const count=Math.max(4,Math.round(line.length()/2.12)),segments=low?8:12;
  const at=t=>start.clone().addScaledVector(line,t).add(V(0,-4*sag*t*(1-t),0));
  for(let i=0;i<count;i++){
    const t=(i+.5)/count,center=at(t);
    const axis=at(t+.01).sub(at(t-.01)).normalize();
    const width=i%2?axis.clone().cross(side):side;
    const cross=axis.clone().cross(width).normalize();
    const point=(j,k)=>{
      const a=TAU*j/segments,tilt=TAU*k/5,w=.181*Math.cos(tilt);
      return center.clone().addScaledVector(axis,(1.44+w)*Math.sin(a))
        .addScaledVector(width,(.622+w)*Math.cos(a)).addScaledVector(cross,.181*Math.sin(tilt));
    };
    for(let j=0;j<segments;j++)for(let k=0;k<5;k++)
      batch.quad(point(j,k),point(j+1,k),point(j+1,k+1),point(j,k+1),i%6===0?bronze:iron);
  }
}

function oculus(parent,metal,lit,assets,clock,low){
  // The highest playable span tops out at y=81.98. All overhead rigging
  // stays outside the playable volume. The shafts carry no depth or collision.
  const band=(r,y,h,w,color)=>{
    for(let j=0;j<72;j++){
      const a=TAU*j/72,b=TAU*(j+1)/72,p=(R,H)=>polar(R,H,a),q=(R,H)=>polar(R,H,b);
      metal.quad(p(r,y),q(r,y),q(r,y+h),p(r,y+h),color,1,1);
      metal.quad(p(r+w,y),q(r+w,y),q(r,y),p(r,y),color,.5,1);
      metal.quad(p(r+w,y+h),q(r+w,y+h),q(r+w,y),p(r+w,y),color,1,1);
    }
  };
  band(28,86.4,2.4,14,black);
  band(27.8,86.25,.26,1.6,bronze);band(37,86,.52,2.32,bronze);
  band(11.6,91,2.8,4.9,iron);
  band(11.48,90.84,.23,5.11,bronze);band(11.4,93.67,.2,5.27,bronze);
  for(let i=0;i<18;i++){
    const a=TAU*i/18,p=frame(0,0,0,a);
    metal.box(p,0,85.73,34.55,1.32,1.02,13.6,iron);
    for(const s of [-1,1])metal.box(p,s*.54,85.67,34.55,.086,.094,13.6,bright);
    metal.box(p,0,90.4,14.1,1.32,1.2,5.5,iron);
    lit.box(p,0,90.37,14.1,.45,.078,2.46,0xf3af54);
    chain(metal,polar(29.4,86.88,a),polar(15.6,91.81,a),3.42,low);
    if(i%3===1){
      // Suspended shackles high between the two tiers of bridges, close
      // to the wall. Leave the paths to the elevated spawn points open.
      chain(metal,polar(38.86,58.5,a-.39),polar(38.86,58.5,a+.39),8.1,low);
    }
  }
  const sky=new T.Mesh(new T.PlaneGeometry(350,350).rotateX(Math.PI/2),new T.ShaderMaterial({
    side:T.DoubleSide,depthWrite:false,uniforms:{clouds:{value:assets.grain},tick:clock},
    vertexShader:`varying vec2 uvSky;
      void main(){
        uvSky=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 uvSky;uniform sampler2D clouds;uniform float tick;
      void main(){
        vec2 p=uvSky+vec2(28.,19.);
        float mist=texture2D(clouds,uvSky*.009+vec2(.002*tick,.007)).r;
        float cloud=texture2D(clouds,uvSky*.023+mist*.09).r;
        float r=length(p);
        vec3 sky=mix(vec3(.012,.028,.083),vec3(.352,.61,.9),smoothstep(.37,.88,mist+.21*cloud));
        sky+=vec3(.28,.39,.57)*exp(-r*.06)+vec3(1.14,1.14,.92)*(1.-smoothstep(5.8,6.25,r));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='炼铁狱 · 月照天井';sky.position.y=141;sky.renderOrder=800;parent.add(sky);
}

// Soft shafts from the broken roof. A single batch rotates each ribbon
// around the incoming light axis, fading at the camera and the floor.
function moonbeams(parent){
  const g=new T.BufferGeometry(),points=[],st=[],indices=[];
  for(const [x,z,width,power] of [[0,0,10,.15],[4,4,2,.056],[-6,1,3,.07],
    [-19,-6,5,.11],[-21,-9,1,.053],[-13,-16,3,.07],[7,-18,5,.075],[-5,18,4,.067]]){
    const j=points.length/3;
    for(const h of [0,1])for(const s of [-1,1]){
      points.push(x+33*(1-h),92*h-3,z+24*(1-h));
      st.push(s,h,width,power);
    }
    indices.push(j,j+1,j+2,j+1,j+3,j+2);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('beam',new T.Float32BufferAttribute(st,4));g.setIndex(indices);
  const m=new T.ShaderMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`attribute vec4 beam; varying vec3 span;
      void main(){
        vec3 axis=normalize(vec3(-33.,92.,-24.));
        vec3 n=cross(axis,cameraPosition-position);
        vec3 p=position+n/max(.001,length(n))*beam.x*beam.z*(1.38-.38*beam.y);
        span=vec3(beam.xy,beam.w);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 span;
      void main(){
        float haze=1.-span.x*span.x;
        float fade=smoothstep(0.,.29,span.y)*smoothstep(1.5,14.,1./gl_FragCoord.w);
        gl_FragColor=vec4(.57,.76,1.,haze*haze*fade*span.z);
      }`
  });
  const o=new T.Mesh(g,m);o.name='炼铁狱 · 天井月华';o.frustumCulled=false;parent.add(o);
}

function cinders(parent,hot,clock,low){
  const points=[],phases=[];
  let state=874;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  for(let i=0;i<(low?194:630);i++){
    const at=i%3===0?hot[Math.floor(random()*hot.length)]:
      polar(12+random()*22,-4.46,random()*TAU);
    points.push(at.x,at.y,at.z);
    phases.push(random(),random(),i%3===0?1:0);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('jitter',new T.Float32BufferAttribute(phases,3));
  const m=new T.ShaderMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false,uniforms:{tick:clock},
    vertexShader:`attribute vec3 jitter;uniform float tick;varying vec2 light;
      void main(){
        float life=fract(tick*(.071+.086*jitter.y)+jitter.x);
        vec3 p=position;
        p.y+=life*(8.+26.*jitter.y-6.*jitter.z);
        p.xz+=vec2(sin(p.y*1.42+jitter.y*97.),cos(p.y*.92+jitter.x*87.))*(life*1.56+.17);
        vec4 view=modelViewMatrix*vec4(p,1.);
        light=vec2((1.-life*life)*smoothstep(2.,10.,-view.z),jitter.y);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((84.+62.*jitter.y)/max(.01,-view.z),1.,19.);
      }`,
    fragmentShader:`varying vec2 light;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float s=exp(-39.*dot(p,p));
        gl_FragColor=vec4(1.,.27+.39*light.y,.062,light.x*(s+.69*exp(-155.*p.x*p.x-20.*p.y*p.y)));
      }`
  });
  const sparks=new T.Points(g,m);sparks.name='炼铁狱 · 迸火';sparks.frustumCulled=false;
  parent.add(sparks);
  const fire=new T.Points(new T.BufferGeometry().setFromPoints(hot),new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,uniforms:{tick:clock},
    vertexShader:`uniform float tick;varying float power;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float t=tick*2.87+position.x;
        power=(.73+.082*sin(t)+.047*sin(t*4.37))*smoothstep(1.,4.,-v.z);
        gl_PointSize=clamp(5300./max(-v.z,.1),.1,620.);
        v.z+=.42;gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying float power;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float d=length(p);
        vec3 c=vec3(1.,.184,.025)*exp(-13.*d)+vec3(1.,.67,.17)*exp(-41.*d);
        gl_FragColor=vec4(c,power*(1.-smoothstep(.29,.5,d)));
      }`
  }));
  fire.name='炼铁狱 · 炉晕';parent.add(fire);
}
