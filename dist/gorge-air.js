import * as T from './vendor/three.module.js';

// The two lower springs are on the banks beside the fighting terraces.
// The taller stream is upstream of the eastern watchtower, under the cable.
const falls=[
  // rock lip x, z, height, span, outward sign, bank slope, throw
  [-99.67,30.45,13.35,4.1,-1,-.338,1.68],
  [84.42,30.05,13.8,4.5,1,.32,1.83],
  [-66.54,-23.4,23.3,7.15,-1,-.408,2.15]
];

function streamers(clock,noise,low){
  const pos=[],uv=[],flow=[],indices=[];
  const steps=low?13:24;
  for(const [x,z,h,w,sign,bend,throwX] of falls){
    // Each filament leaves the lip at a different velocity. Parametrise by
    // fall time, not height, so the sheet stretches as gravity pulls it down.
    for(const [offset,width,speed,phase] of [[0,.64,1,.3],[-.42,.14,.82,.74],[.38,.23,.72,.19],[.14,.29,1.13,.86]]){
      for(let j=0;j<=steps;j++){
        const t=j/steps;
        for(let i=0;i<=4;i++){
          const u=i/4,k=pos.length/3;
          const dz=w*(offset+width*(u-.5)*(.9+.24*t)+.017*Math.sin(4*u+t*4+phase*18));
          const dx=(speed*throwX+.29*Math.cos(phase*31+u*5))*t-.52*Math.exp(-t*14);
          pos.push(x+bend*dz+sign*dx,h-(h+.31)*t*t,z+dz);
          uv.push(u,t);flow.push(h,w*width,phase);
          if(j&&i)indices.push(k-6,k-1,k,k,k-5,k-6);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('flow',new T.Float32BufferAttribute(flow,3));
  geo.setIndex(indices);
  const mat=new T.ShaderMaterial({
    uniforms:{clock,grain:{value:noise}},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 flow;
      varying vec3 vFlow;varying vec2 vUV;varying float dist;
      uniform float clock;
      void main(){
        vFlow=flow;vUV=uv;
        vec3 p=position;
        p.x+=.067*uv.y*sin(uv.x*9.1+clock*6.-uv.y*13.2);
        vec4 view=modelViewMatrix*vec4(p,1.);
        dist=-view.z;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform sampler2D grain;uniform float clock;
      varying vec3 vFlow;varying vec2 vUV;varying float dist;
      void main(){
        float t=vUV.y;
        float s=t*sqrt(vFlow.x*.204)-clock;
        float u=vUV.x+.016*sin(s*9.+vFlow.z*30.);
        vec2 p=vec2(u*vFlow.y+.18*vFlow.z,s);
        float stream=texture2D(grain,p*vec2(.176,.029)+vFlow.z).r;
        float splash=texture2D(grain,p*vec2(.36,.19)).g;
        float jet=texture2D(grain,p*vec2(.49,.054)+.17*splash).r;
        float edge=smoothstep(.02,.21,min(u,1.-u)+.094*(jet-.45));
        float haze=smoothstep(.54,1.,t);
        float foam=clamp(.6*stream+.46*jet+.29*splash+.17*haze,0.,1.);
        vec3 water=mix(vec3(.065,.216,.246),vec3(.93,.977,1.),foam);
        water=mix(water,vec3(.62,.735,.78),smoothstep(34.,125.,dist));
        float alpha=edge*(.11+.61*foam+.12*haze)*smoothstep(.08,.61,dist);
        gl_FragColor=vec4(water,alpha);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.name='一线天 · 悬泉';mesh.renderOrder=1;
  return mesh;
}

// Batched soft mist at the feet of the waterfalls and beyond each crossing.
// View-facing quads have a short near fade so walking through spray stays clear.
function spindrift(clock,grain,low){
  const pos=[],uv=[],size=[],idx=[];
  function puff(x,y,z,w,h,opacity){
    const j=pos.length/3;
    for(let i=0;i<4;i++){
      pos.push(x,y,z);uv.push(i%2,Math.floor(i/2));size.push(w,h,opacity);
    }
    idx.push(j,j+1,j+2,j+1,j+3,j+2);
  }
  for(const [x,z,,w,sign,bend,d] of falls){
    for(let i=-1;i<=1;i++){
      const dz=i*w*.31;
      puff(x+sign*(d+.35)+bend*dz,.55,z+dz,4.1,3.6,.48);
    }
    puff(x+sign*d,1.5,z,w*1.44,7,.31);
    if(!low)puff(x+sign*d,3.2,z,w*1.95,6.1,.21);
  }
  for(const [x,y,z] of [[-69,6,-42],[-47,2,-68],[68,3,-38],[46,2,-63],[-4,4,-66],[-4,3,-108],[-111,1,49],[104,1,53]]){
    puff(x,y,z,33,10,.195);
    if(!low)puff(x-2,y+1,z-5,26,6,.215);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('extent',new T.Float32BufferAttribute(size,3));
  geo.setIndex(idx);
  const mat=new T.ShaderMaterial({
    uniforms:{clock,grain:{value:grain}},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec3 extent;
      uniform float clock;varying vec2 vUv;varying vec3 air;
      void main(){
        float phase=position.x*.37+position.z*.17;
        float spray=1.-step(18.,extent.x);
        vec4 view=modelViewMatrix*vec4(position,1.);
        view.xy+=extent.xy*(uv-.5+vec2(.17*sin(clock*(.123+.49*spray)+phase),.061*cos(clock*.72+phase)));
        air=vec3(phase,spray,extent.z*smoothstep(.8,9.,-view.z));
        vUv=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 vUv;varying vec3 air;uniform sampler2D grain;uniform float clock;
      void main(){
        vec2 q=2.*vUv-1.;
        float mask=1.-smoothstep(.03,1.,dot(q,q));
        vec2 drift=clock*vec2(.045,.024+air.y*.155);
        float billow=texture2D(grain,vUv*.61+air.x-drift).r;
        float veil=texture2D(grain,vUv*.29+.036*billow+air.x*.51-drift*.43).g;
        gl_FragColor=vec4(mix(vec3(.88,.91,.935),vec3(.73,.88,.945),air.y),mask*air.z*(.29+.69*billow+.59*veil));
      }`
  });
  const m=new T.Mesh(geo,mat);m.name='一线天 · 谷岚';m.renderOrder=2;
  return m;
}

function swifts(clock){
  const pos=[],ids=[];
  function triangle(id,...points){
    pos.push(...points.flat());ids.push(id,id,id);
  }
  for(let i=0;i<7;i++){
    triangle(i,[-.41,0,0],[.28,.01,.063],[.28,.01,-.063]);
    for(const s of [-1,1]){
      triangle(i,[-.06,0,0],[.13,.035,0],[.18,.03,s*.32]);
      triangle(i,[.18,.03,s*.32],[-.06,0,0],[-.19,0,s*.71]);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('bird',new T.Float32BufferAttribute(ids,1));
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock},
    vertexShader:`
      attribute float bird;uniform float clock;varying float distanceToEye;
      void main(){
        float t=.25*clock+bird*.081;
        float phase=clock*14.7+bird*3.77;
        vec3 p=position;
        float flap=.21+.92*sin(phase)*smoothstep(.14,.58,sin(t*6.+bird));
        float angle=flap*min(1.,abs(p.z)*2.);
        p.y+=abs(p.z)*sin(angle);p.z*=cos(angle);
        vec3 motion=vec3(26.*cos(t),3.*cos(t*1.8),-13.*sin(t));
        vec3 forward=normalize(motion);
        vec3 side=normalize(cross(forward,vec3(0.,1.,0.)));
        vec3 centre=vec3(-56.+26.*sin(t),32.7+1.6*sin(t*1.8)+sin(bird*7.8)*1.4,-49.+13.*cos(t)+cos(bird*3.42)*2.);
        vec4 view=modelViewMatrix*vec4(centre+p.x*forward+p.z*side+vec3(0.,p.y,0.),1.);
        distanceToEye=-view.z;gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying float distanceToEye;
      void main(){gl_FragColor=vec4(mix(vec3(.149,.139,.151),vec3(.69,.74,.77),smoothstep(20.,156.,distanceToEye)),1.);}`
  });
  const m=new T.Mesh(geo,mat);m.name='一线天 · 飞燕';m.frustumCulled=false;return m;
}

export function livingRavine(model,assets,low,clock){
  model.add(streamers(clock,assets.grain,low),spindrift(clock,assets.grain,low),swifts(clock));
}
