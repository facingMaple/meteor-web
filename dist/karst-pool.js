import * as T from './vendor/three.module.js';

// Anchor each fall at a cleft in the vault. Each strand follows a different
// arc out of the stone. Pool rings and spray use the same landing positions.
const falls=[[-31,-37,37],[29,-37,36],[-18,33,36],[39,33,37]];
const springs=falls.map(([x,z])=>new T.Vector2(x,z));
function springsMesh(model,assets,clock,low){
  const vertices=[],coords=[],index=[],spray=[];
  const n=low?8:22;
  for(const [x,z,top] of falls){
    const sign=Math.sign(z);
    for(let i=0;i<5;i++){
      const phi=i*2.4,w=i===0?1.54:.48+.45*Math.cos(phi);
      const dx=i===0?0:Math.cos(phi)*1.55;
      for(let j=0;j<=n;j++){
        const k=vertices.length/3,f=j/n,h=f*top;
        for(const s of [-1,1]){
          const width=w*(1.+.24*(1.-f)+.49*Math.exp(-.66*h));
          const a=x+dx*(1.-.47*f)+s*width+.21*Math.sin(f*6.+phi);
          const b=z+sign*(2.26*(1.-Math.sqrt(1.-f))+.67*Math.sin(phi)+.24*s);
          vertices.push(a,h,b);
          coords.push(s,h,phi);
        }
        if(j<n)index.push(k,k+1,k+2,k+1,k+3,k+2);
      }
    }
    for(let j=0;j<(low?16:58);j++){
      const r=.26+(j*.73%1)*2.65;
      spray.push(x+r*Math.cos(j*2.4),.37+j*1.53%1.89,z+r*Math.sin(j*2.4));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('stream',new T.Float32BufferAttribute(coords,3));g.setIndex(index);
  const streams=new T.Mesh(g,new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
    uniforms:{stone:{value:assets.grain},clock},
    vertexShader:`attribute vec3 stream;varying vec3 c; varying float fade;
      void main(){
        c=stream;
        fade=1.-smoothstep(42.,105.,distance(position,cameraPosition));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 c;varying float fade;
      uniform sampler2D stone;uniform float clock;
      void main(){
        float h=c.y;
        float flow=(6.4-sqrt(max(1.,41.-h)))*.68+clock*.61+c.z;
        float s=c.x+.038*sin(flow*4.+h*.42);
        float shreds=texture2D(stone,vec2(s*.92,flow)).r;
        float laces=texture2D(stone,vec2(s*.49+c.z,flow*.12)).r;
        float drop=texture2D(stone,vec2(s*3.+.014*shreds,flow*2.)).r;
        float sheet=smoothstep(.16,.77,shreds*.6+drop*.81);
        float line=(1.-smoothstep(.34,.98,abs(s+.09*sin(.1*h))))*(.25+.75*sheet);
        float spray=exp(-.94*h-3.7*s*s);
        float alpha=(line*(.36+.61*shreds)+spray*.78)*(.38+.81*laces)*fade;
        gl_FragColor=vec4(mix(vec3(.31,.62,.73),vec3(.86,1.,1.),clamp(sheet+spray,0.,1.)),alpha);
      }`
  }));
  streams.name='钟乳洞 · 悬泉';model.add(streams);
  const foam=new T.BufferGeometry();
  foam.setAttribute('position',new T.Float32BufferAttribute(spray,3));
  const mist=new T.Points(foam,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`uniform float clock;varying float opacity;
      void main(){
        float life=fract(position.x*14.+position.z*5.+clock*.39);
        vec3 p=position;p.y*=life*1.83;
        p.x+=sin(position.y*12.+life)*life;
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((470.+life*1210.)/max(1.,-v.z),1.,135.);
        opacity=.145*sin(3.14159*life)*smoothstep(.1,5.,-v.z)*(1.-smoothstep(39.,80.,-v.z));
      }`,
    fragmentShader:`varying float opacity;
      void main(){
        float strength=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.49,.87,1.,strength*opacity);
      }`
  }));
  mist.name='天枢 · 飞沫';model.add(mist);
}

// Water lies just over the low bed. The raised dry paths and the original
// collision mesh remain intact. The high tier reflects the current scene.
export function makePool(model,assets,clock,low){
  const bed=model.getObjectByName('Box10').geometry.boundingBox;
  const size=bed.getSize(new T.Vector3()),center=bed.getCenter(new T.Vector3());
  const surface=new T.PlaneGeometry(size.x,size.z).rotateX(-Math.PI/2).translate(center.x,0,center.z);
  springsMesh(model,assets,clock,low);
  const reflection=low?null:new T.WebGLRenderTarget(640,360,{depthBuffer:true});
  const mirror=new T.PerspectiveCamera();
  const proj=new T.Matrix4(),eye=new T.Vector3(),direction=new T.Vector3();
  const hasMirror={value:0};
  const water=new T.Mesh(surface,new T.ShaderMaterial({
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
        vec3 light=vec3(.004,.048,.059)*(.52+r*.46+.31*s);
        light+=vec3(.052,.232,.219)*pow(1.-min(1.,abs(.66-r-s)*2.7),9.)*.47;
        light*=.58+.42*smoothstep(9.,34.,length(p.xz));
        light+=vec3(.058,.175,.203)*shore;
        light+=mix(vec3(.034,.108,.154),view,hasMirror)*(.39+.58*fresnel);
        float d=100.;
        for(int i=0;i<4;i++)d=min(d,length(p.xz-springs[i]));
        float rings=sin(8.*d-5.7*clock+2.*r+.61*s);
        float foam=1.-smoothstep(.81,2.56,d-.7*r);
        light+=vec3(.28,.62,.65)*(foam*(.38+r)+exp(-.39*d)*(.12+.38*r+.85*max(0.,rings)));
        gl_FragColor=vec4(mix(vec3(.01,.035,.054),light,fade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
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
