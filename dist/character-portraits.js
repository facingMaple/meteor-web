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

export function configurePortrait(material,profile){
  // The original Liuxi overlay sits in front of the sclera. Drawing both
  // surfaces would double the iris when viewed at a grazing angle.
  if(profile==='liuxi-overlay'){material.visible=false;return;}
  const iris=profile==='liuxi-iris';
  if(!iris&&profile!=='liuxi'&&profile!=='liuxi-neck')return;
  const configure=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+':portrait-'+profile;
  if(profile!=='liuxi-neck'){material.roughness=.77;if(material.isMeshPhysicalMaterial)material.specularIntensity=.145;}
  material.onBeforeCompile=(shader,renderer)=>{
    configure.call(material,shader,renderer);
    shader.vertexShader='varying vec3 facePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfacePoint=position;');
    let fragment=common+shader.fragmentShader;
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
}
