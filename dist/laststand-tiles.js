import * as T from './vendor/three.module.js';

// Keep the original local diagonal and the slight incline at one corner.
// The only additions are the two chamfers, which show when a stone tips.
function slab(hull){
  const rise=hull.boundingBox.max.y-10;
  const vertices=[],indices=[];
  for(const [r,y] of [[49.1,10],[50,9.08],[50,1.3],[48.5,0]]){
    for(const [x,z] of [[-r,r],[r,r],[r,-r],[-r,-r]]){
      vertices.push(x,y+(y>5?rise*Math.min(.5+x/100,.5-z/100):0),z);
    }
  }
  indices.push(0,1,2,0,2,3,12,14,13,12,15,14);
  for(let j=0;j<12;j++){
    const next=j%4===3?j-3:j+1;
    indices.push(j,j+4,next,next,j+4,next+4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);
  const flat=g.toNonIndexed();g.dispose();
  flat.computeVertexNormals();
  return flat;
}

// The whole dial is indexed in rest space. Each falling stone retains its
// own portion of the brass scales, veins and casting seams as it turns.
function slateMaterial(assets,low){
  const mat=new T.MeshStandardMaterial({roughness:.65});
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{slate:{value:assets.slate},veinMap:{value:assets.grain}});
    const io='varying vec3 localStone; varying vec3 tileState;\n';
    s.vertexShader=io+'attribute vec3 tileData;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlocalStone=position*.08;tileState=tileData;');
    s.fragmentShader=io+`
      uniform sampler2D slate,veinMap;
      float brassLine(float d,float width){
        float aa=max(.005,fwidth(d)*.56);
        return 1.-smoothstep(width-aa,width+aa,abs(d));
      }
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=localStone.xz, p=q+tileState.xy;
      vec2 corner=4.-abs(q);
      float edge=min(corner.x,corner.y);
      float radius=length(p);
      float theta=atan(p.y,p.x);
      vec2 stoneUV=p*.139+vec2(0.,localStone.y*.24);
      vec3 block=texture2D(slate,stoneUV).rgb;
      float grit=texture2D(veinMap,p*.52).g;
      float vein=texture2D(veinMap,p*.107).r;
      float pool=texture2D(veinMap,p*.027).b;
      float wet=1.-smoothstep(.27,.57,vein*.44+pool*.56);
      float joint=smoothstep(.024,.108,block.g);
      float ash=smoothstep(.14,.52,vein*.71+grit*.29);
      // Paired hairlines and a stepped thunder-key at the corners.
      float border=brassLine(edge-.18,.034)+brassLine(edge-.30,.014);
      float knot=abs(corner.x-.62)+abs(corner.y-.62);
      border=max(border,brassLine(knot-.44,.034)+brassLine(knot,.14));
      float ticks=abs(fract(theta*15.278875+.5)-.5);
      float ring=mod(radius+3.,10.)-5.;
      float rule=brassLine(abs(ring)-.43,.056)+brassLine(abs(ring)-.59,.016);
      float divs=brassLine(ticks,.087)*brassLine(ring,.21+.16*step(.71,cos(theta*24.)));
      float metal=clamp(max(border,rule+divs),0.,1.)*smoothstep(.045,.105,edge);
      float inlay=brassLine(ring,.47);
      float chip=clamp(.48+grit*1.27+.33*vein,.43,1.5);
      vec3 basalt=block*vec3(.84,1.09,1.13)*(.67+.62*pool+.52*grit);
      basalt=mix(basalt,vec3(.023,.068,.064)*chip,.82*inlay);
      vec3 alloy=mix(vec3(.21,.105,.041),vec3(.9,.617,.241),ash)*chip;
      float lip=smoothstep(.04,.36,edge);
      vec3 stoneColor=mix(basalt,alloy,metal);
      stoneColor*=mix(.59,1.05,lip)*mix(.68,1.04,joint)*mix(1.,.63,wet);
      if(localStone.y<.69)stoneColor=mix(basalt*.52,alloy,brassLine(localStone.y-.5,.041));
      diffuseColor.rgb=stoneColor;
      float relief=.027*joint+.014*block.g+.008*grit+.012*metal-.01*inlay+.035*lip;
    `).replace('#include <normal_fragment_maps>',`
      ${low?'':`
      vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
      vec3 r1=cross(dy,normal),r2=cross(normal,dx);
      float det=dot(dx,r1);
      normal=normalize(max(abs(det),1e-8)*normal-sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2));`}
      roughnessFactor=clamp(.79-.26*wet-.27*metal+.18*(grit-.5),.31,.9);
      metalnessFactor=metal*.42;
    `).replace('#include <opaque_fragment>',`
      vec3 flash=reflectedLight.directSpecular;
      outgoingLight+=flash/(1.+flash*3.2)-flash;
      float sweep=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
      outgoingLight+=vec3(.29,.43,.55)*sweep*(.18+.8*wet+.27*metal)*joint;
      // Warn only during the shake and release of this actual FMC pose.
      float alarm=tileState.z;
      float split=0.;
      if(alarm>0.){
        vec2 fault=q+vec2(.8*vein,.83*grit)+.23*sin(p.yx*3.7)+.092*sin(p.xy*8.3);
        float crack=abs(fault.x-.39*fault.y+.74*sin(fault.y*1.47));
        float fork=abs(fault.y+.64*fault.x-.43*sin(fault.x*2.1));
        split=1.-smoothstep(.011,.086,min(crack,fork+smoothstep(-.46,-.18,fault.x)));
        split*=smoothstep(.1,.6,edge);
      }
      outgoingLight+=alarm*vec3(1.,.205,.02)*(.076+exp(-edge*2.8)*.72+1.9*border+split*.87);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

export function buildTiles(parent,props,assets,low){
  const floors=[...props.instances.values()].filter(i=>i.asset.entry.id==='sn09f01');
  if(floors.length!==100||floors.some(i=>i.colliders.length!==1))
    throw new Error('决死阵地板或机关缺失');
  const hull=floors[0].colliders[0].collider.geometry;
  const g=slab(hull);
  const tiles=new T.InstancedMesh(g,slateMaterial(assets,low),floors.length);
  tiles.name='决死阵 · 百机石盘';
  tiles.userData.floorNames=floors.map(o=>o.name);
  tiles.castShadow=tiles.receiveShadow=true;
  tiles.frustumCulled=false;
  tiles.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const data=new T.InstancedBufferAttribute(new Float32Array(3*floors.length),3);
  data.setUsage(T.DynamicDrawUsage);g.setAttribute('tileData',data);
  floors.forEach((o,i)=>{
    const {x,z}=o.root.position;
    data.setXYZ(i,x-.18,z-1.24,0);
    o.model.visible=false;
    // The contact model's matrix is updated on every interpolated frame,
    // including immediate pose switches and resets between cached matches.
    o.onFrame=()=>{
      tiles.setMatrixAt(i,o.colliders[0].collider.matrixWorld);
      tiles.instanceMatrix.needsUpdate=true;
      const t=o.frame;
      data.setZ(i,o.pose===1&&t<49?(.58+.22*Math.sin(t*.47)+.011*t)*Math.min(1,(49-t)/7):0);
      data.needsUpdate=true;
    };
    o.onFrame();
  });
  parent.add(tiles);
}
