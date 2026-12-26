import * as THREE from './vendor/three.module.js';

// SN04 stores separate atlas regions for curbs, snow, gates and shop fronts.
// Sample the original UVs for landmarks, and metres for wear and stone scale.
function surface(name){
  const n=Number(/^sn04(\d+)\.jpg$/.exec(name)?.[1]);
  if([4,5,6,7,10,11,34].includes(n))return 'ROAD';
  if([1,29,33,38,45].includes(n))return 'MASONRY';
  if([12,13,14,21,26].includes(n))return 'TILES';
  if([18,19,20,22,23,27,28,39,40].includes(n))return 'PLASTER';
  if(n===43)return 'WINDOW';
  if(n===30)return 'GATE';
  if(n===15||n===17)return 'PILLAR';
  if(name==='lho01.jpg'||name==='l1w01.jpg'||n===25)return 'WOOD';
  return 'DETAIL';
}

const albedo=`
  vec3 n=normalize(cross(dFdx(town),dFdy(town)));
  vec2 uv=abs(n.y)>.68 ? town.xz : vec2(abs(n.x)>abs(n.z)?town.z:town.x,town.y);
  vec4 field=texture2D(plan,town.xz/224.+.5);
  vec3 original=texture2D(map,vMapUv).rgb;
  float stain=texture2D(grain,uv*.09).r;
  float fine=texture2D(grain,uv*1.14).r;
  float s=smoothstep(.16,.57,stain+fine*.09);
  float frost=0.,relief=.022*fine;
  float gloss=.79;
  vec3 glow=vec3(0.);
  vec3 powder=vec3(.58,.714,.86)*(.75+.34*fine+.25*stain);
  vec3 col=original*(.8+.63*fine);
  #ifdef ROAD
    vec3 stones=texture2D(paver,uv*.123).rgb;
    float lane=min(abs(town.z+.23),abs(town.x-3.75));
    float traffic=1.-smoothstep(2.,6.2,lane+2.7*stain);
    float settled=smoothstep(.44,.9,original.g);
    float trail=texture2D(grain,vec2(uv.x*.031,uv.y*.16)).r;
    frost=smoothstep(.23,.77,stones.r*.43+settled*.39+.53*stain+.05*fine+.31*field.b-.13*traffic+.11*trail);
    vec3 wet=texture2D(slate,uv*.142).rgb;
    vec3 base=mix(wet*vec3(.72,.72,.79),stones*.61,smoothstep(.08,.49,stones.r));
    col=mix(base,powder,frost);
    relief=.054*wet.g*(1.-frost)+.045*frost+.004*fine+.006*stones.g;
    gloss=mix(.49+.21*stain,.93,frost);
    col*=1.-.65*field.b;
    glow+=vec3(1.,.31,.074)*field.g*(.2+.56*col.r);
  #endif
  #ifdef MASONRY
    vec3 stone=texture2D(bricks,uv/vec2(10.6,9.2)).rgb;
    vec3 blue=vec3(.74,.85,.96)*(.6+stain*.96);
    col=stone.rrr*blue*(.7+.56*original.r);
    float seam=texture2D(bricks,(uv-vec2(0.,.026))/vec2(10.6,9.2)).r;
    float lip=smoothstep(.015,.108,stone.r-seam);
    float drift=1.-smoothstep(.0,1.,town.y-.74*stain);
    frost=clamp(max(n.y-.09,0.)+drift+.47*lip*s+.66*smoothstep(30.1,32.6,town.y+stain),0.,1.);
    col=mix(col,powder,frost);
    relief=.25*stone.r+.018*fine+.053*frost;
  #endif
  #ifdef PLASTER
    vec3 brick=texture2D(bricks,uv*.19).rgb;
    vec3 lime=vec3(.43,.399,.337)*(.59+.62*fine+.37*stain);
    float clean=smoothstep(.071,.27,original.g);
    vec3 boards=texture2D(wood,uv.yx*.42).rgb;
    col=mix(original*(.43+fine*.57)+boards*.29,lime,clean*.93);
    #ifdef INN
      col=lime*(.62+.61*stain)*(1.-.36*smoothstep(.23,.44,texture2D(grain,uv*.31).r));
    #endif
    float beam=1.-smoothstep(.13,.16,abs(town.y-4.86));
    col=mix(col,boards*.53,beam);
    float brickwork=1.-smoothstep(.41,.53,town.y-.09*stain);
    col=mix(col,brick.rrr*.65,brickwork);
    col*=.48+.52*smoothstep(0.,1.23,min(town.y,5.85-town.y)+stain*.52);
    relief=.033*fine+.02*original.r+.092*brickwork*brick.r;
    glow+=vec3(1.,.31,.062)*field.g*(.07+.8*col.r);
  #endif
  #ifdef TILES
    vec3 ceramic=texture2D(tiles,vMapUv*vec2(1.45,1.)).rgb;
    float cap=smoothstep(.3,.88,n.y);
    frost=smoothstep(.27,.84,cap*(.375+.69*stain+.22*original.r+.061*fine)+.17*original.r);
    col=mix(vec3(.022,.027,.039)+ceramic*.52+original*.18,powder*(.82+.54*ceramic.g),frost);
    relief=.105*ceramic.g+.035*original.g+.096*frost+.008*fine;
    glow+=vec3(1.,.31,.055)*field.g*.096*(1.-cap);
  #endif
  #ifdef WINDOW
    vec2 panel=vec2(fract(vMapUv.x*2.),(town.y-7.84)*.473);
    float border=smoothstep(.04,.073,min(panel.x,1.-panel.x))*smoothstep(0.,.05,min(panel.y,1.-panel.y));
    vec3 lattice=texture2D(paper,panel).rgb;
    col=texture2D(wood,uv*.31).rgb*vec3(.81,.57,.4)*(.46+original.r);
    float fire=.43+.26*sin(floor(vMapUv.x*2.)*13.17)+.7*stain;
    glow=border*lattice*vec3(1.,.52,.14)*fire;
    col=mix(col,lattice*.086,border);
    relief=.066*original.r+.02*fine;
  #endif
  #ifdef GATE
    vec3 timber=texture2D(wood,uv.yx*.17).rgb;
    float plank=abs(fract(uv.x*1.06)-.5);
    col=(timber*.65+original*.39)*vec3(1.,.61,.46)*(.36+.64*smoothstep(.0,.026,plank));
    relief=.068*timber.r+.041*smoothstep(.0,.016,plank);
  #endif
  #ifdef WOOD
    col=mix(original,texture2D(wood,uv*.37).rgb,.27)*(.59+fine);
    frost=smoothstep(.48,.9,n.y)*smoothstep(.31,.77,stain+.38*original.r);
    col=mix(col,powder,frost);
    relief+=.065*original.g;
  #endif
  #ifdef PILLAR
    vec3 grey=texture2D(slate,uv*.21).rgb;
    col=mix(original*.55,grey.rrr,.53)*(.62+fine)*vec3(.86,.91,.97);
    float tie=1.-smoothstep(.045,.084,min(abs(town.y-1.24),abs(town.y-8.36)));
    col=mix(col,vec3(.26,.107,.025)*(.49+fine),tie);
    relief+=.083*original.r;
    glow=field.g*vec3(1.,.33,.096)*(.075+.82*col.r);
  #endif
  diffuseColor.rgb=col;
`;
const bump=`
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 r1=cross(dy,normal),r2=cross(normal,dx);
  float det=dot(dx,r1);
  normal=normalize(max(abs(det),1e-8)*normal-sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2));
  roughnessFactor=gloss;
`;

export function winterMaterials(model,assets,plan){
  const materials=model.children[0].material;
  for(const [i,old] of materials.entries()){
    if(!old.map)continue;
    const name=model.userData.shaderTextures[i],kind=surface(name);
    const mat=new THREE.MeshStandardMaterial({map:old.map,side:old.side,roughness:.87});
    mat.name='炽雪城 · '+name;
    mat.defines={[kind]:1};
    if(/^sn04(23|27|28)\.jpg$/.test(name))mat.defines.INN=1;
    mat.map.anisotropy=assets.grain.anisotropy;
    mat.onBeforeCompile=shader=>{
      for(const key of ['grain','paver','slate','tiles','bricks','wood','paper'])shader.uniforms[key]={value:assets[key]};
      shader.uniforms.plan={value:plan};
      shader.vertexShader='varying vec3 town;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n town=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 town;uniform sampler2D plan,grain,paver,slate,tiles,bricks,wood,paper;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',albedo)
        .replace('#include <normal_fragment_maps>',bump)
        .replace('#include <opaque_fragment>',`
          outgoingLight+=glow;
          float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
          outgoingLight+=vec3(.084,.123,.184)*rim*(1.-gloss*.9);
          #include <opaque_fragment>
        `);
    };
    materials[i]=mat;
    old.dispose();
  }
}
