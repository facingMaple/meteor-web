import * as THREE from './vendor/three.module.js';

// All dressing lives under a single visual-only group. Bake geometry in map
// space so the cliff shader and the imported terrain share a continuous grain.
function batch() {
  const vertices=[], colors=[];
  function face(a,b,c,tint){
    vertices.push(...a,...b,...c);
    if(tint)for(let j=0;j<3;j++)colors.push(...tint);
  }
  function strip(a,b,tint){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face(a[i],b[i],a[j],tint);face(a[j],b[i],b[j],tint);
    }
  }
  function finish(name,material){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    if(colors.length)geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,material);
    mesh.name=name;mesh.receiveShadow=true;
    return mesh;
  }
  return {face,strip,finish};
}

function strata(group,model,rock,rand,low){
  const stone=batch();
  function shard(x,y,z,r,h,sides=6,upright=false){
    const spin=rand()*6.28,leanX=upright?0:(rand()-.5)*.42,leanZ=upright?0:(rand()-.5)*.42;
    const slant=rand()-.5,depth=.58+rand()*.47;
    const outline=Array.from({length:sides},(_,i)=>{
      const a=spin+6.283*i/sides,fac=.78+.34*rand();
      return [Math.cos(a)*fac,Math.sin(a)*fac*depth];
    });
    const ring=(t,width)=>outline.map(([a,b])=>[
      x+a*r*width+leanX*h*t,
      y+t*h+(a*slant+.17*rand())*r,
      z+b*r*width+leanZ*h*t
    ]);
    const base=ring(-.43,1.23),top=ring(1,.45+.37*rand());
    if(r>1.1){
      const mid=ring(.72,.94);stone.strip(base,mid);stone.strip(mid,top);
    } else stone.strip(base,top);
    for(let i=1;i<sides-1;i++)stone.face(top[0],top[i+1],top[i]);
  }
  for(const mountain of model.children){
    if(!/^Plane(0[2-9]|11|1[89]|2[012]|35|36|53|6[1-5])$/.test(mountain.name))continue;
    const p=mountain.geometry.attributes.position;
    // Build clusters along the actual slopes, keeping the waterfall chutes free.
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      if(y<-10||x<-160||rand()>(low ? .29 : .61))continue;
      if((x<-50&&((z>-9&&z<17)||(x<-94&&z>28&&z<50)))||
         (z<-84&&Math.abs(x+47)<8)||(x>72&&Math.abs(z-2)<8)||(z<-66&&Math.abs(x-7)<12)||(z>90&&Math.abs(x)<8))continue;
      const r=1.35+rand()*3.6,h=r*(1.07+rand()*2.32);
      shard(x,y-r*.6,z,r,h);
      if(!low)shard(x+1.05*r,y-r,z+.25*r,r*.55,h*.71,5);
    }
  }
  // Collapsed fragments along the outer rim of the caldera.
  for(const [x,z,size] of [[-67,-67,5],[-30,-83,2],[61,-84,5],[102,56,8],[56,88,4],[-111,-65,9],[-90,70,10]]){
    for(let i=0;i<(low?8:16);i++){
      const k=rand()+.24;
      shard(x+size*(rand()-.5)*3,-12,z+size*(rand()-.5)*3,size*k*.54,size*k*(1.9+rand()*2.3));
    }
  }
  const floor=model.getObjectByName('Plane01').geometry;
  const p=floor.attributes.position;
  // Sample small chips on triangle interiors rather than at a guessed height.
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),point=a.clone();
  for(let i=0;i<floor.index.count;i+=3){
    if(rand()>(low ? .06 : .19))continue;
    a.fromBufferAttribute(p,floor.index.getX(i));
    b.fromBufferAttribute(p,floor.index.getX(i+1));
    c.fromBufferAttribute(p,floor.index.getX(i+2));
    if(Math.min(a.y,b.y,c.y)<-8)continue;
    for(let j=0;j<(low?2:4);j++){
      point.lerpVectors(a,b,.31+.38*rand()).lerp(c,.17+.27*rand());
      const r=.027+Math.pow(rand(),3)*.15;
      shard(point.x,point.y-r*.31,point.z,r,r*.86,5);
    }
  }
  // Fixed moorings stay in place when mobile drops secondary rocks.
  for(const [x,y,z] of [[-74,21,-71],[72,22,95],[-69,27,48]]){
    shard(x,-5,z,5.1,y+9,7,true);
    shard(x+4,-8,z,3.6,y+6,6,true);
    shard(x-3,-8,z+2,3.6,y+3,6,true);
  }
  group.add(stone.finish('断层 · 柱状节理',rock));
}

// Octagonal shrines and bronze finials on the inaccessible crests.
function temples(group){
  const building=batch();
  const wall=[.095,.061,.052],tile=[.027,.032,.044],copper=[.38,.165,.046],wood=[.16,.031,.017];
  const fire=[5,1.32,.12];
  for(const [x,y,z,size,tiers] of [[-44,31,-111,1.03,5],[101,44,4,1,3],[-45,43,73,.87,5],[58,31,-111,.78,3]]){
    const ring=(h,r,bend=0)=>{
      const n=16;
      return Array.from({length:n},(_,j)=>{
        const a=2*Math.PI*j/n,d=size*r*(j%2 ? .924 : 1);
        return [x+Math.cos(a)*d,y+size*(h+(j%2?0:bend)),z+Math.sin(a)*d];
      });
    };
    function layer(h,r,t,s,color){building.strip(ring(h,r),ring(t,s),color);}
    layer(-23,7.5,0,4.85,wall);
    for(let j=1;j<=6;j++){
      const radius=5+j*.34;
      layer(-3*j,radius,-3*j+.36,radius,tile);
    }
    layer(-1,5.2,.12,5.2,tile);
    let h=0;
    for(let i=0;i<tiers;i++){
      const r=4-i*.43;
      layer(h,r,h+1.28,r,wood);
      layer(h+1.28,r,h+2.49,r,fire);
      layer(h+2.49,r,h+3.06,r,wood);
      for(let k=0;k<16;k++){
        const a=Math.PI*k/8,px=x+Math.cos(a)*r*size*(k%2?.924:1),pz=z+Math.sin(a)*r*size*(k%2?.924:1);
        const pillar=t=>[[-.18,-.18],[.18,-.18],[.18,.18],[-.18,.18]].map(([dx,dz])=>[px+dx,y+t*size,pz+dz]);
        building.strip(pillar(h),pillar(h+3.13),wood);
      }
      const eave=ring(h+2.8,r*1.86,.87),edge=ring(h+3.01,r*1.87,.88);
      building.strip(ring(h+2.58,r),eave,tile);
      building.strip(eave,edge,copper);
      building.strip(edge,ring(h+3.65,r*1.23,.15),tile);
      building.strip(ring(h+3.65,r*1.23,.15),ring(h+4.78,i===tiers-1 ? .22 : r-.55),tile);
      h+=4.48;
    }
    layer(h,.42,h+5,.02,copper);
    for(let j=0;j<4;j++)layer(h+j,.89-j*.13,h+j+.56,.17,copper);
  }
  group.add(building.finish('镇火塔',new THREE.MeshStandardMaterial({vertexColors:true,roughness:.69,side:THREE.DoubleSide})));
}

// Narrow tributaries spill over the cliff faces, following each rock profile
// down to the river. They end outside the traversable island.
function tributaries(group,current,clock){
  const geo=new THREE.BufferGeometry(),pts=[],uv=[],indices=[];
  function chute(path,width,phase){
    const curve=new THREE.CatmullRomCurve3(path.map(v=>new THREE.Vector3(...v)));
    const length=curve.getLength();
    const across=new THREE.Vector3().subVectors(curve.points[curve.points.length-1],curve.points[0]);
    across.y=0;across.normalize().applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);
    const offset=pts.length/3;
    for(let i=0;i<=40;i++){
      const t=i/40,center=curve.getPointAt(t);
      const r=width*(.69+.45*t+.12*Math.sin(19*t+phase)+.05*Math.cos(29*t+phase));
      for(let j=0;j<=1;j++){
        const point=center.clone().addScaledVector(across,(2*j-1)*r);
        pts.push(...point.toArray());uv.push(j,t*length*.023+phase);
      }
      const k=offset+i*2;
      if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  chute([[-80,16,1],[-74,20.5,1],[-68,17,1],[-63,11,2],[-57,1,2],[-52,-12,.2]],3.3,0);
  chute([[-80,16,4],[-70,19,4],[-64,13,5],[-59,5,6],[-52,-12,4]],1.26,1);
  chute([[98,30,2],[93,33,2],[87,28,2],[81,16,3],[78,1,2],[76,-12,4]],2.94,2);
  chute([[13,33,-88],[12,36.3,-84],[11,32,-78],[8,22,-73],[7,9,-70],[4,-12,-67]],2.51,3);
  chute([[10,27,-86],[10,34,-81],[6,28,-75],[4,17,-72],[3,6,-69],[1,-12,-67]],.86,4);
  chute([[-4,20,116],[-5,23,111],[-5,17,100],[-2,4,94],[1,-12,92]],3.31,5);
  chute([[-46,20,-112],[-47,23,-107],[-48,20,-99],[-50,8,-93],[-51,-12,-88]],2.46,6);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  const streams=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    side:THREE.DoubleSide,uniforms:{clock,lava:{value:current}},toneMapped:false,
    vertexShader:`varying vec2 v;varying float depth;
      void main(){
        v=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        depth=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`varying vec2 v;varying float depth;uniform float clock;
      uniform sampler2D lava;
      void main(){
        float t=clock*.185;
        vec2 uv=vec2(v.x*.86,v.y-t);
        vec3 crust=texture2D(lava,uv).rgb;
        float thread=texture2D(lava,vec2(uv.x*4.,uv.y*1.55-t)).r;
        float edge=abs(v.x*2.-1.)+.15*(thread-.65);
        if(edge>.94)discard;
        float hot=(.34+.64*crust.r+.17*thread-.38*edge*edge);
        vec3 c=vec3(1.5,.157,.009)*hot*hot+vec3(.96,.69,.1)*(crust.g+.19*thread);
        c=mix(c,vec3(.30,.12,.075),smoothstep(15.,220.,depth)*.84);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  streams.name='赤瀑 · 支流';group.add(streams);
}

// Single batched layer of billboards. Keep wind, particle ages and buoyancy
// on the GPU, including mobile. The camera never has a full-screen overlay.
function plumes(group,basalt,clock,rand,low){
  const pts=[],uv=[],params=[],indices=[];
  function puff(x,y,z,r,strength,kind){
    const i=pts.length/3,phase=rand();
    for(let k=0;k<4;k++){
      pts.push(x,y,z);uv.push(k%2,Math.floor(k/2));params.push(r,strength,phase,kind);
    }
    indices.push(i,i+1,i+2,i+1,i+3,i+2);
  }
  for(let i=0;i<(low?52:125);i++){
    const a=rand()*Math.PI*2,r=64+rand()*19;
    puff(Math.cos(a)*r,-10,Math.sin(a)*r,10+rand()*15,.2+rand()*.16,0);
  }
  for(const [x,z] of [[-52,2],[-51,-88],[75,4],[6,-66],[1,92],[-88,8],[-99,34]]){
    puff(x,-7,z,17,.72,1);
    for(let j=0;j<6;j++)puff(x+rand()*5,-9,z+rand()*4,13+rand()*8,.34,0);
  }
  for(const [x,y,z] of [[-61,12,2],[-49,11,-92],[80,18,3],[9,22,-72],[0,13,96],[-109,38,5],[-118,30,38]]){
    puff(x,y,z,27,.37,1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('params',new THREE.Float32BufferAttribute(params,4));geo.setIndex(indices);
  const smoke=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{clock,noiseMap:{value:basalt}},depthWrite:false,transparent:true,
    blending:THREE.AdditiveBlending,toneMapped:false,
    vertexShader:`attribute vec4 params;
      uniform float clock; varying vec2 v;varying vec4 data;
      void main(){
        v=uv-.5;
        float t=fract(params.z+clock*.095);
        float rise=t*(1.-params.w);
        vec4 mv=modelViewMatrix*vec4(position+rise*vec3(8.,11.,2.),1.);
        mv.xy+=v*params.x*(1.+0.43*rise);
        mv.y-=v.y*.26*params.x*(1.-params.w);
        gl_Position=projectionMatrix*mv;
        float fade=smoothstep(2.,19.,-mv.z)*(1.-smoothstep(80.,185.,-mv.z));
        data=vec4(params.y*fade,params.z,params.w,t);
      }`,
    fragmentShader:`uniform sampler2D noiseMap;
      uniform float clock;varying vec2 v;varying vec4 data;
      void main(){
        float r=length(v)*2.;
        if(r>=1.)discard;
        float n=texture2D(noiseMap,v*.64+vec2(data.y-.024*clock,data.y-.045*clock)).r;
        float soft=1.-smoothstep(.03,1.,r);
        float steam=(.34+n*3.1)*sin(3.14159*data.w)*soft;
        float glow=soft*soft*(.89+.11*sin(clock*2.6+data.y*63.));
        vec3 color=mix(vec3(1.,.38,.15),vec3(1.,.31,.051),data.z);
        gl_FragColor=vec4(color,mix(steam,glow,data.z)*data.x);
      }`
  }));
  smoke.name='熔岩热雾';smoke.renderOrder=1;group.add(smoke);
}

function sparks(group,clock,rand,low){
  const count=low?870:2850,pts=[],seeds=[];
  for(let i=0;i<count;i++){
    const a=rand()*6.283,overRock=i%4===0,r=overRock?rand()*56:55+rand()*24;
    pts.push(r*Math.cos(a),overRock?-.8:-10.5,r*Math.sin(a));
    seeds.push(rand(),rand(),overRock?1:0);
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  geom.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,3));
  const embers=new THREE.Points(geom,new THREE.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute vec3 seed;uniform float clock;varying float intensity;
      void main(){
        float t=fract(clock*(.075+.082*seed.y)+seed.x);
        float time=clock*1.91+seed.x*346.;
        vec3 p=position+vec3(11.*t+sin(time),t*(18.+14.*seed.y),.73*cos(time*.7)+4.*t);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((69.+seed.y*140.)/max(.01,-mv.z),1.4,10.);
        intensity=sin(t*3.14159)*(.74+.26*sin(time*2.1))*(1.-seed.z*.48)
          *smoothstep(1.5,6.,-mv.z)*(1.-smoothstep(61.,126.,-mv.z));
      }`,
    fragmentShader:`varying float intensity;
      void main(){
        vec2 d=gl_PointCoord-.5;d.x-=.38*d.y;
        float f=max(0.,1.-length(d*vec2(3.,2.)));
        gl_FragColor=vec4(1.,.39+.52*f,.16*f,intensity*f);
      }`
  }));
  embers.name='浮烬';embers.renderOrder=2;group.add(embers);
}

// Hanging chains follow the ridges above the river, well outside the arena.
function chains(group,clock,rand){
  const iron=batch(),silk=batch();
  const black=[.032,.021,.016],red=[.58,.023,.009],gold=[.79,.36,.067];
  const ropes=[
    [[-44,29,-111],[-74,21,-71],9],
    [[-44,30,-111],[10,33,-84],15],
    [[58,32,-111],[11,34,-84],11],
    [[101,43,4],[72,22,95],22],
    [[-45,42,73],[-5,22,111],14],
    [[-45,40,73],[-69,27,48],9],
    [[-111,36,17],[-69,26,48],16]
  ];
  for(const [a,b,sag] of ropes){
    const end=new THREE.Vector3(...b),start=new THREE.Vector3(...a);
    const n=Math.ceil(start.distanceTo(end)/.83);
    let prev;
    for(let j=0;j<=n;j++){
      const t=j/n;
      const center=start.clone().lerp(end,t);center.y-=4*sag*t*(1-t);
      const {x,y,z}=center,r=.153+.064*(j%2);
      const dx=Math.sign(b[0]-a[0])*r,dz=Math.sign(b[2]-a[2])*r;
      const ring=[[x-dz,y,z+dx],[x,y+r,z],[x+dz,y,z-dx],[x,y-r,z]];
      if(prev)iron.strip(prev,ring,black);
      prev=ring;
      if(j%4||!j||j===n||rand()<.18)continue;
      const length=1.25+rand()*3.52,width=.28+.34*rand();
      const row=v=>[-width,width].map(w=>[
        x+v*length*.48+w,y-v*(length+w*.52),z-w+v*length*.17
      ]);
      const banner=(h,k,c)=>{
        const [p,q]=row(h),[u,v]=row(k);
        silk.face(p,u,q,c);silk.face(q,u,v,c);
      };
      banner(0,.24,red);banner(.24,.31,gold);banner(.31,1,red);
    }
  }
  group.add(iron.finish('镇火索',new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide})));
  const cloth=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.83});
  cloth.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.z+=.25*sin(position.x*.76+position.y*.94+clock*2.5);
      transformed.x+=.23*sin(position.y*1.12+position.z*.41-clock*3.4);`);
  };
  group.add(silk.finish('祈火幡',cloth));
}

export function createRim(model,rock,current,clock,low){
  const group=new THREE.Group();group.name='炎硫 · 岛外山势';
  let seed=140073;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  strata(group,model,rock,rand,low);
  temples(group);
  tributaries(group,current,clock);
  plumes(group,rock.map,clock,rand,low);
  sparks(group,clock,rand,low);
  chains(group,clock,rand);
  return group;
}
