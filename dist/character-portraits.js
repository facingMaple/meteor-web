import {NATIVE_WEAPONS,NATIVE_GUARD_REACTIONS} from './native-combat.js';

// Facial colour is defined in the model's bind coordinates, so features follow
// the skinned surface and stay put when the fighter or camera turns.
const common = `
varying vec3 facePoint;
float spot(vec2 p,vec2 radii){
  vec2 t=p/radii;
  return exp(-dot(t,t));
}
float ink(float distanceToEdge,float width){
  return 1.-smoothstep(-width,width,distanceToEdge);
}
float lineWidth(vec2 p){
  return clamp(.63*max(length(dFdx(p)),length(dFdy(p))),.001,.095);
}
// Brown iris with a warm stroma, softer pupil boundary and a single
// small reflected window. Fade the fibre detail before it can shimmer.
vec3 eyeColour(vec2 uv,float pixel){
  float r=length(uv);
  vec2 dir=uv/max(.02,r);
  float angle=atan(dir.y,dir.x+.001);
  float fibres=.095*sin(23.*angle+r*5.)+.062*sin(39.*angle-r*6.)+.065*cos(51.*angle+r*4.);
  float band=smoothstep(.31,.61,r)*(1.-smoothstep(.76,.95,r));
  float lower=1.-smoothstep(-.85,.28,uv.y);
  vec3 brown=mix(vec3(.047,.015,.010),vec3(.293,.084,.039),lower);
  brown*=1.+band*(.17+fibres*(1.-smoothstep(.025,.115,pixel)));
  brown=mix(brown,vec3(.022,.010,.009),smoothstep(.75,.99,r)*.89);
  brown=mix(brown,vec3(.013,.006,.006),ink(r-.365,.111+pixel));
  brown*=1.-.36*smoothstep(-.28,.22,uv.y);
  brown+=vec3(.135,.122,.110)*spot(uv-vec2(-.31,.19),vec2(.272,.193));
  brown+=vec3(.76,.72,.71)*spot(uv-vec2(-.275,.164),vec2(.090,.106)+pixel*.29);
  brown+=vec3(.094,.087,.078)*spot(uv-vec2(.55,.063),vec2(.086,.145)+pixel*.21);
  brown+=vec3(.12,.104,.084)*spot(uv-vec2(.41,-.309),vec2(.046,.065)+pixel*.18);
  return brown;
}
`;

const tideColour = `
  float px=lineWidth(facePoint.xz);
  float x=abs(facePoint.x),h=facePoint.z;
  float portraitWeight=smoothstep(.91,1.54,-facePoint.y);
  // Remove the baked yellow spotlight on the nose and around the mouth.
  // Preserve the blush, brow line, lashes and the edges of the hairline.
  float zone=1.-smoothstep(.88,1.25,length(vec2(x/.66,(h-34.80)/.846)));
  vec3 base=vec3(.979,.722,.638);
  base*=1.-.083*spot(vec2(x-.156,h-35.108),vec2(.088,.272));
  base=mix(base,vec3(.982,.445,.417),.57*spot(vec2(x-.84,h-35.026),vec2(.467,.276)));
  base+=vec3(.058,.053,.041)*spot(vec2(x,h-35.103),vec2(.087,.264));
  base+=vec3(.113,.103,.091)*spot(vec2(x,h-34.991),vec2(.067,.046));
  base=mix(base,vec3(.693,.301,.213),.40*spot(vec2(x,h-34.856),vec2(.143,.046)));
  base=mix(base,vec3(.312,.091,.068),.40*spot(vec2(x-.088,h-34.871-.18*(x-.088)),vec2(.038,.018+px*.41)));
  float lip=h-34.354-.061*pow(min(1.,x/.334),2.);
  base*=1.-.055*spot(vec2(x,lip+.139),vec2(.232,.051));
  base=mix(base,vec3(.921,.285,.298),.68*spot(vec2(x,lip+.008),vec2(.30,.061)));
  base=mix(base,vec3(.791,.221,.249),.56*spot(vec2(x-.082,lip-.032),vec2(.146,.039)));
  base+=vec3(.16,.14,.132)*spot(vec2(x,lip+.043),vec2(.103,.014));
  base=mix(base,vec3(.321,.065,.096),ink(abs(lip)-.011,px+.004)*ink(x-.327,px+.019));
  diffuseColor.rgb=mix(diffuseColor.rgb,base,zone);
  // A faint warm shadow at the lower margin anchors the eye to the cheek.
  float lid=spot(vec2(x-.836,h-35.286-.44*(x-.836)*(x-.836)),vec2(.266,.039));
  diffuseColor.rgb*=1.-vec3(.07,.107,.121)*lid;
`;

// A single clock and gaze target per face. Use a private sequence so cosmetic
// changes never consume game randomness or synchronise two fighters.
export function createDoujieEyes(seed){
  const value=new Float32Array(3); // native x, z displacement and lid closure
  function random(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  function ease(x){x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);}
  let time,blink,speed,shift,shiftStart,duration,x,z,tx,tz;
  function reset(){
    time=x=z=tx=tz=0;
    value.fill(0);
    speed=.91+.18*random();
    blink=1.65+2.4*random();
    shift=.55+.84*random();
    duration=0;
  }
  function update(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    time+=Math.min(dt,.1);
    const phase=(time-blink)/speed;
    // Faster downstroke, short contact, slower opening.
    value[2]=ease(phase/.083)*(1-ease((phase-.109)/.148));
    if(phase>=.257){
      blink=time+2.65+random()*3.15;
      speed=.91+.18*random();
    }
    if(time>=shift&&value[2]===0){
      x=tx;z=tz;
      const center=random()<.34;
      tx=center?0:(random()-.5)*.030;
      tz=center?0:(random()-.56)*.014;
      shiftStart=time;
      shift=time+1.05+random()*1.63;
      duration=.08+random()*.055;
    }
    const t=duration?ease((time-shiftStart)/duration):0;
    value[0]=x+(tx-x)*t;
    value[1]=z+(tz-z)*t;
  }
  reset();
  return {value,update,reset};
}

// Upper/lower lash margins fitted to the scan in its Z-up bind pose.
// The lids roll over the cornea before the head's bone transform.
const doujieBlink = `
  float side=sign(position.x);
  float d=position.y+.020*side;
  float h=position.z-36.;
  float t=(abs(position.x)-.728-.010*side)/.34;
  if(t> -1.15 && t<1.39 && abs(h)<.47 && d< -1.39 && d> -2.12){
    float edge=smoothstep(-2.12,-2.045,d)*smoothstep(-1.15,-.96,t)*(1.-smoothstep(1.02,1.39,t));
    if(side<0.)edge*=smoothstep(-.024,.024,position.y+2.15-1.8*max(0.,abs(position.x)-.86));
    t=clamp(t,-1.,1.06);
    float upper=.0845+t*(.0207+t*(-.1872+t*(.0317+.027*t)))+side*(.0017+.0033*t);
    float lower=-.1459+t*(.0212+t*(.1039+t*(.0363-.038*t)))+side*(.0009-.0017*t);
    float gap=max(0.,upper-lower);
    float topDepth=-1.925+t*(.107+t*(.21+.04*t));
    float bottomDepth=-1.856+t*(.049+t*(.271+t*(.067-.109*t)));
    float top=smoothstep(-.070,-.011,h-upper)*(1.-smoothstep(.105,.34,h-upper))
              *(1.-smoothstep(topDepth+.036,topDepth+.095,d));
    float bottom=(1.-smoothstep(lower-.012,lower+.033,h))*smoothstep(-.17,-.032,h-lower)
                 *(1.-smoothstep(bottomDepth+.02,bottomDepth+.085,d));
    float blink=eyeMotion.z*edge;
    float seal=-.122+t*(.042+t*(.05+.012*t));
    float outer=smoothstep(.08,.88,t);
    float roll=1.-smoothstep(.129,.235,h-upper);
    float closeZ=seal-.019-.020*outer-.54*(h-upper)*roll;
    transformed.z+=blink*(top*(closeZ-upper)+bottom*.128*gap);
    float closeY=bottomDepth-.035+mix(.36,.17,outer)*(d-topDepth);
    transformed.y+=blink*top*roll*(closeY-d-.043*(1.-blink));
    // Small conjugate eye rotations, tapered into the fixed corners.
    vec2 offset=position.xz-vec2(.700*side+.008,35.985);
    float globe=edge*(1.-max(top,bottom))*(1.-smoothstep(.132,.267,length(offset)));
    transformed.xz+=eyeMotion.xy*globe;
    transformed.y+=dot(offset,eyeMotion.xy)*2.7*globe;
  }
`;

// The scan has a single atlas, including the hair in front of the left eye.
// Work in bind space so the corneal reflection never slides onto the fringe.
const portraitView = `
  #include <project_vertex>
  mat3 headAxes=mat3(modelViewMatrix);
  #ifdef USE_SKINNING
    headAxes*=mat3(skinMatrix);
  #endif
  vec3 toEye=isOrthographic?vec3(0.,0.,1.):-normalize(mvPosition.xyz);
  faceView=toEye*mat3(normalize(headAxes[0]),normalize(headAxes[1]),normalize(headAxes[2]));
`;

const doujieLight = `
  vec3 dye=diffuseColor.rgb;
  float depth=facePoint.y+.020*sign(facePoint.x);
  vec2 eye=facePoint.xz-vec2(.700*sign(facePoint.x)+.008,35.985);
  float surface=smoothstep(-1.953,-1.885,depth)*(1.-smoothstep(-1.68,-1.55,depth));
  float iris=surface*(1.-smoothstep(.125,.159,length(eye)));
  float lids=spot(eye,vec2(.383,.229))*smoothstep(-2.13,-2.04,depth)*(1.-smoothstep(-1.53,-1.43,depth));
  float skin=smoothstep(.08,.47,dye.r);
  float lips=spot(facePoint.xz-vec2(.0,34.52),vec2(.53,.21))*smoothstep(1.65,1.91,-depth);
  // Bounce some of the atlas colour into the cold shadow, retaining the key
  // light's direction. Fade this out where the scene has no indirect light.
  float bounce=smoothstep(.005,.12,reflectedLight.indirectDiffuse.r/max(dye.r,.001));
  float fill=mix(.135,.475,skin);
  fill=mix(fill,.48,lips);
  fill=mix(fill,.65,lids);
  fill=mix(fill,.75,iris);
  float neck=1.-smoothstep(33.32,34.27,facePoint.z);
  float up=inverseTransformDirection(normal,viewMatrix).y;
  float wrap=.82+.23*up+.115*max(0.,normal.z)-.24*neck;
  vec3 bounceColour=dye*vec3(1.,.977,.964)*mix(wrap,1.,max(lids,iris));
  outgoingLight=mix(outgoingLight,bounceColour,fill*bounce);

  // Keep the original brown iris and pupil. Soften the reflected window at
  // distance and fade it out when the iris becomes smaller than a few pixels.
  float pixel=lineWidth(eye);
  float reflected=iris*bounce*smoothstep(.04,.67,-faceView.y)*(1.-smoothstep(.006,.043,pixel))
                  *(1.-smoothstep(.22,.50,eyeMotion.z));
  if(reflected>0.){
    vec2 windowCoord=eye-.052*faceView.xz;
    vec2 glint=windowCoord-vec2(-.044,.033);
    vec3 reflection=vec3(.044,.058,.072)*spot(glint,vec2(.059,.028));
    reflection+=vec3(.69,.72,.73)*spot(glint,vec2(.012,.010)+.24*pixel);
    reflection+=vec3(.105,.091,.075)*spot(windowCoord-vec2(.065,-.050),vec2(.009,.007)+.18*pixel);
    outgoingLight+=reflection*reflected;
  }
  #include <opaque_fragment>
`;

// Doubao shares her face material with both arms. The collar separates the
// regions in bind space even when the hands are raised above the head.
const doubaoLight = `
  if(facePoint.z>31.){
    vec3 dye=diffuseColor.rgb;
    vec2 p=vec2(abs(facePoint.x-.045),facePoint.z);
    float front=smoothstep(.98,1.58,-facePoint.y);
    float eye=front*spot(p-vec2(.91,35.32),vec2(.59,.405));
    float nose=front*spot(p-vec2(0.,34.57),vec2(.34,.31));
    float lips=front*spot(p-vec2(0.,34.00),vec2(.74,.26));
    float neck=1.-smoothstep(32.21,33.58,p.y);
    // The white collar curves up behind the neck. Match the unfilled
    // skin at the fabric boundary before easing into the face lighting.
    float collar=32.15+.43*smoothstep(-.72,.10,facePoint.y);
    float coverage=smoothstep(collar,collar+.92,p.y);
    float ambient=smoothstep(.005,.14,reflectedLight.indirectDiffuse.r/max(.001,dye.r));
    float up=inverseTransformDirection(normal,viewMatrix).y;
    float wrap=.83+.14*up+.115*max(0.,normal.z)-.20*neck;
    float shade=1.-smoothstep(.48,1.24,outgoingLight.r/max(.001,dye.r));
    // Keep the painted highlights in the amber irises and the smile line.
    float fill=mix(.33,.56,smoothstep(.10,.55,dye.r));
    fill=mix(fill,.78,eye)+.115*nose+.09*lips;
    vec3 bounce=dye*vec3(1.,.996,.985)*mix(wrap,1.,eye);
    float sclera=eye*smoothstep(.60,.91,min(dye.g,dye.b));
    bounce*=1.-.16*sclera;
    outgoingLight=mix(outgoingLight,bounce,coverage*ambient*fill*mix(.30,1.,shade));
  }
  #include <opaque_fragment>
`;

// Measurements are in each fitted head's bind space. Hair and beard use
// their own material, so the skin fill doesn't wash out individual strands.
const robePortraits=new Map([
  ['liuxuanche',  {axis:'-.043',eyeX:'.620',eyeZ:'36.646',fill:'.64',brow:'.253',rim:1}],
  ['liuhengzhi',  {axis:'.060', eyeX:'.670',eyeZ:'36.43', fill:'.61',brow:'.290',rim:.55}],
  ['cizhaoyiseng',{axis:'0.',   eyeX:'.760',eyeZ:'36.82', fill:'.49',brow:'.550',rim:0}]
]);
const robeLight=({axis,eyeX,eyeZ,fill,brow,rim})=>`
  vec3 dye=diffuseColor.rgb;
  vec2 p=vec2(facePoint.x-(${axis}),facePoint.z);
  vec2 eye=vec2(abs(p.x)-${eyeX},p.y-${eyeZ});
  float front=smoothstep(.83,1.37,-facePoint.y);
  float orbit=front*spot(eye,vec2(.47,.28));
  float brow=front*spot(vec2(eye.x+.10,eye.y-${brow}-.23*eye.x),vec2(.42,.126));
  float lid=front*spot(eye,vec2(.53,.168));
  float skin=smoothstep(.11,.51,dye.r);
  float neck=1.-smoothstep(33.68,34.96,p.y);

  // Like Doujie, bounce warm atlas colour into the shaded side. The
  // environment controls the fill, so the face can still go dark at night.
  float ambient=smoothstep(.005,.14,reflectedLight.indirectDiffuse.r/max(.001,dye.r));
  float up=inverseTransformDirection(normal,viewMatrix).y;
  float wrap=.85+.16*up+.105*max(0.,normal.z)-.18*neck;
  float shadow=1.-smoothstep(.49,1.28,outgoingLight.r/max(.001,dye.r));
  float fill=mix(.37,${fill},skin)+.13*orbit;
  fill=mix(fill,.80,lid);
  fill*=mix(.29,1.,shadow);
  // Preserve the scanned iris colour, with separate lid correction for
  // the two heads that have painted shadows around the eyes.
  vec3 bounce=dye*vec3(1.,.966,.927)*mix(wrap,1.,lid);
  bounce+=vec3(.095,.067,.057)*brow*(1.-skin)*${rim.toFixed(2)};
  float red=smoothstep(.021,.16,dye.r-dye.g)*(1.-smoothstep(.155,.46,dye.g));
  float rim=front*spot(eye+vec2(0.,.052),vec2(.52,.126));
  bounce*=1.-.12*lid;
  bounce=mix(bounce,vec3(.46,.289,.267),(.31*lid+.54*rim)*red*${rim.toFixed(2)});
  outgoingLight=mix(outgoingLight,bounce,fill*ambient);
  // A small catchlight follows the viewing angle and fades at gameplay distance.
  float px=lineWidth(eye);
  float glint=ambient*front*smoothstep(.20,.77,-faceView.y)*(1.-smoothstep(.008,.045,px));
  vec2 lens=p-vec2(${eyeX}*sign(p.x),${eyeZ})-.041*faceView.xz;
  outgoingLight+=vec3(.49,.52,.55)*glint*spot(lens-vec2(-.032,.024),vec2(.014,.012)+.20*px);
  #include <opaque_fragment>
`;

export function configurePortrait(material,profile){
  // The original Liuxi overlay sits in front of the sclera. Drawing both
  // surfaces would double the iris when viewed at a grazing angle.
  if(profile==='liuxi-overlay'){material.visible=false;return;}
  const iris=profile==='liuxi-iris';
  const doujie=profile==='doujie-new';
  const doubao=profile==='doubao';
  const robe=robePortraits.get(profile);
  if(!doujie&&!doubao&&!robe&&!iris&&profile!=='liuxi'&&profile!=='liuxi-neck')return;
  const eyes=doujie?createDoujieEyes(Math.imul(material.id,2654435761)):null;
  const configure=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':portrait-'+profile;
  if(!doubao&&profile!=='liuxi-neck'){material.roughness=.77;if(material.isMeshPhysicalMaterial)material.specularIntensity=.145;}
  material.onBeforeCompile=(shader,renderer)=>{
    configure.call(material,shader,renderer);
    shader.vertexShader='varying vec3 facePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfacePoint=position;');
    let fragment=common+shader.fragmentShader;
    if(doubao){
      shader.fragmentShader=fragment.replace('#include <opaque_fragment>',doubaoLight);
      return;
    }
    if(robe){
      const view='varying vec3 faceView;\n';
      shader.vertexShader=view+shader.vertexShader.replace('#include <project_vertex>',portraitView);
      shader.fragmentShader=view+fragment.replace('#include <opaque_fragment>',robeLight(robe));
      return;
    }
    if(doujie){
      shader.uniforms.eyeMotion=eyes;
      const varying='varying vec3 faceView;\nuniform vec3 eyeMotion;\n';
      shader.vertexShader=varying+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+doujieBlink)
        .replace('#include <project_vertex>',portraitView);
      shader.fragmentShader=varying+fragment.replace('#include <color_fragment>',`
        // Lift the dark atlas seam just under the left nostril to the local skin tone.
        float seam=spot(facePoint.xz-vec2(-.088,34.855),vec2(.044,.088))*smoothstep(1.86,1.98,-facePoint.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,max(diffuseColor.rgb,vec3(.697,.398,.303)),seam);
      `).replace('#include <opaque_fragment>',doujieLight);
      return;
    }
    if(iris){
      fragment=fragment.replace('#include <color_fragment>',`
        // Draw the entire eye on the fitted surface, down to the curved lid.
        vec2 eyeCoord=(facePoint.xz-vec2(sign(facePoint.x)*.815,35.484))/vec2(.193,.194);
        float px=lineWidth(eyeCoord);
        vec3 sclera=mix(vec3(.877,.801,.738),vec3(.384,.279,.251),smoothstep(-.41,.49,eyeCoord.y));
        sclera*=1.-.18*smoothstep(.72,1.78,abs(eyeCoord.x));
        vec3 detail=eyeColour(eyeCoord,px);
        diffuseColor.rgb=mix(sclera,detail,ink(length(eyeCoord)-1.,px+.041));
        float portraitWeight=1.;
      `);
    }else if(profile==='liuxi-neck'){
      fragment=fragment.replace('#include <color_fragment>',`
        float portraitWeight=smoothstep(33.14,33.78,facePoint.z)*smoothstep(.94,1.48,-facePoint.y)*(1.-smoothstep(34.12,34.59,facePoint.z));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.958,.694,.631),portraitWeight);
      `);
    }else{
      fragment=fragment.replace('#include <color_fragment>',tideColour);
    }
    shader.fragmentShader=fragment.replace('#include <lights_physical_fragment>',`
      roughnessFactor=mix(roughnessFactor,.78,portraitWeight);
      totalEmissiveRadiance+=diffuseColor.rgb*portraitWeight*${iris?'.37':'.32'};
      diffuseColor.rgb*=1.-portraitWeight*${iris?'.39':'.346'};
      #include <lights_physical_fragment>
    `);
  };
  return eyes;
}

// A pose can be driven directly by the lobby, a replay or a remote fighter.
// Read the sampled clip, not the last local combat command.
const yanClips=new WeakMap();
function lengyanClips(poses){
  if(yanClips.has(poses))return yanClips.get(poses);
  const ready=new Set([0,...Object.values(NATIVE_WEAPONS).flatMap(w=>
    [w.stance,...Object.values(w.modes??{}).map(m=>m.stance)])]);
  const guarding=new Set([...Object.values(NATIVE_WEAPONS).map(w=>w.guard),
                          ...Object.values(NATIVE_GUARD_REACTIONS).flat()]);
  const clips=[];
  for(const p of poses.values()){
    if(!p.valid)continue;
    const mode=guarding.has(p.id)||p.attacks.length?2:ready.has(p.id)?1:0;
    if(!mode)continue;
    const frames=clips[p.source]??=[];
    for(let i=p.start;i<=p.end;i++)frames[i]=Math.max(frames[i]??0,mode);
  }
  yanClips.set(poses,clips);
  return clips;
}

function lengyanMotion(seed,poses){
  const clips=lengyanClips(poses);
  const clock=createDoujieEyes(seed);
  const value=new Float32Array(3); // closure, smile, concentration
  let waiting,smileTime;
  function delay(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  function reset(){
    clock.reset();
    value.fill(0);
    waiting=1.1+delay()*1.2;
    smileTime=0;
  }
  function update(dt,source,frame){
    if(!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(.1,dt);
    clock.update(dt);
    value[0]=clock.value[2];
    const mode=clips[source]?.[Math.floor(frame)]??0;
    const focus=mode===2;
    value[2]+=((focus?1:0)-value[2])*(1-Math.exp(-dt/(focus ? .105 : .24)));
    if(mode!==1){
      smileTime=0;
      waiting=Math.max(waiting,1.15);
    }else if((waiting-=dt)<=0){
      smileTime+=dt;
      if(smileTime>=2.15){smileTime=0;waiting=4+3.4*delay();}
    }
    const smile=Math.sin(Math.PI*smileTime/2.15)**2;
    value[1]+=(smile-value[1])*(1-Math.exp(-dt/.09));
  }
  reset();
  return {value,update,reset};
}

// Fitted to the repaired head in bind space. Its cornea, eyelids and
// lashes share one surface. Roll the upper lid in front of the fixed iris.
const lengyanDeform=`
  float x=position.x-.019, u=abs(x), z=position.z, y=position.y;
  if(y<-.93 && u<1.37 && z>34.34 && z<37.07){
    float smile=yanExpression.y, focus=yanExpression.z;
    if(z>35.73 && u>.27){
      float d=clamp(u-.8,-.42,.39);
      float high=36.390+.028*d-.73*d*d-5.18*d*d*d*d;
      float low=36.095+.033*d+1.024*d*d+2.11*d*d*d;
      float gap=max(0.,high-low);
      float depth=y-(-1.499+d*(.331+d*(.941+1.123*d)));
      float edge=smoothstep(.31,.407,u)*(1.-smoothstep(1.08,1.255,u))
                *smoothstep(-.239,-.186,depth);
      float upper=smoothstep(-.049,-.009,z-high)*(1.-smoothstep(.066,.255,z-high));
      float lower=(1.-smoothstep(.003,.036,z-low))*smoothstep(-.18,-.055,z-low);
      float blink=yanExpression.x;
      float down=blink+(1.-blink)*(.056*focus+.025*smile);
      float up=blink+(1.-blink)*(.29*smile+.22*focus);
      transformed.z+=edge*gap*(.126*up*lower-.957*down*upper);
      transformed.y-=edge*upper*down*(.029+.048*(1.-down));
      // Keep the fringe still while drawing the inner brow slightly in.
      float browDepth=y-(-1.753+.46*d+.52*d*d);
      float brow=1.-smoothstep(.078,.202,abs(z-(36.735+.12*d-.40*d*d)));
      brow*=smoothstep(.27,.42,u)*(1.-smoothstep(.64,1.01,u))*smoothstep(-.06,-.014,browDepth);
      transformed.z+=brow*(.014*smile-.056*focus);
      transformed.x-=sign(x)*brow*.022*focus;
    }
    if(z<36.12){
      float cheek=(1.-smoothstep(.24,.64,abs(u-.725)))*(1.-smoothstep(.02,.36,abs(z-35.76)));
      transformed.z+=.028*smile*cheek*smoothstep(-1.81,-1.59,y);
      float lip=1.-smoothstep(.119,.412,abs(z-34.83));
      float corner=lip*smoothstep(.04,.394,u)*(1.-smoothstep(.409,.78,u));
      transformed.z+=corner*(.074*smile-.017*focus);
      transformed.x+=corner*sign(x)*(.031*smile-.009*focus);
      transformed.y+=corner*.024*smile;
    }
  }
`;

// The fringe shares the head atlas. Limit warm fill to the face, fading
// across the jaw. Strong direct light should keep its original highlights.
const lengyanSurface=`
  vec3 dye=diffuseColor.rgb;
  float u=abs(facePoint.x-.019);
  float skin=smoothstep(.085,.47,dye.r);
  float face=smoothstep(33.99,34.67,facePoint.z)*(1.-smoothstep(37.50,38.15,facePoint.z))
             *smoothstep(-.46,1.12,-facePoint.y)*(1.-smoothstep(1.51,2.04,u));
  roughnessFactor=mix(roughnessFactor,.74,face*skin);
  #include <lights_physical_fragment>
  material.specularColor*=1.-.52*face*skin;
`;

const lengyanLight=`
  vec2 eye=facePoint.xz-vec2(.019+.733*sign(facePoint.x-.019),36.267);
  float d=clamp(u-.8,-.42,.39);
  float depth=facePoint.y-(-1.499+d*(.331+d*(.941+1.123*d)));
  float lids=spot(eye,vec2(.427,.255))*smoothstep(-.24,-.18,depth);
  float iris=(1.-smoothstep(.139,.186,length(eye)))*smoothstep(-.105,-.046,depth)
             *(1.-smoothstep(.083,.16,depth));
  float ambient=smoothstep(.005,.12,reflectedLight.indirectDiffuse.r/max(.001,dye.r));
  float shadow=1.-smoothstep(.60,1.27,outgoingLight.r/max(.001,dye.r));
  float up=inverseTransformDirection(normal,viewMatrix).y;
  float wrap=.79+.26*up+.18*max(0.,normal.z);
  float fill=mix(.055,.50,skin);
  fill=mix(fill,.70,lids);
  fill=mix(fill,.78,iris);
  vec3 bounce=dye*vec3(1.,.957,.917)*mix(wrap,1.,max(lids,iris));
  outgoingLight=mix(outgoingLight,bounce,face*ambient*fill*shadow);

  // Keep the reflection on the fixed cornea, including during a half blink.
  float pixel=lineWidth(eye);
  float reflected=iris*ambient*smoothstep(.14,.69,-faceView.y)
                  *(1.-smoothstep(.009,.051,pixel))*(1.-smoothstep(.16,.46,yanExpression.x));
  if(reflected>0.){
    vec2 lens=eye-.054*faceView.xz;
    vec2 glint=lens-vec2(-.050,.031);
    vec3 reflection=vec3(.052,.064,.081)*spot(glint,vec2(.054,.026));
    reflection+=vec3(.72,.743,.765)*spot(glint,vec2(.014,.012)+.23*pixel);
    reflection+=vec3(.093,.081,.073)*spot(lens-vec2(.071,-.064),vec2(.011,.009)+.16*pixel);
    outgoingLight+=reflection*reflected;
  }
  #include <opaque_fragment>
`;

export function configureLengyanFace(material,poses){
  const motion=lengyanMotion(Math.imul(material.id,2654435761),poses);
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':lengyan-expression';
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.uniforms.yanExpression=motion;
    const varying='uniform vec3 yanExpression;\nvarying vec3 faceView;\n';
    shader.vertexShader=varying+'varying vec3 facePoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nfacePoint=position;\n'+lengyanDeform)
      .replace('#include <project_vertex>',portraitView);
    shader.fragmentShader=varying+common+shader.fragmentShader
      .replace('#include <lights_physical_fragment>',lengyanSurface)
      .replace('#include <opaque_fragment>',lengyanLight);
  };
  return motion;
}
