import * as THREE from './vendor/three.module.js';
import {readGameAsset} from './game-assets.js';

// Contact data is stored in game metres, with Y up. The UTF-8 directory is
// followed by aligned float32 positions and uint16 triangles for each part.
// No normals, colour, UV, material or texture data are required for physics.
export function parseTerrainData(buffer,{name='',source=''}={}){
  const fail=()=>{throw new Error('关卡地形数据无效');};
  const bytes=new DataView(buffer);
  if(buffer.byteLength<8||bytes.getUint32(0,false)!==0x43543031)fail(); // CT01
  const size=bytes.getUint32(4,true);
  if(size>buffer.byteLength-8)fail();
  const {parts,foliageSites=[]}=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,size)));
  if(!Array.isArray(parts)||!parts.length||!Array.isArray(foliageSites))fail();
  let offset=8+Math.ceil(size/4)*4,vertexCount=0,faceCount=0;
  const model=new THREE.Group();
  model.name=name;
  // The builders inspect .visible to select surface guides. Never draw the
  // contact meshes themselves, even if a builder leaves a guide enabled.
  const hidden=new THREE.MeshBasicMaterial({visible:false});
  for(const part of parts){
    const {name,vertices,triangles,visible,collidable,bands=[]}=part;
    if(typeof name!=='string'||!Number.isInteger(vertices)||vertices<1||vertices>65535||
       !Number.isInteger(triangles)||triangles<1||offset+vertices*12+triangles*6>buffer.byteLength)fail();
    const points=new Float32Array(buffer,offset,vertices*3);
    offset+=vertices*12;
    const index=new Uint16Array(buffer,offset,triangles*3);
    offset+=Math.ceil(triangles*6/4)*4;
    if(!points.every(Number.isFinite)||index.some(i=>i>=vertices))fail();
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(points,3));
    geo.setIndex(new THREE.BufferAttribute(index,1));
    for(const [start,count,kind] of bands){
      if(start<0||count<0||start+count>index.length||start%3||count%3)fail();
      geo.addGroup(start,count,kind);
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const mesh=new THREE.Mesh(geo,hidden);
    mesh.name=name;
    mesh.visible=visible;
    mesh.userData={collidable,hidden:!visible,originalMap:true};
    model.add(mesh);
    vertexCount+=vertices;
    faceCount+=triangles;
  }
  if(offset!==buffer.byteLength)fail();
  model.userData={source,terrainFormat:'contact-v1',vertexCount,faceCount,foliageSites};
  return model;
}

export async function loadTerrainData(url,options){
  return parseTerrainData(await readGameAsset(url,'arrayBuffer'),options);
}
