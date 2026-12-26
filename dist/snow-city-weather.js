import * as THREE from './vendor/three.module.js';

// Bake the topmost exposed surface and the lantern spill in plan view. Both
// fields are static, even when a camera moves through the gate or over a roof.
const EXTENT=224, HEIGHT=56, OFFSET=10;
export function cityField(size){
  const data=new Uint8Array(size*size*4),unit=size/EXTENT;
  function pixel(v){return (v+EXTENT/2)*unit-.5;}
  function roof(a,b,c){
    const x=pixel(a.x),z=pixel(a.z),u=pixel(b.x),v=pixel(b.z),m=pixel(c.x),n=pixel(c.z);
    const det=(u-x)*(n-z)-(m-x)*(v-z);
    if(Math.abs(det)<1e-6)return;
    const x1=Math.min(size-1,Math.ceil(Math.max(x,u,m))),z1=Math.min(size-1,Math.ceil(Math.max(z,v,n)));
    for(let j=Math.max(0,Math.floor(Math.min(z,v,n)));j<=z1;j++){
      for(let i=Math.max(0,Math.floor(Math.min(x,u,m)));i<=x1;i++){
        const r=((i-x)*(n-z)-(j-z)*(m-x))/det,s=((j-z)*(u-x)-(i-x)*(v-z))/det;
        if(r<0||s<0||r+s>1)continue;
        const k=4*(j*size+i);
        const y=a.y+r*(b.y-a.y)+s*(c.y-a.y);
        data[k]=Math.max(data[k],Math.min(255,Math.ceil((y+OFFSET)*255/HEIGHT)));
      }
    }
  }
  function light(x,z,radius,strength,channel=1){
    x=pixel(x);z=pixel(z);
    const r=radius*unit;
    for(let j=Math.max(0,Math.floor(z-r));j<=Math.min(size-1,z+r);j++){
      for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(size-1,x+r);i++){
        const f=Math.max(0,1-((i-x)**2+(j-z)**2)/(r*r)),k=4*(j*size+i)+channel;
        data[k]=Math.min(255,data[k]+Math.round(255*strength*f*f*f));
      }
    }
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  // Sample the skyline around each texel. Store a contact shadow for the
  // snow and a broad occlusion factor for the lanes below the parapets.
  function bake(){
    const steps=[];
    for(const r of [.6,1.5,3,6,12]){
      for(let j=0;j<8;j++){
        const angle=j*Math.PI/4;
        steps.push(4*(Math.round(Math.sin(angle)*unit*r)*size+Math.round(Math.cos(angle)*unit*r)));
      }
    }
    for(let i=0;i<data.length;i+=4){
      let occlusion=0;
      for(const offset of steps)if(data[i+offset]>data[i]+4)occlusion++;
      data[i+2]=Math.min(255,occlusion*10);
    }
  }
  return {texture,roof,light,bake};
}

export function snowfall(field,clock,low){
  // Tiling is locked to world coordinates. Only the distant, fully faded
  // edges wrap with the camera. A random phase fills the air on frame one.
  const count=low?14600:34600;
  const positions=new Float32Array(count*3);
  let seed=74;
  for(let i=0;i<positions.length;i++)positions[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const mat=new THREE.ShaderMaterial({
    uniforms:{clock,field:{value:field},viewport:{value:720}},transparent:true,depthWrite:false,
    vertexShader:`uniform float clock,viewport;
      uniform sampler2D field;
      varying float alpha,soft;
      void main(){
        float seed=position.x*251.+position.z*77.;
        float size=fract(seed*28.47);
        float speed=1.44+1.85*size;
        vec3 span=vec3(68.,33.,68.);
        vec3 wind=vec3(.69*clock+sin(clock*.85+seed)*.62+.8*sin(clock*.43),-speed*clock,
                       sin(seed*3.+clock*.69)*.85+clock*.23);
        vec3 offset=mod(position*span+wind-cameraPosition+.5*span,span)-.5*span;
        vec3 p=offset+cameraPosition;
        vec4 eye=viewMatrix*vec4(p,1.);
        float dist=length(offset);
        float top=texture2D(field,p.xz/${EXTENT}.+.5).r*${HEIGHT}.-${OFFSET}.;
        float nearFade=smoothstep(.64,2.8,dist);
        float visibility=(1.-smoothstep(23.,33.,dist))*(1.-smoothstep(13.,16.4,abs(offset.y)));
        alpha=visibility*nearFade*smoothstep(top,top+.28,p.y)*(.53+.47*size);
        soft=1.-smoothstep(1.,6.,dist);
        gl_PointSize=clamp(viewport*(.024+.064*size)/max(1.,-eye.z),1.15,viewport*.016);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying float alpha,soft;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        q.x=q.x*1.12-.24*q.y;
        float a=(1.-smoothstep(.11,1.,dot(q,q)))*alpha*(1.-.6*soft);
        if(a<.01)discard;
        gl_FragColor=vec4(.96,.984,1.,a);
        #include <colorspace_fragment>
      }`
  });
  const snow=new THREE.Points(geo,mat),viewport=new THREE.Vector2();
  snow.name='炽雪城 · 长街飞雪';snow.frustumCulled=false;snow.renderOrder=2;
  snow.onBeforeRender=renderer=>{mat.uniforms.viewport.value=renderer.getDrawingBufferSize(viewport).y;};
  return snow;
}

// The panorama is a 3:1 landscape. Place the lit valley just above the
// long axis of the city. Turn through the misty flanks at the short walls.
export function winterSky(peaks,grain,clock){
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1050,44,24),new THREE.ShaderMaterial({
    uniforms:{peaks:{value:peaks},cloudNoise:{value:grain},clock},
    side:THREE.BackSide,depthWrite:false,toneMapped:false,fog:false,
    vertexShader:`varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      }`,
    fragmentShader:`varying vec3 ray;
      uniform sampler2D peaks,cloudNoise;
      uniform float clock;
      void main(){
        vec3 d=normalize(ray);
        float h=asin(clamp(d.y,-1.,1.));
        vec2 az=d.xz/max(length(d.xz),.00001);
        float east=az.x;
        float u=.5+.282*asin(clamp(az.y,-1.,1.))+.056*east;
        float v=.935*(h-.148)+.065*(1.-east)-.098*az.y*az.y;
        vec3 vista=texture2D(peaks,vec2(u,clamp(v,.001,.999))).rgb;
        float light=pow(clamp(dot(d,normalize(vec3(.73,.66,-.31))),0.,1.),12.);
        vec3 mist=vec3(.37,.481,.655)+vec3(.17,.093,.035)*light;
        // Wind translates two banks independently. Only the nearer one
        // shifts with the camera, so the distant skyline stays fixed.
        vec2 q=vec2(az.y-.57*az.x,h*4.5+az.x*.45);
        float a=texture2D(cloudNoise,q*.45+vec2(clock*.003,0.)).r;
        float b=texture2D(cloudNoise,q*1.08+cameraPosition.xz*.00047+vec2(clock*.009,-.002*clock)).r;
        float flow=smoothstep(.06,.43,.63*a+.37*b);
        float bank=1.-smoothstep(.035,.22,abs(v-.225-.057*(flow-.5)));
        float flank=1.-smoothstep(.0,.34,abs(east));
        float haze=.045+.24*flank+bank*(.08+.28*flow);
        vec3 sky=mix(vista,mist,haze);
        sky=mix(mist,sky,smoothstep(-.018,.114,v));
        sky+=vec3(.073,.038,.016)*light*smoothstep(.34,.55,v);
        sky=mix(sky,vec3(.036,.084,.193),smoothstep(.79,1.025,v));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='塞外群峰 · 暮雪云海';sky.frustumCulled=false;sky.renderOrder=-100;
  return sky;
}
