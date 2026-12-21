// 凤凰羽 — the five swords travel with the caster. Only the narrow luminous
// surface of each blade faces the camera, preserving its silhouette in profile.
import * as THREE from './vendor/three.module.js';

function swordGeometry(){
  const xyz=[],uv=[],index=[];
  for(let rank=-2;rank<=2;rank++){
    const k=xyz.length/3;
    for(const v of [0,1])for(const u of [-1,1]){
      xyz.push(rank,0,0);
      uv.push(u,v);
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  return geometry;
}

function spiritMaterial(textures) {
  return new THREE.ShaderMaterial({
    transparent:true,side:THREE.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false,
    blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:{
      light:{value:textures.get('fire2.bmp')||null},wind:{value:textures.get('kangj00.bmp')||null}
    },
    vertexShader:`
      attribute vec4 flight;
      attribute float launch;
      varying vec2 st;
      varying vec4 state;
      varying float tier,tail;
      void main(){
        st=uv; state=flight;
        float rank=position.x;
        tier=abs(rank);
        float lead=1.-step(.5,tier);
        float open=flight.y;
        float lengthM=2.62-.18*tier;
        float rise=.05*sin(4.3*flight.x-tier*1.5);
        // Local +Z is the strike direction. Fan out at the hilts and aim
        // slightly down at the target, levelling out as the wave advances.
        vec3 axis=normalize(vec3(-.13*rank*(1.-launch),mix(-.49,-.064,launch),1.));
        vec3 tip=vec3(rank*(.43+.31*open+1.18*launch),
          mix(-.185*tier+rise,.29*tier,launch),-(.29+.42*launch)*tier);
        tail=4.*launch*launch;
        st.y=mix(-tail,1.,uv.y);
        vec3 local=tip+axis*lengthM*(st.y-.96);
        mat4 view=modelViewMatrix*instanceMatrix;
        vec4 p=view*vec4(local*flight.z,1.);
        vec3 dir=mat3(view)*axis;
        vec2 up=-p.z*dir.xy+p.xy*dir.z;
        vec2 across=vec2(up.y,-up.x)/max(.01,length(up));
        p.xy+=across*uv.x*(.39+.1*lead)*flight.z;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D light,wind;
      varying vec2 st;
      varying vec4 state;
      varying float tier,tail;
      void main(){
        float x=abs(st.x),y=st.y,t=state.x;
        float lead=1.-step(.5,tier);
        if(y<0.){
          float wake=(.89*exp(-x*20.)+.4*exp(-x*4.))*smoothstep(-max(.06,tail),-.05,y)
            *(1.-smoothstep(-.21,0.,y));
          vec3 hue=mix(vec3(.19,.91,1.),vec3(1.,.83,.44),lead);
          gl_FragColor=vec4(hue*wake,.21*wake)*state.w;
          return;
        }
        float mist=texture2D(wind,fract(st*vec2(.32,1.25)+vec2(.46,-t*.62))).r;
        float spark=texture2D(light,fract(st*vec2(.45,1.55)+vec2(.51,-t*.84))).r;
        float pulse=exp(-12.*abs(y-1.27*(t-.45-.093*tier)));
        // Twin gold edges enclose a translucent jade fuller. A diamond and
        // two swept quillons catch the light where the blade meets the hilt.
        float bevel=.15-.071*y-.087*smoothstep(.78,.954,y);
        float blade=smoothstep(.225,.247,y)*(1.-smoothstep(.93,.97,y));
        float core=(1.-smoothstep(bevel-.025,bevel+.023,x))*blade;
        float edge=exp(-abs(x-bevel)*50.)*blade;
        float line=exp(-x*57.)*blade;
        float guard=abs(y-.235-.076*x*x+.017*sin(6.*x));
        float quillon=exp(-guard*(99.+115.*x))*(1.-smoothstep(.48,.64,x));
        float gem=abs(x+4.3*abs(y-.259)-.176);
        float hilt=exp(-x*23.)*smoothstep(.035,.09,y)*(1.-smoothstep(.218,.25,y));
        float metal=quillon+exp(-gem*31.)+.78*hilt;
        float glint=exp(-x*5.-abs(y-.251)*39.);
        float veil=exp(-x*4.2)*(1.-smoothstep(.84,.98,y))*smoothstep(.03,.26,y);
        float shine=.52*edge+.77*metal+.5*line+.57*glint;
        vec3 gold=vec3(1.,.72,.33);
        vec3 ice=vec3(.49,.96,1.);
        vec3 lightColor=mix(ice,gold,.14+.64*lead);
        vec3 color=lightColor*(core*.35+veil*(.33+.28*mist+.2*spark));
        color+=mix(gold,vec3(1.,.99,.82),.51+lead*.2)*shine;
        color+=vec3(.75,.92,1.)*pulse*(.81*veil+.42*core);

        float a=(.92-.045*tier)*state.w*smoothstep(.105+.085*tier,.46+.085*tier,t);
        a*=smoothstep(.0,.12*lead+.04,y);
        gl_FragColor=vec4(color*a,min(.68,.36*core+.43*shine+.1*veil)*a);
      }`
  });
}

export class PhoenixSpirit {
  constructor(scene,textures) {
    this.scene=scene;
    this.textures=textures;
    this.params=new THREE.InstancedBufferAttribute(new Float32Array(12*4),4).setUsage(THREE.DynamicDrawUsage);
    this.launch=new THREE.InstancedBufferAttribute(new Float32Array(this.params.count),1).setUsage(THREE.DynamicDrawUsage);
    this.transform=new THREE.Matrix4();
    this.center=new THREE.Vector3();
    this.clipped=new THREE.Vector3();
  }
  init(){
    const geometry=swordGeometry();
    geometry.setAttribute('flight',this.params);
    geometry.setAttribute('launch',this.launch);
    this.mesh=new THREE.InstancedMesh(geometry,spiritMaterial(this.textures),this.params.count);
    this.mesh.name='凤凰羽 · 悬剑';
    this.mesh.renderOrder=5;this.mesh.frustumCulled=false;this.mesh.count=0;
    this.scene.add(this.mesh);
  }
  clear(){
    if(this.mesh){this.mesh.count=0;this.mesh.visible=false;}
  }
  add(e,world,camera,gain,casters,wave=null){
    const t=e.time;
    if(!wave&&t<=.1)return;
    if(!this.mesh)this.init();
    if(this.mesh.count>=this.params.count)return;
    const clip=n=>Math.min(1,Math.max(0,n));
    const progress=wave?1:clip((t-.1)/1.43);
    const open=progress*progress*(3-2*progress);
    const alpha=wave?clip(1-(t-wave.end)/.15):clip((t-.1)/.29);
    const launch=wave?clip(t/.13):0;
    const head=e.phoenixHead;
    this.center.set(head?.x??0,(head?.y??2.36)+.54+.12*open,(head?.z??0)+.96);
    if(wave){
      this.center.x*=1-launch;
      this.center.y+=(wave.height-this.center.y)*launch;
      this.center.z+=(wave.front-this.center.z)*clip(t/wave.start);
    }
    this.center.applyMatrix4(world);
    let scale=.24+.76*open;
    // Keep a crowd of simultaneous casts from forming a wall of blades.
    if(!e.actor.hero && casters>1){
      const crowd=clip((casters-1)/4);
      scale*=1-.43*crowd;
      gain*=1-.38*crowd;
    }
    if(camera?.isPerspectiveCamera){
      const p=this.clipped.copy(this.center).applyMatrix4(camera.matrixWorldInverse);
      if(p.z>=-.1)return;
      const room=-p.z*.94/camera.projectionMatrix.elements[5]-p.y;
      scale=Math.min(scale,Math.max(.32,room/1.89));
    }
    const slot=this.mesh.count++;
    this.mesh.setMatrixAt(slot,this.transform.extractRotation(world).setPosition(this.center));
    this.params.setXYZW(slot,wave?2+t:t,open,scale,alpha*gain);
    this.launch.setX(slot,launch);
    this.launch.needsUpdate=true;
    this.params.needsUpdate=true;
    this.mesh.instanceMatrix.needsUpdate=true;
    this.mesh.visible=true;
  }
  dispose(){
    if(!this.mesh)return;
    this.mesh.removeFromParent();
    this.mesh.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();
  }
}
