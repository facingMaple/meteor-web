import * as T from './vendor/three.module.js';
const {cos,sin}=Math;

// Shared, deterministic two-species atlas. Green is the cutout used by both
// the colour and the shadow passes, red distinguishes twig from blade, blue
// carries each leaf's age. Supersized quads alone look flat against the sky.
function canopyAtlas(){
  const n=256, image=new Uint8Array(2*n*n*4);
  let s=241;
  const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
  let offset=0;
  function dash(x,y,t,r,w,light){
    const u=cos(t),v=sin(t), pigment=light*(.68+.32*rand());
    x+=r*u;y+=r*v;
    const ex=Math.abs(r*u)+w,ey=Math.abs(r*v)+w;
    for(let j=Math.max(1,Math.floor(y-ey));j<=Math.min(n-2,y+ey);j++){
      for(let i=Math.max(1,Math.floor(x-ex));i<=Math.min(n-2,x+ex);i++){
        const dx=i-x,dy=j-y;
        const d=((dx*u+dy*v)/r)**2+((dy*u-dx*v)/w)**2;
        if(d>=1)continue;
        const k=(j*n*2+i+offset)*4;
        image[k]=light;
        image[k+1]=Math.max(image[k+1],Math.min(255,Math.round((1-d)*1310)));
        image[k+2]=pigment;
      }
    }
  }
  for(let species=0;species<2;species++){
    offset=species*n;
    for(let j=0;j<22;j++){
      const a=j*2.4+.27*sin(j*1.43), ra=41+63*rand();
      const ax=128+cos(a)*ra*.5, ay=126+sin(a)*ra*.5;
      dash(128,126,a,ra*.5,1.8,27);
      for(let k=-2;k<=2;k++){
        const t=a+k*.49, length=(.53-Math.abs(k)*.053)*ra*(.68+rand()*.44);
        dash(ax,ay,t,length*.5,.94,49);
        for(let i=0;i<7;i++){
          const f=(.05+.95*rand())*length, angle=t+(i%2?1:-1)*(.38+rand());
          const x=ax+cos(t)*f,y=ay+sin(t)*f,light=148+rand()*107;
          if(species){
            // Three splayed lobes leave a broken, pointed maple silhouette.
            const k=3.2+rand()*3.4;
            dash(x,y,angle,k,2.86,light);
            dash(x,y,angle+.71,k*.75,2.1,light);
            dash(x,y,angle-.77,k*.73,2.3,light);
          }else{
            for(let l=-1;l<=1;l++)dash(x,y,angle+.33*l,4.3+rand()*4.7,1.02,light);
          }
        }
      }
    }
  }
  const tex=new T.DataTexture(image,2*n,n);
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}

export function foliageMaterial(clock,leaves){
  const mat=new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide,alphaMap:leaves?canopyAtlas():null,alphaTest:leaves ? .3 : 0
  });
  mat.onBeforeCompile=s=>{
    s.uniforms.gustSeconds=clock;
    s.vertexShader='uniform float gustSeconds;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wave=sin(position.x*.41+position.z*.16+gustSeconds*1.53);
      float gust=wave+.38*sin(position.z*1.57+gustSeconds*3.32+wave);
      transformed.xz+=vec2(.084,.04)*gust*uv.y*uv.y;
    `);
    if(leaves){
      s.uniforms.canopyGrain={value:leaves};
      s.fragmentShader='uniform sampler2D canopyGrain;\n'+s.fragmentShader
        .replace('#include <alphamap_fragment>',`
          vec4 needles=texture2D(alphaMap,vAlphaMapUv);
          diffuseColor.a*=needles.g;
          vec2 q=vec2(fract(vAlphaMapUv.x*2.),vAlphaMapUv.y);
          float veil=texture2D(canopyGrain,q).g;
          float detail=texture2D(canopyGrain,q*3.5+vec2(.31,.58)).r;
          float tuft=texture2D(alphaMap,vec2(fract(q.x*2.41+.21)*.5,fract(q.y*2.9+.3))).g;
          diffuseColor.a*=.43+.81*tuft;
          diffuseColor.rgb*=(.52+.64*needles.b)*(.69+.71*veil+1.08*detail+.27*needles.r);
        `);
    }
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      // Translucent foliage carries warm light even on the gorge's shaded side.
      outgoingLight+=diffuseColor.rgb*vec3(.38,.30,.19);
      #include <opaque_fragment>
    `);
  };
  return mat;
}
