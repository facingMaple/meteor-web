import * as T from './vendor/three.module.js';

// The native map overlays cut-out strips of worn road on nine terrain tiles.
// All layers sample the same wind field in metres to keep the seams aligned.
function surface(name){
  if(name==='dimian.jpg')return 'DUNE';
  if(/^(dust|dimianfix)/.test(name))return 'TRACK';
  if(name==='water.jpg')return 'OASIS';
  if(/^(hyshugan|hydleaf)/.test(name))return 'TRUNK';
  if(name==='glass.tga')return 'REEDS';
  if(/^(hyleaf|leaf|hyzhi|dzhi)/.test(name))return 'POPLAR';
  if(name==='store.jpg')return 'YARDANG';
  if(/^(walla|wall)\./.test(name))return 'RAMPART';
  if(name==='wallt.jpg')return 'PANTILES';
  if(name.startsWith('build'))return 'ADOBE';
  if(/^(god|tai|drawonwall)/.test(name))return 'GROTTO';
  if(/^(weilan|boxb|zabroken|tuiche|sn3door)/.test(name))return 'OAK';
  return 'MARKET';
}
const declarations=`
  varying vec3 site;
  uniform sampler2D reliefMap, sandMap, rockMap, grainMap, oakMap, barkMap, tileMap;
  uniform float breeze;
`;
const albedo=`
  vec4 motif=texture2D(map,vMapUv);
  diffuseColor.a*=motif.a;
  vec3 base=motif.rgb,glow=vec3(0.);
  float reliefHeight=0.;
  vec3 faceDir=normalize(cross(dFdx(site),dFdy(site)));
  vec2 plane=abs(faceDir.y)>.68?site.xz:vec2(abs(faceDir.x)>.71?site.z:site.x,site.y);
  float distEye=length(vViewPosition);
  #if defined(MS_DUNE) || defined(MS_TRACK)
    vec2 p=site.xz;
    vec3 field=texture2D(reliefMap,p/768.+.5).rgb;
    float beach=texture2D(grainMap,p*.018).r;
    float grit=texture2D(rockMap,p*.37).g;
    float fleck=texture2D(grainMap,p*2.39).r;
    vec2 drift=vec2(.95*p.x+.31*p.y,-.31*p.x+.95*p.y);
    drift.y+=.34*sin(.59*drift.x+.29*drift.y)+.6*sin(.32*drift.y)+.08*sin(1.6*drift.x);
    vec2 s=drift/5.45;
    float ridge=texture2D(sandMap,s).g;
    float wind=texture2D(sandMap,s*1.59+vec2(.52,.19)).g;
    float curl=mix(ridge,wind,smoothstep(.12,.52,beach));
    float patchiness=smoothstep(.04,.56,beach+.08*sin(p.y*.41));
    float track=0.;
    #ifdef MS_TRACK
      // Keep the original boundaries and stones, soften the repeating dirt.
      track=clamp(.58+.72*grit-.31*motif.g,.32,.95);
    #endif
    vec3 sand=mix(vec3(.72,.414,.195),vec3(.91,.628,.351),patchiness);
    sand*=.71+.83*curl;
    vec3 path=vec3(.37,.208,.108)*(.32+grit*1.06+motif.g*1.48);
    base=mix(sand,path,track)*(.87+fleck*.38);
    float relief=mix(.054*curl,.037*grit+.013*motif.g,track);
    reliefHeight=(relief+.002*fleck)*(1.-smoothstep(18.,77.,distEye));
    // Ground the inn furniture, cart and cheval de frise in the sand.
    float footing=0.;
    if(p.x< -191. && p.y< -105.){
      vec2 local=p-vec2(-230.,-168.16);
      footing+=.46*exp(-dot(local*vec2(.13,.54),local*vec2(.13,.54)));
      local=p-vec2(-239.12,-167.12);
      footing+=.49*exp(-dot(local*vec2(.82,.47),local*vec2(.82,.47)));
      local=p-vec2(-236.,-147.28);
      footing+=.44*exp(-dot(local*vec2(.34,.51),local*vec2(.34,.51)));
      local=p-vec2(-233.,-130.16);
      footing+=.44*exp(-dot(local*vec2(.4,.49),local*vec2(.4,.49)));
      base*=1.-footing;
    }
    float occ=mix(field.r,1.,smoothstep(.4,2.8,abs(site.y-(field.b*63.75-32.))));
    base*=mix(.23,1.,occ*occ);
    #ifdef USE_SHADOWMAP
      base*=mix(1.,.65+.35*field.g,smoothstep(46.,77.,distEye));
    #else
      base*=mix(vec3(.47,.53,.64),vec3(1.),field.g);
    #endif
    // Thin saltation blowing along the local surface, not a screen overlay.
    float streak=texture2D(grainMap,(drift-vec2(1.7,.25)*breeze)*vec2(.046,.38)).r;
    float plume=smoothstep(.31,.7,streak)*smoothstep(.22,.58,beach)*(.55+.45*sin(p.y*.57-breeze));
    glow+=plume*vec3(.27,.149,.051);
    glow+=smoothstep(.68,.92,fleck)*vec3(.48,.32,.15)*field.g;
  #elif defined(MS_OASIS)
    vec2 a=site.xz*.14;
    float wave=texture2D(grainMap,a+vec2(.026,.012)*breeze).r;
    float swell=texture2D(grainMap,a*vec2(.7,2.2)-vec2(.04,.005)*breeze).r;
    float edge=1.-abs(dot(normalize(vViewPosition),mat3(viewMatrix)*vec3(0.,1.,0.)));
    base=mix(vec3(.023,.17,.174),vec3(.115,.37,.37),wave);
    glow=vec3(.47,.34,.205)*pow(edge,3.)+vec3(1.,.64,.24)*smoothstep(.97,1.44,wave+swell);
    reliefHeight=.105*wave+.06*swell;
  #elif defined(MS_REEDS)
    float straw=smoothstep(.03,.93,vMapUv.y);
    base=mix(vec3(.122,.072,.022),vec3(.72,.49,.168),straw)*(.53+motif.r*.77);
    glow=vec3(.074,.041,.008)*straw;
  #elif defined(MS_POPLAR)
    float variation=.5+.5*sin(site.z*.48+site.y*.6+site.x*.17);
    float pigment=dot(motif.rgb,vec3(.39,.53,.08));
    base=mix(vec3(.28,.072,.008),vec3(1.,.61,.068),clamp(pigment*1.35+.14*variation,0.,1.));
    float clump=texture2D(grainMap,site.xz*.28+site.y*.11).r;
    base=mix(vec3(.46,.092,.014),base,smoothstep(.06,.47,clump+.41*pigment));
    base*=.58+.35*smoothstep(.025,.39,pigment)+.38*clump;
    glow=base*(.12+.15*variation);
  #elif defined(MS_TRUNK)
    float striation=texture2D(barkMap,vMapUv*vec2(3.,1.7)).r;
    base=vec3(.31,.164,.084)*(.23+1.07*motif.r+1.72*striation);
    reliefHeight=.052*striation+.041*motif.r;
  #elif defined(MS_PANTILES)
    vec3 tile=texture2D(tileMap,plane*.26).rgb;
    base=vec3(.064,.096,.117)*(.37+tile.r*4.+motif.g*1.5);
    reliefHeight=tile.r*.14;
  #elif defined(MS_OAK)
    float wood=texture2D(oakMap,plane*vec2(.75,.22)).g;
    base=mix(motif.rgb*vec3(.93,.62,.43),vec3(.42,.183,.065)*(.23+wood*2.),.33);
    reliefHeight=.039*wood+.015*motif.g;
  #else
    float crag=texture2D(rockMap,plane/6.).r;
    float fine=texture2D(grainMap,plane*.73).r;
    float crust=texture2D(grainMap,plane*.14).r;
    float pit=.62*crag+.38*fine;
    #ifdef MS_YARDANG
      float vein=sin(site.y*4.6+crust*3.1+site.z*.22+site.x*.37);
      base=vec3(.51,.241,.099)*(.22+pit*1.6+.53*motif.r+.068*vein);
      reliefHeight=.23*crag+.055*fine+.014*vein;
    #elif defined(MS_RAMPART)
      float course=site.y*1.72+crust*.083+.044*sin(plane.x*1.33);
      float joinLine=smoothstep(.423,.5,abs(fract(course)-.5));
      float worn=smoothstep(.1,.48,crust-.38*crag+.08*motif.g);
      vec3 brick=mix(vec3(.38,.19,.091),vec3(.69,.407,.184),worn);
      base=brick*(.34+.93*pit+.52*motif.r-.115*joinLine);
      reliefHeight=.12*crag+.037*fine+.076*motif.r-.02*joinLine;
    #elif defined(MS_ADOBE)
      float plaster=smoothstep(.11,.4,motif.g)*smoothstep(.14,.39,motif.r);
      base=mix(motif.rgb*vec3(.72,.68,.57),vec3(.71,.434,.237)*(.41+motif.g),plaster);
      base*=.6+.86*pit+.18*crust;
      reliefHeight=.033*fine+.06*crag+.049*motif.g;
    #elif defined(MS_GROTTO)
      base=mix(motif.rgb,vec3(.52,.268,.124)*(.47+pit),.18)*(.72+.76*fine);
      reliefHeight=.078*crag+.048*motif.r+.012*fine;
      glow=vec3(.126,.044,.009)*smoothstep(.41,.86,motif.r);
    #else
      base*=.72+.73*fine;
      reliefHeight=.016*fine+.018*motif.g;
    #endif
  #endif
  diffuseColor.rgb=base;
`;
const relief=`
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 r1=cross(dy,normal),r2=cross(normal,dx);
  float det=dot(dx,r1);
  normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(dFdx(reliefHeight)*r1+dFdy(reliefHeight)*r2));
`;

function makeReeds(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  let seed=2853;
  const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
  for(let i=0;i<38;i++){
    const x=60+392*rand(),tip=30+rand()*271;
    const lean=29+(x-256)*.17+rand()*32,thickness=1.3+rand()*4.2;
    const value=105+Math.floor(145*rand());
    ctx.fillStyle='rgb('+value+',180,80)';
    ctx.beginPath();ctx.moveTo(x,512);
    ctx.quadraticCurveTo(x-lean*.16,tip+111,x+lean,tip);
    ctx.quadraticCurveTo(x+thickness,tip+88,x+thickness,512);
    ctx.fill();
    if(i%6===0){
      ctx.beginPath();ctx.ellipse(x+lean-4,tip+12,3,25,.32,0,Math.PI*2);ctx.fill();
    }
  }
  const t=new T.CanvasTexture(canvas);
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}

export function dressSurfaces(model,props,assets,clock,low){
  const bindings={breeze:clock};
  for(const name of ['relief','sand','rock','grain','oak','bark','tile'])bindings[name+'Map']={value:assets[name]};
  const seen=new Set(),shared=new Map();
  function dress(root){
    for(const mesh of root.children){
      if(!mesh.isMesh||!Array.isArray(mesh.material))continue;
      if(mesh.name==='sky'){mesh.visible=false;mesh.castShadow=false;}
      if(!mesh.visible)continue;
      const terrain=/^dim[ai]|^dust_|^waterA/.test(mesh.name);
      mesh.castShadow=!terrain;mesh.receiveShadow=true;
      if(seen.has(mesh.material))continue;
      seen.add(mesh.material);
      mesh.material.forEach((old,i)=>{
        if(!old.map)return;
        if(shared.has(old)){mesh.material[i]=shared.get(old);return;}
        const name=root.userData.shaderTextures[i],kind=surface(name);
        if(kind==='REEDS'&&typeof document!=='undefined'){
          old.map.dispose();old.map=makeReeds();
        }
        const overlay=kind==='TRACK'&&old.transparent;
        const m=new T.MeshStandardMaterial({map:old.map,side:old.side,alphaTest:old.alphaTest,
          transparent:overlay,depthWrite:!overlay,roughness:kind==='OASIS' ? .24 : .86});
        if(kind==='POPLAR')m.alphaTest=.47;
        if(kind==='REEDS')m.alphaTest=.42;
        m.name='鸣沙 · '+name;
        m.map.anisotropy=low?2:8;
        m.defines={['MS_'+kind]:1};
        if(overlay){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;}
        m.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,bindings);
          shader.vertexShader='varying vec3 site;uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            site=(modelMatrix*vec4(position,1.)).xyz;
            #ifdef MS_REEDS
              transformed.x+=uv.y*.17*sin(site.z*1.14+site.x*.37+breeze*2.5);
            #endif
            #ifdef MS_POPLAR
              transformed.x+=.086*sin(site.x*.93+site.y*1.22+breeze*1.91)+.033*cos(site.z*1.4+breeze*3.);
            #endif
          `);
          shader.fragmentShader=declarations+shader.fragmentShader
            .replace('#include <map_fragment>',albedo)
            .replace('#include <normal_fragment_maps>',relief)
            .replace('#include <opaque_fragment>','outgoingLight+=glow;\n#include <opaque_fragment>');
        };
        shared.set(old,m);mesh.material[i]=m;
        old.dispose();
      });
    }
  }
  dress(model);
  for(const o of props.instances.values())if(o.model.name!=='pdoor02')dress(o.model);
}
