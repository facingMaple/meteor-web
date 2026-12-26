import * as T from './vendor/three.module.js';

// Project lamp pools and occlusion into the same 336 m square as the city.
// Roof shadows remain visible on devices without a shadow map.
function streetAtlas(nodes,lights,low){
  const n=low?384:768, bytes=new Uint8ClampedArray(n*n*4),density=n/336;
  function spot(x,z,size,power,channel){
    x=(x+180)*density;z=(z+105)*density;size*=density;
    const rr=size*size;
    for(let j=Math.max(0,Math.floor(z-size));j<=Math.min(n-1,z+size);j++){
      for(let i=Math.max(0,Math.floor(x-size));i<=Math.min(n-1,x+size);i++){
        const r=((x-i)**2+(z-j)**2)/rr;
        if(r<1)bytes[(j*n+i)*4+channel]+=power*(1-r)**3;
      }
    }
  }
  for(const p of lights)if(p.y>0&&p.y<15)spot(p.x,p.z,6+p.y*.43,Math.min(207,890/(p.y+.7)),0);
  for(const node of nodes){
    if(!/^(ian|Object151|Box146|Box155|Cylinder01)/.test(node.name))continue;
    const pos=node.geometry.attributes.position;
    const sites=new Set();
    for(let i=0;i<pos.count;i++){
      if(pos.getY(i)>1)continue;
      const x=pos.getX(i),z=pos.getZ(i),id=Math.round(x)*500+Math.round(z);
      if(sites.has(id))continue;
      sites.add(id);spot(x,z,3.7,124,1);
    }
  }
  const plan=new T.DataTexture(new Uint8Array(bytes.buffer),n,n);
  plan.minFilter=plan.magFilter=T.LinearFilter;plan.needsUpdate=true;
  return plan;
}

// The camera below the paving mirrors the buildings, foliage and actors in
// the shallow puddles. Only update the reflection while moving, at reduced
// resolution. Clip at the wet surface so the lower canal never covers it.
export function streetMirror(mesh,clock,uniforms){
  const rt=new T.WebGLRenderTarget(576,324,{depthBuffer:true});
  const cam=new T.PerspectiveCamera(),aim=new T.Vector3(),plane=new T.Plane(),q=new T.Vector4();
  const clip=new T.Vector4(),up=new T.Vector3(0,1,0);
  let drawing=false,last=-Infinity;
  mesh.onBeforeRender=(ren,scene,eye)=>{
    if(drawing||!eye.isPerspectiveCamera||eye.position.y<=.15||!ren.shadowMap.enabled){
      uniforms.reflectGain.value=0;return;
    }
    uniforms.reflectGain.value=1;
    if(clock.value>=last&&clock.value-last<1/24)return;
    const prev=ren.getRenderTarget(),shadow=ren.shadowMap.autoUpdate;
    last=clock.value;drawing=true;mesh.visible=false;
    cam.position.copy(eye.position);cam.position.y*=-1;
    eye.getWorldDirection(aim);aim.y*=-1;
    cam.up.copy(up).applyQuaternion(eye.quaternion);cam.up.y*=-1;
    cam.lookAt(aim.add(cam.position));cam.near=eye.near;cam.far=eye.far;
    cam.updateMatrixWorld();cam.projectionMatrix.copy(eye.projectionMatrix);
    uniforms.rainView.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    plane.set(up,-.018).applyMatrix4(cam.matrixWorldInverse);
    clip.set(...plane.normal.toArray(),plane.constant);
    const m=cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    clip.multiplyScalar(2/clip.dot(q));
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    uniforms.rainMap.value=uniforms.skyColor.value;uniforms.reflectGain.value=0;
    try{
      ren.shadowMap.autoUpdate=false;ren.setRenderTarget(rt);ren.clear();ren.render(scene,cam);
    }finally{
      uniforms.rainMap.value=rt.texture;uniforms.reflectGain.value=1;
      ren.setRenderTarget(prev);ren.shadowMap.autoUpdate=shadow;mesh.visible=true;drawing=false;
    }
  };
  uniforms.rainMap.value=rt.texture;
  return ()=>rt.dispose();
}

export function streets(parent,nodes,assets,clock,lights,low,reflection){
  const xyz=[],kind=[];
  for(const o of nodes.filter(m=>['Plane01','Box03','Box168'].includes(m.name))){
    const {index,groups,attributes:{position:v}}=o.geometry;
    for(const {start,count,materialIndex} of groups){
      for(let j=start;j<start+count;j++){
        const i=index.getX(j);xyz.push(v.getX(i),v.getY(i),v.getZ(i));kind.push(materialIndex);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('district',new T.Float32BufferAttribute(kind,1));g.computeVertexNormals();
  const plan=streetAtlas(nodes,lights,low);
  const u={rainMap:{value:assets.peaks},rainView:{value:new T.Matrix4()},reflectGain:{value:0},
    skyColor:{value:assets.peaks},granite:{value:assets.grain},slabs:{value:assets.slate},
    garden:{value:assets.paving},masonry:{value:assets.brick},lanes:{value:plan}};
  Object.assign(reflection,u);
  const material=new T.MeshStandardMaterial({side:T.DoubleSide});
  material.customProgramCacheKey=()=>'jinhua-court';
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    // Cut the quay walls in the fixed city frame. The lighting normal in
    // the fragment shader is in view space and flips axes as the camera turns.
    const vars='varying vec3 cityPos;varying vec2 facing;varying float zone;\n';
    s.vertexShader=vars+'attribute float district;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cityPos=position;
      zone=district;
      vec2 wallAxis=vec2(normal.z,-normal.x);
      facing=vec2(dot(position.xz,wallAxis)/max(.0001,length(wallAxis)),position.y);
    `);
    s.fragmentShader=vars+'uniform sampler2D rainMap,skyColor,granite,slabs,garden,masonry,lanes;uniform mat4 rainView;uniform float reflectGain;\n'+s.fragmentShader
    .replace('#include <color_fragment>',`
      vec3 p=cityPos;
      vec2 st=p.xz;
      vec2 plan=texture2D(lanes,(st+vec2(180.,105.))/336.).rg;
      vec2 court=st+vec2(40.56,11.52);
      vec2 uv=st;
      if(zone>35.5||zone<20.)uv=vec2(court.x+court.y,court.y-court.x)*.707107;
      else if(zone>29.5&&zone<34.)uv=st.yx;
      float a=texture2D(granite,st*.056).r,b=texture2D(granite,st*.189).r;
      float dirt=texture2D(granite,st*.644).g;
      vec3 blue=texture2D(slabs,uv*.098).rgb;
      vec3 slab=texture2D(garden,uv*.082+vec2(.51,.22)).rgb;
      float small=step(31.5,zone);
      vec3 rock=mix(blue.rrr*vec3(.69,.78,.89),slab*vec3(.66,.62,.58),.19+.63*small);
      float seam=smoothstep(.018,.112,mix(blue.r,slab.r,small));
      float crack=1.-seam;
      float rain=smoothstep(.48,.72,.86*a+.41*b+.13*dirt+.051*crack);
      float wet=clamp(.27+.61*rain,0.,1.);
      rock*=.84+.44*b-.36*wet;
      float rim=0.;
      if(abs(zone-29.)<.25){
        vec3 ashlar=texture2D(masonry,facing*.108).rgb;
        dirt=texture2D(granite,facing*.37).r;
        rock=mix(ashlar,ashlar.rrr*vec3(.88,.98,1.06),.31)*(.78+.31*dirt);
        crack=0.;
        rock*=.67+.33*smoothstep(-12.3,-11.04,p.y);
        wet=.06;
      }else{
        // Cast brass plum rosette set in dark stone in the hall.
        float r=length(court);
        if(r<5.){
          float a=atan(court.y,court.x),k=abs(fract(a*1.591549+.5)-.5);
          vec2 q=vec2(cos(k*.628319),sin(k*.628319))*r;
          float flower=abs(length(vec2(q.x-2.1,q.y*1.65))-.97);
          float rays=abs(q.y-.16*(3.5-q.x));
          float d=min(min(abs(r-3.96),abs(r-4.14)),min(abs(r-3.52-.133*sin(30.*a)),flower));
          d=min(d,min(abs(r-.86),r<3.5?rays:9.));
          rim=(1.-smoothstep(.012,.04+fwidth(r),d))*seam;
          rock=mix(rock,vec3(.019,.044,.06)*(.67+1.22*dirt),.67*(1.-smoothstep(4.1,4.21,r)));
          rock=mix(rock,vec3(.69,.37,.128)*(.67+.75*b),rim);
        }
      }
      diffuseColor.rgb=rock*(1.-plan.y*.42);
      float relief=(rock.r*.084+.021*dirt-.027*crack)*(1.-.68*wet);
    `)
    .replace('#include <normal_fragment_maps>',`
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(slope.x*r1+slope.y*r2));
      roughnessFactor=mix(.81,.4,wet);
    `)
    .replace('#include <opaque_fragment>',`
      vec3 eyeDir=normalize(cameraPosition-p);
      float grazing=pow(clamp(1.-eyeDir.y,0.,1.),3.);
      vec3 glow=texture2D(skyColor,vec2(.43+.35*eyeDir.z,.35+eyeDir.y*.56)).rgb;
      vec3 damp=glow*.36;
      if(reflectGain>.5){
        vec4 view=rainView*vec4(p,1.);
        vec2 coord=view.xy/max(view.w,.01)*.5+.5;
        vec2 offset=(vec2(b,dirt)-vec2(.42))*.026+slope*.54;
        vec3 mirrored=texture2D(rainMap,coord+offset).rgb;
        damp=mix(damp,mirrored,1.-smoothstep(.42,.51,max(abs(coord.x-.5),abs(coord.y-.5))));
      }
      outgoingLight+=min(damp,vec3(1.44))*(.092+.53*grazing)*wet*wet*seam;
      outgoingLight+=vec3(1.,.28,.04)*plan.r*(.19+.21*wet);
      outgoingLight+=vec3(.16,.073,.014)*rim;
      #include <opaque_fragment>
    `);
  };
  const road=new T.Mesh(g,material);road.name='婺州 · 雨花街';road.receiveShadow=true;
  parent.add(road);
  const disposeMirror=low?null:streetMirror(road,clock,u);
  return {plan,dispose(){disposeMirror?.();plan.dispose();}};
}
