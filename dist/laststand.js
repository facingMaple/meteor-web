import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {buildRim} from './laststand-rim.js';
import {buildTiles} from './laststand-tiles.js';
import {buildDais} from './laststand-dais.js';

const sources={summit:'laststand/summit',dial:'laststand/dial',relief:'laststand/relief',slate:'bagua/slate',grain:'qiyun/limestone',
  brick:'zhaoxuan/brick',wood:'zhaoxuan/timber',roof:'zhaoxuan/roof'};
const V=(...xyz)=>new T.Vector3(...xyz);

// Project the bright side of the range only once. Wrap the eastern peaks
// behind the viewer and blend both ends into the same cool vapor.
function horizon(assets,clock){
  const sky=new T.Mesh(new T.SphereGeometry(540,36,20),new T.ShaderMaterial({
    side:T.BackSide,toneMapped:false,depthWrite:false,
    uniforms:{peaks:{value:assets.summit},mist:{value:assets.grain},time:clock},
    vertexShader:`varying vec3 eye;
      void main(){
        eye=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*eye,1.);
        gl_Position.z=gl_Position.w*.99999;
      }`,
    fragmentShader:`uniform sampler2D peaks,mist;uniform float time;varying vec3 eye;
      void main(){
        vec3 d=normalize(eye);
        float a=atan(d.x,-d.z)-.33,h=asin(clamp(d.y,-1.,1.));
        float edge=cos(a);
        float x=asin(sin(a))*.309;
        float v=.526+h*.872;
        vec3 north=texture2D(peaks,vec2(.5+x,clamp(v,.002,.998))).rgb;
        vec3 south=texture2D(peaks,vec2(.702-x*.575,clamp(v+.022,.002,.998))).rgb;
        vec3 c=mix(south*vec3(.81,.94,1.04),north,smoothstep(-.19,.19,edge));
        c=mix(c,vec3(.55,.711,.813),.43*(1.-smoothstep(0.,.23,abs(edge))));
        c=mix(c,vec3(.034,.182,.357),smoothstep(.3,.76,h));
        vec2 drift=d.xz*.89+vec2(time*.004,h*.6);
        float n=texture2D(mist,drift).r;
        c=mix(c,vec3(.21,.338,.415)+.22*n,1.-smoothstep(-.65,-.29,h+.08*n));
        c+=vec3(.085,.09,.094)*smoothstep(.32,.78,n)*smoothstep(.37,.65,h);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.name='决死阵 · 千峰日出';sky.frustumCulled=false;sky.renderOrder=-100;
  return sky;
}

// A low-frequency turbulent density field. The three banks move at
// different depths so the holes read as a drop even when looking down.
function vaporNoise(){
  let seed=93173;
  const bytes=new Uint8Array(256*256);
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i]=seed>>>24;
  }
  const t=new T.DataTexture(bytes,256,256,T.RedFormat);
  t.magFilter=t.minFilter=T.LinearFilter;
  t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;return t;
}

function clouds(assets,clock,low){
  const layers=new T.Group();
  layers.name='决死阵 · 过隙云';
  const geo=new T.PlaneGeometry(142,142);
  for(const depth of low?[20,9]:[20,12,6]){
    const m=new T.ShaderMaterial({
      transparent:true,depthWrite:false,toneMapped:false,
      uniforms:{cloud:{value:assets.vapor},time:clock,layer:{value:depth}},
      vertexShader:`varying vec2 p;
        void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform sampler2D cloud;uniform float time,layer;varying vec2 p;
        float haze(vec2 x){
          vec2 a=floor(x),b=fract(x);
          return texture2D(cloud,(a+.5+b*b*(3.-2.*b))/256.).r;
        }
        void main(){
          float r=length(p);
          vec2 field=p*.066+vec2(.061*time,3.4*layer);
          mat2 rot=mat2(1.62,1.16,-1.16,1.62);
          float n=haze(field);
          vec2 u=rot*field+n*1.5;
          float detail=haze(u+time*.015)*.46+haze(rot*u)*.28+haze(rot*rot*u)*.17+haze(rot*rot*rot*u)*.09;
          float vap=smoothstep(.32,.81,.55*n+.52*detail);
          float base=smoothstep(13.,19.,layer);
          float edge=1.-smoothstep(41.,69.,r);
          vec3 c=mix(vec3(.018,.071,.107),vec3(.41,.6,.694),vap);
          c=mix(c,vec3(.61,.745,.79),.46*(1.-base));
          float alpha=mix(.36*vap*vap,1.,base)*edge;
          gl_FragColor=vec4(c,alpha);
          #include <colorspace_fragment>
        }`
    });
    const bank=new T.Mesh(geo,m);
    bank.renderOrder=-depth;bank.rotation.x=-Math.PI/2;bank.position.y=-depth;
    layers.add(bank);
  }
  return layers;
}

function petals(clock,low){
  const n=low?72:246;
  const pts=Array.from({length:n},(_,i)=>V(Math.sin(i*87.43)*34,(i*5.317)%22,Math.cos(i*45.21)*38));
  const fx=new T.Points(new T.BufferGeometry().setFromPoints(pts),new T.ShaderMaterial({
    uniforms:{time:clock},transparent:true,depthWrite:false,
    vertexShader:`uniform float time;varying float alpha;
      void main(){
        vec3 p=position;
        p.x=mod(p.x+.87*time+40.,80.)-40.;
        p.y=mod(p.y-time*.87,22.)-3.;
        p.z+=sin(time+p.y*.4)*1.4;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        alpha=(.43+.52*sin(time*2.+position.x))*smoothstep(-2.,1.,p.y)*smoothstep(2.,8.,-mv.z);
        gl_Position=projectionMatrix*mv;gl_PointSize=clamp(63./max(1.,-mv.z),1.,6.);
      }`,
    fragmentShader:`varying float alpha;
      void main(){
        vec2 d=gl_PointCoord-.5;
        gl_FragColor=vec4(1.,.798,.432,alpha*(1.-smoothstep(.18,.52,length(d))));
      }`
  }));
  fx.name='决死阵 · 飘金';return fx;
}

// Free practice can outlast the floor. Choose an unoccupied spot on the
// permanent dais if the original respawn is shaking or already gone.
function practiceReturn(game,actor,spawn){
  const {x,y,z}=spawn.position;
  const floor=game._ground(x,z,y+2);
  if(floor&&Math.abs(floor.point.y-y)<3 && !floor.object.userData.nativeSceneInstance?.pose)return spawn;
  const occupied=[game.hero,...game.enemies].filter(o=>o!==actor&&!o.dead&&o.root.position.y>2);
  let gap=-1,point;
  for(let i=0;i<8;i++){
    const a=(i+(actor.slot??0))*Math.PI/4;
    const pos=V(.188+5.5*Math.sin(a),4.68,.665+5.5*Math.cos(a));
    const d=Math.min(30,...occupied.map(o=>o.root.position.distanceTo(pos)));
    if(d>gap){gap=d;point={position:pos,yaw:a+Math.PI};}
  }
  return point;
}

export async function enhanceLastStand(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',clock={value:0},assets={};
  const loader=new T.TextureLoader(),sun=new T.DirectionalLight(0xffe2b4,3.23);
  const dispose=()=>{sun.shadow.dispose();for(const t of Object.values(assets))t.dispose();};
  try{
    const loaded=await Promise.allSettled(Object.entries(sources).map(async([k,path])=>{
      const tex=await loadGameTexture(loader,new URL('./assets/enhanced/maps/'+path+'.webp',import.meta.url).href,
        k==='summit'?1536:k==='dial'||k==='relief'?1024:768);
      assets[k]=tex;
      tex.colorSpace=T.SRGBColorSpace;
      if(k!=='summit'&&k!=='dial'&&k!=='relief')tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.anisotropy=low?2:8;
    }));
    const failed=loaded.find(t=>t.status==='rejected');
    if(failed)throw failed.reason;
    assets.vapor=vaporNoise();
    const stage=new T.Group();stage.name='决死阵 · 云锁天机';
    buildTiles(stage,props,assets,low);
    const walkSurfaces=buildDais(stage,model.getObjectByName('Box109'),assets,low);
    buildRim(stage,assets,clock,low);
    sun.position.set(-36,69,-111);
    sun.castShadow=!low;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-61,right:61,top:69,bottom:-48,near:8,far:248});
    sun.shadow.bias=-.00023;sun.shadow.normalBias=.038;sun.shadow.radius=2;
    const bounce=new T.DirectionalLight(0xc0e2ff,.59);bounce.position.set(58,39,77);
    model.add(stage,horizon(assets,clock),clouds(assets,clock,low),petals(clock,low),sun,sun.target,bounce,
      new T.HemisphereLight(0xd8ecff,0x909da1,1.52));
    return {enhanced:true,sun,background:0xa0bccc,fog:new T.FogExp2(0xb6cdd5,.00635),exposure:1,
      cameraPitch:.195,cameraDistance:8.2,openingYaw:({x,z})=>Math.atan2(x-.19,z-.66)+(x>16?.29:0),
      trainingSpawnName:'D_user05',trainingOpponentWaypoints:[16,14,11,13,12,15],
      trainingOpponentYaws:{16:0,14:Math.PI,11:1.43,13:2.81,12:1.06,15:-1.92},
      practiceReturn,walkSurfaces,update(dt){clock.value+=dt;},onDispose:dispose};
  }catch(error){dispose();throw error;}
}
