import * as T from './vendor/three.module.js';

// The contact file has no UVs or surface descriptions. Recover sharp stone
// corners and project the courses in metres, across the entire city.
function contactFaces(parts){
  const p=[],a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone(),edge=a.clone();
  for(const {geometry:g} of parts){
    const v=g.attributes.position,idx=g.index.array;
    for(let i=0;i<idx.length;i+=3){
      a.fromBufferAttribute(v,idx[i]);b.fromBufferAttribute(v,idx[i+1]);c.fromBufferAttribute(v,idx[i+2]);
      n.subVectors(c,b).cross(edge.subVectors(a,b));
      if(n.lengthSq()<1e-10)continue;
      for(const q of [a,b,c])p.push(q.x,q.y,q.z);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.computeVertexNormals();
  return geo;
}

const lane=/* glsl */`
  // Wind scours the central lanes and leaves loose powder around eaves.
  vec2 street=p.xz-vec2(3.79,-.27);
  float turn=smoothstep(19.,38.,abs(street.x));
  float path=min(abs(street.y),abs(street.x));
  float tracks=min(abs(abs(street.y+.12*sin(p.x*.21))-1.41),
                   abs(abs(street.x+.18*sin(p.z*.29))-1.37));
  float rut=(1.-smoothstep(.035,.23,tracks))*(1.-smoothstep(.12,.62,dust));
  float road=1.-smoothstep(1.64,5.23,path+.3*sin(.68*p.x)-.97*stain);
  float clear=road*(.29+.27*turn)+.25*rut;
  vec3 worn=texture2D(snowbricks,plane*.115).rgb;
  vec3 stone=texture2D(bluestone,plane*.113).rgb;
  float crack=smoothstep(.035,.12,stone.r);
  float frost=smoothstep(.16,.51,worn.r*.51+.53*stain+.15*dust+.42*shade-clear);
  float drip=smoothstep(.18,.46,stain+.27*dust-.06*crack);
  float ice=(1.-drip)*(1.-frost);
  vec3 slab=mix(stone.rrr*vec3(.39,.61,.84),worn*.59,.28);
  slab*=.66+.63*drip;
  // Six-petal bronze snow seal in the paving at the crossroads and forts.
  vec2 disk=street;
  if(abs(street.x)>42.)disk.x-=sign(street.x)*68.8;
  float r=length(disk),theta=atan(disk.y,disk.x);
  float edge=clamp(fwidth(r),.01,.085);
  float radial=min(abs(r-4.11),abs(r-4.6));
  float braid=abs(r-4.35-.109*cos(36.*theta));

  float section=mod(theta+0.5235988,1.0471976)-.5235988;
  vec2 ray=r*vec2(cos(section),abs(sin(section)));
  float shard=abs(abs(ray.x-2.24)*.41+ray.y-.66);
  float tine=abs(ray.x+ray.y*.95-3.26)+max(0.,ray.y-.82);
  float petal=abs(r-2.73-.5*cos(12.*theta));
  float fleck=length(vec2(r-3.78,(section-.26)*3.4))-.055;
  float mark=min(min(radial,braid),min(shard,min(abs(r-.51),abs(r-1.21-.45*cos(6.*theta)))));
  mark=min(mark,min(fleck,min(.013+tine,.015+petal)));
  float sun=1.-smoothstep(4.54,4.75,r);
  float stamp=(1.-smoothstep(.023,.04+edge,mark))*crack*sun;
  slab=mix(slab,vec3(.026,.057,.069)*(.51+stone.g*2.),sun*.72);
  slab=mix(slab,vec3(.42,.223,.066)*(.46+stain+.68*dust),stamp);
  frost*=1.-sun*(.58+.25*drip);
  float snow=frost*(1.-rut*.51);
  vec3 body=mix(slab,powder,snow);
  float relief=mix(.038*stone.r+.016*crack-.012*stamp,.075+.035*stain+.012*dust,snow)-.019*rut;
  float rough=mix(.46+.22*drip,.91,snow)-.22*ice;
  float gloss=.023+.262*ice+.082*stamp;
  float fire=.14+.55*body.r+.17*ice;
`;

const ramparts=/* glsl */`
  float foot=1.-smoothstep(.26,1.44,p.y-.41*stain);
  vec3 brick=texture2D(bastion,plane/vec2(10.1,8.1)).rgb;
  float mortar=texture2D(bastion,(plane-vec2(0.,.048))/vec2(10.1,8.1)).r;
  float lip=smoothstep(.012,.076,brick.r-mortar);
  float snow=clamp(smoothstep(.45,.83,n.y+.34*stain)+foot*.83+lip*.47*stain,0.,1.);
  float band=1.-smoothstep(.03,.054,abs(fract((p.y+.37)*.152)-.5));
  vec3 quarried=brick.rrr*vec3(.79,.91,1.14)*(.62+stain*.81+.34*dust);
  quarried*=.66+.44*smoothstep(.1,4.,p.y);
  vec3 body=mix(quarried*(1.-.23*band),powder,snow);
  float relief=.193*brick.r+.052*snow+.02*dust+.028*band;
  float rough=.86-.22*stain;
  float gloss=.009;
  float fire=.034+.18*body.r;
`;

const screen=/* glsl */`
  float lintel=smoothstep(6.32,7.15,p.y);
  float granite=texture2D(bastion,plane*.189).r;
  float edge=1.-smoothstep(0.,1.54,p.y-.26*stain);
  float dirt=1.-smoothstep(.38,1.49,min(p.y,7.4-p.y));
  float crust=smoothstep(.5,.89,n.y+.27*stain);
  vec3 wall=vec3(.55,.497,.393)*(.62+.32*stain+.46*dust);
  wall=mix(wall,vec3(.54,.633,.75)*granite,smoothstep(.93,1.,edge+.38)+.63*lintel);
  wall*=1.-.37*dirt-.23*stain;
  vec3 body=mix(wall,powder,clamp(crust+.69*edge,0.,1.));
  float relief=.034*dust+.028*stain+.097*granite*edge+.04*crust;
  float gloss=.012;
  float rough=.84;
  float fire=.018+.11*body.r;
`;

function finish(kind,assets,field){
  const mat=new T.MeshStandardMaterial({name:'炽雪城 · '+kind,side:T.DoubleSide});
  mat.customProgramCacheKey=()=>kind;
  mat.onBeforeCompile=s=>{
    const images={snowbricks:assets.paving,bastion:assets.brick,bluestone:assets.slate,patina:assets.grain,atlas:field,winter:assets.peaks};
    for(const [id,value] of Object.entries(images))s.uniforms[id]={value};
    const decl='varying vec3 citySite;\n';
    s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncitySite=position;');
    s.fragmentShader=decl+'uniform sampler2D snowbricks,bastion,bluestone,patina,atlas,winter;\n'+s.fragmentShader
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        vec3 p=citySite;
        vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
        vec2 plane=abs(n.y)>.67?p.xz:vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y);
        vec4 plan=texture2D(atlas,p.xz/224.+.5);
        float stain=texture2D(patina,plane*.075+.24).r;
        float dust=texture2D(patina,plane*.83).r;
        float shade=plan.b*(1.-smoothstep(0.,7.,p.y));
        vec3 powder=vec3(.635,.766,.93)*(.85+.19*stain+.24*dust);
        ${({lane,ramparts,screen})[kind]}
        diffuseColor.rgb=body*(1.-.57*shade);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 r1=cross(dy,normal),r2=cross(normal,dx);
        float det=dot(dx,r1);
        normal=normalize(max(abs(det),1.e-8)*normal-sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2));
        roughnessFactor=rough;
      `)
      .replace('#include <opaque_fragment>',`
        vec3 look=normalize(vViewPosition);
        vec3 ref=inverseTransformDirection(reflect(-look,normal),viewMatrix);
        vec3 mountains=texture2D(winter,vec2(.5+.42*ref.z,.35+.38*ref.y)).rgb;
        float rim=1.-clamp(dot(normal,look),0.,1.);
        outgoingLight+=mountains*(.43+pow(rim,3.))*gloss;
        outgoingLight+=vec3(1.,.294,.062)*fire*plan.g;
        #include <opaque_fragment>
      `);
  };
  return mat;
}

export function winterSurfaces(parent,nodes,assets,field){
  const sets={lane:[],ramparts:[],screen:[]};
  for(const m of nodes){
    if(m.name==='di')sets.lane.push(m);
    else if(/^(aiqiang0[46]|a0[2-5]|Box03|Box46)$/.test(m.name))sets.screen.push(m);
    else if(/^(qiang0[27]|Box(13|53)|Object(0[1278]|22|29|3[0-4]))$/.test(m.name))sets.ramparts.push(m);
  }
  for(const [kind,list] of Object.entries(sets)){
    const mesh=new T.Mesh(contactFaces(list),finish(kind,assets,field));
    mesh.name=({lane:'霜石长街',ramparts:'雁门垒石',screen:'风火粉墙'})[kind];
    mesh.receiveShadow=true;mesh.castShadow=kind!=='lane';parent.add(mesh);
  }
}
