import * as THREE from './vendor/three.module.js';

const {sin,cos,PI}=Math, TAU=2*PI;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

// Static faces are batched by material. No repeated Object3D per tree, leaf,
// stone or eave, and no decoration is added to the collision hierarchy.
function batch(){
  const xyz=[],rgb=[],uv=[],indices=[],tint=new THREE.Color();
  function quad(a,b,c,d,color,u=1,v=1){
    const i=xyz.length/3;
    tint.set(color);
    for(const p of [a,b,c,d]){
      xyz.push(p.x,p.y,p.z);rgb.push(tint.r,tint.g,tint.b);
    }
    uv.push(0,0,u,0,u,v,0,v);
    indices.push(i,i+1,i+2);
    if(c!==d)indices.push(i,i+2,i+3);
  }
  function beam(a,b,r,s,c,n=5){
    const axis=b.clone().sub(a).normalize();
    const x=axis.clone().cross(Math.abs(axis.y)>.94?V(1,0,0):V(0,1,0)).normalize();
    const z=x.clone().cross(axis);
    const rim=(p,rad,j)=>p.clone().addScaledVector(x,rad*cos(j*TAU/n)).addScaledVector(z,rad*sin(j*TAU/n));
    for(let i=0;i<n;i++)quad(rim(a,r,i),rim(b,s,i),rim(b,s,i+1),rim(a,r,i+1),c);
  }
  function mesh(name,material){
    const g=new THREE.BufferGeometry();
    for(const [key,array,size] of [['position',xyz,3],['color',rgb,3],['uv',uv,2]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(array,size));
    g.setIndex(indices);g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);m.name=name;
    return m;
  }
  return {quad,beam,mesh};
}

export function createRim({rock,leaves,slate,clock,low,platform}){
  const group=new THREE.Group();group.name='浮岚 · 外山';
  // Independent streams keep landmark placement stable across mobile detail tiers.
  const stream=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const random=stream(31537);
  const cliffs=batch(),wood=batch(),foliage=batch(),tiles=batch(),lit=batch(),silk=batch();
  // Split granite buttresses. Uneven vertical flutes run through several
  // horizontal strata; the darkest painted bands dissolve into valley mist.
  function crag(x,z,top,w,depth){
    const random=stream((x*135563)^(z*27901));
    const count=low?8:16,base=-31;
    const edge=Array.from({length:count},()=>.59+.64*random());
    const dx=w*(random()-.5),dz=depth*(random()-.5);
    let prior;
    const taper=.19+.33*random();
    for(const h of [0,.36,.66,.88,.975,1]){
      const ring=edge.map((r,i)=>{
        const a=TAU*i/count,rad=r*(1.37-.55*h-(h>.86?taper*(h-.86)/.14:0)+.22*random());
        return V(x+dx*(1-h)+cos(a)*rad*w,base+(top-base)*h+random()*(h===1 ? .51:3.4),z+dz*(1-h)+sin(a)*rad*depth);
      });
      if(prior)for(let i=0;i<count;i++){
        const j=(i+1)%count;
        cliffs.quad(prior[i],prior[j],ring[j],ring[i],h===1?0x86987b:0xd8e1e3,1,1);
      }
      prior=ring;
    }
    const apex=V(x,top+.43,z);
    for(let i=0;i<count;i++)cliffs.quad(prior[i],prior[(i+1)%count],apex,apex,0x849676);
  }

  // Bent pines and wind-pruned maples. Horizontal sprays and upright cards
  // overlap at different heights so the canopy has volume from above, too.
  function tree(x,y,z,h,maple){
    const random=stream((x*8291)^(z*74791));
    const yaw=random()*TAU,lean=.15+.27*random(),bark=0x463a32;
    const trunk=t=>V(x+cos(yaw)*h*(lean*t+.071*sin(t*6)),y+h*t,z+sin(yaw)*h*lean*t);
    let p=trunk(-.08);
    for(let i=1;i<=5;i++){
      const q=trunk(i/5);
      wood.beam(p,q,h*(.044-.006*i),h*(.038-.006*i),bark,5);p=q;
    }
    const n=low?6:10;
    for(let i=0;i<n;i++){
      const t=i/n,a=yaw+2.4*i,reach=h*(.52-.34*t)*(.68+random()*.6);
      const start=trunk(.32+.62*t),knee=start.clone().add(V(cos(a)*reach*.67,h*.036,sin(a)*reach*.67));
      const end=knee.clone().add(V(cos(a)*reach*.33,h*(.11+random()*.09),sin(a)*reach*.33));
      wood.beam(start,knee,h*.016,h*.008,bark,4);
      wood.beam(knee,end,h*.008,h*.002,bark,3);
      const palette=maple?[0xa7351d,0xdc441e,0xfa6a22,0x8e2117]:[0x274339,0x364b35,0x527052,0x203f37];
      for(let j=0;j<(low?5:12);j++){
        const k=random()*TAU;
        const center=end.clone().add(V((random()-.5)*h*.43,random()*h*.14,(random()-.5)*h*.34));
        const r=h*(.07+random()*.083),pitch=j%3===0 ? .21:.42+random()*.41;
        const right=V(cos(k)*r,0,sin(k)*r);
        const up=V(-sin(k)*r*(1-pitch),r*pitch*(maple?1.12:.85),cos(k)*r*(1-pitch));
        const corner=(u,v)=>center.clone().addScaledVector(right,u).addScaledVector(up,v);
        foliage.quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),palette[Math.floor(random()*4)]);
      }
    }
  }

  function pavilion(x,y,z,levels,scale){
    const timber=0x7e2d1d,brass=0xd89c56;
    const p=(a,h,b)=>V(x+a*scale,y+h*scale,z+b*scale);
    const corner=(i,h,r)=>p(cos((i+.5)*PI/2)*r*1.414,h,sin((i+.5)*PI/2)*r*1.414);
    let h=0;
    for(let l=0;l<levels;l++){
      const r=4.1-l*.55,wall=r*.71,roof=r*1.39;
      for(let j=0;j<4;j++){
        const edge=(s,h,r)=>corner(j,h,r).lerp(corner(j+1,h,r),s);
        wood.quad(edge(0,h,wall),edge(1,h,wall),edge(1,h+3.6,wall),edge(0,h+3.6,wall),0x482922);
        for(let i=0;i<6;i++){
          const a=i/6+.022,b=(i+1)/6-.022;
          lit.quad(edge(a,h+.74,wall+.04),edge(b,h+.74,wall+.04),edge(b,h+2.64,wall+.04),edge(a,h+2.64,wall+.04),0xd9964c);
          wood.beam(edge(i/6,h,r),edge(i/6,h+3.73,r),.13*scale,.113*scale,timber,4);
        }
        for(const [height,radius,c] of [[0,.25,timber],[.87,.077,timber],[3.24,.3,timber],[3.6,.095,brass]]){
          wood.beam(edge(0,h+height,r),edge(1,h+height,r),radius*scale,radius*scale,c,4);
        }
        const eave=(s,t)=>{
          const height=h+3.54+2.92*t*t+Math.pow(Math.abs(2*s-1),3)*1.42*(1-t);
          return edge(s,height,roof*(1-.91*t));
        };
        for(let i=0;i<12;i++){
          const a=i/12,b=(i+1)/12;
          for(let k=0;k<3;k++)tiles.quad(eave(a,k/3),eave(b,k/3),eave(b,(k+1)/3),eave(a,(k+1)/3),0x98b5ba);
          wood.beam(eave(a,0),eave(b,0),.083*scale,.083*scale,brass,3);
        }
        for(let k=0;k<4;k++)wood.beam(eave(0,k/4),eave(0,(k+1)/4),.125*scale,.11*scale,0x635341,4);
        const tip=eave(0,0);
        wood.beam(tip,tip.clone().add(V(0,.78*scale,0)),.18*scale,.02*scale,brass);
      }
      h+=4.7;
    }
    wood.beam(p(0,h+1,0),p(0,h+4.3,0),.54*scale,.035*scale,brass,8);
  }

  for(const [x,z,top,w] of [[-84,-90,18,16],[112,-82,16,12],[89,91,10,12],[-89,86,27,19],
      [-104,28,5,14],[34,99,6,12],[112,-37,11,16],[7,-122,2,9]]){
    crag(x,z,top,w,w*.94);
    for(let j=0;j<7;j++){
      const a=TAU*j/7,r=w*(.66+random()*.73),h=top-random()*23-3;
      const px=x+r*cos(a),pz=z+r*sin(a);
      crag(px,pz,h,w*.39,w*.46);
      if(j%2===0)tree(px,h,pz,4+random()*6,j%4===0);
    }
    tree(x-3,top,z-1,8+random()*6,false);
    for(let j=0;j<5;j++){
      const height=3+random()*3;
      if(low&&j>=2)continue;
      const angle=j*2.4;
      const px=x+.95*w*cos(angle),pz=z+.93*w*sin(angle);
      crag(px,pz,top-4-j,w*.29,w*.25);
      tree(px,top-4-j,pz,height,j%5===1);
    }
  }
  pavilion(-84,18,-89,3,1.16);
  pavilion(89,12,91,2,1.24);
  for(const [x,z,y] of [[-49,-86,-3],[82,22,-3],[14,84,-4],[-85,-28,-4]]){
    crag(x,z,y,9,9);
    pavilion(x,y,z,1,1.13);
  }

  // Mark the original square boundary without obscuring the skyline. All
  // supports sit beyond the outermost playable stepping stones.
  for(let i=0;i<4;i++){
    const a=i*PI/2;
    const edge=(u,y,d=81)=>V(u*cos(a)+d*sin(a),y,u*sin(a)-d*cos(a));
    for(let j=-8;j<8;j++){
      const x=10*j;
      cliffs.quad(edge(x,-26),edge(x+10,-26),edge(x+10,-6),edge(x,-6),0x777f81,1,2);
      const post=edge(x,-2.6);
      wood.beam(edge(x,-10),post,.43,.32,0x633b29);
      wood.beam(post,edge(x,-2.13),.48,.1,0xd09f5b);
      for(const y of [-4.8,-3.2])wood.beam(edge(x,y),edge(x+10,y),.16,.16,0x72412b);
    }
    for(const [u,h] of [[-58,13],[-24,8],[17,11],[55,14]]){
      const p=edge(u,-5,84);
      crag(p.x,p.z,-4.5,6,6);
      tree(p.x,-4.35,p.z,h,i%2===0?u!==17:u===55||u===-24);
    }
    for(const x of [-41,40]){
      wood.beam(edge(x,-9),edge(x,8.6),.19,.09,0x43291f);
      wood.beam(edge(x,8.6),edge(x,9.83),.25,.015,0xe1a459);
      wood.beam(edge(x-1.84,8),edge(x+1.84,8),.085,.085,0xca955a);
      for(let j=0;j<14;j++){
        const y=8-j*.63;
        silk.quad(edge(x-1.43,y-.63),edge(x+1.43,y-.63),edge(x+1.43,y),edge(x-1.43,y),j===1||j===12?0xe7aa58:0xb62e1a);
      }
    }
  }
  const common={side:THREE.DoubleSide,vertexColors:true};
  const rockMat=new THREE.MeshLambertMaterial({...common,map:rock});
  rockMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cliff;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n cliff=position;');
    shader.fragmentShader='varying vec3 cliff;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 uv=vec2((cliff.x+cliff.z)*.067,.51+cliff.y*.031);
        float tone=texture2D(map,vec2(uv.x,.5+.29*sin(uv.y*4.))).g;
        float seam=texture2D(map,vec2(uv.x*2.6,.56+.32*cos(uv.y*7.+uv.x))).g;
        diffuseColor.rgb=(.076+tone*.94+seam*.28)*vec3(.86,.91,.99);
      `)
      .replace('#include <opaque_fragment>',`
        float fog=1.-smoothstep(-23.,-.5,cliff.y+tone*3.);
        outgoingLight=mix(outgoingLight,vec3(.54,.65,.74),fog*.81);
        #include <opaque_fragment>
      `);
  };
  const canopy=new THREE.MeshLambertMaterial({...common,map:leaves,alphaTest:.58});
  canopy.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.x+=.17*sin(clock*1.2+position.z*.65+position.y*.46)*uv.y;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 leaf=texture2D(map,vMapUv);
      vec2 l=2.*vMapUv-1.;
      leaf.a*=1.-smoothstep(.66,1.1,dot(l,l));
      diffuseColor*=vec4(vec3(.35+2.4*leaf.g),leaf.a);
    `);
  };
  const flags=new THREE.MeshLambertMaterial(common);
  flags.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float t=(8.-position.y)/8.82;
      float wave=sin(clock*2.35+position.y*1.12+position.x*.38);
      transformed.xz+=vec2(1.46+.41*wave,.72*wave)*t;
    `);
  };
  group.add(cliffs.mesh('山门 · 千仞',rockMat),wood.mesh('枫木与朱栏',new THREE.MeshLambertMaterial(common)),
    tiles.mesh('飞檐',new THREE.MeshLambertMaterial({...common,map:slate})),
    lit.mesh('晨灯',new THREE.MeshBasicMaterial(common)),silk.mesh('经幡',flags),
    foliage.mesh('古松丹枫',canopy));
  group.add(leafDrift(platform,random,low,clock),cloudBank(rock,clock));
  return group;
}

// A small, fixed budget of maple leaves. Use the original stepped surface
// for resting leaves, including the shallow drop around the inner arena.
function leafDrift(platform,random,low,clock){
  const pos=[],center=[],color=[],idx=[],tint=new THREE.Color();
  const ray=new THREE.Raycaster(V(0,5,0),V(0,-1,0)),hits=[];
  const patches=Array.from({length:19},()=>[(random()-.5)*70,(random()-.5)*70]);
  const resting=low?240:680;
  for(let i=0;i<resting+(low?75:170);i++){
    const [cx,cz]=patches[i%patches.length];
    const x=cx+9*(random()-.5),z=cz+5*(random()-.5);
    let y;
    const airborne=i>=resting;
    if(!airborne){
      ray.ray.origin.set(x,5,z);hits.length=0;
      ray.intersectObject(platform,false,hits);
      if(!hits.length)continue;
      y=hits[0].point.y+.018;
    }else y=10*random();
    const k=pos.length/3, r=.055+random()*.095,angle=random()*TAU;
    tint.set([0x9f3316,0xd14c14,0xff9822,0xa34316,0x89301b][i%5]);
    function point(a,b){
      pos.push(r*(a*cos(angle)-b*sin(angle)),0,r*(a*sin(angle)+b*cos(angle)));
      center.push(x,y,z,airborne?1:0);color.push(tint.r,tint.g,tint.b);
    }
    point(0,0);
    const tips=[[-.9,-.36],[-.39,-.42],[-.56,-.91],[0,-.56],[.56,-.91],[.39,-.42],[.9,-.36],[.24,.21],[0,.92],[-.24,.21]];
    tips.forEach(([a,b],j)=>{point(a,b);idx.push(k,k+1+j,k+1+(j+1)%tips.length);});
  }
  const geo=new THREE.BufferGeometry();
  for(const [key,data,n] of [['position',pos,3],['anchor',center,4],['color',color,3]])geo.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
  geo.setIndex(idx);
  const material=new THREE.ShaderMaterial({
    uniforms:{clock},side:THREE.DoubleSide,vertexColors:true,
    vertexShader:`uniform float clock;
      attribute vec4 anchor;
      varying vec3 pigment;
      void main(){
        vec3 p=position;
        float phase=clock*1.3+anchor.x*2.;
        vec3 loc=anchor.xyz;
        float gain=.81;
        if(anchor.w>.5){
          float f=fract(anchor.y*.1-clock*.071);
          loc.y=10.*f-1.9;
          loc.x+=9.*(1.-f)+sin(phase)*.8;
          loc.z+=cos(phase*.76)*1.5;
          p.y=p.z*sin(phase*3.);
          p.z*=cos(phase*3.);
          p*=smoothstep(.0,.12,f)*(1.-smoothstep(.83,1.,f));
          gain=1.1+.51*sin(phase);
        }
        pigment=color*gain;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+loc,1.);
      }`,
    fragmentShader:`varying vec3 pigment;
      void main(){
        gl_FragColor=vec4(pigment,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const leaves=new THREE.Mesh(geo,material);leaves.name='枫叶 · 风卷残红';
  leaves.frustumCulled=false;return leaves;
}

function cloudBank(rock,clock){
  const material=new THREE.ShaderMaterial({
    uniforms:{clock,noiseMap:{value:rock}},transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:`varying vec3 point;
      void main(){
        point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 point;uniform float clock;uniform sampler2D noiseMap;
      void main(){
        vec2 p=point.xz*.007;
        float a=texture2D(noiseMap,p+vec2(.002*clock,.006*clock)).g;
        float b=texture2D(noiseMap,p*1.68-vec2(.004*clock,.001*clock)).g;
        float density=clamp(.18+.65*a+.79*b,0.,1.)*(1.-smoothstep(94.,178.,length(point.xz)));
        gl_FragColor=vec4(.66,.76,.85,density);
        #include <colorspace_fragment>
      }`
  });
  const geo=new THREE.PlaneGeometry(380,380);
  geo.rotateX(-PI/2);
  const bank=new THREE.Mesh(geo,material);bank.position.y=-11;bank.name='谷底 · 岚气';
  return bank;
}
