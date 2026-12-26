import * as T from './vendor/three.module.js';

const {PI,sin,cos}=Math;
const V=(...p)=>new T.Vector3(...p);
const up=V(0,1,0);
function sequence(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

// Four small sprays. The fine twig and buds share a cutout with the five
// petals so that the tips remain connected even in the lowest detail tier.
function blossomAtlas(low){
  const n=low?128:256,size=n*2,rand=sequence(737);
  const data=new Uint8ClampedArray(size*size*4);
  let offset=0;
  function dab(x,y,r,g,b,a=255){
    if(x<0||x>=n||y<0||y>=n)return;
    const j=offset+4*(y*size+x);
    data[j]=r;data[j+1]=g;data[j+2]=b;data[j+3]=a;
  }
  for(let k=0;k<4;k++){
    offset=4*((k%2)*n+(k>>1)*n*size);
    // Dilate colour into the transparent texels, avoiding dark mip fringes.
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)dab(x,y,179,36,52,0);
    const buds=[];
    function stem(x,y,a,len,w,density){
      const bend=rand()*.33-.16;
      for(let j=0;j<len;j++){
        const f=j/len,angle=a+bend*f;
        x+=sin(angle);y+=cos(angle);
        const r=w*(1-.71*f);
        for(let v=Math.floor(y-r);v<=y+r;v++)for(let u=Math.floor(x-r);u<=x+r;u++)
          dab(u,v,71,33,36);
        if(j%Math.ceil(n*.063)===0&&f>.19&&rand()<density){
          const side=rand()>.5?1:-1;
          buds.push([x+side*n*.027,y, .027+rand()*.046]);
        }
      }
      buds.push([x,y,.024+rand()*.016]);
    }
    stem(n*.5,n*.004,(k-1.5)*.085,n*.88,n*.009,.74);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const h=.13+i*.18+.064*rand();
      stem(n*(.5+h*(k-1.5)*.085),n*h,s*(.56+rand()*.48),n*(.49-.09*i)*(.77+.23*rand()),n*.004,.8);
    }
    for(const [x,y,f] of buds){
      const a=rand()*PI,tint=rand(),w=.57+rand()*.47;
      const radius=f*n;
      for(let v=Math.floor(y-radius);v<=y+radius;v++)for(let u=Math.floor(x-radius);u<=x+radius;u++){
        const dx=(x-u)/radius,dy=(y-v)/(radius*w),d=Math.sqrt(dx*dx+dy*dy);
        const angle=Math.atan2(dy,dx)+a;
        if(d>.94-.33*Math.pow(.5+.5*cos(5*angle),2))continue;
        const warm=70*tint+66*d+24*dy;
        if(d<.13||(d<.37&&sin(angle*9)>.8))dab(u,v,255,197,86);
        else dab(u,v,119+warm*.81,30+warm*tint*.88,45+warm*tint*.91);
      }
    }
  }
  const tex=new T.DataTexture(new Uint8Array(data.buffer),size,size);
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;return tex;
}

class Grove {
  xyz=[]; tint=[]; uv=[]; ids=[];
  vertex(p,u,v,r,g,b){
    this.xyz.push(p.x,p.y,p.z);this.uv.push(u,v);this.tint.push(r,g,b);
    return this.xyz.length/3-1;
  }
  mesh(name,mat,cast){
    const geo=new T.BufferGeometry();
    for(const [slot,data,n] of [['position',this.xyz,3],['uv',this.uv,2],['color',this.tint,3]])
      geo.setAttribute(slot,new T.Float32BufferAttribute(data,n));
    geo.setIndex(this.ids);geo.computeVertexNormals();
    const m=new T.Mesh(geo,mat);
    m.name=name;m.castShadow=cast;m.receiveShadow=true;
    return m;
  }
}

function branchMaterial(bark){
  const mat=new T.MeshStandardMaterial({map:bark,vertexColors:true,side:T.DoubleSide,roughness:.89});
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','').replace('#include <color_fragment>',`
      vec3 bark=texture2D(map,vMapUv).rgb;
      float flake=texture2D(map,vMapUv*1.73+.04).g;
      float rime=smoothstep(.51,.85,vColor.r+.59*flake+.21*bark.r)*vColor.g;
      vec3 snow=vec3(.679,.773,.895)*(.83+.54*flake);
      diffuseColor.rgb=mix((vec3(.019,.008,.009)+.53*bark)*vColor.b,snow,rime);
    `);
  };
  return mat;
}

function blossomMaterial(clock,low){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:blossomAtlas(low),alphaTest:.28});
  mat.onBeforeCompile=s=>{
    s.uniforms.plumClock=clock;
    s.vertexShader='uniform float plumClock;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float breeze=1.36*plumClock+.53*position.x+.88*position.z;
      transformed.xz+=vec2(.059,.029)*fract(uv.y*2.)*(sin(breeze)+.32*sin(breeze*3.29));
    `);
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*vec3(.21,.19,.22);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

// Sloping plum limbs grow out from the masonry above eye level. The local
// x direction is the long flowering limb, z points away from the wall.
function tree(wood,bloom,seeds,site,low,seed){
  const [cx,cz,nx,nz,dir,size,tone]=site;
  const rand=sequence(seed);
  const local=(x,y,z)=>V(cx+(x*nz*dir+z*nx)*size,y*size,cz+(-x*nx*dir+z*nz)*size);
  function limb(path,radii,n){
    const first=wood.xyz.length/3;
    let right=V(nz,0,-nx),dist=rand(),phase=rand()*8;
    const bark=path.length>5 ? .74 : 1.22;
    for(let j=0;j<path.length;j++){
      const p=path[j],r=radii[j]*size;
      if(j)dist+=p.distanceTo(path[j-1]);
      const axis=path[Math.min(path.length-1,j+1)].clone().sub(path[Math.max(0,j-1)]).normalize();
      right.addScaledVector(axis,-axis.dot(right));
      if(right.lengthSq()<.0001)right.crossVectors(axis,up);
      right.normalize();
      const side=V().crossVectors(axis,right);
      for(let i=0;i<=n;i++){
        const a=2*PI*i/n+.15*sin(j*.9+phase);
        const radial=right.clone().multiplyScalar(cos(a)).addScaledVector(side,sin(a));
        const snow=T.MathUtils.smoothstep(r,.013,.088);
        const v=p.clone().addScaledVector(radial,r*(1+.097*sin(a*3+phase)+.05*sin(a*5+dist)));
        v.y+=snow*.064*Math.max(0,radial.y);
        const index=wood.vertex(v,i/n,dist*bark,radial.y,snow,.84+.21*sin(phase+a*3+j*.84));
        if(i&&j)wood.ids.push(index-n-2,index-n-1,index,index-n-2,index,index-1);
      }
    }
    const last=first+(path.length-1)*(n+1);
    for(let i=2;i<n;i++)wood.ids.push(last,last+i-1,last+i);
  }
  function flowers(p,axis,hue){
    const q=axis.clone().normalize(),side=V().crossVectors(q,Math.abs(q.y)>.89?V(1,0,0):up).normalize();
    side.applyAxisAngle(q,rand()*2*PI);
    const length=size*(.71+.56*rand())*(low?1.16:1);
    const u=rand()>.5?.5:0,v=rand()>.5?.5:0;
    const l=.86+rand()*.43;
    const off=bloom.xyz.length/3;
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
      const point=p.clone().addScaledVector(side,(x-.5)*length).addScaledVector(q,y*length);
      bloom.vertex(point,u+.004+.492*x,v+.004+.492*y,l,l*hue,l*(.24+.67*hue));
    }
    bloom.ids.push(off,off+1,off+2,off,off+2,off+3);
  }
  // Exposed roots taper into the snow. The lower trunk stays inside the
  // collision clearance at the foot of the wall and leans out from there.
  for(let k=0;k<5;k++){
    const a=.38+k*.56;
    limb([local(0,.45,.045),local(.42*cos(a),.088,.37*sin(a)), local(.92*cos(a),-.12,.71*sin(a))],
      [.19,.135,.025],low?4:6);
  }
  const trunk=[local(.09,-.16,0),local(-.14,.7,.019),local(.15,1.58,.047),
    local(-.18,2.49,.14),local(.12,3.22,.56),local(.88,3.71,1.13),local(1.18,4.31,1.73)];
  limb(trunk,[.48,.33,.28,.29,.257,.19,.14],low?8:12);
  const paths=[
    [trunk[5],[1.14,4.28,1.71],[2.39,4.72,2.14],[3.21,4.63,2.36],[4.14,5.46,2.85],[5.31,5.77,2.95],[6.03,6.64,3.52]],
    [trunk[3],[-.79,3.39,.82],[-1.6,4.29,1.16],[-2.86,4.64,1.16],[-3.3,5.13,1.56],[-4.87,5.69,2.13]],
    [trunk[4],[-.18,4.19,1.62],[.13,5.32,1.98],[-.46,6.08,2.13],[-.52,7.26,1.9],[.27,7.98,2.5]],
    [trunk[6],[1.2,4.65,2.54],[.76,5.03,3.3],[1.14,5.23,4.17],[.82,5.94,4.66]],
    [trunk[6],[1.42,5.1,1.76],[1.35,6.14,2.2],[2.16,7.08,2.35],[2.34,7.8,2.85]]
  ];
  for(const [id,[root,...pts]] of paths.entries()){
    const arc=.86+rand()*.26,shake=rand()*.51-.25;
    const path=[root,...pts.map(([x,y,z],i)=>local(x*arc,y+shake*i*.47,z+.44*rand()))];
    limb(path,path.map((_,i)=>.016+(.17-.024*id)*(1-i/pts.length)),low?5:7);
    for(let j=2;j<path.length;j++){
      const start=path[j],side=(j+id)%2?1:-1;
      const growth=local((rand()-.42)*1.64,rand()*1.72+.21,side*(.62+.77*rand())).sub(local(0,0,0));
      const elbow=start.clone().addScaledVector(growth,.57);
      elbow.y+=rand()*.51-.31;
      const tip=start.clone().add(growth);
      limb([start,elbow,tip],[.061,.036,.008],low?3:4);
      const hue=tone*(.28+rand()*1.14);
      for(let k=0;k<(low?4:7);k++){
        const a=k*2.4+rand()*.6;
        const anchor=k<2?start.clone().lerp(elbow,.42*k):elbow.clone().lerp(tip,rand());
        const spur=V(cos(a),rand()*1.35-.32,sin(a));
        const middle=anchor.clone().addScaledVector(spur,.38*size);
        const end=anchor.clone().addScaledVector(spur,size*(.55+.56*rand()));
        end.y+=.46*size;
        limb([anchor,middle,end],[.024,.016,.003],3);
        flowers(anchor,spur,hue);
        flowers(middle,spur.clone().addScaledVector(up,.47),hue);
        flowers(end,spur.clone().addScaledVector(up,.93),hue);
        if(!low)flowers(end,V(-sin(a),.59,cos(a)),hue);
        if(k===1||k===3)seeds.push(...end.toArray());
      }
    }
  }
}

function fallingPetals(positions,clock){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const mat=new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,uniforms:{clock},
    vertexShader:`uniform float clock;
      varying float phase,alpha;
      void main(){
        float seed=fract(position.x*9.6+position.z*7.49);
        float fall=fract(clock*(.078+.082*seed)+seed*89.);
        phase=clock*(1.+2.2*seed)+seed*9.;
        vec3 p=position;
        p.y=mix(position.y,.02,fall)+.12*sin(phase*2.);
        p.x+=fall*(3.4+sin(phase)*.68);
        p.z+=.94*cos(phase*1.7)+.48*sin(.36*clock);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        alpha=smoothstep(.5,2.4,-eye.z)*(1.-smoothstep(27.,48.,-eye.z))*sin(fall*3.14159);
        gl_PointSize=clamp(97./max(.1,-eye.z),1.,15.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying float phase,alpha;
      void main(){
        vec2 v=gl_PointCoord-.5;
        float a=sin(phase),b=cos(phase);
        vec2 q=mat2(a,b,-b,a)*v;
        q.x*=1.8+.58*sin(phase*1.65);
        float shape=1.-smoothstep(.24,.45,length(q)+q.y*.18);
        gl_FragColor=vec4(.87,.091+.23*abs(a),.19+.23*abs(a),shape*alpha);
      }`
  });
  const petals=new T.Points(geo,mat);
  petals.name='炽雪城 · 飞梅';petals.renderOrder=1;
  geo.computeBoundingSphere();geo.boundingSphere.radius+=11;
  return petals;
}

export function winterPlums(parent,assets,clock,low){
  // x, z, outward wall normal, winding, scale and blush. The main boughs
  // frame the gate from both sides, leaving the whole opening unobstructed.
  const sites=[
    [-42.76,12.28,-1,0,-1,1.14,.43],[-42.76,-13.2,-1,0,1,1.02,.95],
    [-41.3,-12.55,1,0,-1,.96,.46],[-41.3,11.14,1,0,1,.88,1.24],
    [49.9,12.9,1,0,1,1.05,.72],[49.9,-14.77,1,0,-1,1.12,.42],
    [48.57,11.5,-1,0,-1,.93,.48],[48.57,-13.3,-1,0,1,1,.97],
    [-85.92,19.5,1,0,1,1.21,.65],[-85.92,-21.5,1,0,-1,.97,.44],
    [-10.12,-45.93,0,1,1,1.03,.74],[15.63,45.85,0,-1,1,1.18,.52]
  ];
  const timber=branchMaterial(assets.bark),flowers=blossomMaterial(clock,low),seeds=[];
  const group=new T.Group();group.name='炽雪城 · 雪里梅';
  for(let i=0;i<sites.length;i+=2){
    const bark=new Grove(),bloom=new Grove();
    for(let j=i;j<i+2;j++)tree(bark,bloom,seeds,sites[j],low,151+97*j);
    group.add(bark.mesh('寒梅 · 老干积雪',timber,!low),bloom.mesh('寒梅 · 疏影',flowers,false));
  }
  group.add(fallingPetals(seeds,clock));parent.add(group);
}
