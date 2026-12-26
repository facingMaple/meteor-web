import * as T from './vendor/three.module.js';

// Small underground springs on the outer pools, clear of the stair landings.
// Each source shares the same centre with its rings in the water shader.
const springs=[[-31,-36],[29,-37],[-18,34],[35,33]].map(([x,z])=>new T.Vector2(x,z));
function springsMesh(model,assets,clock){
  const vertices=[],coords=[],index=[];
  for(const {x,y:z} of springs){
    for(let i=0;i<3;i++){
      const a=i*Math.PI/3,w=1.73;
      const k=vertices.length/3;
      for(const h of [0,41])for(const s of [-1,1]){
        vertices.push(x+Math.cos(a)*s*w,h,z+Math.sin(a)*s*w);
        coords.push(s,h);
      }
      index.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));g.setIndex(index);
  const streams=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{stone:{value:assets.grain},clock},
    vertexShader:`varying vec2 c; varying float fade;
      void main(){
        c=uv;
        fade=1.-smoothstep(36.,88.,distance(position,cameraPosition));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 c;varying float fade;
      uniform sampler2D stone;uniform float clock;
      void main(){
        float h=c.y;
        float motion=h*.053+clock*.58;
        float s=c.x+.026*sin(motion*4.+h*.42);
        float shreds=texture2D(stone,vec2(s*2.,motion)).r;
        float laces=texture2D(stone,vec2(s*.43,motion*.09)).r;
        float drop=texture2D(stone,vec2(s*6.+.014*shreds,h*.14+1.19*clock)).r;
        float sheet=smoothstep(.36,.82,shreds*.6+drop*.72);
        float line=pow(max(0.,1.-abs(s+.12*sin(.1*h))*1.04),1.7)*sheet;
        float spray=exp(-.94*h-3.7*s*s);
        float alpha=(line*(.09+.52*shreds)+spray*.38)*(.24+.66*laces)*fade;
        gl_FragColor=vec4(.49,.74,.83,alpha);
      }`
  }));
  streams.name='钟乳洞 · 悬泉';model.add(streams);
}

// Water lies just over the low bed. The raised dry paths and the original
// collision mesh remain intact. The high tier reflects the current scene.
export function makePool(model,assets,clock,low){
  const original=model.getObjectByName('Box10');
  springsMesh(model,assets,clock);
  const reflection=low?null:new T.WebGLRenderTarget(640,360,{depthBuffer:true});
  const mirror=new T.PerspectiveCamera();
  const proj=new T.Matrix4(),eye=new T.Vector3(),direction=new T.Vector3();
  const hasMirror={value:0};
  const water=new T.Mesh(original.geometry,new T.ShaderMaterial({
    uniforms:{clock,springs:{value:springs},stone:{value:assets.grain},surfaceMap:{value:reflection?.texture||assets.rock},
      projection:{value:proj},hasMirror},
    vertexShader:`varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;uniform float clock,hasMirror;
      uniform vec2 springs[4]; uniform sampler2D stone,surfaceMap;uniform mat4 projection;
      void main(){
        vec2 coord=p.xz*vec2(.127,.256);
        float r=texture2D(stone,coord+vec2(.047,-.018)*clock).r;
        float s=texture2D(stone,coord.yx*.79+vec2(.033,.013)*clock).g;
        vec3 sight=normalize(cameraPosition-p);
        float fresnel=pow(1.-max(0.,sight.y),3.);
        vec4 clip=projection*vec4(p,1.);
        vec2 uv=clip.xy/max(.001,clip.w)*.5+.5+(vec2(r,s)-.34)*vec2(.012,.034);
        vec3 view=texture2D(surfaceMap,clamp(uv,.001,.999)).rgb;
        float edge=abs(p.x+.89);
        float shore=smoothstep(41.,46.,edge);
        float fade=1.-smoothstep(36.,103.,length(cameraPosition-p));
        vec3 light=vec3(.009,.063,.085)*(.52+r*.46+.31*s);
        light+=vec3(.052,.232,.219)*pow(1.-min(1.,abs(.66-r-s)*2.7),9.)*.47;
        light*=.58+.42*smoothstep(9.,34.,length(p.xz));
        light+=vec3(.058,.175,.203)*shore;
        light+=mix(vec3(.07,.154,.209),view,hasMirror)*(.33+.67*fresnel);
        float d=100.;
        for(int i=0;i<4;i++)d=min(d,length(p.xz-springs[i]));
        float rings=sin(8.*d-5.7*clock+2.*r+.61*s);
        light+=vec3(.15,.35,.345)*exp(-.68*d)*(.21+.58*r+.39*max(0.,rings));
        gl_FragColor=vec4(mix(vec3(.01,.035,.054),light,fade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  original.visible=false;
  water.name='钟乳洞 · 地下镜潭';water.position.y=.074;
  model.add(water);
  let reflecting=false,lastReflection=-Infinity;
  water.onBeforeRender=(renderer,scene,camera)=>{
    if(reflecting)return;
    hasMirror.value=0;
    if(!reflection||!renderer.shadowMap.enabled||camera.position.y<.08||camera.position.y>23||Math.abs(camera.position.x)>69)return;
    // The projected lookup remains valid between updates. Avoid another full
    // scene draw every frame on fast displays, especially from the upper deck.
    if(clock.value-lastReflection < (camera.position.y>11 ? 1/15 : 1/30)){
      hasMirror.value=1;
      return;
    }
    reflecting=true;
    const target=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    try{
      water.visible=false;renderer.shadowMap.autoUpdate=false;
      eye.copy(camera.position);eye.y=2*water.position.y-eye.y;
      camera.getWorldDirection(direction);direction.y*=-1;
      mirror.position.copy(eye);mirror.up.set(0,-1,0);mirror.lookAt(direction.add(eye));
      mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
      proj.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      renderer.setRenderTarget(reflection);renderer.clear();renderer.render(scene,mirror);
      lastReflection=clock.value;
      hasMirror.value=1;
    }finally{
      renderer.setRenderTarget(target);renderer.shadowMap.autoUpdate=auto;
      water.visible=true;reflecting=false;
    }
  };
  return {dispose:()=>reflection?.dispose()};
}
