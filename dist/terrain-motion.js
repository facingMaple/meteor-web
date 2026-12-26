import {Triangle, Vector3} from './vendor/three.module.js';

// Static terrain only. Doors, breakables and traps move independently
// and continue to use the engine's live scene probes.
const fields = new WeakMap();
const cell = 4;
const key = (x,z) => x * 65536 + z;

function cliffField(colliders,mapId) {
  const grid = new Map(), tri = new Triangle(), normal = new Vector3();
  function addFace(name,a,b,c) {
    const wall = {spire:name==='Box02'||name==='Box23', vertices:[a.clone(), b.clone(), c.clone()],
      bottom:Math.min(a.y,b.y,c.y), top:Math.max(a.y,b.y,c.y),
      left:Math.min(a.x,b.x,c.x), right:Math.max(a.x,b.x,c.x),
      near:Math.min(a.z,b.z,c.z), far:Math.max(a.z,b.z,c.z)};
    // Pad by more than the actor radius, so each short step visits one cell.
    for (let x=Math.floor((wall.left-1)/cell); x<=Math.floor((wall.right+1)/cell); x++) {
      for (let z=Math.floor((wall.near-1)/cell); z<=Math.floor((wall.far+1)/cell); z++) {
        const id=key(x,z);
        if (!grid.has(id)) grid.set(id,[]);
        grid.get(id).push(wall);
      }
    }
  }
  // The hanging bridges have top and bottom contact planes, but no sides.
  // Close the two long edges down to the underside of the wooden boards.
  // Only a body arriving from the side should meet them, not a descending
  // foot over the deck. The centre seam of each strip must remain open.
  const down=new Vector3(0,-.18,0);
  function bridgeEdge(a,b){
    if(Math.abs(a.x-b.x)<1 || Math.abs(a.z+1.32)<1.9 || Math.abs(b.z+1.32)<1.9)return;
    const c=b.clone().add(down),d=a.clone().add(down);
    addFace('T',a,b,c);
    addFace('T',c,d,a);
  }
  for (const {geometry, matrixWorld, name} of colliders) {
    // Closely spaced palace columns already stop the engine's axis probes.
    // Projecting a second radius at their corners traps actors by the rails.
    if(mapId==='sn05' && name==='linder21')continue;
    const {position} = geometry.attributes, index = geometry.index;
    for (let i=0; i<(index?.count ?? position.count); i+=3) {
      tri.setFromAttributeAndIndices(position, index ? index.getX(i) : i,
        index ? index.getX(i+1) : i+1, index ? index.getX(i+2) : i+2);
      const {a,b,c} = tri;
      a.applyMatrix4(matrixWorld); b.applyMatrix4(matrixWorld); c.applyMatrix4(matrixWorld);
      tri.getNormal(normal);
      if(mapId==='sn01' && name==='T' && normal.y>.65){
        bridgeEdge(a,b);bridgeEdge(b,c);bridgeEdge(c,a);
      }
      // The palace has two-sided vaulted passages. A horizontal jump can
      // meet the declining underside of a roof without any upward motion
      // for the ceiling probe to catch. Keep the tiled tops walkable.
      if (Math.abs(normal.y) >= .65) {
        if(mapId!=='sn05' || normal.y>-.65 || normal.y<-.99)continue;
        const band=geometry.groups.find(g=>i>=g.start && i<g.start+g.count);
        if(band?.materialIndex!==9 && band?.materialIndex!==10)continue;
      }
      if (!normal.lengthSq()) continue;
      addFace(name,a,b,c);
    }
  }
  return grid;
}

// Slice each triangle to the height of the body before checking its footprint.
// A projected whole triangle would close arches and block the top of a step.
const lower = Array.from({length:4},()=>new Vector3());
const upper = Array.from({length:5},()=>new Vector3());
function clip(src,count,dst,y,sign) {
  let n=0;
  for (let i=0,j=count-1; i<count; j=i++) {
    const a=src[j], b=src[i], keep=(b.y-y)*sign>=0;
    if (((a.y-y)*sign>=0)!==keep) dst[n++].lerpVectors(a,b,(y-a.y)/(b.y-a.y));
    if (keep) dst[n++].copy(b);
  }
  return n;
}

export function terrainWalls(map) {
  if (!map?.colliders || (map.id!=='sn01' && map.id!=='sn03' && map.id!=='sn05' && map.id!=='sn14')) return null;
  let grid = fields.get(map);
  if (!grid) {
    grid = cliffField(map.colliders,map.id);
    grid.karst = map.id==='sn01';
    fields.set(map,grid);
  }
  return grid;
}

// Find the separating line through the closest point to the previous centre.
// A descending fighter must follow a wall that leans out below them, even when
// their horizontal speed is zero. Keep the component along the wall free.
export function clearCliffs(grid, start, end, radius, step, height) {
  const walls=grid.get(key(Math.floor(end.x/cell), Math.floor(end.z/cell)));
  if (!walls) return;
  // At the back of the two single-storey spawn rooms, project the wall
  // to floor level during jumps. Otherwise the wider ceiling lets an
  // airborne actor fall behind the low pillars into an enclosed crevice.
  const room=grid.karst && Math.abs(end.x+.886)>75;
  const lo=room ? Math.min(end.y+step,12.4) : end.y+step, hi=end.y+height;
  let lastX=0,lastZ=0;
  for (let pass=0; pass<3; pass++) {
    let penetration=1e-6, pushX=0, pushZ=0;
    for (const w of walls) {
      if (w.top<=lo || w.bottom>=hi || end.x+radius<w.left || end.x-radius>w.right ||
          end.z+radius<w.near || end.z-radius>w.far) continue;
      const count=clip(lower,clip(w.vertices,3,lower,lo,1),upper,hi,-1);
      let best=Infinity, nx=0, nz=0;
      for (let i=0,j=count-1; i<count; j=i++) {
        const a=upper[j], b=upper[i], dx=b.x-a.x, dz=b.z-a.z;
        const sx=start.x-a.x, sz=start.z-a.z, len2=dx*dx+dz*dz;
        const t=len2 ? Math.max(0,Math.min(1,(sx*dx+sz*dz)/len2)) : 0;
        const x=sx-dx*t, z=sz-dz*t, dist=x*x+z*z;
        if (dist<best) { best=dist; nx=x; nz=z; }
      }
      if (best<1e-14 || !Number.isFinite(best)) continue;
      const distance=Math.sqrt(best);
      nx/=distance; nz/=distance;
      const depth=radius-distance-(end.x-start.x)*nx-(end.z-start.z)*nz;
      if (depth>penetration) {
        penetration=depth; pushX=nx*depth; pushZ=nz*depth;
      }
    }
    if (!pushX && !pushZ) break;
    // A second, opposing correction between two tapered rocks can force
    // the centre through the first one. Split that overlap between them.
    if(grid.karst && lastX*pushX+lastZ*pushZ<0){
      end.x+=pushX*.5; end.z+=pushZ*.5;
      break;
    }
    end.x+=pushX; end.z+=pushZ;
    lastX=pushX; lastZ=pushZ;
  }
  if (grid.karst) guideStairs(walls, end, radius);
}

// Narrow fissures between the two side staircases and the adjoining static
// stalagmites taper shut. If the actor would step into such a slit, keep
// their feet on the tread. Leave gaps wider than a body free to fall through.
function guideStairs(walls, p, radius) {
  if(Math.abs(p.x)<62 || p.y>12.4+2*radius)return;
  // The landing spans 16 m across, with two 16 m runs down to y=6.
  // At the bridges its front projects another 2.144 m into the chamber.
  const side=Math.sign(p.x), z=Math.abs(p.z+1.275);
  const edge=-.886+side*(z<8 ? 63.856 : 66);
  const gap=(edge-p.x)*side;
  // Include one half-radius of approach, matching horizontal substeps.
  if(Math.abs(gap)>2.5*radius)return;
  const tread=Math.max(6,12.4-.4*Math.max(0,z-8));
  if(p.y<tread-radius){
    // Below the lip never let a spire's reaction push through the riser.
    if(gap<radius)p.x=edge-side*radius;
    return;
  }
  if(gap<=0 || p.y>tread+2*radius || z<2.05)return;
  for(const w of walls){
    if(!w.spire || w.bottom>=tread || w.top<=0 || p.z+radius<w.near || p.z-radius>w.far)continue;
    if(w.left>edge+2*radius || w.right<edge-2*radius)continue;
    p.x+=side*Math.min(gap+.02,radius);
    return;
  }
}
