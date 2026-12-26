import {Ray,Triangle,Vector3} from './vendor/three.module.js';

// Only these static stair flights render steps over a smooth collision guide.
// The guide picks the layer. A foot can then reach the visible tread without
// changing the ground used for movement, or snapping to a rail or a prop.
const flights={
  sn01:[[/^Line(0[245678]|10|12)$/, '天枢 · 八道登阶']],
  sn03:[[/^Object(4[1-9]|5[0-3])$/, '错金日轮']],
  sn05:[[/^Box(05|289|29[0-3])$/, '皇天城 · 乌木重阶',true]],
  sn13:[[/^Plane04$/, '婺江 · 泊舟石阶',true]],
  sn15:[
    [/^visi(0[1-47-9]|1[0-2]|3[67])$/, '飞鹏北堡 · 登城道'],
    [/^visi(05|06|13|16)$/, '飞鹏堡 · 城垣石阶'],
    [/^(Box21321|Object05|visi(1[45789]|2[015-9]|3[012389]|40))$/, '伏龙涧 · 青岩阶道',true],
    [/^visi3[45]$/, '石砌殿壁']
  ]
};

const byGuide=new WeakMap(),byMesh=new WeakMap();
const down=new Ray(new Vector3(),new Vector3(0,-1,0)),point=new Vector3();
const cell=x=>Math.floor(x/2);
const key=(x,z)=>x*65536+z;

// Preselect horizontal triangles once per batch. Some flights are mirrored
// and double sided. Their winding alone cannot identify a tread.
function indexTreads(mesh,mirrored){
  const cells=new Map(),{index,attributes:{position}}=mesh.geometry;
  const vertex=i=>index?index.getX(i):i;
  mesh.updateWorldMatrix(true,false);
  let tri=new Triangle();
  for(let i=0;i<(index?.count??position.count);i+=3){
    tri.setFromAttributeAndIndices(position,vertex(i),vertex(i+1),vertex(i+2));
    const {a,b,c}=tri;
    a.applyMatrix4(mesh.matrixWorld);b.applyMatrix4(mesh.matrixWorld);c.applyMatrix4(mesh.matrixWorld);
    const ny=tri.getNormal(point).y;
    if((mirrored?Math.abs(ny):ny)<.99)continue;
    const x1=cell(Math.max(a.x,b.x,c.x)),z1=cell(Math.max(a.z,b.z,c.z));
    for(let x=cell(Math.min(a.x,b.x,c.x));x<=x1;x++){
      for(let z=cell(Math.min(a.z,b.z,c.z));z<=z1;z++){
        const k=key(x,z);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(tri);
      }
    }
    tri=new Triangle();
  }
  byMesh.set(mesh,cells);
  return cells;
}

export function visibleTread(map,hit,x,z){
  const rules=flights[map?.id],guide=hit?.object;
  // Plane04 and Object05 also contain broad, flat landings.
  if(!rules||!guide||hit.face?.normal.y>.99)return;
  let mesh=byGuide.get(guide);
  if(mesh===undefined){
    const rule=rules.find(([pattern])=>pattern.test(guide.name));
    mesh=rule&&map.colliders?.includes(guide) ? map.model?.getObjectByName(rule[1]) : null;
    if(mesh&&!byMesh.has(mesh))indexTreads(mesh,rule[2]);
    byGuide.set(guide,mesh??null);
  }
  if(!mesh?.visible)return;
  const triangles=byMesh.get(mesh).get(key(cell(x),cell(z)));
  if(!triangles)return;
  // The gorge guide runs above the step noses, while Jinhua's quay steps
  // are built on top of their ramp. Bound the search to the current flight.
  const y=hit.point.y,low=y-(map.id==='sn03' ? .75 : .3);
  down.origin.set(x,y+(map.id==='sn13' ? .4 : .3),z);
  let top;
  for(const {a,b,c} of triangles){
    if(down.intersectTriangle(a,b,c,false,point)&&point.y>=low&&(top===undefined||point.y>top))top=point.y;
  }
  return top;
}
