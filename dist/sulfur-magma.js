import * as T from './vendor/three.module.js';

const level=-11.45;
const V=(...v)=>new T.Vector3(...v);
const {sin,cos,PI}=Math;

// Intersect rock contacts with the waterline. Paint a narrow distance
// field onto the new river grid so the hot shear follows the actual coast.
function riverBed(nodes,impacts,low){
  const step=low?4:2.5, left=-288,top=-196;
  const nx=Math.ceil(480/step)+1,nz=Math.ceil(390/step)+1;
  const heat=new Float32Array(nx*nz),pts=[],idx=[],uv=[];
  function stroke(a,b){
    const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-left-10)/step));
    const x1=Math.min(nx-1,Math.ceil((Math.max(a.x,b.x)-left+10)/step));
    const z0=Math.max(0,Math.floor((Math.min(a.z,b.z)-top-10)/step));
    const z1=Math.min(nz-1,Math.ceil((Math.max(a.z,b.z)-top+10)/step));
    const dx=b.x-a.x,dz=b.z-a.z,len2=Math.max(1e-6,dx*dx+dz*dz);
    for(let i=z0;i<=z1;i++)for(let j=x0;j<=x1;j++){
      const px=left+step*j-a.x,pz=top+step*i-a.z;
      const t=T.MathUtils.clamp((dx*px+dz*pz)/len2,0,1);
      const d2=(px-t*dx)**2+(pz-t*dz)**2;
      heat[i*nx+j]=Math.max(heat[i*nx+j],Math.exp(-d2*.061));
    }
  }
  const vertices=[V(),V(),V()],ends=[V(),V()];
  for(const node of nodes){
    if(!/^Plane\d+$/.test(node.name)||node.name==='Plane17'||node.name==='Plane23')continue;
    const {index,attributes:{position:p}}=node.geometry;
    for(let i=0;i<index.count;i+=3){
      for(let k=0;k<3;k++)vertices[k].fromBufferAttribute(p,index.getX(i+k));
      let n=0;
      for(let k=0;k<3;k++){
        const a=vertices[k],b=vertices[(k+1)%3];
        if((a.y>level)!==(b.y>level))ends[n++].lerpVectors(a,b,(level-a.y)/(b.y-a.y));
      }
      if(n===2)stroke(ends[0],ends[1]);
    }
  }
  for(let i=0;i<nz;i++)for(let j=0;j<nx;j++){
    const x=left+j*step,z=top+i*step,k=i*nx+j;
    let distance=64;
    for(const p of impacts)distance=Math.min(distance,Math.hypot(x-p.x,z-p.z));
    pts.push(x,level,z);
    uv.push(heat[k],distance);
    if(i&&j)idx.push(k-nx-1,k-1,k,k,k-nx,k-nx-1);
  }
  return geometry(pts,uv,idx);
}

function geometry(points,uv,indices){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}

// Only the course of each spill is taken from the contact data. Its centre
// has two upstream samples and eleven on the descending lip. The far spill
// crosses the lake surface; the others need a final stretch of free fall.
function spill(node,low){
  const source=node.geometry.attributes.position;
  const path=[36,33,0,2,4,6,8,10,12,14,16,18,20].map(i=>V().fromBufferAttribute(source,i));
  const floor=level-1.3;
  while(path[path.length-2].y<=floor)path.pop();
  const end=path.at(-1),prev=path.at(-2);
  if(end.y<floor)end.lerp(prev,(floor-end.y)/(prev.y-end.y));
  else{
    const plunge=end.clone().sub(prev).setY(0).normalize();
    const dt=end.y-floor;
    path.push(end.clone().addScaledVector(plunge,.153*dt).setY(floor));
  }
  const curve=new T.CatmullRomCurve3(path);
  const cols=low?6:12,rows=low?37:67;
  const length=curve.getLength(),pts=[],idx=[],uv=[];
  const mouth=curve.getPointAt(1);
  for(let i=0;i<=rows;i++){
    const t=i/rows,mid=curve.getPointAt(t),forward=curve.getTangentAt(t);
    const across=V(-forward.z,0,forward.x).normalize();
    const outward=V().crossVectors(across,forward).normalize();
    const width=2.91+.38*sin(15*t)+.17*cos(31*t)+.96*t**4;
    for(let j=0;j<=cols;j++){
      const u=j/cols,s=u*2-1,k=i*(cols+1)+j;
      const gutter=.36+.48*(1-s*s)+.11*sin(24*u+7*t)+.067*cos(31*u-14*t);
      const p=mid.clone().addScaledVector(across,width*s).addScaledVector(outward,gutter);
      pts.push(p.x,p.y,p.z);
      // A distance coordinate proportional to fall time stretches the
      // streaks as they accelerate toward the impact zone.
      uv.push(u,(Math.sqrt(t*length+3)-Math.sqrt(3))*.64);
      if(i&&j)idx.push(k-cols-2,k-1,k,k,k-cols-1,k-cols-2);
    }
  }
  return {geo:geometry(pts,uv,idx),mouth};
}

function lavaMaterial(assets,clock,low,fall){
  return new T.ShaderMaterial({
    side:T.DoubleSide,fog:true,toneMapped:false,
    defines:{...(low?{LOW:1}:{}),...(fall?{FALL:1}:{})},
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),lava:{value:assets.current},basalt:{value:assets.basalt},clock},
    vertexShader:`
      #include <fog_pars_vertex>
      uniform float clock;
      varying vec2 channel;
      varying vec3 site;
      void main(){
        site=position;
        channel=uv;
        #ifndef FALL
          float surge=sin(position.x*.319+clock*1.05+position.z*.123);
          float eddy=cos(position.z*.49-clock*1.19+position.x*.243);
          site.y+=.052*surge+.06*eddy+.074*uv.x;
          site.y+=.27*exp(-uv.y*.24)*sin(uv.y*1.17-clock*4.);
        #endif
        vec4 mvPosition=modelViewMatrix*vec4(site,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec2 channel;
      varying vec3 site;
      uniform sampler2D lava,basalt;
      uniform float clock;
      void main(){
        float time=clock;
        vec2 q;
        float shore;
        float burst;
        float noise;
        #ifdef FALL
          q=vec2(channel.x*.856,channel.y-time*.49);
          float rough=texture2D(basalt,q*vec2(1.3,.22)+.164).r;
          q.x+=.022*sin(channel.y*8.7-time*1.99)+.146*rough;
          q.y+=.057*cos(q.x*13.)+.093*rough;
          noise=texture2D(basalt,q*vec2(4.52,.56)).r;
          float edge=abs(channel.x*2.-1.)+.31*(noise-.076);
          if(edge>.954)discard;
          shore=1.-smoothstep(.58,.944,edge);
          burst=1.-smoothstep(.04,3.7,site.y+11.45);
        #else
          float bank=channel.x;
          float impact=channel.y;
          vec2 p=site.xz;
          vec2 current=mat2(.83,.56,-.56,.83)*p;
          vec2 seam=texture2D(basalt,p*.019+vec2(.001,-.009)*time).rg;
          vec2 warp=vec2(sin(.135*p.y+.26*time+seam.g*1.73),cos(.154*p.x-.21*time+seam.r*2.4));
          q=current*vec2(.042,.033)+vec2(-.014,.026)*time+warp*.065+.23*seam;
          noise=texture2D(basalt,p*.25+.01*warp).g;
          shore=bank*(.69+.29*sin(q.x*11.+q.y*8.+time*1.69));
          burst=exp(-.19*impact)*(.72+.28*cos(impact*1.48-time*3.7));
        #endif
        vec3 flow=texture2D(lava,q).rgb;
        #ifdef FALL
          vec3 shards=texture2D(lava,q*vec2(3.18,1.13)+vec2(.22,-.171*time)).rgb;
          float heat=.48*flow.r+.36*shards.r+.34*shore;
          float core=.63*flow.g+.48*shards.g+.083*shore;
          heat*=.44+.56*shore;
          core*=shore;
        #else
          vec3 shards=texture2D(lava,mat2(.38,.92,-.92,.38)*q*1.94+vec2(.012,.009)*time).rgb;
          float heat=flow.r*.831+.169*shards.r+.19*shore;
          float core=flow.g*.83+shards.g*.22+.086*shore;
          #ifndef LOW
            float scale=texture2D(basalt,site.xz*.74+q*.15).g;
            core+=scale*.139*heat;
            noise+=.5*scale;
          #endif
        #endif
        float flicker=.93+.07*sin(time*2.64+q.x*18.+noise*5.45);
        float hot=clamp(heat+.47*burst,0.,1.);
        float vein=clamp(core+.24*burst,0.,1.);
        vec3 bed=vec3(.019,.012,.016)*(.52+4.*noise);
        vec3 light=vec3(1.13,.086,.003)*hot*hot+vec3(.77,.79,.072)*vein;
        light+=vec3(.128,.228,.189)*smoothstep(.53,.97,vein);
        vec3 rgb=bed*(1.-.76*hot)+light*flicker;
        float depth=length(cameraPosition-site);
        float haze=smoothstep(19.,173.,depth);
        rgb=mix(rgb,vec3(.16,.057,.042),.73*haze);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}

// Droplets follow short ballistic paths local to the three impacts.
// Their lifetimes use the same pause-aware clock as the currents.
function droplets(impacts,clock,low){
  const points=[],seeds=[];
  let state=1403526;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  for(const p of impacts)for(let j=0;j<(low?40:124);j++){
    const angle=rand()*2*PI,radius=rand()*2.31,speed=1.13+rand()*4.19;
    points.push(p.x+radius*cos(angle),level+.13,p.z+radius*sin(angle));
    seeds.push(speed*cos(angle),4.7+rand()*6.21,speed*sin(angle),rand());
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('launch',new T.Float32BufferAttribute(seeds,4));
  const m=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 launch;
      uniform float clock;
      varying float alpha;
      void main(){
        float life=launch.y*.152;
        float a=fract(clock/life+launch.w),t=life*a;
        vec3 p=position+t*launch.xyz;
        p.y-=6.58*t*t;
        vec4 q=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*q;
        gl_PointSize=clamp((96.+launch.w*163.)/max(-q.z,.1),1.,13.);
        alpha=(1.-smoothstep(45.,145.,-q.z))*sin(a*3.14159)*(.55+.41*launch.w);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(1.,.42,.068,alpha*(1.-smoothstep(.21,1.,r)));
      }`
  });
  const mesh=new T.Points(g,m);
  mesh.name='炎硫 · 飞溅';mesh.renderOrder=1;
  return mesh;
}

function steam(impacts,noise,clock,low){
  const pts=[],uv=[],idx=[],seeds=[];
  // The first three veils rise in the spray. The remainder hang at the
  // rim of the main island and stay well below the combat deck.
  const banks=[[-46,-43],[-39,23],[-20,34],[-6,48],[42,62],[66,35],[74,6],
    [69,-27],[40,-55],[8,-65],[-27,-61],[-56,-21]];
  const sites=impacts.concat(banks.map(([x,z])=>V(x,level,z)));
  for(let n=0;n<sites.length;n++){
    const fall=n<impacts.length,p=sites[n];
    for(let i=0;i<(fall&&!low?5:1);i++){
      const k=pts.length/3;
      for(let j=0;j<4;j++){
        pts.push(p.x+1.23*i,level+.29,p.z-.43*i);
        uv.push(j%2,Math.floor(j/2));
        seeds.push(n*.312+i*.216,fall?13.2:22,fall?10:5.1,fall?.47:.266);
      }
      idx.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  const g=geometry(pts,uv,idx);
  g.setAttribute('plume',new T.Float32BufferAttribute(seeds,4));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock,noise:{value:noise}},
    vertexShader:`
      varying vec2 q;
      varying vec2 glow;
      attribute vec4 plume;
      uniform float clock;
      void main(){
        float t=fract(clock*.154+plume.x);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        q=uv-.5;
        float depth=-mv.z;
        glow=vec2(sin(t*3.14159)*plume.w*(1.-smoothstep(40.,142.,depth))*smoothstep(2.,9.,depth),plume.x);
        mv.xy+=q*plume.yz+vec2(t*2.,plume.z*t*.346);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float clock;
      uniform sampler2D noise;
      varying vec2 q;
      varying vec2 glow;
      void main(){
        float n=texture2D(noise,q*.64+glow.y+vec2(-.024,-.051)*clock).g;
        float fade=1.-smoothstep(.01,.25,dot(q,q));
        gl_FragColor=vec4(1.,.235,.029,glow.x*fade*(.41+2.47*n));
      }`
  });
  const m=new T.Mesh(g,mat);
  m.name='炎硫 · 沸雾';m.renderOrder=1;return m;
}

export function buildMagma(parent,nodes,assets,clock,low){
  const group=new T.Group();group.name='炎硫 · 地脉';
  const falling=lavaMaterial(assets,clock,low,true),impacts=[];
  for(const suffix of ['01','04','05']){
    const source=nodes.find(m=>m.name==='Object'+suffix);
    const {geo,mouth}=spill(source,low);
    const mesh=new T.Mesh(geo,falling);
    mesh.name='炎硫 · 赤瀑'+suffix;
    impacts.push(mouth);
    group.add(mesh);
  }
  const river=new T.Mesh(riverBed(nodes,impacts,low),lavaMaterial(assets,clock,low,false));
  river.name='炎硫 · 地火熔河';
  group.add(river,droplets(impacts,clock,low),steam(impacts,assets.basalt,clock,low));
  parent.add(group);
}
