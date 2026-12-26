import * as T from './vendor/three.module.js';
import {Batch} from './snow-city-craft.js';
import {foliageMaterial} from './autumn-canopy.js';
const {sin,cos,PI}=Math;
const v=(x,y,z)=>new T.Vector3(x,y,z);

export function goldTrees(parent,nodes,assets,clock,low){
  // A single contact node contains all 38 trunks. Anchor each root to
  // its own cluster of ground vertices regardless of the mesh ordering.
  const pos=nodes.find(n=>n.name==='Object151').geometry.attributes.position;
  const anchors=[];
  for(let i=0;i<pos.count;i++){
    if(pos.getY(i)>.38)continue;
    const x=pos.getX(i),z=pos.getZ(i);
    let anchor=anchors.find(p=>Math.hypot(p.x-x,p.z-z)<1.6);
    if(!anchor){anchor={x,z,n:0};anchors.push(anchor);}
    anchor.n++;anchor.x+=(x-anchor.x)/anchor.n;anchor.z+=(z-anchor.z)/anchor.n;
  }
  const stems=new Batch(),leaves=new Batch(),floor=new Batch(),fall=[];
  let seed=1389;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const colors=[[0xda8315,0xf4b526,0xf5c94c,0xe69816],[0xcd4915,0xec7625,0xbb360f,0xe76b1f],
    [0x9b932d,0xbbac32,0xd9bb48,0x808d32]];
  const offset=(p,a,r,y)=>v(p.x+cos(a)*r,p.y+y,p.z+sin(a)*r);
  for(let {x,z} of anchors){
    const p=v(x,-.11,z),start=rand()*PI*2,scale=.89+.26*rand();
    const palette=colors[rand()<.58?0:rand()<.55?1:2],pigment=()=>palette[Math.floor(rand()*4)];
    const waist=offset(p,start,.23,3.14),crown=offset(waist,start+.8,.49,3.9*scale);
    stems.pole(p,waist,.511,.28,0xb7a19a,9);
    stems.pole(waist,crown,.295,.123,0x95867b,7);
    for(let j=0;j<5;j++){
      const a=start+j*1.257;
      stems.pole(offset(p,a,.92,.048),offset(p,a,.14,1.14),.135,.221,0x917a66,5);
    }
    const count=low?9:14;
    for(let j=0;j<count;j++){
      const t=(j+.3)/count,a=start+2.4*j+rand()*.38;
      const origin=waist.clone().lerp(crown,t),r=(2.61+.89*rand())*scale*(1-.85*t**3);
      const elbow=offset(origin,a+.19,r*.54,1.02),tip=offset(elbow,a-.32,r*.46,.85+rand()*.76);
      stems.pole(origin,elbow,.141*(1-.5*t),.083,0x8c776d,5);
      stems.pole(elbow,tip,.092,.034,0xb8a295,4);
      for(let k=0;k<(low?3:6);k++){
        const angle=a+2.4*k;
        const mid=offset(tip,angle,.47+rand()*.82,rand()*.93-.56);
        if(!low&&k<3)stems.pole(elbow,mid,.046,.012,0x958276,4);
        for(let s=0;s<2;s++){
          const b=angle+s*1.69,R=(low?1.82:1.48)*(.76+.41*rand());
          const w=v(cos(b)*R,.19,sin(b)*R),tilt=.15+1.31*rand();
          const h=v(-sin(b)*cos(tilt)*R,sin(tilt)*R,cos(b)*cos(tilt)*R);
          const q=(u,d)=>mid.clone().addScaledVector(w,u).addScaledVector(h,d);
          leaves.patch(q(-1,-1),q(1,-1),q(1,1),q(-1,1),pigment(),.503,.003,.997,.997);
        }
      }
    }
    for(let i=0;i<(low?44:129);i++){
      const a=rand()*6.28,b=rand()*6.28;
      const root=offset(p,a,.53+rand()**1.39*5.77,.12+rand()*.023),r=.033+rand()*.068;
      floor.quad(root,offset(root,b-.59,r*1.35,0),offset(root,b,r*2,.016),offset(root,b+.59,r*1.35,0),pigment());
    }
    for(let k=0;k<(low?6:21);k++)fall.push(x+rand()*6-3,rand()*8.8,z+rand()*6-3);
  }
  // Fallen leaves catch at the two ends of the arch, with a few carried
  // along the waterline. Reuse the street litter batch and keep the lane clear.
  for(const [u,w] of [[8.31,39.2],[14.86,42],[15.4,52.7],[8.25,60.3],[14.9,64.7],[9.8,68.6]]){
    for(let j=0;j<(low?12:31);j++){
      const a=rand()*PI*2,b=rand()*PI*2,r=.045+rand()*.077;
      const x=u+cos(a)*rand()*.66,z=w+sin(a)*rand()*2.76;
      const p=v((x-z)*Math.SQRT1_2,-12.232+rand()*.012,(x+z)*Math.SQRT1_2);
      floor.quad(p,offset(p,b-.55,r*1.32,0),offset(p,b,r*2,.024),offset(p,b+.55,r*1.32,0),colors[j%2][j%4]);
    }
  }
  const bark=new T.MeshStandardMaterial({vertexColors:true,map:assets.bark,side:T.DoubleSide,bumpMap:assets.bark,bumpScale:.1});
  const litter=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  for(const [batch,material,name] of [[stems,bark,'老干'],[leaves,foliageMaterial(clock,assets.leaves),'秋冠'],[floor,litter,'落叶']]){
    const o=batch.mesh('婺州 · '+name,material);o.castShadow=batch!==floor;o.receiveShadow=true;parent.add(o);
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(fall,3));
  const gold=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{tick:clock},transparent:true,depthWrite:false,
    vertexShader:`uniform float tick; varying float spin; varying float age;
      void main(){
        vec3 p=position;float w=tick*.93+p.x*7.32;
        p.y=mod(p.y-tick*(.58+.18*cos(p.z*7.)),8.8);age=smoothstep(0.,1.,min(p.y,8.8-p.y));
        p.x+=sin(w)+.24*cos(2.71*w)+(8.8-p.y)*.27;p.z+=.63*cos(w);
        vec4 v=modelViewMatrix*vec4(p,1.);spin=w+p.y*2.4;gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(93./max(1.,-v.z),1.,29.);
      }`,
    fragmentShader:`varying float spin;varying float age;void main(){
      vec2 p=gl_PointCoord-.5;float a=sin(spin),b=cos(spin);
      vec2 q=vec2(p.x*a+p.y*b,(p.x*b-p.y*a)*(2.+sin(spin*1.7)));
      gl_FragColor=vec4(1.,.61+.14*a,.093,.83*age*(1.-smoothstep(.35,.47,length(q))));
    }`
  }));
  gold.name='婺州 · 风起金叶';parent.add(gold);
}

export function eveningSky(assets,clock){
  const mesh=new T.Mesh(new T.SphereGeometry(930,48,30),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,toneMapped:false,
    uniforms:{panorama:{value:assets.peaks},vapor:{value:assets.grain},time:clock},
    vertexShader:`varying vec3 ray;void main(){
      ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      gl_Position.z=gl_Position.w*.999999;
    }`,
    fragmentShader:`varying vec3 ray;uniform sampler2D panorama,vapor;uniform float time;
      void main(){
        vec3 d=normalize(ray);float h=asin(clamp(d.y,-1.,1.));
        vec2 L=normalize(vec2(-.82,-.58)),az=d.xz/max(.001,length(d.xz));
        float forward=dot(L,az),side=dot(vec2(-L.y,L.x),az);
        float theta=atan(side,forward);
        float u=fract(.434+theta*.1591549);
        float v=.068+h*.818;
        float grain=texture2D(vapor,vec2(side+.25*forward,h*3.7)+time*.0027).r;
        vec2 uv=vec2(u,clamp(v+.011*grain*smoothstep(.36,.66,v),.002,.997));
        vec3 sky=texture2D(panorama,uv).rgb;
        if(u<.043)sky=mix(texture2D(panorama,vec2(1.-u,uv.y)).rgb,sky,smoothstep(0.,.043,u));
        vec3 fog=mix(vec3(.43,.54,.66),vec3(.94,.564,.27),smoothstep(.34,1.,forward));
        sky=mix(fog,sky,.4+.6*smoothstep(-.07,.24,v+grain*.06));
        float glow=pow(max(0.,dot(d,normalize(vec3(-.82,.55,-.58)))),47.);
        sky+=vec3(.37,.158,.031)*glow;
        sky=mix(sky,vec3(.058,.119,.209),smoothstep(.79,1.09,v));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  // Opaque walls and the vaulted ceiling already fill most pixels below
  // the bridge. Let their depth reject the sky before evaluating the clouds.
  mesh.name='婺江 · 霁霞';mesh.frustumCulled=false;mesh.renderOrder=900;return mesh;
}
