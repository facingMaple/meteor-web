import * as THREE from './vendor/three.module.js';

// Project in metres so masonry courses stay aligned across the original GMB
// islands. The cap and pillar groups have separate vertices in this scene.
export function projectStone(mesh,cap){
  const {index,attributes:{position:p,uv},groups}=mesh.geometry;
  const top=new Set();
  for(const group of groups){
    const flat=group.materialIndex===cap;
    for(let k=group.start;k<group.start+group.count;k++){
      const i=index.getX(k),x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(flat){top.add(i);uv.setXY(i,x/7,-z/7);}
      else uv.setXY(i,(x+z)/6,y/6);
    }
  }
  uv.needsUpdate=true;
  return top.size;
}

export function createFloor(slate,stone,mask,clock){
  const floor=new THREE.MeshStandardMaterial({name:'太极台 · 玄玉错金',map:slate,roughness:.66});
  floor.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{inlay:{value:mask},marble:{value:stone},clock});
    shader.fragmentShader='uniform sampler2D inlay,marble; uniform float clock;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 p=vMapUv*7.-vec2(1.78,.63);
        vec3 art=texture2D(inlay,p/80.+.5).rgb;
        vec3 block=texture2D(map,vMapUv).rgb;
        float chips=texture2D(marble,p*.47).g;
        float vein=texture2D(marble,p*.107).g;
        float cloud=texture2D(marble,p*.018+vec2(.00078*clock,.00021*clock)).r;
        float grain=clamp(.22+1.25*chips+.59*vein,0.,1.5);
        float wet=1.-smoothstep(.32,.62,vein*.42+cloud*.58);
        float metal=art.r*smoothstep(.14,.39,grain*block.g*1.9+.29);
        float engraved=clamp(art.g+art.b+art.r,0.,1.);
        vec3 basalt=block*vec3(.89,1.1,1.23)*(.62+.71*cloud+.32*chips);
        vec3 jade=vec3(.024,.067,.074)*grain;
        vec3 white=vec3(.57,.56,.45)*grain;
        vec3 bronze=mix(vec3(.18,.086,.028),vec3(.83,.49,.147),smoothstep(.34,.98,grain));
        float joint=smoothstep(.026,.13,block.g);
        diffuseColor.rgb=mix(basalt,art.g*jade+art.b*white+art.r*bronze,engraved);
        diffuseColor.rgb*=mix(.75,1.08,joint)*mix(1.,.67,wet);
        float height=.024*joint+.016*block.g+.006*chips+.018*metal-.014*art.g;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 r1=cross(dy,normal),r2=cross(normal,dx);
        float det=dot(dx,r1);
        normal=normalize(max(abs(det),1e-8)*normal-sign(det)*(dFdx(height)*r1+dFdy(height)*r2));
        roughnessFactor=clamp(.78-.21*engraved-.28*wet-.18*metal+.17*(chips-.5),.28,.91);
        metalnessFactor=metal*.48;
      `)
      .replace('#include <opaque_fragment>',`
        // Roll off low-angle sun glints so both halves of the emblem remain readable.
        vec3 flash=reflectedLight.directSpecular;
        outgoingLight+=flash/(1.+flash*mix(2.8,6.4,art.g))-flash;
        float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
        outgoingLight+=vec3(.27,.41,.54)*grazing*(.23+.8*wet+.29*engraved)*joint;
        #include <opaque_fragment>
      `);
  };
  return floor;
}
