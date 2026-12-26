import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {cos,sin,PI}=Math,tau=PI*2;
const V=(...a)=>new T.Vector3(...a);
const gilt=0xefbd62,bronze=0xa8672f,black=0x351418,lacquer=0x862018;
const finish={vertexColors:true,side:T.DoubleSide};

// Keep the four leaves in the exact local frames of each script object.
// The room dividers have a very shallow rebate where two leaves overlap.
function screens(props,assets,low){
  const material=new T.MeshStandardMaterial({...finish,roughness:.48,map:assets.grain});
  material.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      diffuseColor.rgb*=.68+.58*texture2D(map,vMapUv).r;
    `);
  };
  const templates=new Map();
  for(const o of props.instances.values()){
    if(o.model.name!=='sn05door')continue;
    for(const [i,part] of o.model.children.entries()){
      for(const old of part.material)old.visible=false;
      if(!templates.has(i)){
        const b=part.geometry.boundingBox,c=b.getCenter(V()),w=b.max.x-b.min.x,h=b.max.y-b.min.y;
        const panel=new Batch(),P=frame(c.x,b.min.y,c.z,0);
        panel.box(P,0,0,0,w,h,.74,black,13);
        panel.box(P,0,1,0,w-2,18,.82,lacquer,11);
        panel.box(P,0,22,0,w-2,h-25,.84,0xbf733c,12);
        for(const side of [1,-1]){
          const F=(x,y,z)=>P(side*x,y,side*(.44+z));
          const bar=(x,y,w,h,tint,d=.11)=>panel.box(F,x,y,0,w,h,d,tint,9);
          for(const a of [1,-1]){
            bar(a*(w/2-.92),0,1.85,h,lacquer,.19);
            bar(a*(w/2-2),2,.18,h-4,gilt);
          }
          for(const y of [0,18,20,h-3]){
            bar(0,y,w-2,2,lacquer,.17);
            bar(0,y+.27,w-3,.21,1<y?gilt:bronze,.21);
          }
          const diamond=(x,y,r,d,color)=>{
            const p=k=>F(x+r*cos(k*PI/2),y+r*sin(k*PI/2),.079);
            for(let k=0;k<4;k++)panel.pole(p(k),p(k+1),d,d,color,4);
          };
          for(let j=-1;j<=1;j++){
            const x=j*6.61;
            for(const a of [-1,1])bar(x+a*3.3,22,.38,35.6,black,.17);
            for(let k=0;k<4;k++){
              bar(x,22+8.9*k,6.7,.52,black,.16);
              diamond(x,26.46+8.9*k,3.29,.25,black);
            }
          }
          diamond(0,10,6.43,.23,bronze);
          diamond(0,10,4.92,.15,gilt);
          const q=x=>F(2.8*cos(x),10+2.8*sin(x),.14);
          const n=low?8:16;
          for(let k=0;k<n;k++)panel.pole(q(tau*k/n),q(tau*(k+1)/n),.31,.31,gilt,4);
          const pull=side*(c.x>0?-8:8);
          bar(pull,15,1.12,7.02,gilt,.37);
        }
        const leaf=panel.mesh('皇天城 · 锦棂槅扇',material);
        leaf.castShadow=leaf.receiveShadow=true;templates.set(i,leaf);
      }
      part.add(templates.get(i).clone());
    }
  }
}

// The hanging lights share two static buffers. The coloured silk is
// self-lit; reflected light is sampled from a floor-specific atlas.
function lanterns(trim,silk,low){
  const lights=[];
  function lamp(x,y,z,r,ceiling){
    const n=low?6:8;
    const p=(i,h,d)=>V(x+cos(i*tau/n)*r*d,y+r*h,z+sin(i*tau/n)*r*d);
    const post=(a,b,w,t,tint,segments=5)=>trim.pole(a,b,w*r,t*r,tint,segments);
    post(p(0,1.21,0),V(x,ceiling,z),.043,.035,bronze);
    post(p(0,-1.2,0),p(0,-1.62,0),.18,.075,gilt);
    post(p(0,-1.62,0),p(0,-2.49,0),.089,.152,0xce2317);
    for(let i=0;i<n;i++){
      const strip=(obj,h,l,d,s,tint)=>obj.quad(p(i,h,d),p(i+1,h,d),p(i+1,l,s),p(i,l,s),tint);
      strip(silk,-.89,.89,1,1,0xff9c39);
      for(const a of [1,-1]){
        strip(silk,.89*a,1.19*a,1,.52,0xf13b10);
        strip(trim,.83*a,.93*a,1.039,1.039,gilt);
        strip(trim,.71*a,.75*a,1.021,1.021,bronze);
        strip(trim,1.16*a,1.26*a,.58,.58,gilt);
        strip(trim,1.26*a,1.33*a,.58,0,black);
      }
      post(p(i,-.96,1),p(i,.96,1),.049,.052,black,4);
      if(r>.65||!low){
        const middle=h=>p(i,h,1.026).lerp(p(i+1,h,1.026),.5);
        for(const a of [1,-1])post(middle(.61*a),p(i,0,1.028),.026,.028,bronze,4);
        for(const a of [1,-1])post(middle(.61*a),p(i+1,0,1.028),.026,.028,bronze,4);
      }
      if(r>.65){
        post(p(i,.95,1),p(i,1.36,1.59),.094,.029,gilt);
        post(p(i,1.36,1.59),p(i,-.52,1.59),.018,.018,bronze);
        post(p(i,-.5,1.59),p(i,-.65,1.59),.12,.093,gilt);
        post(p(i,-.65,1.59),p(i,-1.58,1.59),.051,.099,lacquer);
      }
    }
    lights.push(V(x,y,z));
  }
  lamp(9.94,7.25,-7.74,1.14,10.2);
  for(let i=0;i<8;i++)lamp(9.94+4.53*cos(i*PI/4),6.13,-7.74+4.53*sin(i*PI/4),.4,9.62);
  for(const a of [-1,1]){
    for(const z of [5,12.65,20.25,28.52,37.71,45.32,50.58,-19,-26])lamp(9.94+a*2.66,4.51,z,.362,6.39);
    for(const x of [21.1,28.16,35.7,43.13])lamp(x,4.51,-8.32+a*2.56,.362,6.48);
  }
  for(const z of [-26.49,-5.22,11.86])lamp(-37.27,13.78,z,.55,14.77);
  lamp(-43.33,20.81,-26.49,.55,21.92);
  lamp(-38.8,20.81,10.77,.55,21.92);
  for(const x of [-44.75,-30.6])for(const z of [-27,-18,-7.8,3,11])lamp(x,5.38,z,.48,7.12);
  // The terrace eaves terminate above the balcony rails. Leave the
  // central entrance, adjacent stairs and the jump paths clear.
  for(const z of [-36.5,-28.3,-20.1,-12.,-4.,4.1,12.2,20.1])lamp(-18.91,12.05,z,.43,13.34);
  for(const z of [-11.8,-4.1,3.66,11.47])lamp(-35.13,26.22,z,.47,27.56);
  for(const x of [-22.35,-32.8,-43.25,-53.7])lamp(x,12.05,21.62,.43,13.34);
  for(const z of [-8.6,6.39])lamp(-42.32,26.36,z,.54,28.65);
  return lights;
}

// Each locator contains several silk hangings on one wall. Recover the
// intervals along that wall without filling in the door and stair openings.
function hangings(nodes,trim,cloth){
  for(const {geometry:g} of nodes){
    if(!g.groups.some(x=>x.materialIndex===23))continue;
    const b=g.boundingBox,c=b.getCenter(V()),d=b.getSize(V()),alongX=d.x>d.z;
    const coords=Array.from(g.index.array,i=>alongX?g.attributes.position.getX(i):g.attributes.position.getZ(i)).sort((a,b)=>a-b);
    const spans=[];
    for(const u of coords){
      if(!spans.length||u-spans.at(-1)[1]>2)spans.push([u,u]);
      else spans.at(-1)[1]=u;
    }
    for(const [a,b] of spans){
      const m=(a+b)*.5;
      const P=frame(alongX?m:c.x,c.y,alongX?c.z:m,alongX?0:PI/2);
      const w=.79;
      for(const s of [-1,1]){
        trim.pole(P(-w-.1,s*1.05,0),P(w+.1,s*1.05,0),.041,.041,gilt,8);
        trim.pole(P(s*.56,-1.05,0),P(s*.56,-1.48,0),.027,.062,0xb12517,6);
        const F=(x,h,v)=>P(x*s,h,v*s);
        cloth.quad(F(-w,-1.04,.022),F(w,-1.04,.022),F(w,1.04,.022),F(-w,1.04,.022),0xffd2a2);
        for(const k of [-1,1]){
          trim.box(F,k*.738,-1.036,.031,.026,2.072,.009,gilt);
          trim.box(F,0,k*.97,.031,1.45,.027,.009,gilt);
        }
      }
    }
  }
}

function halos(lights,clock){
  const size={value:810},wh=new T.Vector2();
  const mat=new T.ShaderMaterial({
    uniforms:{size,tick:clock},blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`uniform float size,tick;varying float glow;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        glow=(.92+.08*sin(tick*2.+position.x))*smoothstep(1.1,3.,-p.z)*(1.-smoothstep(57.,112.,-p.z));
        p.z+=position.y>7.&&position.x>0.?1.34:.66;
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(size*4.1/max(.01,-p.z),1.,480.);
      }`,
    fragmentShader:`varying float glow;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float a=exp(-4.2*r)*(1.-smoothstep(.51,1.,r));
        gl_FragColor=vec4(1.,.304,.056,.69*glow*a);
      }`
  });
  const m=new T.Points(new T.BufferGeometry().setFromPoints(lights),mat);
  m.name='皇天城 · 宫灯余晖';m.renderOrder=1;
  m.onBeforeRender=r=>{size.value=r.getDrawingBufferSize(wh).y;};
  return m;
}

export function buildCraft(court,nodes,props,assets,clock,low){
  screens(props,assets,low);
  if(!low)court.add(sunDust(clock));
  const trim=new Batch(),silk=new Batch(),cloth=new Batch();
  const lights=lanterns(trim,silk,low);
  hangings(nodes,trim,cloth);
  const brocade=new T.MeshStandardMaterial({...finish,map:assets.dragons,roughness:.52});
  brocade.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 coord=(vMapUv-.5)*vec2(1.,1.32)+.5;
      float ring=length(coord-.5);
      vec3 pigment=texture2D(map,coord).rgb;
      float seal=1.-smoothstep(.437,.44,ring);
      float rim=1.-smoothstep(.005,.012,abs(ring-.451));
      diffuseColor.rgb=mix(vec3(.48,.017,.006)*(.57+.51*pigment.r),
          pigment*vec3(1.7,1.,.55),seal)+vec3(.87,.51,.085)*rim;
    `);
  };
  const bronzeMesh=trim.mesh('皇天城 · 金络流苏',new T.MeshStandardMaterial({...finish,roughness:.38,metalness:.36}));
  bronzeMesh.receiveShadow=true;
  court.add(halos(lights,clock),bronzeMesh,cloth.mesh('皇天城 · 缂丝龙幡',brocade),
    silk.mesh('皇天城 · 八角纱灯',new T.MeshBasicMaterial({...finish,toneMapped:false})));
  return lights;
}

// A sparse field of dust moves through the same shafts as the projected
// window pattern. Keep it local to the galleries and away from the camera.
function sunDust(clock){
  const points=[];
  for(const y of [7.56,14.98]){
    for(let j=0;j<920;j++){
      const u=(.5+j*.618034)%1,run=.31+u*4.43;
      const h=1.79+((.5+j*.41421)%1)*2.72-.805*run;
      if(h<.3)continue;
      points.push(run-56.5,h+y,-31+46*((j*.25992)%1));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const m=new T.Points(g,new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float clock; varying float opacity;
      void main(){
        float t=clock*.53+position.z*17.7;
        vec3 q=position+vec3(.25*sin(t*.71),.14*cos(t),.28*cos(t*.81));
        vec4 p=modelViewMatrix*vec4(q,1.);
        opacity=(.35+.24*cos(t*2.))*smoothstep(.6,3.,-p.z)*(1.-smoothstep(9.,29.,-p.z));
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(16./max(.1,-p.z),1.,5.);
      }`,
    fragmentShader:`varying float opacity;
      void main(){
        gl_FragColor=vec4(1.,.7,.24,opacity*(1.-smoothstep(.06,.5,length(gl_PointCoord-.5))));
      }`
  }));
  m.name='皇天城 · 西窗浮尘';return m;
}
