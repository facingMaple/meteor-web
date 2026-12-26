import * as T from './vendor/three.module.js';

// Compact the rigid parts of each intact prop into one draw. Sizes are in
// native cmodel coordinates, before the DES instance transform and scale.
function assembly(){
  const position=[],normal=[],color=[],uv=[],index=[];
  function add(g,tint,x=0,y=0,z=0,ry=0,rz=0){
    const base=position.length/3,paint=new T.Color(tint);
    g.rotateZ(rz).rotateY(ry).translate(x,y,z);
    const attrs=g.attributes;
    position.push(...attrs.position.array);
    normal.push(...attrs.normal.array);
    uv.push(...attrs.uv.array);
    for(let i=0;i<attrs.position.count;i++){
      const c=attrs.color;
      color.push(paint.r*(c?c.getX(i):1),paint.g*(c?c.getY(i):1),paint.b*(c?c.getZ(i):1));
    }
    for(const i of g.index.array)index.push(i+base);
    g.dispose();
  }
  function build(){
    const g=new T.BufferGeometry();
    for(const [key,data,n] of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3]]){
      g.setAttribute(key,new T.Float32BufferAttribute(data,n));
    }
    g.setIndex(index);g.computeBoundingBox();return g;
  }
  return {add,build};
}

function crate(low){
  const {add,build}=assembly();
  const board=(w,h,d,...args)=>add(new T.BoxGeometry(w,h,d),...args);
  board(24.9,25.1,24.9,0x714333,0,12.76);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    const face=(x,y,z,w,h,d,color,angle=0)=>board(w,h,d,color,x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a),a,angle);
    for(let j=-2;j<=2;j++)face(j*4.94,13,12.44,4.81,24.6,.42,j%2?0xd69663:0xf1ba85);
    for(const y of [1.6,24.77])face(0,y,12.8,26.5,2.68,1.1,0xaf7650);
    for(const x of [-11.38,11.38]){
      face(x,13.15,12.8,2.49,20.6,1.08,0xc99166);
      for(const y of [1.61,24.77]){
        face(x,y,13.46,3.87,2.43,.35,0x514c47);
        if(!low)face(x,y,13.73,.84,.84,.34,0xc79c65,.785);
      }
    }
    face(0,13.16,12.78,26.47,2.14,.93,0xc68c5c,.785);
  }
  for(let j=-2;j<=2;j++)board(5.05,1.11,25.7,0xe9af7f,j*5.13,25.66);
  for(const x of [-11.45,11.45])board(2.65,.49,26.2,0xb37a4e,x,26.21);
  return build();
}

// Native Desk01 and Chair01 both have seven break tracks. Keep the tops
// at 19.98 and 10.52 respectively so a fighter can still land on them.
function furniture(bench){
  const {add,build}=assembly();
  const w=bench?30.9:54.4,d=bench?14:31,h=bench?10.52:19.98;
  const X=bench?11.45:23.3,Z=bench?4.9:11.5;
  const wood=(a,b,c,...args)=>add(new T.BoxGeometry(a,b,c),...args);
  const leg=0x916043,rail=0xae7654,iron=0x50463d;
  const count=bench?3:6;
  for(let i=0;i<count;i++){
    const z=d*((i+.5)/count-.5);
    const tone=[0xdfb280,0xd09e71,0xc4916a,0xdfa775][i%4];
    wood(w,1.33,d/count-.105,tone,0,h-.88,z);
    wood(w-.32,.24,d/count-.35,tone,0,h-.12,z);
    for(const sign of [-1,1]){
      add(new T.CylinderGeometry(.218,.218,.104,8),iron,sign*X,h-.02,z);
    }
  }
  for(const side of [-1,1]){
    wood(2.27,2.34,Z*2,rail,side*X,h-2.68,0);
    wood(1.52,1.26,Z*2,leg,side*X,h*.27,0);
    wood(X*2,bench?1.48:2.36,1.47,rail,0,h-2.69,side*Z);
    wood(X*2,.42,1.94,0xd49a62,0,h-1.82,side*Z);
    if(!bench){
      wood(X*2,1.25,1.07,leg,0,5.21,side*Z);
      wood(27,.48,1.65,0x855535,0,h-3.97,side*Z);
    }
    for(const sz of [-1,1]){
      const x=X*side,z=Z*sz;
      wood(2.64,h-1.48,2.6,leg,x,(h-1.48)/2,z);
      wood(2.91,1.14,2.87,iron,x,.64,z);
      wood(2.94,.32,2.83,0xd9a363,x,1.32,z);
      wood(3.14,.75,3.09,rail,x,h-3.54,z);
      wood(2.83,.44,2.83,0x604231,x,h-4.23,z);
      if(!bench)wood(8.5,1.64,1.38,rail,side*(X-3.58),h-5.04,z,0,side*.6);
    }
  }
  return build();
}

function oak(assets){
  const mat=new T.MeshStandardMaterial({map:assets.wood,side:T.DoubleSide,vertexColors:true,roughness:.76});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.erosion={value:assets.grain};
    shader.vertexShader='varying vec3 localBoard,grainAxis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localBoard=position;
      grainAxis=normal;
    `);
    shader.fragmentShader='uniform sampler2D erosion; varying vec3 localBoard,grainAxis;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 p=localBoard;
      vec3 axis=abs(grainAxis);
      vec2 q=axis.y>.6?p.xz:(axis.x>.6?p.zy:p.xy);
      if(axis.y<.6&&abs(p.x)>9.&&p.y<17.)q=q.yx;
      float knots=texture2D(erosion,q*.026).r;
      float coarse=texture2D(erosion,q*.142).r;
      vec3 fibre=texture2D(map,q*vec2(.019,.073)+vec2(0.,knots*.071)).rgb;
      float rings=sin(q.y*6.4+1.86*knots+coarse*1.62);
      float worn=smoothstep(.69,.94,knots+coarse*.36);
      vec3 oak=diffuseColor.rgb*(.35+fibre*2.8+.18*coarse+.05*rings);
      oak=mix(oak,vec3(.45,.31,.175),worn*.43);
      float snow=1.-smoothstep(.1,1.5,p.y-knots*1.72);
      snow+=smoothstep(.49,.95,grainAxis.y)*smoothstep(.52,.86,coarse*.38+knots)*.67;
      diffuseColor.rgb=mix(oak,vec3(.68,.76,.83),clamp(snow,0.,1.));
    `);
  };
  return mat;
}

function jars(low){
  const {add,build}=assembly(),n=low?14:26;
  for(const [x,z] of [[5.65,-9.86],[5.55,10.28],[-8.72,.78]]){
    const turn=(profile,tint)=>add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),n),tint,x,0,z);
    turn([[0,.37],[5.4,.37],[5.65,.7],[6.2,2],[8.48,9],[8.72,11],[8.67,12.7],[8.3,13.8],[7.53,14.81],[5.49,15.92],[4.94,16.4],[5.03,17.36],[5.53,17.53],[5.64,18.13],[4.83,18.6],[0,18.6]],0x805240);
    turn([[5.25,16.35],[5.93,17.92],[6.06,18.62],[5.7,19.47],[4,19.85],[0,20.1]],0x922018);
    // Scalloped cloth drapes over the mouth beneath a double hemp tie.
    const cloth=new T.LatheGeometry([new T.Vector2(6.73,15.05),new T.Vector2(5.27,16.55),new T.Vector2(5.94,18.12)],n*2);
    const p=cloth.attributes.position;
    for(let i=0;i<p.count;i+=3){
      const a=Math.atan2(p.getX(i),p.getZ(i));
      const r=1+.095*Math.sin(a*10);
      p.setXYZ(i,p.getX(i)*r,p.getY(i)+.61*Math.cos(5*a),p.getZ(i)*r);
    }
    cloth.computeVertexNormals();add(cloth,0xa72b1c,x,0,z);
    for(const [r,y] of [[5.58,16.6],[5.64,17],[8.64,12.94],[8.6,9.52]]){
      turn([[r-.13,y-.18],[r+.16,y-.08],[r+.16,y+.1],[r-.1,y+.18]],y>15?0xdca451:0xa07442);
    }
  }
  return build();
}

function bun(poison,low){
  const g=new T.SphereGeometry(1,low?36:72,low?15:28);
  const p=g.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const t=(p.getY(i)+1)*.5;
    const a=Math.atan2(p.getZ(i),p.getX(i));
    const fold=(.5+.5*Math.cos(a*11+t*7))**3;
    const depth=fold*T.MathUtils.smoothstep(t,.44,.98);
    const r=Math.sqrt(Math.max(0,1-(2*t-1)**2))*(1.06-.22*t-.165*depth);
    const seam=T.MathUtils.smoothstep(t,.966,1);
    p.setXYZ(i,r*Math.cos(a),Math.max(.034,t-.078*seam-.072*depth*(1-seam)),r*Math.sin(a));
    const c=new T.Color(poison?0xa29aa9:0xffefd0);
    if(poison)c.lerp(new T.Color(0x4c124e),T.MathUtils.smoothstep(t,.5,.89));
    c.multiplyScalar(.71+.29*t-.36*depth*(1-seam)-.47*seam);
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

// Bind the new surfaces to the original rigid animation. A nearest-piece
// assignment is made once for each template, never during an impact.
function fragments(intact,parts){
  const geometry=intact.geometry,points=geometry.attributes.position;
  const centers=parts.map(m=>m.geometry.boundingBox.getCenter(new T.Vector3()));
  const groups=parts.map(()=>[]);
  const indices=geometry.index.array,p=new T.Vector3(),v=new T.Vector3();
  for(let i=0;i<indices.length;i+=3){
    p.set(0,0,0);
    for(let j=0;j<3;j++)p.add(v.fromBufferAttribute(points,indices[i+j]));
    p.multiplyScalar(1/3);
    let min=Infinity,nearest=0;
    for(let j=0;j<centers.length;j++){
      const d=centers[j].distanceToSquared(p);
      if(d<min){min=d;nearest=j;}
    }
    groups[nearest].push(indices[i],indices[i+1],indices[i+2]);
  }
  return groups.map(indices=>{
    if(!indices.length)return null;
    const piece=new T.BufferGeometry();
    for(const [k,a] of Object.entries(geometry.attributes))piece.setAttribute(k,a);
    piece.setIndex(indices);
    const mesh=new T.Mesh(piece,intact.material);
    mesh.name='破片';mesh.castShadow=true;
    return mesh;
  });
}

function contactShadow(){
  const geo=new T.PlaneGeometry(43,43);geo.rotateX(-Math.PI/2);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;
      void main(){float r=length(st-.5);
        gl_FragColor=vec4(.034,.052,.087,.59*(1.-smoothstep(.08,.5,r)));
        #include <colorspace_fragment>
      }`
  });
  const shade=new T.Mesh(geo,mat);shade.position.y=.25;shade.name='接地阴影';
  return shade;
}

export function dressProps(props,assets,low){
  const make=(geometry,name,options)=>{
    const m=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,...options}));
    m.name=name;m.castShadow=m.receiveShadow=true;
    return m;
  };
  const timber=oak(assets);
  function carpentry(geo,name){
    const m=new T.Mesh(geo,timber);
    m.name=name;m.castShadow=m.receiveShadow=true;
    return m;
  }
  const box=carpentry(crate(low),'榫木货箱');
  const desk=carpentry(furniture(false),'榆木方桌'),bench=carpentry(furniture(true),'榆木长凳');
  const pottery=make(jars(low),'封泥陶缸',{roughness:.29,metalness:.06,bumpMap:assets.grain,bumpScale:.024});
  const steamed=make(bun(false,low),'褶花肉包',{roughness:.81,emissive:0x55321a});
  const bitter=make(bun(true,low),'紫褶毒肉包',{roughness:.8,emissive:0x220424});
  pottery.material.side=T.DoubleSide;
  pottery.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vessel;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vessel=position;');
    shader.fragmentShader='varying vec3 vessel;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float grain=texture2D(bumpMap,vessel.xy*.113+vessel.zy*.064).r;
      float grooves=sin(vessel.y*18.+grain*2.);
      diffuseColor.rgb*=.72+.79*grain+.062*grooves;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=vessel.y>15.?.78:.17+.34*grain;
    `);
  };
  const shade=contactShadow(),templates=new Map(),containers=[];
  const shells={jug01:pottery,bbox01:box,bbox02:box,desk01:desk,chair01:bench};
  for(const o of props.instances.values()){
    const id=o.model.name;
    if(Object.hasOwn(shells,id)){
      const intact=shells[id].clone();
      o.root.add(intact);
      const shadow=shade.clone();intact.add(shadow);
      if(id==='jug01')shadow.scale.setScalar(1.21);
      if(id==='desk01')shadow.scale.set(1.71,1,1.11);
      if(id==='chair01')shadow.scale.set(1,1,.62);
      if(!templates.has(id))templates.set(id,fragments(intact,o.model.children));
      const pieces=templates.get(id);
      for(const [i,part] of o.model.children.entries()){
        for(const m of part.material)m.visible=false;
        if(pieces[i])part.add(pieces[i].clone());
      }
      // Keep the stock fragment meshes, rigid tracks and attack colliders.
      // Only the visible shell swaps when a strike starts pose 1.
      containers.push({o,intact});
      o.model.visible=false;
    }else if(/^item01(0[123])?$/.test(id)){
      for(const mesh of o.model.children.slice()){
        if(!mesh.isMesh)continue;
        const bounds=mesh.geometry.boundingBox,size=bounds.getSize(new T.Vector3());
        const roll=(id==='item0103'?bitter:steamed).clone();
        bounds.getCenter(roll.position);roll.position.y=bounds.min.y;
        roll.scale.set(size.x*.53,size.y*1.16,size.z*.53);
        // Same parent as the original, so the pickup's spin, bob and reset
        // continue to be driven exclusively by NativeItemSystem.
        o.model.add(roll);
        // Native reset restores the source mesh visibility, so mask only its
        // material, shared by this map's instances of this specific food.
        for(const m of mesh.material)m.visible=false;
      }
    }
  }
  return ()=>{
    for(const {o,intact} of containers){
      intact.visible=o.pose===0;
      o.model.visible=!intact.visible;
    }
  };
}
