import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';
import {foliageMaterial} from './autumn-canopy.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const {sin,cos,PI,abs}=Math;
const pool=-6;
// x,z of each spring, ledge height, span, heading across pool and horizontal throw.
const springs=[
  [-29, -25, 32, 9.6, .87, 3.86],
  [ 34,   0, 23, 6.9,-1.9, 3.48],
  [-36,   6, 16, 4.3, 1.7, 3.08],
  [ 37, -55, 29, 5.1,-.81, 3.16]
];
const skySampling=/* glsl */`
  uniform sampler2D panorama;
  uniform sampler2D limestone;
  uniform float seconds;
  vec3 morning(vec3 d){
    float yaw=atan(d.x,-d.z)+.76;
    float h=asin(clamp(d.y,-1.,1.));
    float u=.5+.305*asin(sin(yaw));
    float v=.422+.89*h;
    float rear=1.-smoothstep(-.75,.04,cos(yaw));
    float cloud=texture2D( limestone,d.xz+d.y+seconds*vec2(.002,-.0014)).r;
    vec3 sky=texture2D(panorama,vec2(u+.004*cloud,clamp(v+.114*rear,.004,.998))).rgb;
    sky=mix(sky,vec3(.21,.41,.68),.31*rear);
    sky=mix(sky,vec3(.087,.279,.507)+.12*cloud,smoothstep(.4,.75,h));
    sky=mix(vec3(.45,.63,.66),sky,smoothstep(-.38,-.13,h));
    float sun=max(dot(normalize(vec3(-.26,.3,-1.)),d),0.);
    return sky+vec3(.68,.316,.09)*pow(sun,51.)+vec3(1.,.74,.43)*pow(sun,2500.);
  }
`;

function basin(model,uniforms){
  const sky=new T.Mesh(new T.SphereGeometry(780,36,18),new T.ShaderMaterial({
    uniforms,side:T.BackSide,toneMapped:false,depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w*.999999;
      }`,
    fragmentShader:skySampling+`
      varying vec3 ray;
      void main(){
        gl_FragColor=vec4(morning(normalize(ray)),1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='悬泉 · 朝云';sky.frustumCulled=false;sky.renderOrder=-30;
  const mouths=springs.map(([x,z,h,w,a,l])=>V(x+sin(a)*l,z+cos(a)*l,w*.58));
  const water=new T.Mesh(new T.PlaneGeometry(260,260),new T.ShaderMaterial({
    uniforms:{...uniforms,mouths:{value:mouths}},
    vertexShader:`varying vec3 site;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        site=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:skySampling+`
      varying vec3 site;uniform vec3 mouths[4];uniform float divert;
      void main(){
        vec2 q=site.xz;
        vec2 uv=q*vec2(.12,.183);
        float grain=texture2D(limestone,uv+seconds*vec2(.051,-.062)).r;
        float dust=texture2D(limestone,uv.yx*.74+grain*.08+seconds*vec2(-.035,.053)).g;
        vec2 wave=vec2(grain,dust)-.31;
        float nearest=50.;
        for(int i=0;i<4;i++){
          float r=length(q-mouths[i].xy);
          if(i==0)r+=4.9*smoothstep(2.7,3.76,divert);
          nearest=min(nearest,r-mouths[i].z);
          wave+=.122*cos(vec2(2.9,3.3)*r-5.*seconds+dust)*exp(-.1*r);
        }
        vec3 ray=normalize(site-cameraPosition);
        vec3 reflection=reflect(ray,normalize(vec3(.32*wave.x,1.,.34*wave.y)));
        float wall=1.-smoothstep(.19,.44,reflection.y+grain*.29+.06*sin(19.*ray.x+6.*ray.z));
        vec3 glaze=mix(morning(reflection),vec3(.018,.072,.083),wall);
        float fresnel=pow(1.-abs(ray.y),3.);
        vec3 jade=vec3(.01,.161,.145)*(.46+.61*dust+.27*grain);
        vec3 color=mix(jade,glaze,.115+.57*fresnel);
        float froth=1.-smoothstep(-1.5,3.8,nearest-1.9*(dust+grain-.55));
        float surf=1.-smoothstep(.06,.18,abs(sin(nearest*2.9-seconds*4.6+grain*3.2)));
        color+=vec3(.67,.856,.81)*(froth*(grain+.59*dust)+.2*surf*exp(-.21*abs(nearest)));
        color+=vec3(1.,.91,.6)*pow(max(dot(normalize(vec3(-.26,.3,-1.)),reflection),0.),385.);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  water.name='悬泉 · 藏碧潭';water.position.y=pool;water.rotation.x=-PI/2;
  model.add(sky,water);
}

// Keep the grain continuous between pinnacles by projecting along the three
// world axes, with a second, shorter frequency for the broken seams and scree.
function stone(assets){
  const material=new T.MeshStandardMaterial({roughness:.85,side:T.DoubleSide});
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{slabs:{value:assets.rock},veins:{value:assets.shale},lime:{value:assets.grain}});
    s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      site=position;`);
    s.fragmentShader='varying vec3 site;uniform sampler2D slabs,veins,lime;\n'+s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 face=inverseTransformDirection(normal,viewMatrix);
      vec3 blend=pow(abs(face),vec3(4.));
      blend/=max(.001,dot(blend,vec3(1.)));
      vec3 p=site*vec3(.073,.05,.073);
      p.xz+=.043*sin(site.xz*.108+site.y*.157);
      p.y+=.027*sin(dot(site.xz,vec2(.189,.238)));
      vec3 stone=texture2D(slabs,p.zy).rgb*blend.x+
          texture2D(slabs,p.xz).rgb*blend.y+texture2D(slabs,p.xy).rgb*blend.z;
      vec2 bed=vec2(site.x+site.z*.9,site.y+.16*site.z);
      vec3 shale=texture2D(veins,bed*.195).rgb;
      float seam=texture2D(lime,bed*vec2(.143,.046)).r;
      float moist=1.-smoothstep(-5.7,-.3,site.y+1.29*seam);
      float moss=smoothstep(.34,.89,face.y+.61*seam+.37*shale.g);
      float light=smoothstep(-5.,28.,site.y);
      float relief=smoothstep(.21,.64,seam*.61+stone.g*.83+shale.g*.38);
      vec3 mineral=stone*(vec3(.48,.68,.69)+.49*shale+.38*seam);
      mineral=mix(mineral,vec3(.031,.114,.043)*(.32+seam+shale.r)+mineral*.23,moss*.83);
      diffuseColor.rgb=mineral*(.49+.46*light-.21*moist)*(.64+.58*relief);
      float depth=.045*stone.g+.017*shale.g+.023*seam;
    `).replace('#include <normal_fragment_maps>',`
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      normal=normalize(max(abs(det),1e-8)*normal-sign(det)*(dFdx(depth)*r1+dFdy(depth)*r2));
      roughnessFactor=.84-.29*moist;
    `).replace('#include <opaque_fragment>',`
      vec3 ray=normalize(site-cameraPosition);
      float gold=pow(max(dot(ray,normalize(vec3(-.26,.3,-1.))),0.),12.);
      float clear=smoothstep(26.,118.,distance(cameraPosition,site));
      outgoingLight+=vec3(.042,.092,.117)*(.18+.75*clear)+vec3(.136,.073,.025)*gold*(.36+relief);
      #include <opaque_fragment>`);
  };
  return material;
}

function ravine(model,assets,tick,low){
  const pos=[],index=[],bark=new Batch(),leaf=new Batch();
  let seed=15443;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function pine(base,height){
    const p=frame(base.x,base.y-.4,base.z,6.28*rnd());
    const distant=abs(base.x)>40||abs(base.z)>80;
    const limb=(a,b,u,v)=>bark.pole(a,b,height*u,height*v,0xbdac9b,low?4:6);
    const lean=rnd()*.34;
    const trunk=t=>p(height*(t*lean-.032*sin(t*10)),height*t,height*.07*sin(6*t));
    for(let i=0;i<4;i++)limb(trunk(i*.25),trunk((i+1)*.25),.046-i*.009,.037-i*.009);
    const whorls=distant?(low?3:5):(low?5:8);
    for(let j=0;j<=whorls;j++){
      const t=.39+.61*j/whorls,a=j*2.412+rnd();
      const width=height*(.24+.39*rnd())*(1.28-t);
      const root=trunk(t),elbow=root.clone().add(V(.62*cos(a)*width,height*.031,.62*sin(a)*width));
      const tip=root.clone().add(V(cos(a)*width,height*.133,sin(a)*width));
      limb(root,elbow,.018,.011);
      limb(elbow,tip,.011,.004);
      const scale=height*(.179+.11*rnd())*(1.29-.41*t);
      const hue=Math.floor(rnd()*3);
      for(let i=0;i<(distant?(low?4:7):(low?5:10));i++){
        const d=i*2.396+j,r=scale*.74*Math.sqrt(rnd());
        const lift=rnd();
        const at=frame(tip.x+r*cos(d),tip.y+(.44*lift-.095)*scale,tip.z+r*sin(d),d);
        const color=[0x183d32,0x305747,0x376949,0x4e7754,0x6b8345,0x849854][Math.min(5,hue+Math.floor(3.6*lift))];
        const c=(x,y,z)=>at(scale*x,scale*y,scale*z);
        const incline=.35*sin(3.5*d);
        leaf.patch(c(-.67,-.29+incline,.36),c(.67,-.27-incline,.52),c(.67,.46-incline,-.35),c(-.67,.46+incline,-.35),color,0,0,.5,1);
        if(!low&&!distant){
          leaf.patch(c(-.5,-.14,.22),c(.51,-.21,-.2),c(.36,.51,-.18),c(-.49,.54,.21),color,0,0,.5,1);
        }
      }
    }
  }
  // Cross sections share vertices, preserving the long striations of each
  // separate rock while the silhouette breaks at its horizontal joints.
  function crag(x,z,h,rx,rz,lean=0,small=false){
    const distant=abs(x)>40||abs(z)>80;
    const count=small?(low?6:8):distant?(low?8:12):(low?10:17),phase=rnd()*6.28;
    const flute=Array.from({length:count},()=>.8+.38*rnd());
    const shape=small?[0,.67,.93,1]:low?[0,.22,.5,.8,.94,1]:
      distant?[0,.17,.4,.43,.67,.88,.95,1]:[0,.12,.29,.32,.47,.62,.69,.76,.91,.96,1];
    const foot=pool-3;
    // The banks turn behind the outer galleries. Keep the capped ridge
    // and its roots outside the same contour as the fluted sides.
    const bank=(u,v)=>{
      if(abs(v)<9||abs(v)>59||h<-.5)return u;
      const limit=distant&&abs(v)>16?39.8:25.05;
      return Math.sign(x)*Math.max(abs(u),limit);
    };
    for(const t of shape){
      const taper=(1.08-t*t*.21)*(t>.94?1-3.23*(t-.94):1.);
      for(let j=0;j<count;j++){
        const a=j/count*PI*2+phase;
        const cap=1.-.82*T.MathUtils.smoothstep(t,.82,1);
        const hShift=(h-foot)*cap*(.047*sin(a*3+phase)+.023*sin(5*a-t*6)+.011*rnd());
        const r=flute[j]*taper*(.89+.22*rnd());
        const k=pos.length/3,n=j===count-1?k+1-count:k+1;
        const u=x+t*lean+rx*r*cos(a);
        const y=foot+(h-foot)*t+hShift,v=z+rz*r*sin(a);
        pos.push(bank(u,v),y,v);
        if(t>0)index.push(k-count,k,n,n,n-count,k-count);
      }
    }
    const top=pos.length/3;
    pos.push(bank(x+lean,z),h+.08,z);
    for(let i=0;i<count;i++)index.push(top,top-count+((i+1)%count),top-count+i);
    return V(bank(x+lean,z),h,z);
  }
  const ridge=[
    [-59,57,42,10,19],[-57,30,52,13,13],[-47,17,28,8,16],
    [-64,-5,63,17,17],[-55,-29,46,12,16],[-58,-53,38,14,12],
    [-55,-72,31,13,13],[-34,-93,29,11,12],[-58,-119,68,11,15],
    [31,-94,52,8,11],[47,-84,64,14,15],[60,-59,44,12,19],
    [56,-34,33,12,13],[49,-5,47,10,14],[63,16,66,12,17],[55,29,49,11,11],
    [46,51,22,8,16],[54,74,27,16,14],[28,88,33,16,13],[-29,79,28,13,12]
  ];
  for(const [x,z,h,w,d] of ridge){
    const top=crag(x,z,h,w,d,(rnd()-.5)*6);
    pine(top,4+rnd()*4);
    for(let i=0;i<(low?4:8);i++){
      const a=i*2.379+z,r=.68+.42*rnd(),k=.17+.27*rnd();
      const u=Math.sign(x)*Math.max(40.2,abs(x+r*w*cos(a))),v=z+r*d*sin(a);
      const t=crag(u,v,h*(.26+.69*rnd()),w*k,d*k,(rnd()-.5)*3);
      if(i%3===0)pine(t,3.1+rnd()*4);
    }
  }
  for(const [x,z,h,w,a] of springs){
    const p=frame(x,0,z,a);
    // A low solid lip is necessary when seen from the opposite bank.
    for(let i=-4;i<=4;i++){
      const q=p(i*w*.21,0,-3.54-abs(i)*.17);
      crag(q.x,q.z,h-.19-.12*rnd(),3.9,3.9);
    }
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        const q=p(s*(w*.54+1.37+i*.68),0,i*.69-1.45);
        if(x===-29)q.x=Math.min(-26.81,q.x);
        const t=crag(q.x,q.z,h*(1.17-i*.25)+rnd()*2,1.4+rnd(),1.45+rnd());
        if(i===0||i===2)pine(t,3.2+rnd()*3.1);
      }
    }
    for(let i=0;i<12;i++){
      const q=p((rnd()-.5)*w*1.8,0,1.22+rnd()*2.6);
      crag(q.x,q.z,pool+.16+rnd()*1.8,.48+rnd()*1.81,.79+rnd(),0,true);
    }
  }
  for(const [x,z,h,r,tree] of [
    [-25,1,1.3,3.5,8],[21,-1,1.25,4.1,10],[26,5,-2,4.3,7],[-14,-1,-3,2,6],
    [28.7,52,1,2.31,7],[-28.7,53,1.42,2.73,7],[-25.4,-63.4,.6,2.32,7],[28,-60,1.78,2.6,9]
  ]){
    pine(crag(x,z,h,r,r),tree);
    for(let i=0;i<7;i++)crag(x+r*cos(i*1.6),z+r*sin(i*1.6),pool+1+rnd()*3,r*.61,r*.47,0,true);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(index);g.computeVertexNormals();
  const cliffs=new T.Mesh(g,stone(assets));cliffs.name='悬泉 · 石屏';cliffs.receiveShadow=!low;
  const branches=bark.mesh('悬泉 · 苍松',new T.MeshLambertMaterial({map:assets.bark,vertexColors:true}));
  const needles=leaf.mesh('悬泉 · 松针',foliageMaterial(tick,assets.leaves));
  model.add(cliffs,branches,needles);
}

// Build a broad curtain plus independently advancing veins and backspray.
// Parameter t is flight time; a change at the upper sluice travels down
// along each strand before the spray and the pool calm.
function cascade(model,uniforms,low){
  const pos=[],uv=[],index=[],data=[],span=[];
  const puffs=new Batch();
  function cloud(p,w,h,alpha,fast=false,source=false){
    puffs.quad(p,p,p,p);
    for(let i=0;i<4;i++)span.push(w,h,alpha,(fast?1:0)+(source?1:0));
  }
  const columns=low?5:8,steps=low?15:23;
  for(const [id,[x,z,h,w,a,length]] of springs.entries()){
    const p=frame(x,0,z,a),depth=h-pool+.6;
    for(let j=0;j<(low?5:9);j++){
      const veil=j===0;
      const center=veil?0:(j%2?1:-1)*(.22+.26*sin(j*3.77));
      const speed=veil?.93:1+.17*sin(j*2.25);
      const width=w*(veil?.81:.149+.108*cos(j*7.64));
      for(let row=0;row<=steps;row++){
        const t=row/steps;
        for(let col=0;col<=columns;col++){
          const u=col/columns,k=pos.length/3;
          const along=w*center+width*(u-.5)*(.79+.44*t)+(.11+.24*t)*sin(t*6.9+j+u*4.3);
          const forward=length*t*speed+.32*cos(j+u*6.3)-1.89*Math.exp(-22*t);
          const q=p(along,h+.22+.19*cos(along*1.23)-depth*t*t,forward);
          if(id===0)q.x=Math.min(-24.89,q.x);
          pos.push(...q.toArray());uv.push(u,t);
          data.push(width,j*1.31,id===0?1:0,Math.sqrt(.204*depth));
          if(col&&row)index.push(k-columns-2,k-1,k,k,k-columns-1,k-columns-2);
        }
      }
    }
    for(let i=-3;i<=3;i++)cloud(p(i*w*.136,pool+.88,length+.5),w*.69,5,.49,true,id===0);
    cloud(p(0,pool+3.1,length+.52),w*2,9,.41,true,id===0);
    for(let i=0;i<(low?2:4);i++)
      cloud(p(w*sin(i*5.22)*.53,pool+depth*(.16+i*.19),length-.77),w*1.4,h*.38,.16,true,id===0);
  }
  for(const [x,y,z,w] of [[-46,6,-12,67],[45,8,5,48],[-41,21,-47,59],[53,14,-60,61],[-32,9,54,62],[34,7,60,58],[-20,-3,1,30],[19,-4,-1,38]]){
    cloud(V(x,y,z),w,w*.27,.24);
    if(!low)cloud(V(x*.9,y+1,z+2),w*.73,w*.13,.174);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('flow',new T.Float32BufferAttribute(data,4));geo.setIndex(index);
  const curtain=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 flow;
      uniform float seconds;varying vec2 st;varying vec4 band;
      void main(){
        st=uv;band=flow;
        vec3 p=position;
        float moment=uv.y*flow.w-seconds;
        p.xz+=.114*uv.y*vec2(sin(5.2*moment+flow.y),cos(7.*moment+flow.y));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D limestone;
      uniform float seconds,divert;
      varying vec2 st;varying vec4 band;
      void main(){
        float flight=st.y*band.w;
        float change=band.z*smoothstep(flight,flight+.83,divert);
        float x=st.x+.029*st.y*sin(9.*(flight-seconds)+band.y);
        vec2 t=vec2(x*band.x+band.y,flight-seconds);
        float veil=texture2D(limestone,t*vec2(.38,.048)).r;
        float mist=texture2D(limestone,t*vec2(.162,.193)+band.y).g;
        float grain=texture2D(limestone,t*vec2(.77,.11)+.046*veil).r;
        // The limestone has a narrow linear range around .51. Separate
        // dark gaps from lit filaments even once the mip chain smooths it.
        float streak=sin(t.x*17.+3.9*veil+1.13*mist+.55*sin(t.y*5.9));
        float density=smoothstep(.405,.632,veil*.42+grain*.43+mist*.15+.048*streak);
        float foam=smoothstep(.51,1.,st.y)*(.29+.56*mist);
        float tint=.5+.5*cos(t.x*6.9+veil*4.6);
        vec3 ice=mix(vec3(.019,.151,.18),vec3(.712,.887,.913),.093+.81*density+.08*tint);
        ice=mix(ice,vec3(.69,.794,.819),foam);
        ice+=vec3(.154,.079,.028)*(1.-st.y)*(.35+.65*tint);
        float edge=.5-abs(x-.5)+(grain-.51)*.24+.035*streak;
        float trim=.29*change;
        float alpha=smoothstep(trim,trim+.132,edge)*(.115+.58*density+.21*foam);
        alpha*=band.y<.1?.81:1.;
        alpha*=1.-change*(band.y<.1?.68:.83);
        gl_FragColor=vec4(ice,alpha);
        #include <colorspace_fragment>
      }`
  }));
  curtain.material.forceSinglePass=true;
  curtain.name='悬泉 · 飞练';curtain.renderOrder=1;
  const air=puffs.mesh('悬泉 · 水烟',new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 span;uniform float seconds,divert;
      varying vec2 st;varying vec3 drift;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        float fade=span.w>1.5?1.-.68*smoothstep(2.6,3.7,divert):1.;
        float fast=min(1.,span.w),phase=position.x*.41+position.z*.58;
        vec2 shift=vec2(.12*sin(phase+seconds*(.073+.41*fast)),.07*sin(phase+seconds*.59));
        view.xy+=(uv-.5+shift)*span.xy;
        st=uv;drift=vec3(phase,fast,span.z*smoothstep(2.,10.,-view.z)*fade);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform sampler2D limestone;uniform float seconds;
      varying vec2 st;varying vec3 drift;
      void main(){
        vec2 motion=vec2(.043,.01+drift.y*.24)*seconds;
        float billow=texture2D(limestone,st*.56-motion+drift.x).r;
        float wisp=texture2D(limestone,st*1.13-motion*.38+.071*billow+drift.x*.552).g;
        vec2 r=st*2.-1.;
        float visibility=1.-smoothstep(.03,1.,dot(r,r));
        gl_FragColor=vec4(mix(vec3(.973,.82,.68),vec3(.79,.953,1.),drift.y),
          visibility*drift.z*(.28+.81*billow+.46*wisp));
        #include <colorspace_fragment>
      }`
  }));
  air.geometry.setAttribute('span',new T.Float32BufferAttribute(span,4));
  air.frustumCulled=false;air.renderOrder=2;
  model.add(curtain,air);
}

export function buildCliffs(model,assets,tick,low){
  const divert={value:0};
  const uniforms={panorama:{value:assets.sky},limestone:{value:assets.grain},seconds:tick,divert};
  basin(model,uniforms);
  ravine(model,assets,tick,low);
  cascade(model,uniforms,low);
  return {update(dt,stage){
    divert.value=stage>=5?Math.min(4,divert.value+dt):0;
  }};
}
