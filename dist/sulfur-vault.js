// The southern shore is seen across the length of the island. The sword,
// chains and mooring stones are all outside the navigable basalt.
import * as T from './vendor/three.module.js';
import {Batch,frame} from './snow-city-craft.js';

const {sin,cos,PI}=Math,tau=2*PI;
const V=(...p)=>new T.Vector3(...p);
const iron=0x322c30, edge=0x8d9394, gold=0xc88b43, brass=0x735039;
const red=0x8e2414,ink=0x212932,fire=0xffb14f;

export function buildVault(parent,assets,clock,low){
  const group=new T.Group();group.name='炎硫 · 伏剑台';
  const metal=new Batch(),stone=new Batch(),inlay=new Batch(),ribbon=new Batch();
  // The low return shelf extends south under the sword and east under
  // the first chain. Keep the broad submerged feet off its two banks.
  const p=frame(0,-1,91,-.083);
  let seed=177;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const up=V(0,1,0);
  const ring=(b,c,xAxis,yAxis,r,tint,width,n=20)=>{
    const pos=a=>c.clone().addScaledVector(xAxis,r*cos(a)).addScaledVector(yAxis,r*sin(a));
    for(let j=0;j<n;j++)b.pole(pos(j*tau/n),pos((j+1)*tau/n),width,width,tint,low?4:7);
  };
  // Broad six-sided rock stems with offsets along the seams. Never put a
  // decorative cap on a jump target or over the return route.
  function outcrop(x,z,h,r){
    const n=low?6:9;
    const sizes=Array.from({length:n},()=>.75+random()*.4);
    const a=random()*tau,axis=random()-.5;
    let prev;
    for(const [s,k] of [[0,1.3],[.34,1.14],[.64,1],[.83,.94],[.965,.89],[1,.69]]){
      const row=sizes.map((m,i)=>{
        const w=m*r*k*(.95+random()*.105);
        return p(x+w*cos(a+tau*i/n)+axis*s*r,-17+(h+17)*s+.55*random(),z+w*sin(a+tau*i/n));
      });
      if(prev)for(let j=0;j<n;j++){
        const t=(j+1)%n;
        stone.patch(prev[j],prev[t],row[t],row[j],s>.99?0x827676:0x766461,j*.39,prev[j].y*.12,(j+1)*.39,row[j].y*.12);
      }
      prev=row;
    }
    for(let i=1;i<n-1;i++)stone.quad(prev[0],prev[i],prev[i+1],prev[0],0x6d5a4d,0);
  }
  outcrop(0,0,4.25,10.5);
  for(let i=0;i<22;i++){
    const a=i*2.4;
    outcrop(cos(a)*(8+random()*4),sin(a)*(6+random()*3),-.6+random()*5,1.5+random()*2.4);
  }
  const collar=(y,h,r,s,tint)=>metal.pole(p(0,y,0),p(0,y+h,0),r,s,tint,12);
  for(const [y,h,r,s,tint] of [[3.2,1.6,7.96,7.03,iron],[4.8,.29,7.24,7.24,gold],[5.09,.92,6.7,6.48,ink],[6.01,.25,6.66,6.55,gold],[6.26,1.44,6.45,4.04,iron],[7.7,.47,4.16,4.08,brass]])collar(y,h,r,s,tint);
  // Each face of the blade has a bevel, a blue-black fuller and fine
  // bronze wire that flanks a hot channel. Both faces catch rim light.
  const band=(x1,x2,x3,x4,y,z1,z2,z3,z4,h,color,mat=metal)=>{
    mat.quad(p(x1,y,z1),p(x2,y,z2),p(x4,y+h,z4),p(x3,y+h,z3),color,1,h*.16);
  };
  for(const side of [-1,1])for(const face of [-1,1]){
    const cuts=[0,.085,.19,.52,.57,.79,.86,1],depths=[1,.98,1.13,.96,.99,.57,.53,0];
    for(let j=0;j<7;j++)for(const [y,h,a,b] of [[6,23,2.56,3.21],[29,6,3.21,4.05]]){
      const u=cuts[j]*side,v=cuts[j+1]*side,s=depths[j]*face,t=depths[j+1]*face;
      band(a*u,a*v,b*u,b*v,y,s,t,s,t,h,[fire,brass,ink,gold,0x555864,iron,edge][j],j===0?inlay:metal);
    }
    for(let j=0;j<3;j++){
      const v=(x,y)=>p(x*side,y,1.21*face);
      metal.quad(v(.16,24+j*2.17),v(1.7,27+j*1.9),v(.68,23.2+j*2.17),v(.31,22.75+j*2.17),gold);
    }
    // The quillons fan up into five individual forged feathers.
    for(let j=0;j<5;j++){
      const pt=(x,y,d=0)=>p(side*x,y,face*(1.08+j*.13+d));
      const a=pt(1.1,30.65+j*.75),b=pt(5.6,31.91+j*1.03),c=pt(10.35-j*.64,33.38+j*1.53);
      const d=pt(12.46-j*.77,34.62+j*2.1),e=pt(6.1,34.43+j*1.01);
      metal.quad(a,b,c,e,j%2?0x624426:0xab6d30);
      metal.quad(e,c,d,d,brass);
      for(const [l,r] of [[a,b],[b,c],[c,d],[d,e]])metal.pole(l,r,.144,.066,gold,5);
    }
    const c=p(0,34.9,face*2.6),u=V(.996,0,.083);
    if(side>0){
      ring(metal,c,u,up,2.18,gold,.24,24);
      ring(inlay,c,u,up,1.72,fire,.097,24);
      metal.pole(p(0,34.9,face*1.64),p(0,34.9,face*2.54),2.45,2.33,ink,12);
      inlay.pole(p(0,34.9,face*2.55),p(0,34.9,face*2.93),1.12,.16,fire,12);
    }
  }
  collar(31.7,5.21,2.45,2.11,iron);
  collar(36.91,1.3,2.44,1.26,gold);
  collar(38.21,8.6,1.14,1.02,red);
  for(let i=0;i<12;i++)collar(38.53+i*.67,.16,1.17,1.19,i%3===0?gold:iron);
  collar(46.8,1.2,1.1,1.74,gold);collar(48,.79,1.73,1.08,ink);
  ring(metal,p(0,50.31,0),V(1,0,0),up,1.88,gold,.34,20);
  collar(51.95,2.61,.76,.018,gold);

  function tether(a,b,sag){
    const axis=b.clone().sub(a),count=Math.round(axis.length()/(low?1.28:.93));
    const cross=axis.clone().cross(up).normalize();
    for(let j=0;j<count;j++){
      const t=j/count;
      const c=a.clone().addScaledVector(axis,t);c.y-=sag*4*t*(1-t);
      const dir=axis.clone();dir.y-=4*sag*(1-2*t);dir.normalize();
      if(low){
        metal.pole(c,c.clone().addScaledVector(dir,1.66),.246,.241,iron,4);
      }else{
        const other=j%2===0?cross:cross.clone().cross(dir);
        ring(metal,c,dir.clone().multiplyScalar(1.86),other,.391,j%9?iron:gold,.126,7);
      }
      if(j<4||j>count-3||j%6)continue;
      const span=2+random()*2.2;
      const at=(u,v)=>c.clone().addScaledVector(dir,.69*u).addScaledVector(up,-span*v).addScaledVector(cross,.43*v);
      for(let k=0;k<7;k++){
        const v=k/7,w=(k+1)/7;
        ribbon.patch(at(-.5,v),at(.5,v),at(.5,w),at(-.5,w),k===5?gold:red,0,v,1,w);
      }
    }
  }
  for(const [x,z,h] of [[-30,-12,16],[46,-9,14],[-14,23,22],[24,25,18]]){
    outcrop(x,z,h-4,5.4);
    outcrop(x+3.4,z,h-8,3.21);
    for(let i=0;i<10;i++){
      const angle=i*tau/10,rad=4+random()*1.58;
      outcrop(x+cos(angle)*rad,z+sin(angle)*rad,h-7.1-random()*10,1.17+random()*1.57);
    }
    const foot=(a,b,r,s,c)=>metal.pole(p(x,h+a,z),p(x,h+b,z),r,s,c,8);
    foot(-11,1.4,2.48,1.62,ink);foot(1.4,4.2,1.98,.08,brass);
    for(const y of [-4.1,-3.4,-1,.71,1.17])foot(y,y+.29,y<-3?2.43:1.99,y<-3?2.43:1.99,gold);
    tether(p(Math.sign(x)*4,33.62,0),p(x,h,z),z<0?7.16:4.32);
  }
  // Fire beacons mark the drop, never the traversable jump stones. Every
  // plinth extends below the minimum displacement of the lava sheet.
  const signals=new Batch(),coals=[];
  for(const [x,z,y,yaw] of [[-58,-61,-4.9,.24],[-25,-66,-4.9,-.4],[-60,-40,-5.14,.56],
    [68,-33,-4.5,-1.08],[78,10,-5.65,-1.9],[-33,41,-4.7,2.44],[45,68,-5.21,3.23],[-54,21,-4.6,1.27]]){
    const f=frame(x,y,z,yaw);
    const shaft=(a,b,r,s,tint,mat=metal)=>mat.pole(f(0,a,0),f(0,b,0),r,s,tint,8);
    shaft(-11,0,2.73,1.28,0x887678,stone);
    for(let j=0;j<9;j++){
      const a=tau*j/9,rad=1.46+.52*random(),h=-3.85+random()*3.22;
      const u=rad*cos(a),v=rad*sin(a);
      stone.pole(f(u,-11,v),f(.96*u,h,.96*v),1.31,.42+random()*.41,0x726463,6);
    }
    shaft(-.51,.04,1.48,1.49,ink);shaft(.04,.15,1.44,1.31,gold);
    shaft(.15,.79,1.26,.89,iron);shaft(.79,3.56,.78,.59,0x524f57,stone);
    for(const level of [.83,1.05,3.31,3.53])shaft(level,level+.135,.91,.91,brass);
    shaft(3.66,4.14,.62,1.43,iron);shaft(4.14,4.32,1.49,1.58,gold);
    shaft(4.32,4.47,1.52,1.54,iron);shaft(4.47,4.53,1.42,1.41,fire,inlay);
    for(let j=0;j<8;j++){
      const a=tau*j/8,u=cos(a),v=sin(a);
      metal.pole(f(u*1.31,4.21,v*1.31),f(u*1.63,j%2?4.94:5.36,v*1.63),.182,.014,gold,6);
      metal.pole(f(u*.75,1.14,v*.75),f(u*.62,3.3,v*.62),.089,.055,gold,5);
    }
    for(const sign of [-1,1]){
      const tip=(u,v,w)=>f(u*sign,v,w);
      metal.pole(tip(.1,3.42,0),tip(1.93,3.42,0),.111,.086,iron,5);
      metal.pole(tip(1.82,3.42,0),tip(2.27,3.42,0),.178,0,gold,5);
      for(let i=0;i<10;i++){
        const at=(u,v)=>tip(.88+.89*u,3.41-v*(3.72+.27*cos(tau*u)),.14);
        const a=i/10,b=(i+1)/10;
        signals.patch(at(0,a),at(1,a),at(1,b),at(0,b),i===8||i===1?gold:0xb62413,0,a,1,b);
      }
    }
    coals.push(f(0,4.48,0));
  }
  const flame=new Batch();
  for(const c of coals){
    for(let i=0;i<(low?3:6);i++){
      const a=i*2.39;
      const b=c.clone().add(V(i ? .82*cos(a):0,0,i ? .82*sin(a):0));
      const radius=i ? .71:1.2,height=i?1.96+random():3.68;
      flame.quad(b,b,b,b);
      // Each vertex holds a horizontal billboard coordinate and a height.
      flame.uv.splice(-8,8,-radius,0,radius,0,radius,height,-radius,height);
    }
  }
  const fireMat=new T.ShaderMaterial({
    uniforms:{t:{value:assets.grain},clock},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec3 pulse;uniform float clock;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float seed=position.x*.97+position.z*1.3;
        float f=uv.y/3.6;
        eye.xy+=vec2(uv.x+f*(.83+.47*sin(clock*4.+seed)),uv.y*(.88+.13*sin(5.*clock+seed)));
        pulse=vec3(uv.x,uv.y,seed);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec3 pulse;uniform float clock;uniform sampler2D t;
      void main(){
        vec2 q=pulse.xy;
        float s=clock*1.46+pulse.z;
        float n=texture2D(t,q*vec2(.17,.08)+vec2(.25*pulse.z,-s*.19)).g;
        float v=texture2D(t,q*.28+vec2(n*.043,-s*.47)).g;
        float column=max(0.,1.-abs(q.x+.18*q.y*(n-.3))*.89);
        float intensity=column*column*(1.-smoothstep(.15,3.6,q.y))*(.82+.77*n+1.31*v);
        float cut=smoothstep(.06,.54,intensity);
        gl_FragColor=vec4(1.,.116+.34*intensity*intensity,.018+.09*intensity,cut*.37);
      }`
  });
  const flames=flame.mesh('炎硫 · 引路火',fireMat);
  flames.frustumCulled=false;flames.renderOrder=3;group.add(flames);
  const common={side:T.DoubleSide,vertexColors:true};
  const aged=(map,roughness,metalness)=>{
    const mat=new T.MeshStandardMaterial({...common,map,roughness,metalness});
    mat.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        vec3 mineral=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=.66+1.46*mineral;
      `);
    };
    return mat;
  };
  const crag=new T.MeshStandardMaterial({...common,map:assets.schist,bumpMap:assets.schist,bumpScale:.17,roughness:.82});
  crag.color.setRGB(2.7,2.7,3.1);
  const silk=aged(assets.grain,.82,0);
  silk.onBeforeCompile=s=>{
    s.uniforms.tideClock=clock;
    s.vertexShader='uniform float tideClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=position.x*.41+position.z*.5+tideClock*3.2-uv.y*5.;
      transformed.x+=uv.y*(.96+.35*sin(phase));
      transformed.z+=uv.y*.53*sin(phase);
    `);
  };
  for(const [b,label,mat] of [[metal,'镇渊剑',aged(assets.grain,.39,.44)],[stone,'锁剑礁',crag],
    [inlay,'离火刃脉',new T.MeshBasicMaterial({...common,toneMapped:false})],[ribbon,'镇火灵符',silk],[signals,'火台朱绶',silk]]){
    const mesh=b.mesh(label,mat);mesh.receiveShadow=true;mesh.castShadow=b===metal||b===stone;group.add(mesh);
  }
  parent.add(group);
  return p(0,0,0);
}
