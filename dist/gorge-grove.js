import * as T from './vendor/three.module.js';

const {sin,cos,PI}=Math, tau=PI*2;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const dir=(a,h=0)=>V(cos(a),h,sin(a));
const up=V(0,1);
const vegetation=new Set([11,12,20,40,41,42]);

// Anchors measured at the base of the original trunks. Several of those
// trunks share a single mesh and a single collider. Never split that collider.
const trees=[
  [-65.35,30.47,-11.41],[-60.35,28.17,5.81],[-17.59,30.28,-65.55],[12.39,29.73,-67.91],
  [-68.26,28.84,-3.74],[-30.09,30.77,-53.71],[-50.33,31.04,-29.22],[-17.85,31.07,-11.64],
  [-40,31.40,-39.81],[-59.90,30.39,-25.25],[-14.05,31.04,-21.85],[-18.83,31.03,-1.20],
  [6.77,30.23,-56.55],[9.79,30.26,2.11],[9,31.15,-13.72],[-15.18,30.66,-38.33],
  [6.94,30.36,-32.19],[27.57,31.12,-41.91],[37.54,31.49,-30.56],[43.80,30.93,-19.43],
  [54.14,30.18,-7.16],[22.75,3.62,-157.04],[35.69,6.35,-158.22],[12.86,4.68,-155.57],
  [24.46,1.60,-148.32],[19.99,3.54,-151.77],[37.75,5.84,-153.94],[15.83,5.07,-159.84]
];

// Split at the bends of the gorge, so whole groves leave the frustum together.
// UV height doubles as the wind weight, keeping roots fixed during gusts.
class Stand {
  pos=[]; color=[]; uv=[]; index=[]; tint=new T.Color();
  vertex(p,u,v,c,shade=1){
    const t=this.tint.setHex(c);
    this.pos.push(p.x,p.y,p.z);
    this.uv.push(u,v);
    this.color.push(t.r*shade,t.g*shade,t.b*shade);
    return this.pos.length/3-1;
  }
  finish(group,name,material,casts){
    if(!this.index.length)return;
    const g=new T.BufferGeometry();
    for(const [key,data,n] of [['position',this.pos,3],['color',this.color,3],['uv',this.uv,2]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,n));
    g.setIndex(this.index);
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);
    mesh.name=name;mesh.castShadow=casts;mesh.receiveShadow=true;
    group.add(mesh);
  }
}

// Shared, deterministic two-species atlas. Green is the cutout used by both
// the colour and the shadow passes, red distinguishes twig from blade, blue
// carries each leaf's age. Supersized quads alone look flat against the sky.
function canopyAtlas(){
  const n=256, image=new Uint8Array(2*n*n*4);
  let s=241;
  const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
  let offset=0;
  function dash(x,y,t,r,w,light){
    const u=cos(t),v=sin(t), pigment=light*(.68+.32*rand());
    x+=r*u;y+=r*v;
    const ex=Math.abs(r*u)+w,ey=Math.abs(r*v)+w;
    for(let j=Math.max(1,Math.floor(y-ey));j<=Math.min(n-2,y+ey);j++){
      for(let i=Math.max(1,Math.floor(x-ex));i<=Math.min(n-2,x+ex);i++){
        const dx=i-x,dy=j-y;
        const d=((dx*u+dy*v)/r)**2+((dy*u-dx*v)/w)**2;
        if(d>=1)continue;
        const k=(j*n*2+i+offset)*4;
        image[k]=light;
        image[k+1]=Math.max(image[k+1],Math.min(255,Math.round((1-d)*1310)));
        image[k+2]=pigment;
      }
    }
  }
  for(let species=0;species<2;species++){
    offset=species*n;
    for(let j=0;j<22;j++){
      const a=j*2.4+.27*sin(j*1.43), ra=41+63*rand();
      const ax=128+cos(a)*ra*.5, ay=126+sin(a)*ra*.5;
      dash(128,126,a,ra*.5,1.8,27);
      for(let k=-2;k<=2;k++){
        const t=a+k*.49, length=(.53-Math.abs(k)*.053)*ra*(.68+rand()*.44);
        dash(ax,ay,t,length*.5,.94,49);
        for(let i=0;i<7;i++){
          const f=(.05+.95*rand())*length, angle=t+(i%2?1:-1)*(.38+rand());
          const x=ax+cos(t)*f,y=ay+sin(t)*f,light=148+rand()*107;
          if(species){
            // Three splayed lobes leave a broken, pointed maple silhouette.
            const k=3.2+rand()*3.4;
            dash(x,y,angle,k,2.86,light);
            dash(x,y,angle+.71,k*.75,2.1,light);
            dash(x,y,angle-.77,k*.73,2.3,light);
          }else{
            for(let l=-1;l<=1;l++)dash(x,y,angle+.33*l,4.3+rand()*4.7,1.02,light);
          }
        }
      }
    }
  }
  const tex=new T.DataTexture(image,2*n,n);
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}

function foliageMaterial(clock,leaves){
  const mat=new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide,alphaMap:leaves?canopyAtlas():null,alphaTest:leaves ? .3 : 0
  });
  mat.onBeforeCompile=s=>{
    s.uniforms.gustSeconds=clock;
    s.vertexShader='uniform float gustSeconds;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wave=sin(position.x*.41+position.z*.16+gustSeconds*1.53);
      float gust=wave+.38*sin(position.z*1.57+gustSeconds*3.32+wave);
      transformed.xz+=vec2(.084,.04)*gust*uv.y*uv.y;
    `);
    if(leaves){
      s.uniforms.canopyGrain={value:leaves};
      s.fragmentShader='uniform sampler2D canopyGrain;\n'+s.fragmentShader
        .replace('#include <alphamap_fragment>',`
          vec4 needles=texture2D(alphaMap,vAlphaMapUv);
          diffuseColor.a*=needles.g;
          vec2 q=vec2(fract(vAlphaMapUv.x*2.),vAlphaMapUv.y);
          float veil=texture2D(canopyGrain,q).g;
          float detail=texture2D(canopyGrain,q*3.5+vec2(.31,.58)).r;
          float tuft=texture2D(alphaMap,vec2(fract(q.x*2.41+.21)*.5,fract(q.y*2.9+.3))).g;
          diffuseColor.a*=.43+.81*tuft;
          diffuseColor.rgb*=(.52+.64*needles.b)*(.69+.71*veil+1.08*detail+.27*needles.r);
        `);
    }
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      // Translucent foliage carries warm light even on the gorge's shaded side.
      outgoingLight+=diffuseColor.rgb*vec3(.38,.30,.19);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

export function growGorge(model,assets,low,clock){
  const group=new T.Group();
  group.name='一线天 · 丹枫松壑';
  const clusters=new Map();
  let wood,leaves,grass,litter;
  function zone(p){
    const key=p.x<-66?'west':p.x>55?'east':p.z<-85?'north':'ridge';
    if(!clusters.has(key))clusters.set(key,[new Stand(),new Stand(),new Stand(),new Stand()]);
    [wood,leaves,grass,litter]=clusters.get(key);
  }
  let seed=13073;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=list=>list[Math.floor(rand()*list.length)];
  const jade=[0x516450,0x71815a,0x778355,0x496454,0x657d64];
  const bronze=[0xa55731,0xc17437,0xca9049,0x97422b,0xe3ac5b];
  const herbs=[0x829350,0x96905b,0x617342,0xb89f57,0xd2b56c,0xc8bb8d];

  function branch(path,radii,n,shade=1){
    const tangent=V(),side=V(),front=V();
    let arc=0;
    for(let j=0;j<path.length;j++){
      const p=path[j],radius=radii[j];
      tangent.subVectors(path[Math.min(path.length-1,j+1)],path[Math.max(0,j-1)]).normalize();
      if(!j)side.copy(Math.abs(tangent.y)>.86?V(1):up);
      else arc+=p.distanceTo(path[j-1])*.26;
      front.crossVectors(side,tangent).normalize();
      side.crossVectors(tangent,front).normalize();
      for(let k=0;k<=n;k++){
        const angle=k*tau/n, r=radius*(1+.084*sin(5*angle+.27*j));
        const v=p.clone().addScaledVector(side,r*cos(angle)).addScaledVector(front,r*sin(angle));
        const i=wood.vertex(v,k/n,arc,0xffd8ac,shade*(j ? .98:.67));
        if(j&&k)wood.index.push(i-n-2,i,i-n-1,i-n-2,i-1,i);
      }
    }
  }

  // Fold the sprays around each bough. Low, flattened sprays give the pine its
  // layered profile; the maple's fuller clusters catch light at the perimeter.
  function spray(p,r,a,maple,shade,count){
    for(let i=0;i<count;i++){
      const t=a+i*2.4,tilt=count===1?1.42:i===0 ? .41:i===1?1.38:.61+rand()*.84;
      const w=dir(t).multiplyScalar(r*(.81+.24*rand()));
      const h=dir(t+PI/2).multiplyScalar(cos(tilt)*r*.85);
      h.y=sin(tilt)*r*(count===1?1.26:maple ? .93:.63);
      const anchor=p.clone().addScaledVector(w,(rand()-.5)*.85);
      const q=(u,v)=>anchor.clone().addScaledVector(w,u).addScaledVector(h,v);
      const c=pick(maple?bronze:jade);
      const left=maple ? .502 : .002, right=left+.496;
      const k=leaves.vertex(q(-1,-1),left,0,c,shade*.52);
      leaves.vertex(q(1,-1),right,0,c,shade*.74);
      leaves.vertex(q(1,1),right,1,c,shade*1.42);
      leaves.vertex(q(-1,1),left,1,c,shade*1.21);
      const core=anchor.clone().addScaledVector(up,r*.31).addScaledVector(dir(t+PI/2),-r*.23);
      leaves.vertex(core,left+.243,.51,c,shade*.94);
      leaves.index.push(k,k+1,k+4,k+1,k+2,k+4,k+2,k+3,k+4,k+3,k,k+4);
    }
  }
  // The trunk starts inside the wall. A shelf of broken schist and spreading
  // roots bridge the gap to the remeshed surface on both sides of the pass.
  const crags=new Stand();
  function shelf(p,n,trunk,r){
    const side=V(n.z,0,-n.x),N=low?6:9;
    const at=(x,y,z)=>p.clone().addScaledVector(n,z).addScaledVector(side,x).addScaledVector(up,y);
    const slabs=[[0,.43,.75,1.78,1.65,2.43],[-1.24,.11,.62,1.17,1.19,1.8],[1.15,-.17,.72,1.1,1.31,2.44]];
    for(const [x,y,z,w,d,h] of slabs){
      const start=crags.pos.length/3;
      for(const [f,s] of [[-1,.46],[-.47,.82],[-.26,1],[0,.96],[.18,.67]]){
        for(let i=0;i<=N;i++){
          const a=tau*i/N,scale=s*(1+.15*sin(3*a+x)+.085*cos(4*a+f*8));
          const q=at(x+cos(a)*w*scale,y+f*h+.14*sin(3*a+x),z+sin(a)*d*scale+f*.94);
          const j=crags.vertex(q,i/N,(f+1)*.56,f>0?0x9e9e73:0xbcb9aa,1.16+f*.51);
          if(f>-1&&i)crags.index.push(j-N-2,j-1,j,j,j-N-1,j-N-2);
        }
      }
      const top=crags.vertex(at(x,y+.21*h,z),.5,.86,0x9a9a72);
      for(let j=0;j<N;j++){
        crags.index.push(top,top-j-1,top-j-2);
        if(j>0)crags.index.push(start,start+j,start+j+1);
      }
    }
    for(const s of [-1,1]){
      branch([trunk[1],at(s*.59,.89,1.32),at(s*.89,.44,2.12),at(s*1.36,-.51,1.73),
        at(s*1.51,-1.22,.02)],[r*.61,r*.41,r*.26,r*.15,.018],4,.82);
    }
  }
  function tree(p,h,lean,maple,wall){
    zone(p);
    const phase=tau*rand(),side=dir(phase);
    const r=h*(wall ? .047:.053),levels=low?5:8;
    const trunk=[],radii=[];
    for(let i=0;i<=levels;i++){
      const f=i/levels;
      const tip=p.clone().addScaledVector(lean,wall?1-(1-f)**3:f*f);
      tip.addScaledVector(side,h*(.034*sin(f*7)+.023*sin(f*13))).y+=f*h;
      trunk.push(tip);radii.push(r*(i ? .91-.84*f:1.55));
    }
    if(wall){
      const axis=lean.clone().normalize();
      trunk[0].addScaledVector(axis,-1.28).y-=.52;
      if(Math.abs(p.x)>15)shelf(p,axis,trunk,r);
    }
    branch(trunk,radii,low?5:8);
    if(!wall)for(let k=0;k<(low?3:6);k++){
      const d=dir(k*2.4+phase);
      branch([trunk[1],p.clone().addScaledVector(d,r*1.46).addScaledVector(up,.48),
        p.clone().addScaledVector(d,r*3.6).addScaledVector(up,-.46)],[r*.47,r*.34,.01],4,.75);
    }
    const count=low?6:wall?8:10;
    for(let i=0;i<count;i++){
      const f=.36+.61*i/count, u=f*levels,j=Math.floor(u);
      const start=trunk[j].clone().lerp(trunk[j+1],u-j);
      const angle=phase+i*2.4+rand()*.34;
      const len=h*(.8-.57*f)*(.56+.36*rand());
      const elbow=start.clone().addScaledVector(dir(angle+.31),len*.57);
      elbow.y+=len*(maple ? .47:rand()*.3-.12);
      const end=elbow.clone().addScaledVector(dir(angle-.2),len*.5);
      end.y+=len*(maple ? .42:.16);
      branch([start,elbow,end],[r*(.59-.37*f),r*.18,r*.037],low?3:4);
      const crown=h*(maple ? .217:.185)*(.83+.48*rand());
      spray(end,crown,angle,maple,.58+.55*f,low?2:4);
      if(!low){
        const off=elbow.clone().addScaledVector(dir(angle+1.12,.23),len*.39);
        branch([elbow,off],[r*.129,.02],3);
        spray(off,crown*.68,angle+1,maple,.48+.47*f,2);
      }
    }
    spray(trunk[levels],h*.157,phase,maple,1.23,low?3:6);
  }
  function tussock(p,scale,bloom){
    zone(p);
    const n=low?4:6, c=pick(herbs),a=tau*rand();
    for(let i=0;i<n;i++){
      const stem=i<2&&bloom, t=a+i*2.4;
      const d=dir(t),w=dir(t+PI/2).multiplyScalar((stem ? .009:.019+.035*rand())*scale);
      const length=scale*(stem?1.39:.32+.64*rand()),lean=scale*(stem ? .23:.21+.47*rand());
      const root=p.clone().addScaledVector(d,scale*.19*rand());
      const mid=root.clone().addScaledVector(d,lean*.29).addScaledVector(up,length*.72);
      const tip=root.clone().addScaledVector(d,lean).addScaledVector(up,length);
      const j=grass.vertex(root.clone().sub(w),0,0,c,.16);
      grass.vertex(root.clone().add(w),1,0,c,.27);
      grass.vertex(mid.clone().addScaledVector(w,.8),1,.55,c,.73);
      grass.vertex(mid.clone().addScaledVector(w,-.8),0,.55,c,.85);
      grass.vertex(tip,.5,1,c,1.27);
      grass.index.push(j,j+1,j+2,j,j+2,j+3,j+3,j+2,j+4);
      if(stem){
        const root=mid.clone().lerp(tip,.12),plume=mid.clone().lerp(tip,.72);
        plume.y+=.029*scale;
        const k=grass.vertex(root,.5,.59,0x9a753c);
        grass.vertex(plume.clone().addScaledVector(w,3.4),1,.83,0xffefbb);
        grass.vertex(plume.clone().addScaledVector(w,-3.4),0,.83,0xffe2ac);
        grass.vertex(tip,.5,1,0xfff5d9);
        grass.index.push(k,k+1,k+2,k+2,k+1,k+3);
        if(!low){
          for(const sign of [-1,1]){
            const base=root.clone().lerp(plume,.36);
            const fray=plume.clone().addScaledVector(w,sign*7.4);
            fray.y+=scale*.038;
            const a=grass.vertex(base,.5,.67,0xb8945d);
            grass.vertex(plume,0,.83,0xf9d890);
            grass.vertex(fray,1,.86,0xfff2cd);
            grass.index.push(a,a+1,a+2);
          }
        }
      }
    }
  }
  // A folded five-lobed blade. Lower lobes rest on the stone, tips curl up.
  function mapleLeaf(p){
    const tint=pick(bronze),a=rand()*tau,r=.046+.082*rand();
    const x=dir(a).multiplyScalar(r),y=dir(a+PI*.5).multiplyScalar(r*.91);
    const base=litter.vertex(p,0,0,tint,.48);
    const outline=[[.08,-.53],[.71,-.42],[.38,-.1],[.94,.32],[.26,.23],[0,1.02],
      [-.25,.28],[-.97,.37],[-.41,-.08],[-.62,-.45]];
    for(let i=0;i<outline.length;i++){
      const [u,v]=outline[i];
      const q=p.clone().addScaledVector(x,u).addScaledVector(y,v);
      q.y+=r*(.12*Math.abs(u)+.15*v*v);
      litter.vertex(q,0,0,tint,.88+.48*v+.21*u);
      litter.index.push(base,base+i+1,base+(i+1)%outline.length+1);
    }
  }

  // The source grass consists of three crossed rectangles per clump. Recover
  // their common foot and project onto the local face before seeding blades.
  const sites=new Map(),ledges=[],banks=[];
  const floor=model.children.filter(m=>m.isMesh&&/^(ground|mou01|mou2|Object54|Object39|Object40|Box06)$/.test(m.name));
  const ray=new T.Raycaster(V(),V(0,-1),0,4.1);
  const bounds=new T.Box3(),v=V(),tri=new T.Triangle();
  for(const mesh of model.children){
    if(!mesh.isMesh||!mesh.visible)continue;
    const geo=mesh.geometry, pos=geo.attributes.position,idx=geo.index.array;
    if(geo.groups.length&&geo.groups.every(g=>vegetation.has(g.materialIndex)))mesh.visible=false;
    // Only use the horizontal faces of the original walkway, avoiding the
    // nearby stairs, recesses, open slots, and the space below each arch.
    if(/^(R2[3579]|R30|tizi05|Box03)$/.test(mesh.name)){
      for(let i=0;i<idx.length;i+=3){
        tri.setFromAttributeAndIndices(pos,idx[i],idx[i+1],idx[i+2]);
        if(tri.getNormal(v).y<.999||tri.a.y<7.6)continue;
        const count=Math.floor(tri.getArea()*(low ? .16 : .38)+rand());
        zone(tri.getMidpoint(v));
        for(let j=0;j<count;j++){
          const f=Math.sqrt(rand()),t=rand();
          const point=tri.a.clone().multiplyScalar(1-f)
            .addScaledVector(tri.b,f*(1-t)).addScaledVector(tri.c,f*t);
          const sweep=.52+.29*cos(point.x*.71+point.z*.48)+.19*sin(point.z*1.76);
          if(rand()>sweep+.11)continue;
          point.y+=.012;
          mapleLeaf(point);
        }
      }
    }
    for(const {materialIndex:id,start,count} of geo.groups){
      if(id===11||id===12){
        for(let i=start;i<start+count;i+=6){
          bounds.makeEmpty();
          for(let j=0;j<6;j++)bounds.expandByPoint(v.fromBufferAttribute(pos,idx[i+j]));
          const base=bounds.getCenter(V());base.y=bounds.min.y;
          const k=Math.round(base.x*20)+','+Math.round(base.z*20);
          sites.set(k,{base,bloom:id===11});
        }
      }else if((id===8||id===9)&&floor.includes(mesh)){
        for(let i=start;i<start+count;i+=3){
          tri.setFromAttributeAndIndices(pos,idx[i],idx[i+1],idx[i+2]);
          const n=tri.getNormal(V()),center=tri.getMidpoint(V()),area=tri.getArea();
          if(Math.abs(n.y)>.7||area<12)continue;
          n.y=0;n.normalize();
          if(/^mou(01|2)$/.test(mesh.name)&&center.y>13&&center.y<29){
            ledges.push({p:center,n});
          }
          if(tri.a.y<.5||tri.b.y<.5||tri.c.y<.5){
            const edge=[tri.a,tri.b,tri.c].filter(a=>a.y<.5);
            if(edge.length===2)banks.push({edge,n});
          }
        }
      }
    }
  }
  for(const [i,root] of trees.entries()){
    const p=V(...root),h=(i<4||i>23?10.6:13.7)+rand();
    p.y-=i===23?2:.5;
    tree(p,h,dir(i*2.4).multiplyScalar(1.25+rand()),[0,5,10,13,18,23].includes(i),false);
  }
  // Along both approaches keep the centre of the pass open. Probe the
  // stone from the path instead of assuming the two faces are parallel.
  const rocks=floor.filter(o=>/^(Object39|Object40|Box06|mou01|mou2)$/.test(o.name));
  const probe=new T.Raycaster(V(),V(),0,26);
  function ivy(p,n){
    zone(p);
    const t=V(n.z,0,-n.x),a=Math.atan2(t.z,t.x);
    for(let i=0;i<(low?2:4);i++){
      const length=1.3+3.1*rand(),q=p.clone().addScaledVector(t,(i-1.5)*.44);
      const r=.58+rand()*.42;
      spray(q,r,a,false,.72,2);
      const count=Math.ceil(length/.46),vine=[q.clone()],width=[.03];
      for(let j=1;j<=count;j++){
        q.y-=.46;
        q.addScaledVector(t,.12*sin(j*.92+i*.57));
        vine.push(q.clone());width.push(.023*(1-j/(count+2)));
        for(let k=0;k<5;k++){
          const sign=k%2?1:-1;
          const scale=r*(1-j/(count+2))*(.21+.09*sin(k+j));
          const stem=q.clone().addScaledVector(up,k*.093);
          const mid=stem.clone().addScaledVector(t,sign*scale*.76).addScaledVector(up,-scale*.47);
          const c=jade[(j+k+i)%jade.length];
          const v=grass.vertex(stem,0,0,c,.64);
          grass.vertex(mid.clone().addScaledVector(n,scale*.3).addScaledVector(up,scale*.32),0,.3,c);
          grass.vertex(mid.clone().addScaledVector(t,sign*scale*.35).addScaledVector(up,-scale*.85),0,.5,c,1.2);
          grass.vertex(mid.clone().addScaledVector(n,-scale*.28).addScaledVector(up,-scale*.25),0,.2,c,.84);
          grass.index.push(v,v+1,v+2,v,v+2,v+3);
        }
      }
      branch(vine,width,3,.65);
    }
  }
  // (distance along path, side, root elevation, height, reach, species)
  const shoulders=[
    [-5,1,10.3,6.3,3.1,true],[11,1,7.2,8.7,6.5,false],
    [17,-1,7.4,9.2,7.3,true],[29,-1,9.1,5.4,3.5,false],
    [38,1,8,8.1,5.5,true],[44,-1,7.8,6,4.1,false],
    [68,-1,8,9.7,6.3,true],[75,1,9.1,7.6,4.2,false]
  ];
  for(const west of [true,false]){
    const fwd=west?V(.503,0,-.864):V(-.496,0,-.868);
    const origin=west?V(-112.34,0,32.554):V(98.66,0,32.2);
    for(const [z,side,y,h,reach,maple] of shoulders){
      const out=V(-fwd.z,0,fwd.x).multiplyScalar(west?side:-side);
      // Keep the maple rooted near the end of the rampart.
      probe.set(origin.clone().addScaledVector(fwd,z===-5?-.67:z).setY(y),out);
      const hit=probe.intersectObjects(rocks,false)[0];
      if(!hit||hit.distance<reach+3)continue;
      const rooted=hit.point.clone().addScaledVector(out,.96);
      const bend=out.clone().multiplyScalar(-reach-1).addScaledVector(fwd,1.46);
      tree(rooted,h,bend,maple,true);
      ivy(hit.point.clone().addScaledVector(out,-.29),out);
    }
  }
  const planted=[];
  for(const {p,n} of ledges){
    const narrow=p.x>-11&&p.x<6&&p.z>-85&&p.z<5;
    if(narrow&&p.y<21)continue;
    if(rand()>.5||planted.some(q=>p.distanceToSquared(q)<(low?235:163)))continue;
    planted.push(p);
    const size=narrow?3.2:4.2+rand()*3.87;
    tree(p.clone().addScaledVector(n,-1.07),size,n.clone().multiplyScalar(size*.55+1.46),rand()<.29,true);
    ivy(p.clone().addScaledVector(n,.19),n);
  }
  function seedAt(p,height,bloom){
    ray.ray.origin.copy(p);ray.ray.origin.y+=2;
    const hit=ray.intersectObjects(floor,false).find(h=>h.face.normal.y>.56);
    if(!hit)return;
    hit.point.y-=.077;
    tussock(hit.point,height,bloom);
  }
  for(const {base,bloom} of sites.values()){
    if(low&&rand()<.48)continue;
    seedAt(base,.53+.58*rand(),bloom&&rand()>.41);
  }
  for(const {edge:[a,b],n} of banks){
    const count=a.distanceTo(b)*(low ? .41:1.03);
    for(let i=0;i<count;i++){
      const p=a.clone().lerp(b,rand()).addScaledVector(n,.26+rand()*1.64);
      seedAt(p,.53+.57*rand(),rand()<.39);
    }
  }
  // Windrows gather on the sheltered side of each crenellation. Leave the
  // centre of the fighting strip mostly bare and clip at the actual corners.
  for(const side of [-1,1]){
    const west=side<0, rampart=model.getObjectByName(west?'R27':'R30');
    if(!rampart)continue;
    const centre=west?V(-112.34,8.15,32.554):V(98.62,8.15,32.28);
    const along=V(.914,0,-side*.406),across=V(-along.z,0,along.x);
    seed=west?3711:357;
    zone(centre);
    for(let i=0;i<(low?28:88);i++){
      const u=rand()*20-10;
      const v=(i%3===0?2.05:-1.72)+.48*sin(.78*u+.53)+.88*(rand()-.5);
      ray.ray.origin.copy(centre).addScaledVector(along,u).addScaledVector(across,v);
      const hit=ray.intersectObject(rampart,false)[0];
      if(!hit||hit.face.normal.y<.999||hit.distance>.5)continue;
      hit.point.y+=.015+rand()*.01;
      mapleLeaf(hit.point);
    }
  }
  // A few smaller windswept crowns interrupt the skyline over the steps.
  tree(V(-101.1,14.6,47.5),4.65,V(-1.45,0,1.89),false,false);
  tree(V(-98.4,13.3,34.1),3.52,V(-.87,0,-1.61),false,false);
  tree(V(83,15.72,42),4.24,V(1.51,0,-1.64),false,false);
  tree(V(87.5,14.24,51.5),3.34,V(1,0,.72),true,false);
  const trunkMat=new T.MeshLambertMaterial({
    map:assets.bark,color:0xc8d1dd,vertexColors:true,side:T.DoubleSide
  });
  crags.finish(group,'松壑 · 苔岩台',new T.MeshLambertMaterial({
    map:assets.schist||null,vertexColors:true,side:T.DoubleSide
  }),true);
  const leafMat=foliageMaterial(clock,assets.leaves),grassMat=foliageMaterial(clock,null);
  const litterMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  for(const [stems,sprays,blades,fallen] of clusters.values()){
    stems.finish(group,'苍松虬枝',trunkMat,true);
    sprays.finish(group,'松针与秋枫',leafMat,!low);
    blades.finish(group,'谷底银芒',grassMat,false);
    fallen.finish(group,'丹枫落英',litterMat,false);
  }
  model.add(group);
}
