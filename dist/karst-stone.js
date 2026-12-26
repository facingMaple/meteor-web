import * as T from './vendor/three.module.js';

// The original UVs still register the four sculpted faces, the relief panels
// and the door guards. Rock, flowstone, masonry and floors use metres.
function kind(name){
  if(name==='sn01s2.jpg'||name==='sn01-s.jpg')return 'CLIFF';
  if(name==='sn01b1.jpg'||name==='sn01b2.jpg')return 'GUARD';
  if(name==='sn01z4.jpg'||name==='sn01w-l2.jpg')return 'RELIEF';
  if(/^sn01z/.test(name))return 'COLUMN';
  if(name==='sn01t-08.jpg'||name==='sn01wall.jpg')return 'BRICK';
  return 'FLAGSTONE';
}

const stone=`
  vec3 world=localSite;
  vec3 N=normalize(cross(dFdx(world),dFdy(world)));
  vec3 weights=pow(abs(inverseTransformDirection(normalize(vNormal),viewMatrix)),vec3(3.));
  weights/=max(dot(weights,vec3(1.)),.00001);
  vec2 plane=abs(N.y)>.69?world.xz:vec2(abs(N.x)>.71?world.z:world.x,world.y);
  vec2 delta=world.xz+vec2(.89,1.36);
  float radius=length(delta);
  float height=world.y;
  
  float grain=texture2D(lime,plane*.56).g;
  float veins=texture2D(lime,plane*.155).r;
  float wear=texture2D(green,plane*.136).g;
  float wet=smoothstep(.19,.55,grain*.38+veins*.4+wear*.35);
  float moss=smoothstep(.34,.56,wear*.73+veins*.34+.12*grain);
  float reliefH=0.,polish=.51-.22*wet;
  vec3 rock=vec3(.16,.198,.205),emission=vec3(0.);
  #ifdef K_CLIFF
    vec3 q=world*vec3(.072,.046,.072);
    q.y+=.124*sin(world.x*.35+world.z*.19)+.026*sin(world.z*.88-world.x*.61);
    q.xz+=.031*vec2(cos(height*.72),sin(height*.33));
    float bed=dot(weights,vec3(
        texture2D(map,q.zy).g,texture2D(map,q.xz).g,texture2D(map,q.xy).g));
    float cracks=dot(weights,vec3(
        texture2D(map,q.zy*2.69+.3).r,texture2D(map,q.xz*2.69+.3).r,texture2D(map,q.xy*2.69+.3).r));
    bed=.57*bed+.43*dot(weights,vec3(texture2D(map,q.zy*.61+.61).r,
        texture2D(map,q.xz*.61+.61).r,texture2D(map,q.xy*.61+.61).r));
    float flute=sin(world.x*3.5+world.z*2.3+bed*4.+world.y*.11);
    float salt=smoothstep(.13,.7,bed*.76+cracks*.57+veins*.28);
    rock=mix(vec3(.049,.05,.058),vec3(.344,.323,.289),salt);
    float rib=sin(world.z*1.34+world.x*2.48+height*.18+2.4*bed+.62*sin(world.z*4.5+world.x*2.9));
    rock*=(.5+.82*grain+1.2*cracks+.093*flute+.117*rib);
    rock*=.74+.44*smoothstep(.05,.45,bed+veins*.5);
    reliefH=.29*bed+.129*cracks+.03*grain+.029*flute+.054*rib;
    polish=.66-.233*wet;
    moss*=.33+.65*max(N.y,0.);
  #endif
  #ifdef K_BRICK
    float block=texture2D(map,plane/5.9).g;
    rock=vec3(.172,.209,.213)*(.21+5.7*block)*(.66+.58*grain);
    reliefH=.217*block+.031*grain;
    moss*=.68+.35*abs(sin(world.y*.76));
  #endif
  #ifdef K_RELIEF
    vec3 carving=texture2D(map,vMapUv).rgb;
    rock=mix(carving,vec3(dot(carving,vec3(.23,.62,.15)))*vec3(.68,1.04,1.06),.64);
    rock*=.51+grain*.69+veins*.37;
    reliefH=.17*carving.g+.048*grain;
    moss*=.62;
  #endif
  #ifdef K_GUARD
    vec3 jade=texture2D(map,vMapUv).rgb;
    float age=jade.r*(.59+grain*.84);
    rock=vec3(.10,.133,.148)*(.41+age*3.3+grain*.31);
    float gild=smoothstep(.32,.69,age)*smoothstep(.29,.46,veins);
    rock=mix(rock,vec3(.55,.28,.081),gild*.61);
    float rim=pow(1.-clamp(dot(N,normalize(cameraPosition-world)),0.,1.),2.8);
    emission=vec3(.114,.218,.228)*rim*(.38+age);
    reliefH=.072*age+.013*grain;
    moss*=.11;polish=.44-.12*wet;
  #endif
  #ifdef K_COLUMN
    float fleck=texture2D(map,plane*.13).g;
    float trim=1.-smoothstep(.032,.065,abs(sin((height-.27)*1.009)));
    rock=vec3(.085,.13,.143)*(.52+fleck+grain*.73);
    rock=mix(rock,vec3(.383,.211,.062),trim*.7);
    reliefH=grain*.032+fleck*.047+.008*trim;
    moss*=.33;
  #endif
  #ifdef K_FLAGSTONE
    vec2 stoneUV=plane/6.48;
    vec3 block=texture2D(map,stoneUV).rgb;
    rock=block*vec3(1.52,1.54,1.51)*(.75+.62*grain);
    reliefH=.158*block.g+.023*grain;
    float deck=smoothstep(11.58,11.78,height)*(1.-smoothstep(12.52,12.7,height));
    float cap=deck*smoothstep(.85,.96,N.y)*step(max(abs(delta.x),abs(delta.y)),13.72);
    float rim=abs(max(abs(delta.x),abs(delta.y))-12.79);
    float trim=max(1.-smoothstep(.027,.074,rim),1.-smoothstep(.04,.069,abs(rim-.27)));
    trim*=cap;
    float medallion=cap*(1.-smoothstep(4.39,4.46,radius));
    vec3 motif=texture2D(dragons,vec2(-delta.y,-delta.x)/9.06+.5).rgb;
    rock=mix(rock,motif*vec3(1.94,1.73,1.47),medallion);
    rock=mix(rock,vec3(.39,.236,.084)*(.51+veins),trim);
    reliefH=mix(reliefH,.087*motif.g,medallion)+.009*trim;
    emission+=medallion*(1.-smoothstep(.23,.51,radius))*vec3(.023,.37,.31);
    polish=mix(.46-.23*wet,.34,medallion);
    moss*=1.-cap*.88;
  #endif
  rock=mix(rock,vec3(.057,.084,.04)*(.52+veins),moss*.62);
  float damp=1.-smoothstep(0.,2.55,height);
  rock*=1.-.38*damp;
  polish*=1.-.46*damp;
  diffuseColor.rgb=rock;
`;

const lighting=`
  // A broken pool of cold light on the altar. The overhangs receive
  // reflected blue light from below and warm local pools near the sconces.
  vec2 skylight=delta-vec2(.17,-.08)*(height-12.);
  float day=1.-smoothstep(6.,21.,length(skylight)+1.23*sin(skylight.x)+1.36*cos(skylight.y));
  day*=smoothstep(6.,13.,height);
  float edgeShine=pow(1.-abs(dot(normalize(cameraPosition-world),N)),3.);
  float lowGlow=exp(-max(0.,height)*.23);
  vec2 wallSite=abs(delta);
  float flood=exp(-.012*pow(length(wallSite-vec2(38.,28.)),2.));
  float wetLine=texture2D(lime,world.xz*.17+vec2(.026,-.023)*tide+height*.036).g;
  float caustic=pow(1.-min(1.,abs(wetLine-.33)*3.9),5.);
  vec3 cool=vec3(.087,.49,.59)*lowGlow*(.45+flood+.47*caustic);
  vec3 light=vec3(.151,.27,.34)*(.48+.35*max(N.y,0.));
  light+=cool+vec3(.251,.489,.65)*day;
  float torch=0.;
  for(int j=0;j<LAMP_COUNT;j++){
    vec3 offset=world-lightsAt[j];
    float d2=dot(offset,offset);
    torch+=max(0.,1.-d2*.008)*(.24+.76*max(0.,dot(N,normalize(-offset))))/(1.+.42*d2);
  }
  light+=vec3(5.5,1.43,.246)*torch;
  float inside=smoothstep(3.,8.,height)+(1.-smoothstep(3.,8.,height))*smoothstep(11.,23.,radius);
  #ifdef K_CLIFF
    outgoingLight*=.65+.35*day;
    float glaze=smoothstep(.32,.91,dot(inverseTransformDirection(normal,viewMatrix),normalize(vec3(.22,.71,.67))));
    emission+=vec3(.041,.096,.131)*glaze*wet*(.08+.5*veins);
  #endif
  outgoingLight=(outgoingLight+rock*light+emission+vec3(.013,.04,.05)*edgeShine*wet)*(.56+.44*inside);
`;

export function stoneMaterials(model,assets,lamps,clock,low){
  const shared=model.children.find(m=>m.isMesh).material;
  const names=model.userData.shaderTextures;
  const selected=low?lamps.slice(0,8):lamps;
  const uniforms={dragons:{value:assets.dragons},lime:{value:assets.grain},green:{value:assets.moss},
    lightsAt:{value:selected},tide:clock};
  const palette=new Map();
  for(let i=0;i<names.length;i++){
    const name=names[i],type=kind(name),old=shared[i];
    if(!name||!old)continue;
    const map=old.map||({CLIFF:assets.rock,BRICK:assets.brick,COLUMN:assets.grain,FLAGSTONE:assets.slate})[type]||assets.grain;
    const key=type+map.uuid;
    if(!palette.has(key)){
      const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.6});
      mat.defines={['K_'+type]:1,LAMP_COUNT:selected.length};
      mat.name='钟乳洞 · '+type;
      mat.onBeforeCompile=s=>{
        Object.assign(s.uniforms,uniforms);
        s.vertexShader='varying vec3 localSite;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nlocalSite=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader=`varying vec3 localSite;
          uniform sampler2D dragons,lime,green;
          uniform vec3 lightsAt[LAMP_COUNT];
          uniform float tide;\n`+s.fragmentShader
          .replace('#include <map_fragment>',stone)
          .replace('#include <normal_fragment_maps>',`
            vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
            vec3 s1=cross(sy,normal),s2=cross(normal,sx);
            float det=dot(sx,s1);
            normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(dFdx(reliefH)*s1+dFdy(reliefH)*s2));
            roughnessFactor=polish;
          `)
          .replace('#include <opaque_fragment>',lighting+'\n#include <opaque_fragment>');
      };
      palette.set(key,mat);
    }
    shared[i]=palette.get(key);
    old.dispose();
  }
}
