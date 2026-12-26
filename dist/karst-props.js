import * as T from './vendor/three.module.js';

// Author once in each cmodel's rest coordinates. The intact draw and the
// moving fragments share all attributes. Only the index buffers differ.
function buildParts(model, material, sculpt) {
  const xyz=[], normals=[], colors=[], uv=[], groups=model.children.map(()=>[]);
  function vertex(p,n,c,u,v) {
    xyz.push(p.x,p.y,p.z);
    normals.push(n.x,n.y,n.z);
    colors.push(c.r,c.g,c.b);
    uv.push(u,v);
    return xyz.length/3-1;
  }
  sculpt(vertex,groups);
  const g=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['normal',normals,3],['color',colors,3],['uv',uv,2]]) {
    g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  }
  g.setIndex(groups.flat());
  function mesh(geometry) {
    geometry.computeBoundingBox();
    const m=new T.Mesh(geometry,material);
    m.castShadow=m.receiveShadow=true;
    return m;
  }
  const fragments=groups.map(indices=>{
    const part=new T.BufferGeometry();
    for(const [key,value] of Object.entries(g.attributes))part.setAttribute(key,value);
    part.setIndex(indices);
    return mesh(part);
  });
  return {intact:mesh(g),fragments};
}

// Perturbation depends only on position, so joints from different source
// pieces still meet before the scripted break. Leave physics meshes alone.
function calcite(model,material,low) {
  return buildParts(model,material,(vertex,groups)=>{
    const steps=low?2:5;
    const p=new T.Vector3(),n=new T.Vector3(),tangent=new T.Vector3(),tint=new T.Color();
    for(const [k,part] of model.children.entries()) {
      const {attributes:{position,normal},index}=part.geometry;
      const vec=(attribute,i)=>new T.Vector3().fromBufferAttribute(attribute,index.getX(i));
      for(let f=0;f<index.count;f+=3){
        const a=vec(position,f),b=vec(position,f+1),c=vec(position,f+2);
        const na=vec(normal,f),nb=vec(normal,f+1),nc=vec(normal,f+2);
        const rows=[];
        for(let i=0;i<=steps;i++){
          const row=[];
          for(let j=0;j<=steps-i;j++){
            const u=i/steps,v=j/steps,w=1-u-v;
            p.copy(a).multiplyScalar(w).addScaledVector(b,u).addScaledVector(c,v);
            n.copy(na).multiplyScalar(w).addScaledVector(nb,u).addScaledVector(nc,v).normalize();
            const {x,y,z}=p;
            const drip=Math.sin(x*1.61+z*.21+Math.sin(y*.071))*Math.cos(z*.62-y*.033);
            const rough=Math.sin(y*.72+x*.56)*Math.sin(z*.3+x*.11+y*.16);
            const angle=Math.atan2(x,z)+.053*Math.sin(y*.063+x*.14);
            const d=.68*drip+.53*rough+1.33*Math.sin(angle*9)+.55*Math.sin(angle*17-y*.046);
            p.x+=d*Math.sin(angle);p.z+=d*Math.cos(angle);
            if(x*x+z*z>2) n.lerp(tangent.set(Math.sin(angle),n.y,Math.cos(angle)),.62).normalize();
            tint.setScalar((.89+.1*drip+.08*rough)*(.55+.45*T.MathUtils.smoothstep(y,0,17)));
            row.push(vertex(p,n,tint,x,z));
          }
          rows.push(row);
        }
        for(let i=0;i<steps;i++)for(let j=0;j<steps-i;j++){
          groups[k].push(rows[i][j],rows[i+1][j],rows[i][j+1]);
          if(j<steps-i-1)groups[k].push(rows[i+1][j],rows[i+1][j+1],rows[i][j+1]);
        }
      }
    }
  });
}

function dripstoneMaterial(assets,low) {
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.42});
  mat.name='钟乳洞 · 湿岩与方解石';
  mat.defines=low?{KARST_COARSE:1}:{};
  mat.onBeforeCompile=s=>{
    s.uniforms.caveRock={value:assets.rock};
    s.uniforms.caveSalt={value:assets.grain};
    s.vertexShader='varying vec3 karstP,karstN;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      karstP=position;
      karstN=normal;
    `);
    s.fragmentShader='uniform sampler2D caveRock,caveSalt; varying vec3 karstP,karstN;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 w=pow(abs(karstN),vec3(4.));
        w/=max(dot(w,vec3(1.)),.0001);
        vec3 q=karstP*vec3(.042,.016,.042);
        float stone=w.x*texture2D(caveRock,q.zy).r+w.z*texture2D(caveRock,q.xy).r+
                    w.y*texture2D(caveRock,q.xz).r;
        float salt=texture2D(caveSalt,karstP.xy*vec2(.076,.031)+karstP.zy*.047).r;
        float channel=atan(karstP.x,karstP.z)+.042*sin(q.y*4.)+.11*stone;
        float groove=sin(channel*21.+salt*1.21)*.5+.5;
        float ridge=sin(q.y*17.+salt*3.+sin(q.z*6.)+stone*4.);
        float vein=smoothstep(.64,.98,ridge)*smoothstep(.34,.78,salt);
        float wax=smoothstep(.11,.48,stone+salt*.29+vein*.18);
        vec3 mineral=mix(vec3(.072,.081,.09),vec3(.45,.458,.413),wax);
        mineral=mix(mineral,vec3(.58,.533,.388),vein*.57);
        float wet=1.-smoothstep(.04,.92,salt*.6+stone+.36*karstN.y);
        diffuseColor.rgb*=mineral*(.63+salt*.65+stone*.65)*(.64+.66*groove);
        float deposit=.072*stone+.029*groove+.013*salt+.009*vein;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=.68-.31*wet;
      `).replace('#include <normal_fragment_maps>',`
        #ifndef KARST_COARSE
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 dRockU=cross(dy,normal),dRockV=cross(normal,dx);
          float det=dot(dRockU,dx);
          normal=normalize(max(abs(det),1.e-8)*normal-
            sign(det)*(dFdx(deposit)*dRockU+dFdy(deposit)*dRockV));
        #endif
      `);
  };
  return mat;
}

// Keep a solid plank on one track, including its end grain and nails, so
// the open crate never flies apart as a collection of individual triangles.
function cargo(model,assets,low) {
  const wood=new T.MeshStandardMaterial({vertexColors:true,map:assets.wood,roughness:.72});
  wood.name='钟乳洞 · 旧柏木与包铁';
  wood.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 grain=texture2D(map,vMapUv).rgb;
      float band=step(.01,vColor.b-vColor.r);
      diffuseColor.rgb*=mix(.55+grain*4.8,vec3(.84+grain.r*1.45),band);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.74,.37,band);
    `);
  };
  return buildParts(model,wood,(vertex,groups)=>{
    const unit=new T.BoxGeometry(),p=new T.Vector3(),n=new T.Vector3();
    const centers=model.children.map(part=>part.geometry.boundingBox.getCenter(new T.Vector3()));
    function plank(side,x,y,z,w,h,d,hex,angle=0){
      const yaw=side*Math.PI*.5,turn=new T.Matrix4().makeRotationY(yaw);
      const at=new T.Vector3(x,y,z).applyMatrix4(turn);
      turn.multiply(new T.Matrix4().makeRotationZ(angle));
      let track=0;
      for(let i=1;i<centers.length;i++)if(at.distanceToSquared(centers[i])<at.distanceToSquared(centers[track]))track=i;
      const paint=new T.Color(hex),size=new T.Vector3(w,h,d);
      let offset;
      for(let i=0;i<unit.attributes.position.count;i++){
        p.fromBufferAttribute(unit.attributes.position,i).multiply(size);
        n.fromBufferAttribute(unit.attributes.normal,i);
        const u=Math.abs(n.x)>.5?p.z:p.x,v=Math.abs(n.y)>.5?p.z:p.y;
        const k=vertex(p.applyMatrix4(turn).add(at),n.transformDirection(turn),paint,
          (w>h?u:v)*.034+track*.191,(w>h?v:u)*.124);
        if(!i)offset=k;
      }
      for(const idx of unit.index.array)groups[track].push(idx+offset);
    }
    for(let i=0;i<4;i++){
      for(let j=-2;j<=2;j++)plank(i,j*4.88,13.27,11.83,4.79,24.6,.89,j%2?0xbf773b:0xde9a5c);
      for(const y of [1.52,25.0])plank(i,0,y,12.68,26.4,2.56,1.16,0x97562e);
      for(const x of [-11.42,11.42]){
        plank(i,x,13.28,12.65,2.46,20.86,1.15,0xac6c41);
        for(const y of [1.52,25.0]){
          plank(i,x,y,13.26,3.53,2.17,.38,0x57616c);
          if(!low)plank(i,x,y,13.58,.76,.76,.32,0xd9ad65,Math.PI/4);
        }
      }
      plank(i,0,13.28,12.65,26.4,2.11,1.13,0xd18a51,Math.PI/4);
    }
    for(const y of [.69,25.87])for(let j=-2;j<=2;j++)
      plank(0,j*4.81,y,0,4.74,1.12,24.18,0xcc8a51);
    unit.dispose();
  });
}

export function dressKarstProps(props,assets,low){
  const stone=dripstoneMaterial(assets,low),templates=new Map(),objects=[];
  for(const o of props.instances.values()){
    const id=o.model.name;
    if(!/^(sn01st0[12]|bbox02)$/.test(id))continue;
    if(!templates.has(id))templates.set(id,id==='bbox02'?cargo(o.model,assets,low):calcite(o.model,stone,low));
    const template=templates.get(id),intact=template.intact.clone();
    const broken=new T.Group();
    intact.name=id==='bbox02'?'柏木货箱':'岩柱';
    broken.name='钟乳洞 · 碎片';
    for(const [k,part] of o.model.children.entries()){
      // setFrame updates this exact Matrix4, including on mission reset.
      const fragment=template.fragments[k].clone();
      fragment.matrixAutoUpdate=false;
      fragment.matrix=part.matrix;
      broken.add(fragment);
    }
    o.model.visible=false;
    o.root.add(intact,broken);
    objects.push({o,intact,broken});
  }
  function sync(){
    for(const {o,intact,broken} of objects){
      intact.visible=o.pose===0;
      broken.visible=!intact.visible;
    }
  }
  sync();
  return sync;
}
