import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';

const {PI,cos,sin,abs,max}=Math, tau=2*PI;
const V=(...p)=>new T.Vector3(...p);
const bronze=0x8c5631,gold=0xffcf78,green=0x245153,deep=0x1a292e;
const cx=-.8864,cz=-1.369;

// Flatten the dial onto the three grades of the central inlaid stone.
// Keep both seams in the grid so none of its triangles bridge the slopes.
function dial(group,assets,clock){
  const g=new T.PlaneGeometry(9,9,1,3);
  g.rotateX(-PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=[-4.5,-1.525,1.525,4.5][Math.floor(i/2)];
    p.setXYZ(i,p.getX(i),.0224*max(0,abs(z)-1.525),z);
  }
  const m=new T.ShaderMaterial({
    uniforms:{clock,bronzeMap:{value:assets.dragons},grain:{value:assets.grain}},
    vertexShader:`
      varying vec2 point;
      void main(){point=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 point;
      uniform sampler2D bronzeMap,grain;
      uniform float clock;
      float line(float d,float w){float blur=max(.006,fwidth(d)*.66);return 1.-smoothstep(w-blur,w+blur,abs(d));}
      void main(){
        float r=length(point);
        if(r>4.49)discard;
        float a=atan(point.y,point.x);
        vec3 image=texture2D(bronzeMap,point.yx/7.24+.5).rgb;
        float patina=texture2D(grain,point*.39).r;
        float pulse=.64+.26*cos(clock*.86-r*1.7);
        float brass=line(r-4.43,.042)+line(r-4.32,.012)+line(r-3.57,.033)+line(r-3.51,.012)+line(r-3.02,.013);
        float band=step(3.64,r)*step(r,4.27);
        float sector=mod(a+.1308997,.2617994)-.1308997;
        float bar=mod(r-3.65,.196)-.098;
        float gap=step(.5,fract(floor((r-3.65)/.196)*.38196+floor(a*3.81972+.5)*.618));
        float seal=line(bar,.042)*step(abs(sector),.081)*step(.012*gap,abs(sector));
        brass+=band*(line(.12-abs(sector),.002)+seal);
        float lit=line(r-3.37,.015)*smoothstep(.35,.75,cos(a*24.+clock*1.4));
        lit+=line(r-4.24,.012)+line(r-.34,.034)+line(r-.5,.016);
        vec3 stone=vec3(.013,.061,.068)*(.73+patina);
        vec3 carved=image*vec3(1.33,1.56,1.47)*(.78+.23*cos(a*2.+1.5));
        vec3 c=mix(carved,stone,smoothstep(3.41,3.52,r));
        c=mix(c,vec3(.75,.38,.091)*(.63+.71*patina),min(1.,brass));
        c+=vec3(.038,.69,.54)*(lit+.25*exp(-r*r*.5))*pulse;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const obj=new T.Mesh(g,m);obj.name='天枢 · 龙纹分野盘';
  obj.position.set(cx,12.344,cz);group.add(obj);
}

function band(radius,width,rank,metal,glint,low){
  const edge=new Batch(),light=new Batch();
  const n=low?72:144, p=(a,r,z)=>V(cos(a)*r,sin(a)*r,z);
  const t=width*.42,outer=radius+width,inner=radius-width;
  function strip(a,b,r0,r1,z0,z1,color,batch=edge){
    batch.quad(p(a,r0,z0),p(b,r0,z0),p(b,r1,z1),p(a,r1,z1),color);
  }
  for(let j=0;j<n;j++){
    const a=tau*j/n,b=tau*(j+1)/n;
    strip(a,b,outer,outer,-t,t,bronze);
    strip(a,b,inner,inner,-t,t,green);
    for(const sign of [-1,1]){
      const z=sign*t;
      strip(a,b,inner,outer,z,z,rank?green:deep);
      strip(a,b,outer,outer-.046,z,z*1.25,gold);
      strip(a,b,inner,inner+.06,z,z*1.26,gold);
      strip(a,b,radius-.018,radius+.018,z*1.06,z*1.06,rank===1?0x94f8fc:0xffb84f,light);
      if(!low||!rank)strip(a,a+.008,inner+.056,j%3?radius-.018:outer-.046,z*1.12,z*1.12,0xe3a949);
    }
  }
  for(let j=0;j<12;j++){
    const a=tau*j/12, length=rank?.23:(j%3?.5:1.27);
    const point=(u,r,h)=>p(a+u,outer+r,h);
    for(const s of [-1,1]){
      const root=point(0,-width,s*.32), l=point(-.036,-.025,0), r=point(.036,-.025,0),tip=point(0,length,0);
      edge.quad(l,tip,root,l,bronze);edge.quad(root,tip,r,r,gold);
      light.pole(point(0,-width,s*.31),point(0,-width,s*.36),width*.48,width*.24,0x8afaff,6);
      if(!rank&&j%3===0)for(const k of [-1,1]){
        edge.quad(point(k*.045,0,0),point(k*.053,.32,.09),point(k*.015,.78,0),point(k*.028,.045,-.03),gold);
      }
    }
  }
  const layer=new T.Group();layer.name='天枢 · '+['子午环','黄道环','赤道环'][rank];
  layer.add(edge.mesh('错金青铜',metal),light.mesh('嵌玉游丝',glint));
  return layer;
}

export function buildOrbit(group,assets,clock,low){
  dial(group,assets,clock);
  const pivot=new T.Group();pivot.position.set(cx,26.2,cz);
  pivot.name='天枢 · 浑天仪';group.add(pivot);
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.31,metalness:.53,side:T.DoubleSide,
    bumpMap:assets.grain,bumpScale:.003,emissive:0x361802,emissiveIntensity:.5});
  const glint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const rings=[[5.86,.246],[4.97,.195],[4.03,.15]].map(([r,w],i)=>band(r,w,i,metal,glint,low));
  pivot.add(...rings);
  const moon=new T.Mesh(new T.SphereGeometry(2.39,low?32:64,low?24:40),new T.ShaderMaterial({
    uniforms:{clock,veins:{value:assets.grain},craters:{value:assets.shale}},
    vertexShader:`
      varying vec3 n,d;
      void main(){
        n=normalize(normalMatrix*normal); d=normalize(position);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D veins,craters;uniform float clock; varying vec3 n,d;
      void main(){
        vec3 ax=normalize(n);
        float rim=1.-clamp(ax.z,0.,1.);
        // Wrap two intersecting bands of nephrite around the core without
        // longitude seams. The strata rotate independently of the metal.
        vec2 s=vec2(d.z+d.x*.44,d.y+d.z*.31)*.69;
        float a=texture2D(veins,s*.54+clock*.013).g;
        float b=texture2D(craters,s*1.34+vec2(a*.31,-clock*.006)).g;
        float eddy=sin(5.36*d.y+2.21*d.z+1.6*sin(3.2*d.z+2.4*d.x+clock*.15)+a*4.1+2.*b);
        float lace=texture2D(veins,vec2(s.x+eddy*.12,s.y*.71-clock*.013)).r;
        float sun=smoothstep(-.4,1.,dot(vec3(-.41,.82,.33),ax));
        float jade=smoothstep(.26,.86,.84*a+1.17*b+.49*lace+.17*eddy);
        vec3 c=mix(vec3(.002,.027,.072),vec3(.028,.46,.43),jade);
        c+=vec3(.24,.65,.53)*smoothstep(.63,1.,eddy)*(.23+b)*jade;
        c+=vec3(.27,.72,.77)*sun*sun*(.34+.7*jade);
        c+=vec3(.68,.96,.77)*pow(sun,9.)+.19*pow(rim,2.);
        c+=vec3(.57,.94,.94)*smoothstep(.58,.84,rim);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  moon.name='天枢 · 玄珠';pivot.add(moon);
  const aura=new T.Mesh(new T.PlaneGeometry(17,17), new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{clock},
    vertexShader:`varying vec2 q;void main(){q=position.xy;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=q;gl_Position=projectionMatrix*c;}`,
    fragmentShader:`uniform float clock;varying vec2 q;
      void main(){float r=max(0.,length(q)-2.38);float a=atan(q.y,q.x);
        float v=exp(-r*1.2)*(.75+.24*sin(29.*a+clock*.33)*sin(11.*a-clock*.3));
        gl_FragColor=vec4(.32,.92,1.,.39*v+.22*exp(-r*6.));}`
  }));
  aura.name='天枢 · 玉晕';pivot.add(aura);
  const stars=new T.Group(),map=new Batch();
  const orb=new T.OctahedronGeometry(.135,1);
  const white=new T.MeshBasicMaterial({color:0xffe0a0,toneMapped:false});
  for(let i=0;i<7;i++){
    const a=i*2.4,r=7.2+.83*sin(i*4),gem=new T.Mesh(orb,white);
    gem.position.set(cos(a)*r,sin(2*a)*2.03,sin(a)*r);stars.add(gem);
    if(i)map.pole(gem.position,stars.children[i-1].position,.012,.012,0xffbd6e,3);
  }
  stars.add(map.mesh('天枢 · 星轨',glint));pivot.add(stars);
  return ()=>{
    const t=clock.value;pivot.position.y=26.2+.22*sin(t*.5);
    rings[0].rotation.set(.055*cos(t*.35),PI/2+.18*sin(.21*t),t*.049);
    rings[1].rotation.set(.34+t*.118,.7,t*.1);
    rings[2].rotation.set(-.47,1.97+t*.17,.55);
    moon.rotation.y=t*.072;stars.rotation.y=-t*.122;
  };
}
