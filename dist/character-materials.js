import * as THREE from './vendor/three.module.js';

export function configureSourceMaterial(material,spec){
  if(spec.fabricProfile==='ruyan-wrap')return configureRuyanWrap(material);
  if(spec.hairFinish==='pearl'){
    material.customProgramCacheKey=()=> 'xingling-hair-pearl';
    material.onBeforeCompile=shader=>{
      addHairLighting(shader);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <color_fragment>',lockColor)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.23; diffuseColor.rgb*=.79;');
    };
    return;
  }
  if(spec.shadowSide==='front')material.shadowSide=THREE.FrontSide;
  if(spec.hairSurface){material.anisotropy=spec.anisotropy??.35;material.specularIntensity=.4;}
  else if(spec.skinSurface&&material.isMeshPhysicalMaterial){material.specularIntensity=.35;material.roughness=spec.roughnessMap?1:(spec.roughness??.6);}
  else if(spec.fabricSheen>0&&material.isMeshPhysicalMaterial){
    material.sheen=THREE.MathUtils.clamp(spec.fabricSheen,0,1);
    material.sheenRoughness=.68;
    material.sheenColor.setRGB(.68,.47,.52);
    material.specularIntensity=.38;
  }
  const tint=spec.vertexColorTint;
  const localTint=material.vertexColors&&Array.isArray(tint)&&tint.length===3&&tint.every(Number.isFinite);
  // One attribute can carry several independent Blender masks; the descriptor
  // names which channel this slot reads (R by default, G for the neck rim).
  const softSkin=localTint&&spec.softSkin===true;
  const satin=softSkin&&material.isMeshPhysicalMaterial&&spec.fabricProfile==='xingling-satin'&&spec.hemDistanceChannel==='b';
  const portrait=satin&&spec.portrait==='xingling';
  const lilac=portrait&&spec.hairFinish==='pearl-base';
  const violet=softSkin&&material.isMeshPhysicalMaterial&&spec.portrait==='liumu'&&spec.fabricProfile==='liumu-cotton';
  const ruyan=softSkin&&material.isMeshPhysicalMaterial&&spec.portrait==='liuruyan'&&spec.fabricProfile==='ruyan-silk';
  if(satin||violet||ruyan){
    material.sheen=1;
    material.sheenColor.setRGB(.45,.29,.54);
    material.sheenRoughness=.51;
  }
  const softCloth=softSkin&&Array.isArray(spec.fabricTint)&&spec.fabricTint.length===3&&spec.fabricTint.every(Number.isFinite);
  const preserveDark=localTint&&spec.preserveDarkDetail===true;
  const tintChannel=['r','g','b'].includes(spec.vertexColorChannel)?spec.vertexColorChannel:'r';
  // A Blender Mix Shader between the Principled surface and an Emission of the
  // same colour is not a colour change, it is a flat fill in the masked zone.
  // Carry it as emissive modulated by the mask so the crease stops self-shadowing.
  const maskedEmission=material.vertexColors&&spec.vertexColorEmissive===true;
  if(maskedEmission){
    material.emissive.setHex(Number.isFinite(spec.emissive)?spec.emissive:0xffffff);
    material.emissiveIntensity=Number.isFinite(spec.emissiveIntensity)?Math.max(0,spec.emissiveIntensity):1;
  }
  if(spec.normalEncoding!=='unity-rg-or-ag'&&spec.roughnessChannel!=='r'&&!localTint&&!maskedEmission)return;
  material.customProgramCacheKey=()=>`source-material:${ruyan?'ruyan-silk:chestnut:atlas:':''}${violet?'liumu-cotton:violet-bob:':''}${lilac?'lilac:body-skin:':''}${portrait?'portrait:':''}${satin?'xingling-satin:':''}${softSkin?(softCloth?'soft-cloth:':'soft-skin:'):''}${spec.normalEncoding||'rgb'}:${spec.roughnessChannel||'g'}:${localTint?`tint-${tintChannel}${preserveDark?'-detail':''}`:'color'}:${maskedEmission?`emit-${tintChannel}`:'solid'}`;
  material.onBeforeCompile=shader=>{
    if(maskedEmission){
      shader.fragmentShader=shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.${tintChannel};`,
      );
      // The attribute carries a mask, not a colour: every channel is zero outside
      // the masked band. Left alone, three's color_fragment would multiply that
      // zero into diffuse and blacken the whole slot, so drop the multiply and
      // keep the attribute purely as a gate for the emission above.
      if(!localTint)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','');
    }
    if(ruyan)addRuyanFinish(shader,material.userData.faceTexture);
    else if(violet)addLiumuFinish(shader);
    else if(localTint){
      // Blend the local skin tone after sampling the unmodified source map. The
      // channel stores the original Blender attribute weight for this slot.
      shader.uniforms.sourceLocalTint={value:new THREE.Vector3().fromArray(tint)};
      // Green protects dark linework under the skin tint. Test the sampled
      // texel so an antialiased brow keeps its shape across triangle edges.
      const amount=preserveDark
        ? 'vColor.r * mix(1.0, smoothstep(0.15, 0.64, diffuseColor.r), vColor.g)'
        : 'vColor.'+tintChannel;
      const tintCode=softSkin?`
        ${portrait?'vec3 rawDye = diffuseColor.rgb;':''}
        float skinTexel = smoothstep(-0.036,0.075,diffuseColor.r-diffuseColor.b);
        float skinMask = vColor.g * skinTexel;
        diffuseColor.rgb = mix(diffuseColor.rgb,sourceLocalTint,vColor.r*skinTexel);
        ${softCloth?`
          float clothMask = vColor.b * smoothstep(.28,.62,diffuseColor.b);
          diffuseColor.rgb = mix(diffuseColor.rgb,sourceFabricTint,.59*clothMask*(1.0-skinTexel));
        `:''}
      `:`diffuseColor.rgb = mix( diffuseColor.rgb, sourceLocalTint, ${amount} );`;
      if(softCloth)shader.uniforms.sourceFabricTint={value:new THREE.Vector3().fromArray(spec.fabricTint)};
      const uniforms='uniform vec3 sourceLocalTint;\n'+(softCloth?'uniform vec3 sourceFabricTint;\n':'');
      shader.fragmentShader=uniforms+shader.fragmentShader.replace('#include <color_fragment>',tintCode);
    }
    if(softSkin&&!violet&&!ruyan){
      // For Xingling the blue channel below the waist measures distance to the hem.
      // Rest coordinates keep the weave attached to the fabric as the skirt moves.
      if(satin){
        const varying='varying vec3 restPoint;\n';
        shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrestPoint=position;');
        shader.fragmentShader=varying+shader.fragmentShader.replace('#include <alphamap_fragment>',xinglingDye+'\n#include <alphamap_fragment>');
      }
      if(lilac)addHairLighting(shader);
      if(portrait){
        shader.fragmentShader=portraitFunctions+'\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',portraitColor(lilac)+(lilac?bodyColor:'')+'\n#include <alphamap_fragment>');
      }
      const relief=satin?'mix(.59,.36,textile)+(.985-mix(.59,.36,textile))*skinMask':'max(.97*skinMask,.86*vColor.b)';
      const fill=satin?'.023*vColor.b*step(23.,h)':'.035*vColor.b';
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <normal_fragment_maps>',`
          vec3 softSurfaceNormal = normal;
          #include <normal_fragment_maps>
          normal = normalize(mix(normal,softSurfaceNormal,${relief}));
          ${portrait?`normal = normalize(mix(normal,softSurfaceNormal,${lilac?'max(headMask,bodySkin)':'headMask'}));`:''}
          ${lilac?'if(!gl_FrontFacing && visage>.96 && h>35.36 && h<37.3)normal=-normal;':''}
        `)
        .replace('#include <lights_physical_fragment>',`
          metalnessFactor *= 1.0-skinMask;
          roughnessFactor = mix(roughnessFactor,.68,skinMask);
          totalEmissiveRadiance += diffuseColor.rgb * (.075*skinMask+${fill});
          ${portrait?portraitLight:''}
          ${lilac?bodyLight:''}
          ${satin?xinglingLight:'#include <lights_physical_fragment>'}
        `);
    }
    if(spec.normalEncoding==='unity-rg-or-ag'){
      const chunk=THREE.ShaderChunk.normal_fragment_maps.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec4 sourcePackedNormal = texture2D( normalMap, vNormalMapUv );\n vec2 sourceNormalXY = vec2( sourcePackedNormal.r * sourcePackedNormal.a, sourcePackedNormal.g ) * 2.0 - 1.0;\n vec3 mapN = vec3( sourceNormalXY, sqrt( max( 1.0 - dot( sourceNormalXY, sourceNormalXY ), 0.0 ) ) );'
      );
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',chunk);
    }
    if(spec.roughnessChannel==='r')shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',THREE.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g','texelRoughness.r'));
  };
}

// Local dye and lighting masks keep the gold buckle, satin and skin on the shared atlas.
const xinglingDye=`
    vec3 dye=diffuseColor.rgb;
    float h=restPoint.z;
    float purple=smoothstep(.018,.085,dye.b-dye.g);
    float deep=1.-smoothstep(.10,.34,dye.g);
    float waistband=smoothstep(25.73,25.84,h)*(1.-smoothstep(26.73,26.91,h));
    float skirt=deep*purple*smoothstep(18.92,19.48,h)*(1.-smoothstep(26.70,27.0,h));
    float blouse=purple*(1.-deep)*smoothstep(27.03,27.60,h)*(1.-smoothstep(31.48,31.96,h));
    float bow=purple*deep*smoothstep(26.78,27.38,h)*(1.-smoothstep(29.02,29.84,h));
    float gold=(1.-smoothstep(.33,.40,length(restPoint.xz-vec2(1.41,25.93))))*(1.-smoothstep(-2.30,-2.21,restPoint.y))*smoothstep(.11,.36,dye.r-dye.b)*smoothstep(.22,.57,dye.g);
    float textile=clamp(blouse+skirt+bow,0.,1.);
    // Fine diagonal twill in rest space. Fade unresolved threads before aliasing.
    vec2 xy=vec2(restPoint.x+.13*restPoint.y,h);
    vec2 phase=mat2(.866,-.5,.5,.866)*xy*vec2(222.,263.);
    vec2 thread=sin(phase)*(1.-smoothstep(vec2(1.25),vec2(3.14),fwidth(phase)));
    float grain=.68*thread.x+.32*thread.y;
    vec3 lilac=mix(dye,vec3(.557,.336,.595),.21)*vec3(.935,.91,1.015);
    diffuseColor.rgb=mix(dye,lilac,blouse);
    diffuseColor.rgb=mix(diffuseColor.rgb,dye*vec3(1.14,1.26,1.37)+vec3(.015,.004,.014),skirt);
    diffuseColor.rgb*=1.+textile*grain*.028;
    float edge=h<22.6?vColor.b:1.;
    float piping=1.-smoothstep(.009,.033,abs(edge-.246));
    float stitch=(1.-smoothstep(.006,.021,abs(edge-.318)))*smoothstep(-.45,-.15,sin(atan(restPoint.y,restPoint.x)*271.));
    float finish=(1.-smoothstep(.03,.25,edge));
    diffuseColor.rgb+=skirt*(vec3(.049,.017,.038)*piping+vec3(.067,.033,.054)*stitch+vec3(.014,.004,.008)*finish);
    float trim=1.-smoothstep(.007,.023,abs(h-27.454));
    diffuseColor.rgb+=blouse*trim*(1.-smoothstep(1.7,2.05,abs(restPoint.x)))* vec3(.092,.083,.093);
`;
const xinglingLight=`
    float gloss=roughnessFactor;
    roughnessFactor=mix(roughnessFactor,.354+.095*gloss,blouse);
    roughnessFactor=mix(roughnessFactor,.47+.09*gloss-.10*waistband,skirt);
    roughnessFactor=mix(roughnessFactor,.365,bow);
    roughnessFactor=mix(roughnessFactor,.24,gold);
    roughnessFactor=clamp(roughnessFactor+.018*grain*textile,.19,1.);
    metalnessFactor=mix(metalnessFactor,0.,textile);
    metalnessFactor=mix(metalnessFactor,.68,gold);
    totalEmissiveRadiance+=gold*vec3(.14,.069,.018);
    #include <lights_physical_fragment>
    material.sheenColor=blouse*vec3(.48,.36,.62)+skirt*vec3(.128,.047,.145)+bow*vec3(.32,.14,.32);
    material.specularColor*=1.+blouse*1.43+skirt*.29+bow*.65;
`;

const skinPalette=`
float lingSpot(vec2 p,vec2 r){
  vec2 uv=p/r;
  return exp(-dot(uv,uv));
}
const float lingSkinFill=.273;
const float lingSkinAttenuation=.295;
const vec3 lingComplexion=vec3(1.,.743,.693);
`;
// Rest-space linework follows the skinned face. Size transitions by projected
// pixel footprint, including small on-screen eyes at normal play distance.
const portraitFunctions=skinPalette+`
float lingInk(float d,float px){
  return 1.0-smoothstep(-px,px,d);
}
vec3 lingFace(vec2 p,float px,bool rose){
  float x=abs(p.x);
  float z=p.y;
  vec2 cheek=vec2(x-1.00,z-35.06);
  float blush=lingSpot(cheek,vec2(.46,.245));
  float temple=smoothstep(1.0,1.67,x);
  vec3 skin=mix(lingComplexion,vec3(.997,.421,.436),blush*.64+temple*.25);
  skin*=1.-.072*smoothstep(35.80,36.56,z);
  skin+=vec3(.066,.043,.046)*lingSpot(cheek-vec2(.04,.045),vec2(.105,.036));
  // Soft bridge, a tiny warm nose shadow, and a tapered smile.
  skin=mix(skin,vec3(.73,.22,.208),.38*lingSpot(vec2(x,z-34.78),vec2(.082,.042)));
  skin+=vec3(.18,.17,.135)*lingSpot(vec2(x,z-34.877),vec2(.049,.046));
  float lip=z-34.303-.062*pow(min(1.,x/.383),1.86);
  skin=mix(skin,vec3(.96,.335,.404),.66*lingSpot(vec2(x,lip+.016),vec2(.276,.047)));
  skin=mix(skin,vec3(.332,.067,.109),lingInk(abs(lip)-(.012-.007*smoothstep(.25,.385,x)),px)*lingInk(x-.38,px+.009));
  skin+=vec3(.132,.126,.112)*lingSpot(vec2(x,lip+.046),vec2(.081,.013));
  // Curves are dimensioned for this face, in the same units as the bind pose.
  float t=clamp((x-.46)/.987,0.,1.);
  float arch=pow(max(4.*t*(1.-t),0.),.76);
  float base=35.465+.122*t;
  float lid=base+.274*arch;
  float low=base-.219*pow(max(4.*t*(1.-t),0.),.62);
  float bounds=max(.459-x,x-1.447);
  float opening=max(bounds,max(z-lid,low-z));
  skin=mix(skin,vec3(.719,.331,.372),.47*lingInk(opening-.032,.09));
  float lidFold=lingInk(abs(z-lid-.139)-.008,px+.004)*smoothstep(.02,.22,t)*(1.-smoothstep(.64,.89,t));
  skin=mix(skin,vec3(.504,.208,.248),lidFold*.66);
  vec3 white=mix(vec3(1.,.975,.948),vec3(.713,.627,.723),smoothstep(-.22,.012,z-lid));
  vec2 eye=vec2(x-.893,z-35.583)/vec2(.265,.305);
  float d=length(eye);
  float edge=px/.27;
  vec3 jade=mix(vec3(.13,.628,.291),vec3(.007,.076,.068),smoothstep(-.84,.40,eye.y));
  jade+=vec3(.315,.334,.221)*lingSpot(eye-vec2(0.,-.72),vec2(.67,.26));
  jade=mix(jade,vec3(.005,.026,.056),smoothstep(.28,.82,eye.y)*.9);
  jade+=vec3(.065,.11,.080)*lingInk(abs(d-.78)-.016,edge+.01)*smoothstep(-.09,.48,-eye.y);
  jade=mix(jade,vec3(.013,.043,.060),smoothstep(.84-edge,.975+edge,d));
  if(rose){
    jade=mix(vec3(.825,.194,.334),vec3(.115,.018,.090),smoothstep(-.84,.48,eye.y));
    jade+=vec3(.295,.212,.123)*lingSpot(eye-vec2(0.,-.69),vec2(.69,.30));
    jade=mix(jade,vec3(.056,.012,.063),smoothstep(.82-edge,.98+edge,d));
  }
  float pupil=length((eye-vec2(0.,.048))/vec2(.35,.425));
  jade=mix(jade,rose?vec3(.055,.009,.039):vec3(.004,.022,.042),lingInk(pupil-1.,edge*3.));
  jade+=(rose?vec3(.218,.049,.085):vec3(.018,.184,.143))*lingSpot(eye-vec2(.11,-.37),vec2(.13,.093));
  vec2 offset=vec2(sign(p.x)*eye.x,eye.y);
  jade+=vec3(1.67,1.78,1.76)*lingInk(length((offset-vec2(-.334,.32))*vec2(.83,1.1))-.145,edge);
  jade+=vec3(.78,1.,.85)*lingInk(length(offset-vec2(.397,-.521))-.076,edge);
  jade+=vec3(.26,.53,.5)*lingSpot(eye-vec2(.62,.162),vec2(.125,.12));
  vec3 result=mix(skin,mix(white,jade,lingInk(d-1.,edge)),lingInk(opening,px));
  vec3 ink=vec3(.037,.009,.029);
  float width=.008+.033*arch+.022*t;
  float crest=mix(lid+.009+width,35.729+.95*pow(abs(x-1.445),2.),smoothstep(1.19,1.382,x));
  float turn=clamp((x-1.404)/.131,0.,1.);
  float wingLow=mix(lid+.009-width,35.549+.19*turn,smoothstep(1.357,1.453,x));
  float eyeliner=lingInk(max(max(.46-x,x-1.535),max(z-crest,wingLow-z)),px);
  float lash=lingInk(max(abs(z-35.75-.42*(x-1.329))-.018+.122*(x-1.329),abs(x-1.376)-.080),px);
  float lower=lingInk(abs(z-low+.001)-.007,px)*smoothstep(.33,.87,t)*lingInk(bounds,px);
  float tip=lingInk(max(abs(z-35.419+.62*(x-1.339))-.009+.105*(x-1.339),abs(x-1.361)-.045),px);
  result=mix(result,vec3(.395,.128,.14),max(lower*.85,tip*.70));
  result=mix(result,ink,max(eyeliner,lash));
  float brow=36.175+.067*(1.-pow(abs(x-.89)/.59,2.));
  float archWidth=.032*(1.-smoothstep(.86,1.41,x));
  result=mix(result,vec3(.296,.158,.254),lingInk(abs(z-brow)-archWidth,px+.005)*smoothstep(.31,.55,x)*(1.-smoothstep(1.29,1.44,x)));
  return result;
}
`;
const portraitColor=lilac=>`
    // The face mask ends just above the collar. Bridge that boundary with a
    // smooth neck band, excluding the purple ribbon and surrounding hair.
    float neckBand=(1.-smoothstep(.65,.87,length(restPoint.xy)))*
                   smoothstep(33.31,33.45,h)*(1.-smoothstep(33.85,34.13,h));
    float headMask=max(neckBand,smoothstep(33.62,34.02,h));
    ${lilac?`
    // Continue the base colour down to the nape without tinting the choker.
    float nape=smoothstep(32.38,32.73,h)*smoothstep(.94,1.26,restPoint.y);
    float sides=smoothstep(32.41,32.94,h)*smoothstep(1.11,1.69,abs(restPoint.x));
    float flowing=max(nape,sides);
    headMask=max(headMask,flowing);
    `:''}
    float px=clamp(.65*max(length(dFdx(restPoint.xz)),length(dFdy(restPoint.xz))),.001,.105);
    float visage=max(neckBand,smoothstep(.14,.74,vColor.g)*headMask);
    ${lilac?'visage*=1.-flowing*(1.-smoothstep(33.65,34.15,h));':''}
    vec3 portraitDye=rawDye;
    if(headMask>0.){
      ${lilac?'portraitDye=lingHair(.53,.38,.66,true);':`
      float hairValue=dot(rawDye,vec3(.36,.42,.22));
      vec3 hair=mix(vec3(.30,.208,.343),vec3(.82,.696,.831),smoothstep(.19,.82,hairValue));
      hair=mix(hair,vec3(.53,.426,.62),.41);
      float glint=lingSpot(vec2(0.,h-37.67+.054*restPoint.x*restPoint.x),vec2(1.,.26));
      hair+=vec3(.165,.136,.17)*glint;
      hair*=1.-.17*smoothstep(37.2,38.85,h);
      portraitDye=hair;
      `}
      float skinZone=smoothstep(-.01,.12,rawDye.r-rawDye.b)*(1.-smoothstep(34.03,34.75,h));
      ${lilac?'skinZone*=1.-flowing;':''}
      portraitDye=mix(portraitDye,rawDye,skinZone);
      if(visage>0.)portraitDye=mix(portraitDye,lingFace(restPoint.xz,px,false),visage);
      portraitDye*=1.-visage*.062*(1.-smoothstep(33.83,34.68,h));
      diffuseColor.rgb=mix(dye,portraitDye,headMask);
      skinMask*=1.-headMask;
    }
`;
const portraitLight=`
    metalnessFactor*=1.-headMask;
    roughnessFactor=mix(roughnessFactor,.72,headMask);
    totalEmissiveRadiance+=portraitDye*headMask*mix(.17,lingSkinFill,visage)+portraitDye*.035*neckBand;
    diffuseColor.rgb*=1.-headMask*mix(.213,lingSkinAttenuation,visage);
`;

// Shared atlas: retain the fabric and hair treatments where they meet the skin.
// Rest-space coordinates avoid any dependence on animated limb positions.
const bodyColor=`
    float lateral=abs(restPoint.x);
    // The baked green skin weights end partway down the calves. Fill the
    // exposed limbs, but use the atlas again around sandals and cuffs.
    float bareLeg=smoothstep(3.67,3.93,h)*(1.-smoothstep(18.66,19.07,h));
    float bareArm=smoothstep(5.46,5.78,lateral)*smoothstep(29.55,30.0,h);
    float warmth=rawDye.r-rawDye.b;
    float cleanTexel=smoothstep(.073,.161,warmth);
    float mapped=smoothstep(.08,.72,vColor.g)*cleanTexel;
    float feet=(1.-smoothstep(3.66,3.92,h))*smoothstep(.38,.68,rawDye.r)*cleanTexel;
    float bodySkin=max(max(bareArm,bareLeg),max(mapped,feet));
    // The green mask drops out across the backs of the upper thighs.
    // In this part of the linear atlas the dark skirt, lilac lining and
    // warm skin occupy distinct red ranges. Keep the boundary on the mesh.
    float rearHip=smoothstep(-.6,0.,restPoint.y)*smoothstep(18.66,19.07,h)
                 *(1.-smoothstep(25.25,25.50,h));
    float innerLayer=rearHip*smoothstep(.245,.43,rawDye.r);
    float hipSkin=cleanTexel*smoothstep(.65,.82,rawDye.r);
    float lining=innerLayer*(1.-hipSkin);
    bodySkin=mix(bodySkin,hipSkin,innerLayer);
    bodySkin*=1.-headMask;
    bodySkin*=1.-gold;
    // Keep the original toe separations and the buckles on both sandals.
    bodySkin*=mix(.46,1.,smoothstep(.93,1.62,h));
    bodySkin*=1.-smoothstep(1.41,1.50,lateral)*(1.-smoothstep(.26,.39,abs(h-3.5)));
    float joint=lingSpot(vec2(h-13.89,0.),vec2(1.14,1.))+
                lingSpot(vec2(lateral-7.94,h-30.94),vec2(.92,1.13))+
                lingSpot(vec2(lateral-3.12,h-32.07),vec2(1.05,.89));
    float fingers=smoothstep(12.87,15.74,lateral);
    float flush=.103*joint+.094*fingers+.044*(1.-smoothstep(1.5,4.,h));
    vec3 bodyDye=mix(lingComplexion,vec3(.997,.421,.436),flush);
    diffuseColor.rgb=mix(diffuseColor.rgb,rawDye,innerLayer);
    diffuseColor.rgb=mix(diffuseColor.rgb,bodyDye,bodySkin);
    skinMask*=1.-bodySkin-lining;
    skirt*=1.-innerLayer;
    blouse*=1.-bodySkin;
    textile*=1.-bodySkin-lining;
`;
const bodyLight=`
    metalnessFactor*=1.-bodySkin;
    roughnessFactor=mix(roughnessFactor,.72,bodySkin);
    totalEmissiveRadiance+=bodyDye*bodySkin*lingSkinFill;
    // Diffuse bounce inside the skirt, retaining the lining's own dye.
    totalEmissiveRadiance+=rawDye*lining*.22;
    diffuseColor.rgb*=1.-bodySkin*lingSkinAttenuation-lining*.25;
`;

// Liumu has one UV atlas. The head uses RGB for the pin, face, and smoothed
// lock shading. Below the neck G marks skin, except at the printed motif.
function addLiumuFinish(shader){
  const rest='varying vec3 muPoint;\n';
  shader.vertexShader=rest+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmuPoint=position;');
  shader.fragmentShader=rest+portraitFunctions+'\n'+shader.fragmentShader
    .replace('#include <color_fragment>',muColor)
    .replace('#include <normal_fragment_maps>',`
      vec3 muSmooth=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,muSmooth,max(muHead,muSkin)+.78*muCloth*(1.-max(muHead,muSkin))));
      if(!gl_FrontFacing && muFace>.96 && muPoint.z>35.05 && muPoint.z<36.12)normal=-normal;
    `)
    .replace('#include <lights_physical_fragment>',muLight);
}
const muColor=`
  vec3 muSource=diffuseColor.rgb;
  float h=muPoint.z, x=abs(muPoint.x);
  float muHead=smoothstep(32.88,33.18,h);
  float muFace=smoothstep(.18,.75,vColor.g)*muHead;
  float muPin=smoothstep(.18,.78,vColor.r)*smoothstep(35.45,35.77,h);
  float muHair=max(0.,muHead-muPin-muFace);
  float muWarm=smoothstep(.067,.185,muSource.r-muSource.b);
  float muLimbs=max(smoothstep(1.88,2.3,h)*(1.-smoothstep(18.46,19.1,h)),
                    smoothstep(5.05,5.29,x)*smoothstep(29.38,29.9,h));
  float muNeck=(1.-smoothstep(1.,1.35,length(muPoint.xy-vec2(0.,.26))))*smoothstep(32.31,32.92,h);
  float muFeet=(1.-smoothstep(1.8,2.4,h))*muWarm*smoothstep(.37,.68,muSource.r)*.74;
  float muSkin=max(max(muNeck,muFeet),max(muLimbs,smoothstep(.1,.73,vColor.g)*muWarm))*(1.-muHead);
  float muSkirt=smoothstep(18.73,19.38,h)*(1.-smoothstep(24.71,25.01,h));
  float muShirt=smoothstep(26.36,26.77,h)*(1.-smoothstep(32.36,32.7,h))*(1.-smoothstep(4.92,5.22,x));
  float muCloth=(muShirt+muSkirt)*(1.-muSkin);
  float muPixel=clamp(.68*max(length(dFdx(muPoint.xz)),length(dFdy(muPoint.xz))),.001,.12);
  float muBlush=.092*lingSpot(vec2(h-13.70,0.),vec2(1.17,1.))
                +.104*lingSpot(vec2(x-8.09,h-30.56),vec2(.96,1.19))+.082*smoothstep(12.86,15.37,x);
  vec3 muDye=mix(lingComplexion,vec3(.997,.421,.436),muBlush);
  diffuseColor.rgb=mix(muSource,muDye,muSkin);
  if(muFace>0.){
    vec2 point=vec2(muPoint.x*.95,35.58+(h-35.36)*mix(.998,.839,smoothstep(34.42,35.08,h)*(1.-smoothstep(35.70,36.27,h))));
    vec3 skin=lingFace(point,muPixel,true);
    skin*=1.-.053*(1.-smoothstep(33.67,34.44,h));
    diffuseColor.rgb=mix(diffuseColor.rgb,skin,muFace);
  }
  // Follow the original side part, including the swept fringe and short ends.
  float sweep=muPoint.x-.47+.27*(38.4-h);
  float comb=atan(sweep, max(.48,39.86-h))+.037*sin(2.55*h+.31*muPoint.y);
  float glint=h-37.65+.086*sweep*sweep+.085*sin(15.*comb);
  float silk=exp(-glint*glint*3.76);
  float fiber=(.56*sin(107.*comb)+.35*cos(168.*comb))*(1.-smoothstep(.007,.026,fwidth(comb)));
  if(muHair>0.){
    float shade=.29+.43*vColor.b+.12*smoothstep(33.72,36.32,h)-.12*smoothstep(38.1,39.7,h);
    vec3 bob=mix(vec3(.179,.081,.208),vec3(.690,.475,.745),shade);
    bob+=vec3(.135,.119,.163)*silk+vec3(.105,.087,.12)*(1.-smoothstep(.035,.137,abs(glint)))*(.55+.45*sin(28.*comb));
    bob*=1.+.032*fiber;
    diffuseColor.rgb=mix(diffuseColor.rgb,bob,muHair);
  }
  // The line art and the pink cheek marks are printed on the source shirt.
  vec2 thread=muPoint.xz*vec2(181.,213.);
  vec2 weave=cos(thread)*(1.-smoothstep(vec2(1.1),vec2(3.14),fwidth(thread)));
  float printZone=(1.-smoothstep(1.46,1.74,x))*smoothstep(27.36,27.83,h)*(1.-smoothstep(31.04,31.41,h))*(1.-smoothstep(-1.6,-1.1,muPoint.y));
  float printInk=max(1.-smoothstep(.36,.68,muSource.g),smoothstep(.102,.26,muSource.r-muSource.g));
  vec3 cotton=mix(muSource,vec3(.934,.873,.881),.75*(1.-printZone*printInk));
  vec3 fabric=mix(cotton,mix(muSource,vec3(.898,.815,.867),.78),muSkirt);
  fabric*=1.+.012*(weave.x+weave.y);
  float cuff=1.-smoothstep(.025,.063,abs(x-4.79));
  float hem=1.-smoothstep(.025,.067,abs(h-26.87));
  fabric*=1.-muShirt*(.081*cuff+.066*hem);
  float piping=1.-smoothstep(.013,.038,abs(h-24.54));
  fabric+=muSkirt*piping*vec3(.055,.049,.064);
  diffuseColor.rgb=mix(diffuseColor.rgb,fabric,muCloth);
`;
const muLight=`
  float muSurface=min(1.,muSkin+muFace);
  metalnessFactor*=1.-max(muSurface,max(muHair,muCloth));
  roughnessFactor=mix(roughnessFactor,.72,muSurface);
  roughnessFactor=mix(roughnessFactor,.60,muHair);
  roughnessFactor=mix(roughnessFactor,mix(.76,.52,muSkirt)+.081*roughnessFactor,muCloth);
  totalEmissiveRadiance+=diffuseColor.rgb*(lingSkinFill*muSurface+.193*muHair+.114*muCloth+.105*muPin);
  diffuseColor.rgb*=1.-lingSkinAttenuation*muSurface-.215*muHair-.126*muCloth;
  #include <lights_physical_fragment>
  material.sheenColor=muCloth*mix(vec3(.087,.072,.09),vec3(.27,.216,.311),muSkirt);
`;

// Colour coordinates run across and along each lock, independent of atlas UVs.
// Both layers use the same rest-space band so it moves with the head.
function addHairLighting(shader){
  const point='varying vec3 hairPoint;\n';
  shader.vertexShader=point+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhairPoint=position;');
  shader.fragmentShader=point+hairFunctions+'\n'+shader.fragmentShader;
}
const lockColor='diffuseColor.rgb=lingHair(vColor.r,vColor.g,vColor.b,false);';
const hairFunctions=`
vec3 lingHair(float u,float t,float value,bool baseLayer){
  float x=hairPoint.x, h=hairPoint.z;
  float edge=abs(u*2.-1.);
  float fringe=1.-smoothstep(36.0,38.96,h);
  float shade=.28+.62*value-.27*smoothstep(.52,1.,edge);
  shade-=.10*smoothstep(.55,.94,t);
  shade-=.14*smoothstep(38.0,39.80,h);
  shade-=.22*(1.-smoothstep(33.34,35.94,h));
  if(baseLayer)shade-=.028;
  vec3 lilac=mix(vec3(.225,.169,.30),vec3(.826,.777,.91),shade);
  lilac=mix(lilac,vec3(.66,.55,.734),.15*fringe);
  float band=h-37.69+.061*x*x+.072*sin(3.*x+.2*hairPoint.y);
  float silk=exp(-band*band*4.2);
  float patchWidth=.107-.06*edge+.05*sin(11.*u+5.*value);
  float reflection=1.-smoothstep(patchWidth-.032,patchWidth+.042,abs(band-.073*(u-.5)));
  float center=1.-smoothstep(.14,.92,edge);
  float glint=baseLayer?.12:mix(.16,.96,center)*smoothstep(.56,.91,value);
  lilac+=vec3(.117,.112,.132)*silk+vec3(.16,.14,.16)*reflection*glint;
  if(!baseLayer){
    // Fine comb lines and broader strand glints follow the sweep of each lock.
    float comb=u+.026*sin(t*6.3+value*4.)+.018*cos(11.*t+u*3.);
    float strand=sin(51.*comb)+.6*sin(95.*comb+.45)+.34*cos(139.*comb);
    lilac*=1.+.019*strand*(1.-smoothstep(.009,.038,fwidth(comb)));
    lilac*=1.-.21*exp(-27.*t*t);
    float streak=1.-smoothstep(.018,.05,abs(u-.31-.064*sin(5.*t)));
    lilac+=vec3(.08,.074,.082)*streak*smoothstep(.18,.43,t)*(1.-smoothstep(.61,.85,t));
    lilac*=1.-.23*smoothstep(.90,1.,edge);
  }
  return lilac;
}
`;

// The second atlas is baked from the portrait FBX. Its coordinates refer to
// the bind pose so a turn or block never projects the eyes onto the hair.
function addRuyanFinish(shader,faceTexture){
  if(faceTexture)shader.uniforms.ruVisage={value:faceTexture};
  const rest='varying vec3 ruPoint;\n';
  shader.vertexShader=rest+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nruPoint=position;');
  shader.fragmentShader=rest+'uniform sampler2D ruVisage;\n'+skinPalette+'\n'+shader.fragmentShader
    .replace('#include <color_fragment>',ruyanColor)
    .replace('#include <normal_fragment_maps>',`
      vec3 ruSmooth=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,ruSmooth,.7*ruSilk+.96*ruHair+ruSkin));
    `)
    .replace('#include <lights_physical_fragment>',`
      metalnessFactor=mix(metalnessFactor,.0,ruSilk+ruHair+ruSkin);
      roughnessFactor=mix(roughnessFactor,.73,ruSkin);
      roughnessFactor=mix(roughnessFactor,.6,ruHair);
      roughnessFactor=mix(roughnessFactor,.42+.10*roughnessFactor,ruSilk);
      totalEmissiveRadiance+=diffuseColor.rgb*(lingSkinFill*ruSkin+.41*ruHair+.118*ruSilk);
      diffuseColor.rgb*=1.-lingSkinAttenuation*ruSkin-.46*ruHair-.104*ruSilk;
      #include <lights_physical_fragment>
      material.sheenColor=ruSilk*vec3(.32,.21,.18)+ruHair*vec3(.065,.044,.038);
    `);
}
const ruyanColor=`
  float h=ruPoint.z, x=abs(ruPoint.x);
  vec3 ruSource=diffuseColor.rgb;
  float ruFace=smoothstep(.21,.64,vColor.g);
  float ruHair=smoothstep(.19,.7,vColor.r)*(1.-ruFace);
  float ruSkin=ruFace+(1.-ruFace-ruHair)*smoothstep(.02,.91,vColor.b);
  float ruGold=smoothstep(.11,.27,ruSource.g-ruSource.b)*(1.-smoothstep(27.45,28.,h));
  ruSkin*=1.-ruGold*(1.-smoothstep(32.55,33.,h));
  float ruSilk=max(0.,1.-ruSkin-ruHair)*(1.-ruGold)*smoothstep(12.93,13.3,h);
  float pixel=clamp(.68*max(length(dFdx(ruPoint.xz)),length(dFdy(ruPoint.xz))),.001,.12);
  float blush=.074*lingSpot(vec2(h-13.4,0.),vec2(1.23,1.))+.046*lingSpot(vec2(x-8.5,0.),vec2(1.1,1.));
  vec3 ruDye=mix(lingComplexion,vec3(.997,.421,.436),blush);
  #ifdef RUYAN_VISAGE
    vec2 faceUV=(ruPoint.xz-vec2(-2.,33.5))*.25;
    vec3 faceColor=texture2D(ruVisage,faceUV).rgb;
    float front=smoothstep(.79,1.28,-ruPoint.y)*smoothstep(33.81,34.09,h);
    float eyeBand=smoothstep(35.25,35.59,h)*(1.-smoothstep(35.91,36.38,h));
    float temple=1.-smoothstep(1.08+.30*eyeBand,1.45+.07*eyeBand,x);
    float forehead=1.-smoothstep(36.4,36.68,h);
    float ear=smoothstep(1.37,1.62,x)*smoothstep(34.55,34.89,h)*(1.-smoothstep(35.32,35.52,h));
    ruDye=mix(ruDye,vec3(.78,.37,.32),ear*.56);
    ruDye=mix(ruDye,faceColor,ruFace*front*temple*forehead);
  #endif
  #ifdef USE_MAP
    // Transfer the original shading on the refitted neckline, blending
    // back to the shared complexion before the atlas seams.
    float neckline=(1.-smoothstep(-1.54,-1.10,ruPoint.y))*smoothstep(30.32,30.53,h)
      *(1.-smoothstep(31.12,31.47,h))*(1.-smoothstep(.30,.57,x));
    if(neckline>0.){
      vec3 detail=mix(textureLod(map,vMapUv,1.25).rgb,ruSource,smoothstep(.009,.028,pixel));
      vec3 tint=clamp(detail/vec3(.94,.658,.613),vec3(.84,.62,.57),vec3(1.02,1.045,1.056));
      ruDye*=mix(vec3(1.),tint,neckline);
    }
  #endif
  diffuseColor.rgb=mix(ruSource,ruDye,ruSkin);
  // Use the crown's parting above the nape. Below it keep a constant strand
  // spacing in bind space so the fine lines don't spread out towards the tips.
  float path=atan(ruPoint.x-.31,max(.65,39.8-h))+.044*sin(h*1.93+.33*ruPoint.y);
  float fall=(1.-smoothstep(32.4,35.8,h))*smoothstep(.15,1.65,ruPoint.y);
  float sweep=ruPoint.x+.16*sin(.87*h+.6*ruPoint.x)+.28*sin(.44*h+.55*ruPoint.y);
  float comb=mix(3.15*path,sweep,fall);
  float fine=1.-smoothstep(.012,.061,fwidth(comb));
  float part=abs(ruPoint.x-.29);
  float root=part-.82;
  float arch=h+.34*ruPoint.y+.31*root*root;
  float topFine=1.-smoothstep(.016,.084,fwidth(arch));
  if(ruHair>0.){
    float stroke=.52*cos(comb*17.)+.3*sin(comb*31.)+.18*sin(comb*76.);
    float crown=smoothstep(37.78,38.73,h);
    float fibres=mix(stroke*fine,topFine*(.51*sin(arch*30.)+.27*cos(arch*57.)+.22*cos(arch*98.)),crown);
    // Keep dark coffee tones in the portrait and compensate for the lower
    // black point of the tone-mapped arenas without lifting the highlights.
    float value=mix(smoothstep(.002,.083,ruSource.r),.35,smoothstep(.08,.18,ruSource.r));
    vec3 chestnut=mix(vec3(.022,.014,.013),vec3(.077,.053,.044),value);
    float fringe=(1.-smoothstep(1.36,1.72,x))*smoothstep(35.83,36.11,h)*(1.-smoothstep(37.05,37.69,h));
    chestnut=mix(chestnut,vec3(.052,.034,.029),fringe*.82);
    #ifdef TONE_MAPPING
      chestnut+=vec3(.030,.022,.021);
    #endif
    chestnut*=.92+.08*smoothstep(24.,32.,h)+.28*fibres;
    // Keep the rear locks distinct in shadow. The strand direction uses
    // the bind-space sweep so it does not slide over the moving surface.
    float strand=sweep+.072*sin(3.7*sweep-.39*h)+.15*sin(.62*h+.53*ruPoint.y);
    float curl=(1.-smoothstep(.012,.052,fwidth(strand)));
    float bundle=sin(6.2*strand+.4*sin(strand*4.1))*.57+.43*cos(10.9*strand+.2*h);
    float fineHair=(cos(42.*strand)+.62*sin(71.*strand)+.41*cos(103.*strand))*curl;
    float taper=fall*(1.-smoothstep(34.,35.9,h));
    chestnut*=1.+taper*(.10+.134*bundle+.079*fineHair);
    float floss=sin(h*1.31+strand*.73);
    chestnut+=vec3(.016,.012,.010)*taper*(.66+.34*floss)*(.64+.35*bundle+.13*fineHair);
    chestnut*=1.-.5*exp(-part*part*46.)*smoothstep(37.2,38.2,h);
    // The narrow shine splits along the parting, then turns with each lock.
    float ribbon=part-.67-.17*(h-39.)+.07*sin(arch*4.);
    float spec=crown*(.68*exp(-ribbon*ribbon*21.)+.32*exp(-ribbon*ribbon*5.));
    float band=h-37.62+.22*part*part+.062*sin(path*17.);
    float arc=h-29.35+.14*x*x+.28*sin(1.7*comb);
    float glint=.15*exp(-band*band*8.)+.14*fall*exp(-arc*arc*.49);
    chestnut+=vec3(.228,.164,.131)*(spec+glint)*(.84+.64*fibres);
    // Thin wisps transmit some warm forehead colour near their ends.
    float bangArc=ruPoint.x-.34+.64*pow(max(0.,37.14-h),1.75);
    float across=1.-smoothstep(.009,.044,fwidth(bangArc));
    float veil=(1.-smoothstep(.74,1.52,x))*smoothstep(2.04,2.46,-ruPoint.y)
      *(1.-smoothstep(35.88,36.96,h));
    float locks=.48+.32*cos(65.*bangArc)+.2*sin(94.*bangArc);
    chestnut=mix(chestnut,vec3(.72,.37,.265),veil*(.33+across*(locks-.5)*.40));
    diffuseColor.rgb=mix(diffuseColor.rgb,chestnut,ruHair);
  }
  // Keep the sash, cloud embroidery, gold piping and jade clasp in the atlas.
  vec3 fabric=mix(ruSource,vec3(.985,.469,.423),.12);
  float sleeves=smoothstep(2.16,3.1,x)*smoothstep(27.43,28.06,h);
  fabric=mix(fabric,vec3(.906,.546,.494),sleeves*(1.-smoothstep(.18,.57,ruSource.r)));
  // The lining on the back of the bodice used to share texels with the
  // hair. Feather the clean silk across that old boundary in rest space.
  float lining=smoothstep(.18,.76,ruPoint.y)*smoothstep(26.8,27.86,h)
    *(1.-smoothstep(32.35,33.27,h))*(1.-smoothstep(3.07,4.11,x));
  fabric=mix(fabric,vec3(.884,.475,.403),lining);
  float weave=sin(ruPoint.x*166.)*sin(h*194.)*(1.-smoothstep(.009,.046,pixel));
  diffuseColor.rgb+=ruSilk*(fabric*(1.+.012*weave)-ruSource);
  // Continue the upper piping over the old scan's pointed side seams.
  float sash=smoothstep(27.24,27.37,h)*(1.-smoothstep(27.80,28.08,h))*(1.-ruHair)*(1.-ruSkin);
  float lip=abs(h-27.47);
  float width=clamp(.55*fwidth(h),.006,.063);
  vec3 gold=mix(vec3(.63,.285,.091),vec3(1.13,.832,.432),exp(-lip*lip*1390.));
  vec3 liningTint=mix(vec3(.694,.14,.148),vec3(.915,.464,.39),smoothstep(27.50,27.57,h));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(liningTint,gold,1.-smoothstep(.035-width,.035+width,lip)),sash);
`;

// Original FBX has part colours but no UV atlas. Sew the borders in the
// garment's source coordinates so they follow the same folds during a strike.
function configureRuyanWrap(material) {
  material.sheen=1;
  material.sheenColor.setRGB(.42,.29,.235);
  material.sheenRoughness=.46;
  material.specularIntensity=.44;
  material.customProgramCacheKey=()=> 'ruyan-wrap';
  material.onBeforeCompile=shader=>{
    const varying='varying vec3 pattern;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npattern=vec3(uv,abs(position.x));');
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('#include <color_fragment>',ruyanWrap)
      .replace('#include <lights_physical_fragment>',`
        metalnessFactor=.26*thread;
        roughnessFactor=mix(mix(.417,.63,cuff),.33,thread);
        totalEmissiveRadiance+=diffuseColor.rgb*(.093+.04*thread+.481*gusset);
        diffuseColor.rgb*=.906-.685*gusset;
        #include <lights_physical_fragment>
        material.sheenColor*=1.-.93*thread;
      `);
  };
}
const ruyanWrap=`
  vec2 q=pattern.xy*1000.;
  float x=abs(q.x), z=q.y;
  float y=vColor.r*255.-128.;
  float cuff=smoothstep(.04,.94,vColor.g);
  float front=1.-smoothstep(-52.,-25.,y);
  float height=914.65+.064*x;
  float bottom=height-z;
  float side=x-(56.3+10.5*smoothstep(-58.,4.,y)-14.*smoothstep(24.,47.,y));
  float seam=max(bottom,side);
  float seamZone=smoothstep(901.,911.,z)*(1.-cuff);
  float edge=abs(seam-2.25);
  float wrap=(q.x+41.5-1.042*(z-825.)-.00022*(z-859.)*(z-859.))*.72;
  float overlap=front*(1.-smoothstep(53.,60.,x))*(1.-smoothstep(918.5,920.,z));
  float delta=min(mix(55.,edge,seamZone),mix(55.,abs(wrap),overlap));
  float aa=clamp(.55*fwidth(delta),.065,1.35);
  float thread=1.-smoothstep(1.51-aa,1.51+aa,delta);
  float hem=abs(mix(1.,vColor.b,smoothstep(4.1,4.57,pattern.z))-.68);
  float dha=clamp(.5*fwidth(hem),.007,.1);
  thread=max(thread,(1.-smoothstep(.123-dha,.123+dha,hem))*cuff);
  float gusset=smoothstep(.003,.19,1.-vColor.b)*(1.-smoothstep(4.,4.54,pattern.z));
  float yarn=exp(-delta*delta*.94);
  yarn=max(yarn,exp(-hem*hem*240.)*cuff);
  vec3 metallic=mix(vec3(.58,.244,.068),vec3(1.27,.937,.531),.18+.82*yarn);
  vec3 silk=mix(vec3(.965,.495,.413),vec3(.981,.602,.528),cuff);
  float fold=.053*sin(.27*z-.16*q.x+sin(.088*z))+.022*cos(.49*z-.18*q.x);
  fold*=1.-smoothstep(867.,920.,z);
  silk+=vec3(.10,.085,.071)*exp(-pow(abs(z-891.-.18*q.x)*.12,2.));
  silk*=1.-.135*(1.-smoothstep(.0,2.9,abs(hem*22.-2.)))*cuff;
  silk*=1.-.15*(1.-smoothstep(.004,.044,abs(vColor.g-.48)));
  float twill=sin(q.x*4.2+z*4.1)*cos(z*3.9-q.x*4.8);
  silk*=1.+fold*(1.-cuff)+.024*twill*(1.-smoothstep(.1,.43,fwidth(z)+fwidth(q.x)));
  silk*=1.-.22*overlap*exp(-abs(wrap-1.74)*.30)-.11*exp(-abs(delta-1.87)*1.6);
  diffuseColor.rgb=mix(silk,metallic,thread);
`;
