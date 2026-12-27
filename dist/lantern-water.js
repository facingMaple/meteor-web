import * as T from './vendor/three.module.js';
import { Batch,frame } from './snow-city-craft.js';
import { streetMirror } from './jinhua-stone.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);

export function lanternGlow(lights,tick){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(lights.flatMap(a=>a.slice(0,3)),3));
  geo.setAttribute('size',new T.Float32BufferAttribute(lights.map(a=>a[3]),1));
  const points=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,uniforms:{tick},
    vertexShader:`uniform float tick;attribute float size;varying float power;
      void main(){
        vec4 q=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*q;
        gl_PointSize=clamp(size*1450./max(.1,-q.z),2.,380.);
        power=(.94+.06*sin(4.1*tick+position.x*8.+position.z))*(1.-smoothstep(22.,112.,-q.z));
      }`,
    fragmentShader:`varying float power;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(1.,.47,.115,power*(.32*exp(-r*5.5)+.4*exp(-r*28.)));
      }`
  }));
  points.name='灯晕';
  return points;
}

// A single reflection camera covers the whole walkable plane. The canal has
// its own moving surface and never triggers another render pass.
export function quayFloor(model,decks,art,tick,low){
  const paving=new Batch();
  for(const [width,z0,z1] of decks)
    paving.quad(V(-width,0,z1),V(width,0,z1),V(width,0,z0),V(-width,0,z0));
  const uniforms={rainMap:{value:art.sky},skyColor:{value:art.sky},rainView:{value:new T.Matrix4()},reflectGain:{value:0},
    stone:{value:art.paving},grain:{value:art.grain},basalt:{value:art.slate},timber:{value:art.wood}};
  const floor=paving.mesh('雨后 · 青石长街',new T.MeshStandardMaterial({roughness:.58}));
  floor.receiveShadow=true;
  floor.material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms);
    s.vertexShader='varying vec3 site;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsite=position;');
    s.fragmentShader=`varying vec3 site;
      uniform sampler2D rainMap,skyColor,stone,grain,basalt,timber;
      uniform mat4 rainView;uniform float reflectGain;
      float lottery(vec2 a){return fract(sin(dot(a,vec2(71.133,27.719)))*43758.5453);}
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=site.xz;
      bool wood=abs(q.y)<7.;
      float x=abs(q.x);
      float n=texture2D(grain,q*.114).r;
      float speck=texture2D(grain,q*.83).r;
      bool trim=abs(x-5.)<.39||abs(abs(q.y)-8.)<.55;
      vec2 st=wood?q/vec2(7.,.35):trim?q/vec2(.78,1.6):q/vec2(2.5,1.);
      if(!wood&&!trim)st.x+=mod(floor(st.y),2.)*.5;
      vec2 seed=floor(st);
      float shade=lottery(seed);
      vec2 margin=(.5-abs(fract(st)-.5))*(wood?vec2(7.,.35):vec2(2.5,1.));
      float joint=min(margin.x,margin.y);
      float pixel=min(.17,max(fwidth(q.x),fwidth(q.y)));
      float seam=smoothstep(-pixel*.46,.019+pixel*.56,joint+.012*(speck-.35));
      vec3 tile=texture2D(stone,q*.146).rgb;
      vec3 rock=texture2D(basalt,q*.24+.19*shade).rgb;
      vec3 deck=texture2D(timber,vec2(q.x*.16,q.y*.44+shade)).rgb;
      vec3 albedo=wood?deck*vec3(2.65,1.9,1.55):trim?rock*.68:mix(rock*1.38,tile,.38);
      float wet=smoothstep(.11,.55,.83*n+.43*speck+.17*sin(q.y*.66+q.x));
      float border=1.-smoothstep(.012,.026,abs(abs(x-5.)-.32));
      albedo=mix(albedo,vec3(.49,.27,.087),border*.67);
      diffuseColor.rgb=albedo*(.59+.51*shade)*(.32+.68*seam)*(.79+speck*.62)*(1.-.32*wet);
      float relief=.008*seam+.017*speck+.023*n+.016*albedo.g;
    `).replace('#include <normal_fragment_maps>',`
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(slope.x*r1+slope.y*r2));
      roughnessFactor=mix(.76,.39,wet);
    `).replace('#include <opaque_fragment>',`
      vec3 eye=normalize(cameraPosition-site);
      vec3 reflection=texture2D(skyColor,vec2(.47+.28*eye.x,.32+eye.y*.63)).rgb*.33;
      if(reflectGain>.5){
        vec4 proj=rainView*vec4(site,1.);
        vec2 uvR=proj.xy/max(.001,proj.w)*.5+.5;
        vec2 jitter=(vec2(n,speck)-.3)*.026+slope*.56;
        vec3 sampleR=texture2D(rainMap,uvR+jitter).rgb;
        reflection=mix(reflection,sampleR,1.-smoothstep(.43,.51,max(abs(uvR.x-.5),abs(uvR.y-.5))));
      }
      float grazing=pow(clamp(1.-eye.y,0.,1.),2.5);
      outgoingLight+=min(reflection,vec3(1.25))*(.28+.72*wet)*(.084+.49*grazing)*seam;
      vec2 pool=vec2(x-20.8,mod(q.y+4.,8.)-4.);
      float light=exp(-.25*dot(pool,pool))+exp(-.12*pow(abs(x-6.3),2.)-.2*pow(abs(q.y-5.),2.));
      outgoingLight+=vec3(.42,.113,.014)*light*seam*(.28+.9*speck);
      #include <opaque_fragment>
    `);
  };
  model.add(floor);
  return low?null:streetMirror(floor,tick,uniforms);
}

function boats(tick){
  const group=new T.Group(),hull=new Batch(),gold=new Batch(),lights=[];
  group.name='十二盏药方灯';
  for(let i=0;i<12;i++){
    const x=(i%6-2.5)*2.72+Math.sin(i*7)*.62,y=.045,z=-Math.floor(i/6)*2.37-.62*Math.sin(i*2);
    const p=frame(x,y,z,1.24+Math.cos(i*4)*.51);
    // Fold a long prow and gunwales around a recessed wick. Each side
    // has an illuminated inner face and a darker, red waxed outside.
    for(const s of [-1,1]){
      const keel=p(0,-.07,0),edge=p(.44*s,.36,0);
      for(const k of [-1,1]){
        const bow=p(0,.68,k*1.09),chine=p(0,-.035,k*.61),fold=p(s*.34,.38,k*.49);
        hull.quad(keel,edge,fold,chine,0xaf381c);
        hull.quad(chine,fold,bow,chine,0xf9a738);
        hull.quad(edge,fold,bow,p(0,.105,0),k===s?0xffe29f:0xffac3f);
        hull.quad(edge,fold,p(s*.34,.442,k*.49),p(.44*s,.41,0),0xffebc2);
      }
    }
    // A folded prescription, wax-sealed and tied behind the wick.
    hull.box(p,0,.32,-.42,.46,.042,.312,0xffefcf);
    hull.box(p,0,.362,-.42,.034,.006,.312,0x903624);
    hull.box(p,0,.362,-.42,.46,.006,.024,0x903624);
    hull.pole(p(0,.368,-.42),p(0,.395,-.42),.068,.066,0xb6230c,8);
    gold.pole(p(0,.14,0),p(0,.62,0),.21,.18,0xffd474,8);
    gold.pole(p(0,.62,0),p(0,.85,0),.12,.01,0xfffae8,6);
    lights.push([x,y+.64,z,1.56]);
  }
  group.add(hull.mesh('纸舟',new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})),
    gold.mesh('灯芯',new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false})),lanternGlow(lights,tick));
  return group;
}

export function nightRiver(model,art,tick){
  const uniforms={sky:{value:art.sky},noiseTex:{value:art.grain},tick};
  const sky=new T.Mesh(new T.SphereGeometry(540,36,22),new T.ShaderMaterial({
    uniforms,side:T.BackSide,toneMapped:false,depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      gl_Position.z=gl_Position.w*.999999;}`,
    fragmentShader:`uniform sampler2D sky,noiseTex;uniform float tick;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float theta=atan(d.x,-d.z)+.34;
        float h=asin(clamp(d.y,-1.,1.));
        float n=texture2D(noiseTex,d.xz+vec2(h*3.+tick*.003,tick*.001)).r;
        float u=.4863+theta*.236,v=.223+h*.84+n*.007;
        vec3 col=texture2D(sky,vec2(1.-abs(1.-abs(u)),clamp(v,.001,.998))).rgb;
        col=mix(col,vec3(.01,.028,.07),max(smoothstep(2.68,3.14,abs(theta-.34)),smoothstep(.9,1.16,v)));
        col=mix(vec3(.106,.18,.29),col,smoothstep(.02,.43,v));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='夜渡 · 云月';sky.frustumCulled=false;
  const water=new T.Mesh(new T.PlaneGeometry(245,245),new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec3 site;
      void main(){site=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);}`,
    fragmentShader:`uniform sampler2D noiseTex,sky;uniform float tick;varying vec3 site;
      void main(){
        vec2 p=site.xz;
        vec3 eye=normalize(cameraPosition-site);
        float a=texture2D(noiseTex,p*vec2(.061,.27)+vec2(tick*.023,-tick*.06)).r;
        float b=texture2D(noiseTex,p*vec2(.24,.093)+vec2(tick*.039,tick*.017)).r;
        float chop=a+b-.65;
        float glint=smoothstep(.25,.68,chop);
        vec3 c=vec3(.006,.043,.061)+texture2D(sky,vec2(.485+.31*eye.x+.03*chop,.3+eye.y*.41+a*.12)).rgb*.14;
        vec2 lane=p+(chop-.17)*2.-eye.xz*2.;
        vec2 dist=abs(fract(lane*vec2(.128,.167))-.5);
        float beacon=exp(-14.*mix(dist.x,dist.y,abs(eye.x)));
        c+=vec3(1.,.34,.057)*beacon*(.28+glint)*(.36+chop);
        c+=vec3(.16,.36,.52)*glint*.38;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  water.name='水巷';water.rotation.x=-Math.PI/2;water.position.y=-1.4;
  const convoy=boats(tick);
  const cups=new Batch(),lights=[];
  for(let i=0;i<84;i++){
    const x=(i%2?1:-1)*(22.96+Math.sin(i*5.42)*1.68+1.62),z=Math.sin(i*1.102)*57;
    const p=frame(x,-1.37,z,i);
    cups.box(p,0,0,0,.45,.19,.45,0xff7925);
    cups.box(p,0,.19,0,.31,.07,.31,0xffef9d);
    lights.push([x,-1.05,z,.72]);
  }
  const votives=cups.mesh('漂灯',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  votives.add(lanternGlow(lights,tick));
  // The answering lights rise one after another across the north channel.
  const replies=[];
  for(const x of [-6.6,3.8,-1.2]){
    const lamp=new Batch();
    lamp.pole(V(0,-.37,0),V(0,.37,0),.31,.31,0xffbe5c,8);
    lamp.pole(V(0,.36,0),V(0,.46,0),.32,.18,0xb7421e,8);
    lamp.pole(V(0,-.37,0),V(0,-.49,0),.32,.18,0xb7421e,8);
    const reply=lamp.mesh('彼岸 · 回灯',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
    reply.position.set(x,.61,-62.72);
    reply.add(lanternGlow([[0,0,0,2.89]],tick));replies.push(reply);
  }
  model.add(sky,water,convoy,votives,...replies);
  let travel=0;
  return (dt,stage)=>{
    const t=tick.value;
    votives.position.set(0,.062*Math.sin(t*1.89),1.46*Math.sin(t*.32));
    convoy.visible=stage>=6;
    travel=convoy.visible?Math.min(1,travel+dt/6.8):0;
    convoy.position.set(.39*Math.sin(t),-1.39+.049*Math.sin(3*t),-52.8-travel*6.1);
    convoy.rotation.y=.045*Math.cos(t*.94);
    for(let i=0;i<replies.length;i++){
      const rise=T.MathUtils.smoothstep(travel,.36+i*.093,.55+i*.093);
      replies[i].visible=rise>0;
      replies[i].position.y=.32+2.21*rise+.095*Math.sin(3*t+i);
    }
  };
}
