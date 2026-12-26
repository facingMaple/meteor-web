import * as THREE from './vendor/three.module.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const {sin,cos,PI}=Math;
const frost=0xf1f6ff, bronze=0xb78a4f, slate=0x465065;


// Each material has a single static buffer. Local frames allow the same
// joinery to turn a corner without a scene node for each column or rafter.
export class Batch{
  constructor(){
    this.pos=[];this.colors=[];this.uv=[];this.index=[];this.tint=new THREE.Color();
  }
  quad(a,b,c,d,color=0xffffff,u=1,v=1){
    const i=this.pos.length/3;
    this.tint.setHex(color);
    for(const p of [a,b,c,d]){
      this.pos.push(p.x,p.y,p.z);this.colors.push(this.tint.r,this.tint.g,this.tint.b);
      if(u===0)this.uv.push(p.x/9,p.z/9);
    }
    if(u!==0)this.uv.push(0,0,u,0,u,v,0,v);
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  patch(a,b,c,d,color,u0,v0,u1,v1){
    this.quad(a,b,c,d,color);
    this.uv.splice(this.uv.length-8,8,u0,v0,u1,v0,u1,v1,u0,v1);
  }
  box(p,x,y,z,w,h,d,color,scale=0){
    const a=x-w/2,b=x+w/2,c=z-d/2,f=z+d/2,t=y+h;
    const u=scale?w/scale:1,v=scale?h/scale:1,s=scale?d/scale:1;
    this.quad(p(a,y,f),p(b,y,f),p(b,t,f),p(a,t,f),color,u,v);
    this.quad(p(b,y,c),p(a,y,c),p(a,t,c),p(b,t,c),color,u,v);
    this.quad(p(a,y,c),p(a,y,f),p(a,t,f),p(a,t,c),color,s,v);
    this.quad(p(b,y,f),p(b,y,c),p(b,t,c),p(b,t,f),color,s,v);
    this.quad(p(a,t,f),p(b,t,f),p(b,t,c),p(a,t,c),color,u,s);
    this.quad(p(a,y,c),p(b,y,c),p(b,y,f),p(a,y,f),color,u,s);
  }
  pole(a,b,r,s,color,n=6,band=null){
    const axis=b.clone().sub(a).normalize();
    const right=axis.clone().cross(Math.abs(axis.y)>.94?V(1,0,0):V(0,1,0)).normalize();
    const side=right.clone().cross(axis);
    const point=(base,radius,i)=>base.clone().addScaledVector(right,radius*cos(i*2*PI/n)).addScaledVector(side,radius*sin(i*2*PI/n));
    for(let i=0;i<n;i++){
      this.quad(point(a,r,i),point(b,s,i),point(b,s,i+1),point(a,r,i+1),color);
      if(band){
        const [v0,v1]=band;
        this.uv.splice(this.uv.length-8,8,0,v0,0,v1,1,v1,1,v0);
      }
    }
  }
  mesh(name,material){
    const g=new THREE.BufferGeometry();
    for(const [k,arr,n] of [['position',this.pos,3],['color',this.colors,3],['uv',this.uv,2]])g.setAttribute(k,new THREE.Float32BufferAttribute(arr,n));
    g.setIndex(this.index);g.computeVertexNormals();g.computeBoundingBox();
    const obj=new THREE.Mesh(g,material);obj.name=name;
    return obj;
  }
}

export function frame(x,y,z,angle){
  const a=cos(angle),b=sin(angle);
  return (u,h,v)=>V(x+u*a+v*b,y+h,z-u*b+v*a);
}

// House facades and invisible bevelled hulls overlap. A ray that starts
// between the two can hit a wall on its way *out*. Use a continuous low
// footprint, leaving the roof, the alleys and the gate openings untouched.
export function streetSolids(model,props){
  const walls=[];
  for(const m of model.children){
    if(!/^Box(01|5[6-9]|6[0-4])$/.test(m.name))continue;
    const {min,max}=m.geometry.boundingBox;
    const add=(x0,z0,x1,z1)=>walls.push({x0,z0,x1,z1});
    // Concave inn footprints. Keep the open end of each L navigable.
    if(m.name==='Box62'){
      add(min.x,-18.81,max.x,max.z);add(-12.55,min.z,max.x,max.z);
    }else if(m.name==='Box63'){
      add(min.x,min.z,max.x,-33.84);add(27.90,min.z,max.x,max.z);
    }else if(m.name==='Box64'){
      add(min.x,min.z,20.71,max.z);add(min.x,min.z,max.x,18.43);
    }else add(min.x,min.z,max.x,max.z);
  }
  // Keep the thin native planks and individual legs for damage, but use
  // the complete oriented furniture volume for locomotion and landing.
  const tables=[];
  const hidden=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  for(const o of props.instances.values()){
    if(!/^(desk|chair)01$/.test(o.model.name))continue;
    const furniture=o.root.getObjectByName(o.model.name==='desk01'?'榆木方桌':'榆木长凳');
    const b=furniture.geometry.boundingBox,size=b.getSize(V());
    const top=b.max.y;
    const shape=new THREE.Mesh(new THREE.BoxGeometry(size.x,top,size.z),hidden);
    b.getCenter(shape.position);shape.position.y=top*.5;
    shape.visible=false;shape.userData.collisionOnly=true;
    shape.userData.nativeSceneInstance=o;
    shape.name=o.name+' · 实体';o.root.add(shape);shape.updateWorldMatrix(true,false);
    const axis=V(1,0,0).applyQuaternion(o.root.quaternion);
    const center=shape.getWorldPosition(V());
    tables.push({o,shape,center,c:axis.x,s:axis.z,hx:size.x*o.root.scale.x*.5,
      hz:size.z*o.root.scale.z*.5,top:o.root.position.y+top*o.root.scale.y});
  }
  const active=t=>t.o.pose===0&&t.o.root.visible&&Number(t.o.attributes.active)!==0&&Number(t.o.attributes.collision)!==0;
  function gap(t,x,z){
    const u=x-t.center.x,v=z-t.center.z;
    const a=Math.abs(u*t.c+v*t.s)-t.hx,b=Math.abs(v*t.c-u*t.s)-t.hz;
    return Math.max(a,b)<=0?Math.max(a,b):Math.hypot(Math.max(0,a),Math.max(0,b));
  }
  const inside=(x,z,w,r)=>x>w.x0-r&&x<w.x1+r&&z>w.z0-r&&z<w.z1+r;
  return {
    addNearby(list,x,z,r){
      for(const t of tables){
        if(active(t)&&Math.abs(x-t.center.x)<r+3&&Math.abs(z-t.center.z)<r+3)list.push(t.shape);
      }
    },
    blocks(p,dx,dz,r){
      if(p.y>=4.9)return false;
      for(const t of tables){
        if(!active(t)||p.y>=t.top-.025)continue;
        const next=gap(t,p.x+dx,p.z+dz);
        if(next<r&&next<gap(t,p.x,p.z)-1e-6)return true;
      }
      for(const w of walls){
        if(inside(p.x+dx,p.z+dz,w,r))return true;
      }
      return false;
    },
    release(p,r){
      if(p.y>=4.9)return;
      let distance=Infinity,x=p.x,z=p.z;
      function trySide(a,b){
        const d=Math.abs(a-p.x)+Math.abs(b-p.z);
        if(d>=distance||walls.some(w=>inside(a,b,w,r)))return;
        distance=d;x=a;z=b;
      }
      for(const w of walls){
        if(!inside(p.x,p.z,w,r))continue;
        const margin=r+.016;
        trySide(w.x0-margin,p.z);trySide(w.x1+margin,p.z);
        trySide(p.x,w.z0-margin);trySide(p.x,w.z1+margin);
      }
      p.x=x;p.z=z;
    },
    lift(p,clearance){
      for(const t of tables){
        if(active(t)&&p.y<t.top&&gap(t,p.x,p.z)<-.001)p.y=t.top+clearance;
      }
    }
  };
}

// The wine tent is a pitched frame, the other four are tensioned cloth.
// Corners follow the corresponding SN04 contact meshes, in NW, NE, SW, SE
// order. Each tuple ends in the x/z of the foot of that particular post.
const stalls=[
  [[-59.3,5.49,-25,-59.25,-25],[-52.6,5.49,-25,-52.6,-25],[-59.3,5.49,-14.83,-59.26,-14.83],[-52.6,5.49,-14.83,-52.6,-14.83]],
  [[-30.52,5.73,3.45,-29.29,4.96],[-20.99,5.73,3.56,-20.91,4.97],[-30.36,6.32,8.87,-29.29,9.82],[-20.83,6.32,8.98,-21.99,9.83]],
  [[-11.89,6.41,-10.78,-12.07,-9.24],[-2.37,5.64,-10.32,-3.38,-9.78],[-12.12,5.36,-3.83,-11.75,-4.16],[-2.6,3.91,-3.38,-3.38,-4.76]],
  [[12.01,4.21,-11.38,12.73,-10.17],[21.53,5.66,-11.18,21.08,-10.99],[11.96,6.63,-4.43,12.60,-4.33],[21.48,7.4,-4.23,21.18,-5.61]],
  [[28.71,5.83,3.52,29,3.72],[38.22,5.57,3.97,37.58,3.86],[28.47,5.7,10.47,29.14,10.5],[37.99,5.44,10.92,37.21,9.95]]
];

function clothMaterial(assets){
  const mat=new THREE.MeshStandardMaterial({map:assets.grain,side:THREE.DoubleSide,vertexColors:true,roughness:.91});
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 clothPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n clothPoint=position;');
    s.fragmentShader='varying vec3 clothPoint;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=vMapUv;
      float wear=texture2D(map,q*.66).r;
      float warp=sin(q.x*293.)*sin(q.y*278.);
      float weave=1.-smoothstep(.01,.075,max(fwidth(q.x),fwidth(q.y)));
      float stitch=1.-smoothstep(.011,.027,abs(fract(q.x+.5)-.5));
      diffuseColor.rgb*=.65+.92*wear+.105*weave*warp+.13*stitch;
      float up=normalize(cross(dFdx(clothPoint),dFdy(clothPoint))).y;
      float drift=texture2D(map,clothPoint.xz*.25).r;
      float cover=smoothstep(.56,.94,up)*smoothstep(.19,.58,.53*wear+drift+.23);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.78,.91)*(.78+.51*wear),cover);
    `);
  };
  return mat;
}

function pennant(text,red){
  if(typeof document==='undefined')return new THREE.Texture();
  const c=document.createElement('canvas');c.width=512;c.height=896;
  const ctx=c.getContext('2d');
  ctx.fillStyle=red?'#732018':'#1d3a43';ctx.fillRect(0,0,512,896);
  ctx.strokeStyle='#e0b16b';
  for(const inset of [15,29]){
    ctx.lineWidth=inset===15?5:2;
    ctx.strokeRect(inset,inset,512-inset*2,896-inset*2);
  }
  ctx.beginPath();ctx.moveTo(254,64);
  for(const [x,y] of [[460,185],[460,699],[254,831],[52,699],[52,185]])ctx.lineTo(x,y);
  ctx.closePath();ctx.fillStyle='#ead9b4';ctx.fill();ctx.lineWidth=8;ctx.stroke();
  ctx.fillStyle='#291d19';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+(red?350:264)+'px "Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
  [...text].forEach((letter,i)=>ctx.fillText(letter,256,red?454:316+i*273));
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}

function addMesh(parent,batch,name,material){
  const mesh=batch.mesh(name,material);
  mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
}

export function marketStalls(model,assets,low,lamp){
  for(const m of model.children){
    if(!m.isMesh)continue;
    // Plane05 also names an unrelated rooftop in the retail data.
    if(/^(Box29|peng1|peng02|peng03|nder03|m_qi1|Object10|Object27|Object28)$/.test(m.name)||
       m.name==='Plane05'&&m.geometry.groups.some(g=>model.userData.shaderTextures[g.materialIndex]==='b1gsc08.jpg'))m.visible=false;
  }
  const wood=new Batch(),hemp=new Batch(),cloth=new Batch();
  const group=new THREE.Group();group.name='炽雪城 · 雪中市棚';
  const ink=[0x812b20,0x253f47,0x2a4856,0x704333,0x283f49];
  const base={side:THREE.DoubleSide,vertexColors:true};
  const drop=(p,y)=>V(p.x,p.y-y,p.z);
  for(const [id,rows] of stalls.entries()){
    const [A,B,C,D]=rows.map(([x,y,z])=>V(x,y,z));
    function at(u,v){
      const p=A.clone().lerp(B,u).lerp(C.clone().lerp(D,u),v);
      const U=4*u*(1-u),W=4*v*(1-v);
      p.y+=id===0?1.13*(1-Math.abs(2*u-1))-.11*W:
        -.34*U-.51*W-.23*U*W;
      p.y+=.032*sin(16*PI*u+.9*sin(PI*v))+.017*cos(9*PI*v);
      return p;
    }
    const nx=low?16:36,nz=low?10:22;
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const l=i/nx,r=(i+1)/nx,t=j/nz,b=(j+1)/nz;
      cloth.patch(at(l,b),at(r,b),at(r,t),at(l,t),ink[id],l*8,b*6,r*8,t*6);
    }
    for(const [x,y,z,fx,fz] of rows){
      const foot=V(fx,-.06,fz),top=V(x,y+.18,z);
      const pole=(h)=>foot.clone().lerp(top,h/top.y);
      wood.pole(foot,top,.146,.115,0xcfa575,8);
      hemp.pole(foot,pole(.39),.175,.173,slate,8);
      hemp.pole(pole(.37),pole(.45),.18,.18,bronze,8);
      for(let k=0;k<5;k++){
        const h=y-.47+k*.074;
        hemp.pole(pole(h),pole(h+.062),.147,.146,k%2?0x947344:0xc09a63,8);
      }
      hemp.pole(top,drop(top,-.13),.153,.038,bronze,8);
      if(id===0){
        const ridge=V(-55.95,6.56,z);
        wood.pole(drop(top,.39),ridge,.11,.123,0xcda078);
        wood.pole(drop(top,.35),V(-55.95,y-.17,z),.103,.102,0xcda078);
      }
    }
    if(!id)wood.pole(V(-55.95,6.5,-25.31),V(-55.95,6.5,-14.6),.118,.118,0xc8956b);
    for(let side=0;side<4;side++){
      const edge=t=>side===0?at(t,0):side===1?at(1,t):side===2?at(1-t,1):at(0,1-t);
      const n=low?16:32;
      for(let i=0;i<n;i++){
        const a=edge(i/n),b=edge((i+1)/n);
        const hem=j=>.37+.095*sin(8*PI*j/n)**2;
        cloth.patch(a,b,drop(b,hem(i+1)),drop(a,hem(i)),ink[id],i*8/n,0,(i+1)*8/n,.42);
        hemp.pole(drop(a,hem(i)-.053),drop(b,hem(i+1)-.053),.027,.027,0xcc994d,4);
        hemp.pole(a,b,.042,.042,frost,4);
        if(!low&&i%3===1)hemp.pole(a,drop(a,.53+.17*cos(i*3.7)),.037,.002,0xbacfdf,4);
      }
    }
    const high=[A,B,C,D].reduce((a,b)=>a.y>b.y?a:b);
    const hook=high.clone().lerp(at(.5,.5),.17);
    wood.pole(drop(high,.24),drop(hook,.22),.056,.056,0xb58452);
    lamp(V,hook.x,hook.y-1.08,hook.z,.34,.52);
    if(id<2){
      const wine=id===0,p=frame(wine?-60.47:-30.57,wine?5.46:4.84,wine?-14.62:4.18,0);
      const sign=new Batch();
      wood.pole(p(-.97,0,0),wine?drop(C,.05):drop(A,.74),.064,.068,0xc58f5a);
      const flag=(u,v)=>p((u-.5)*1.48+.055*sin(4*v),-2.46*v,.085*sin(10*u+v)*(.18+v));
      for(let i=0;i<16;i++){
        const u=i/16,v=(i+1)/16;
        sign.patch(flag(u,1),flag(v,1),flag(v,0),flag(u,0),0xffffff,u,0,v,1);
        if(i%2===0)hemp.pole(flag(u,1),drop(flag(u,1),.14),.019,.009,bronze,4);
      }
      const silk=new THREE.MeshStandardMaterial({map:pennant(wine?'酒':'馄饨',wine),side:THREE.DoubleSide});
      silk.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec2 letterUV=vMapUv;
          if(!gl_FrontFacing)letterUV.x=1.-letterUV.x;
          diffuseColor*=texture2D(map,letterUV);
        `);
      };
      addMesh(group,sign,wine?'酒幌':'馄饨招旗',silk);
    }
  }
  addMesh(group,cloth,'织纹积雪顶篷',clothMaterial(assets));
  addMesh(group,wood,'榆木棚架',timberMaterial(assets));
  addMesh(group,hemp,'铜箍、绳结与冰挂',new THREE.MeshStandardMaterial({...base,roughness:.69}));
  model.add(group);
}

function timberMaterial(assets){
  const mat=new THREE.MeshStandardMaterial({map:assets.wood,vertexColors:true,side:THREE.DoubleSide,roughness:.74});
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 fibre=texture2D(map, vMapUv*vec2(1.,.76)).rgb;
      float ridge=sin(128.*vMapUv.y+9.*fibre.r);
      diffuseColor.rgb*=.32+fibre*2.63+.044*ridge;
    `);
  };
  return mat;
}
const hardware=()=>new THREE.MeshStandardMaterial({
  vertexColors:true,side:THREE.DoubleSide,metalness:.54,roughness:.43
});

// Fit the leaf pair to each real gate plane, including the different widths
// of the north/south and east/west openings. The original plane still blocks.
export function fortressDoors(model,assets,low,hang){
  const panels=new Batch(),metal=new Batch(),snow=new Batch();
  const iron=0x433b39,gilt=0xdaaa62;
  for(const m of model.children.filter(m=>/^men0[1-4]$/.test(m.name))){
    const box=m.geometry.boundingBox,c=box.getCenter(V()),size=box.getSize(V());
    const w=Math.max(size.x,size.z),h=size.y;
    const p=frame(c.x,box.min.y,c.z,size.x>size.z?(c.z>0?PI:0):(c.x>0?-PI/2:PI/2));
    const front=.13;
    panels.box(p,0,0,-.098,w,h,.146,0x2d1b18,4);
    for(const sign of [-1,1]){
      const half=w/2,step=half/8;
      for(let j=0;j<8;j++){
        const x=sign*(j+.5)*step;
        panels.box(p,x,.025,.041,step-.021,h-.03,.16,[0x7d3c24,0x984a29,0x86391e][j%3],3.8);
        panels.box(p,x+sign*step*.465,.025,.118,.028,h-.04,.041,0xb86b39,4);
      }
      for(const u of [.14,half-.17])panels.box(p,sign*u,.03,front,.25,h-.04,.19,0x622f20,3);
      metal.box(p,sign*half*.5,0,.164,half-.08,.97,.14,iron);
      for(const y of [1.17,5.94,10.75,15.18]){
        metal.box(p,sign*half*.5,y,.231,half-.07,.43,.095,iron);
        for(const k of [0,.39])metal.box(p,sign*half*.5,y+k,.281,half-.1,.04,.052,bronze);
        snow.box(p,sign*half*.5,y+.425,.219,half-.19,.048,.149,frost);
        for(let j=0;j<7;j++){
          const x=sign*(j+.5)*half/7;
          metal.pole(p(x,y+.214,.273),p(x,y+.214,.355),.104,.042,gilt,8);
        }
        const hinge=sign*(half-.34);
        metal.pole(p(hinge,y-.27,.25),p(hinge,y+.69,.25),.148,.148,iron,10);
        for(const dy of [-.29,.63])metal.pole(p(hinge,y+dy,.25),p(hinge,y+dy+.084,.25),.174,.174,gilt,10);
      }
      // Bronze bosses, octagonal backing plates and free-standing knockers.
      for(let row=0;row<6;row++)for(let j=0;j<5;j++){
        if(j===0&&row<2)continue;
        const x=sign*(j+.58)*half/5.15,y=[2.65,4.83,7.41,9.63,12.29,14.16][row];
        metal.pole(p(x,y,.126),p(x,y,.235),.136,.095,bronze,8);
        metal.pole(p(x,y,.234),p(x,y,.291),.096,.014,gilt,8);
      }
      const x=sign*1.02,y=4.39;
      for(const [z,r,end,tint] of [[.128,.78,.71,iron],[.208,.666,.603,gilt],[.288,.57,.51,bronze],[.368,.46,.234,gilt],[.448,.26,.187,iron]]){
        metal.pole(p(x,y,z),p(x,y,z+.085),r,end,tint,8);
      }
      for(let j=0;j<12;j++){
        const a=j*PI/6,u=x+.43*cos(a),v=y+.43*sin(a);
        metal.pole(p(u,v,.342),p(u,v,.469),.097,.022,gilt,6);
      }
      const steps=low?16:30;
      const ring=j=>p(x+.527*cos(j*2*PI/steps),y-.49+.539*sin(j*2*PI/steps),.556);
      for(let j=0;j<steps;j++)metal.pole(ring(j),ring(j+1),.073,.073,gilt,8);
      hang(p,sign*(half-1.17),13.47,1.32,.68);
    }
    m.visible=false;
  }
  const g=new THREE.Group();g.name='炽雪城 · 铁箍朱门';
  addMesh(g,panels,'厚木门扇',timberMaterial(assets));
  addMesh(g,metal,'门钉与衔环',hardware());
  addMesh(g,snow,'门梁薄雪',new THREE.MeshLambertMaterial({vertexColors:true}));
  model.add(g);
}

// Use the tip vertices of each authored track so the silhouette follows
// the animated contact geometry, even where two stakes cross at an angle.
function ends(g,beam){
  const pos=g.attributes.position;
  const a=V(),b=V(),q=V(),axis=beam?'x':'y';
  let first=Infinity,last=-Infinity;
  for(let j=0;j<pos.count;j++){
    q.fromBufferAttribute(pos,j);
    if(q[axis]<first){first=q[axis];a.copy(q);}
    if(q[axis]>last){last=q[axis];b.copy(q);}
  }
  return [a,b];
}

export function spikedGates(props,assets,low,withSnow=true){
  const timber=timberMaterial(assets),steel=hardware();
  const templates=new Map();
  for(const obj of props.instances.values()){
    if(obj.model.name!=='pdoor02')continue;
    const visual=new THREE.Group();visual.name='拒马 · 锻铁桩';
    for(const part of obj.model.children){
      if(!part.isMesh)continue;
      let template=templates.get(part.name);
      if(!template){
        const wooden=new Batch(),fittings=new Batch();
        const bb=part.geometry.boundingBox;
        const beam=bb.max.x-bb.min.x>bb.max.y-bb.min.y;
        const [a,b]=ends(part.geometry,beam);
        const along=t=>a.clone().lerp(b,t);
        const span=(u,v,r,s,color,n=low?7:10)=>fittings.pole(along(u),along(v),r,s,color,n);
        const iron=0x4b5360,edge=0xbcc8d2;
        if(beam){
          wooden.pole(a,b,4.34,4.05,0xb1885d,10);
          for(const t of [.12,.83])span(t,t+.057,4.62,4.62,iron);
          const lift=V(0,3.73,0);
          if(withSnow)fittings.pole(a.clone().add(lift),b.clone().add(lift),1.33,1.15,frost,6);
        }else{
          wooden.pole(along(.074),along(.8),4.58,4.16,0xad7346,low?8:12);
          span(0,.081,2.82,4.87,iron);
          span(.079,.099,4.97,4.88,bronze);
          for(const t of [.295,.609]){
            span(t,t+.063,4.84,4.83,iron);
            for(const u of [t,t+.054])span(u,u+.012,4.97,4.97,bronze);
          }
          for(let j=0;j<5;j++){
            const t=.467+j*.018;
            span(t,t+.016,4.68,4.72,j%2?0xb19063:0x89633f);
          }
          span(.765,.823,4.83,5,iron);
          span(.78,.801,5.08,5.07,bronze);
          span(.82,.878,5.03,4.27,0x828b95,8);
          span(.878,1,4.27,.04,edge,8);
        }
        template=new THREE.Group();
        addMesh(template,wooden,'拒马木芯',timber);
        addMesh(template,fittings,'铆箍与枪尖',steel);
        templates.set(part.name,template);
      }
      const linked=template.clone();
      linked.matrixAutoUpdate=false;
      // setFrame and reset both mutate this same matrix in place. The visual
      // is a sibling so hazard queries over obj.model see only native faces.
      linked.matrix=part.matrix;
      visual.add(linked);
    }
    obj.model.visible=false;
    obj.root.add(visual);
  }
}
