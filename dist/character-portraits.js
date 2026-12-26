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
const doujieView = `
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

export function configurePortrait(material,profile){
  // The original Liuxi overlay sits in front of the sclera. Drawing both
  // surfaces would double the iris when viewed at a grazing angle.
  if(profile==='liuxi-overlay'){material.visible=false;return;}
  const iris=profile==='liuxi-iris';
  const doujie=profile==='doujie-new';
  if(!doujie&&!iris&&profile!=='liuxi'&&profile!=='liuxi-neck')return;
  const eyes=doujie?createDoujieEyes(Math.imul(material.id,2654435761)):null;
  const configure=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':portrait-'+profile;
  if(profile!=='liuxi-neck'){material.roughness=.77;if(material.isMeshPhysicalMaterial)material.specularIntensity=.145;}
  material.onBeforeCompile=(shader,renderer)=>{
    configure.call(material,shader,renderer);
    shader.vertexShader='varying vec3 facePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfacePoint=position;');
    let fragment=common+shader.fragmentShader;
    if(doujie){
      shader.uniforms.eyeMotion=eyes;
      const varying='varying vec3 faceView;\nuniform vec3 eyeMotion;\n';
      shader.vertexShader=varying+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+doujieBlink)
        .replace('#include <project_vertex>',doujieView);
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
