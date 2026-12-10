import * as THREE from './vendor/three.module.js';

// Per-collider triangle grid.
//
// StaticColliderIndex buckets whole objects into 16 m cells, and every object
// whose bounding box spans more than 8x8 cells is kept in a `large` list that is
// handed to *every* query. Retail maps are split into hundreds of small objects,
// so that works; a community map authored as a dozen map-wide meshes puts 200k+
// triangles behind every wall probe, and the traversal code casts dozens of
// probes per frame -- that is what made sn38 stutter on every jump.
//
// This module keeps Mesh.raycast's contract (world distance, world point, local
// face normal) but only tests the triangles in the cells the ray crosses. Cell
// size is derived per collider from its triangle count, so a dense 80k-triangle
// courtyard and a sparse ground slab both land near TARGET_TRIS_PER_CELL. Small
// meshes keep the stock raycast, so nothing changes for maps that were fine.

const MIN_TRIANGLES = 96;            // below this the stock loop is already cheap
const TARGET_TRIS_PER_CELL = 64;
const MIN_CELL_SIZE = 0.75;
const MAX_CELL_SIZE = 32;
const MAX_CELLS = 1 << 16;
const MAX_CELLS_PER_TRIANGLE = 128;
const CELL_COVERAGE = 8;             // metres, document-space resolution of the coverage grid

const _box = new THREE.Box3();
const _corner = new THREE.Vector3();

function ensureWorldMatrices(objects) {
  for (const object of objects) if (object.matrixAutoUpdate) object.updateMatrixWorld(true);
}

function worldBox(object) {
  const geometry = object?.geometry;
  if (!geometry) return null;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  if (!geometry.boundingBox) return null;
  _box.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld);
  return Number.isFinite(_box.min.x + _box.max.z) ? _box : null;
}

// Marks every coverage cell a single collider's triangles touch. Cell count is
// capped per triangle so a full-map slab cannot expand into millions of inserts.
function fillObject(index, object, slot, stamp) {
  const geometry = object?.geometry;
  const position = geometry?.attributes?.position;
  if (!position) { index.always.push(slot); return; }
  const total = Math.floor((geometry.index ? geometry.index.count : position.count) / 3);
  if (!total) { index.always.push(slot); return; }
  const { cellSize, minX, minZ, nx, nz, stamps, cells } = index;
  const matrix = object.matrixWorld;
  for (let t = 0; t < total; t++) {
    let tMinX = Infinity, tMaxX = -Infinity, tMinZ = Infinity, tMaxZ = -Infinity;
    for (let k = 0; k < 3; k++) {
      const vertex = geometry.index ? geometry.index.getX(t * 3 + k) : t * 3 + k;
      _corner.set(position.getX(vertex), position.getY(vertex), position.getZ(vertex)).applyMatrix4(matrix);
      if (_corner.x < tMinX) tMinX = _corner.x; if (_corner.x > tMaxX) tMaxX = _corner.x;
      if (_corner.z < tMinZ) tMinZ = _corner.z; if (_corner.z > tMaxZ) tMaxZ = _corner.z;
    }
    if (!Number.isFinite(tMinX + tMaxX + tMinZ + tMaxZ)) { index.always.push(slot); return; }
    const x0 = Math.max(minX, Math.floor(tMinX / cellSize)), x1 = Math.min(minX + nx - 1, Math.floor(tMaxX / cellSize));
    const z0 = Math.max(minZ, Math.floor(tMinZ / cellSize)), z1 = Math.min(minZ + nz - 1, Math.floor(tMaxZ / cellSize));
    if (x1 < x0 || z1 < z0) continue;
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) { index.always.push(slot); return; }
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = (ix - minX) * nz + (iz - minZ);
        if (stamps[key] === stamp) continue;
        stamps[key] = stamp;
        let list = cells.get(key);
        if (!list) { list = []; cells.set(key, list); }
        list.push(slot);
      }
    }
  }
}

const _inverse = new THREE.Matrix4();
const _ray = new THREE.Ray();
const _point = new THREE.Vector3();
const _world = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _edge1 = new THREE.Vector3();
const _edge2 = new THREE.Vector3();

// Opt-in counters for the map-check harness; the branch is free when disabled.
export const colliderGridStats = { enabled: false, rays: 0, tests: 0, cells: 0 };

function triangleNormal(tris, t, target) {
  const o = t * 9;
  const ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
  _edge1.set(tris[o + 3] - ax, tris[o + 4] - ay, tris[o + 5] - az);
  _edge2.set(tris[o + 6] - ax, tris[o + 7] - ay, tris[o + 8] - az);
  return target.crossVectors(_edge1, _edge2).normalize();
}

// Möller–Trumbore. `side` is 0 for double sided, 1 front only, -1 back only.
function intersectTriangle(ray, tris, t, side) {
  const o = t * 9;
  const ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
  const e1x = tris[o + 3] - ax, e1y = tris[o + 4] - ay, e1z = tris[o + 5] - az;
  const e2x = tris[o + 6] - ax, e2y = tris[o + 7] - ay, e2z = tris[o + 8] - az;
  const px = ray.direction.y * e2z - ray.direction.z * e2y;
  const py = ray.direction.z * e2x - ray.direction.x * e2z;
  const pz = ray.direction.x * e2y - ray.direction.y * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-9 && det < 1e-9) return -1;
  if (side > 0 && det < 0) return -1;
  if (side < 0 && det > 0) return -1;
  const inv = 1 / det;
  const tx = ray.origin.x - ax, ty = ray.origin.y - ay, tz = ray.origin.z - az;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < -1e-7 || u > 1.0000001) return -1;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (ray.direction.x * qx + ray.direction.y * qy + ray.direction.z * qz) * inv;
  if (v < -1e-7 || u + v > 1.0000001) return -1;
  const depth = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return depth > 1e-7 ? depth : -1;
}

function bakeTriangles(geometry) {
  const position = geometry.attributes?.position;
  if (!position) return null;
  const index = geometry.index;
  const triangles = Math.floor((index ? index.count : position.count) / 3);
  if (triangles < MIN_TRIANGLES) return null;
  const tris = new Float32Array(triangles * 9);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    for (let k = 0; k < 3; k++) {
      const vertex = index ? index.getX(t * 3 + k) : t * 3 + k;
      const x = position.getX(vertex), y = position.getY(vertex), z = position.getZ(vertex);
      tris[o + k * 3] = x; tris[o + k * 3 + 1] = y; tris[o + k * 3 + 2] = z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
  }
  if (!Number.isFinite(minX + minY + minZ + maxX + maxY + maxZ)) return null;
  return { tris, triangles, box: { minX, minY, minZ, maxX, maxY, maxZ } };
}

// One cell per TARGET_TRIS_PER_CELL triangles, on average. Using the footprint
// instead of a fixed 8 m keeps dense meshes from stuffing ~1500 triangles into a
// single cell while sparse meshes still get big cells.
function chooseCellSize(box, triangles) {
  const width = Math.max(1e-3, box.maxX - box.minX);
  const depth = Math.max(1e-3, box.maxZ - box.minZ);
  const cells = Math.max(1, triangles / TARGET_TRIS_PER_CELL);
  let size = Math.sqrt((width * depth) / cells);
  size = Math.min(MAX_CELL_SIZE, Math.max(MIN_CELL_SIZE, size));
  while (Math.ceil(width / size) * Math.ceil(depth / size) > MAX_CELLS) size *= 1.5;
  return size;
}

function buildGrid(baked, cellSize) {
  const { tris, triangles, box } = baked;
  const { minX, minZ } = box;
  const nx = Math.max(1, Math.ceil((box.maxX - minX) / cellSize));
  const nz = Math.max(1, Math.ceil((box.maxZ - minZ) / cellSize));
  const cells = nx * nz;
  const offsets = new Int32Array(cells + 1);
  const ranges = new Int32Array(triangles * 2);
  const huge = [];
  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    let tMinX = Infinity, tMaxX = -Infinity, tMinZ = Infinity, tMaxZ = -Infinity;
    for (let k = 0; k < 3; k++) {
      const x = tris[o + k * 3], z = tris[o + k * 3 + 2];
      if (x < tMinX) tMinX = x; if (x > tMaxX) tMaxX = x;
      if (z < tMinZ) tMinZ = z; if (z > tMaxZ) tMaxZ = z;
    }
    const x0 = Math.max(0, Math.floor((tMinX - minX) / cellSize));
    const x1 = Math.min(nx - 1, Math.floor((tMaxX - minX) / cellSize));
    const z0 = Math.max(0, Math.floor((tMinZ - minZ) / cellSize));
    const z1 = Math.min(nz - 1, Math.floor((tMaxZ - minZ) / cellSize));
    // Degenerate or map-spanning triangles are cheaper to test on every ray.
    if (x1 < x0 || z1 < z0 || (x1 - x0 + 1) * (z1 - z0 + 1) > MAX_CELLS_PER_TRIANGLE) { ranges[t * 2] = -1; huge.push(t); continue; }
    ranges[t * 2] = z0 * nx + x0; ranges[t * 2 + 1] = z1 * nx + x1;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) offsets[z * nx + x + 1]++;
  }
  for (let c = 0; c < cells; c++) offsets[c + 1] += offsets[c];
  const items = new Int32Array(offsets[cells]);
  const cursor = offsets.slice(0, cells);
  for (let t = 0; t < triangles; t++) {
    const start = ranges[t * 2]; if (start < 0) continue;
    const z0 = Math.floor(start / nx), z1 = Math.floor(ranges[t * 2 + 1] / nx);
    const x0 = start - z0 * nx, x1 = ranges[t * 2 + 1] - z1 * nx;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) items[cursor[z * nx + x]++] = t;
  }
  return { tris, minX, minZ, cellSize, nx, nz, offsets, items, huge: Int32Array.from(huge) };
}

// 2D DDA over every cell the ray crosses. `visit(cell, entryT)` returns false to
// stop early.
function visitCells(grid, origin, direction, far, visit) {
  const { minX, minZ, cellSize, nx, nz } = grid;
  let enter = 0, exit = far;
  const span = (o, d, lo, size) => {
    const near = lo - o, away = near + size;
    if (Math.abs(d) < 1e-12) return near <= 0 && away >= 0 ? null : false;
    const a = near / d, b = away / d;
    enter = Math.max(enter, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
    return exit >= enter ? null : false;
  };
  if (span(origin.x, direction.x, minX, nx * cellSize) === false) return;
  if (span(origin.z, direction.z, minZ, nz * cellSize) === false) return;
  let x = Math.min(nx - 1, Math.max(0, Math.floor((origin.x + direction.x * enter - minX) / cellSize)));
  let z = Math.min(nz - 1, Math.max(0, Math.floor((origin.z + direction.z * enter - minZ) / cellSize)));
  const stepX = direction.x > 0 ? 1 : -1, stepZ = direction.z > 0 ? 1 : -1;
  const movingX = Math.abs(direction.x) > 1e-12, movingZ = Math.abs(direction.z) > 1e-12;
  let tMaxX = movingX ? (minX + (x + (stepX > 0 ? 1 : 0)) * cellSize - origin.x) / direction.x : Infinity;
  let tMaxZ = movingZ ? (minZ + (z + (stepZ > 0 ? 1 : 0)) * cellSize - origin.z) / direction.z : Infinity;
  const tDeltaX = movingX ? Math.abs(cellSize / direction.x) : Infinity;
  const tDeltaZ = movingZ ? Math.abs(cellSize / direction.z) : Infinity;
  let t = enter;
  while (t <= exit) {
    if (visit(z * nx + x, t) === false) return;
    if (tMaxX < tMaxZ) { x += stepX; t = tMaxX; tMaxX += tDeltaX; if (x < 0 || x >= nx) return; }
    else { z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; if (z < 0 || z >= nz) return; }
  }
}

// Local-space ray/box slab test. `_collisionCandidates` hands every probe ~75
// colliders, so most of them are rejected here before any grid walk.
function rayHitsBox(box, o, d, far) {
  let t0 = 0, t1 = far;
  for (let axis = 0; axis < 3; axis++) {
    const oa = axis === 0 ? o.x : axis === 1 ? o.y : o.z;
    const da = axis === 0 ? d.x : axis === 1 ? d.y : d.z;
    const lo = axis === 0 ? box.minX : axis === 1 ? box.minY : box.minZ;
    const hi = axis === 0 ? box.maxX : axis === 1 ? box.maxY : box.maxZ;
    if (Math.abs(da) < 1e-12) { if (oa < lo || oa > hi) return false; continue; }
    const inv = 1 / da;
    let near = (lo - oa) * inv, away = (hi - oa) * inv;
    if (near > away) { const swap = near; near = away; away = swap; }
    if (near > t0) t0 = near;
    if (away < t1) t1 = away;
    if (t0 > t1) return false;
  }
  return true;
}

export function installColliderGrid(mesh, { cellSize = 0 } = {}) {
  if (!mesh?.geometry || mesh.raycast?.isColliderGrid) return null;
  const baked = bakeTriangles(mesh.geometry);
  if (!baked) return null;
  const grid = buildGrid(baked, cellSize > 0 ? cellSize : chooseCellSize(baked.box, baked.triangles));
  const { tris, offsets, items, huge, box } = { ...grid, box: baked.box };
  const side = mesh.material?.side === THREE.FrontSide ? 1 : mesh.material?.side === THREE.BackSide ? -1 : 0;
  mesh.updateMatrixWorld(true);
  const scale = mesh.matrixWorld.getMaxScaleOnAxis() || 1;
  // Colliders are static (matrixAutoUpdate is false on them), so the inverse is
  // built once instead of on every probe.
  const inverse = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
  // One marker per triangle keeps a triangle that straddles cells from being
  // reported twice, exactly like the stock per-triangle loop.
  const seen = new Int32Array(baked.triangles);
  let stamp = 0;

  mesh.userData.colliderGrid = { triangles: baked.triangles, cells: grid.nx * grid.nz, cellSize: grid.cellSize, huge: huge.length };

  const raycast = function raycast(raycaster, intersects) {
    // Static collider: the grid lives in local space, so the ray is brought into
    // it exactly like Mesh.raycast does, then the hit point is pushed back.
    _ray.copy(raycaster.ray).applyMatrix4(inverse);
    const localFar = raycaster.far / scale;
    const stats = colliderGridStats.enabled ? colliderGridStats : null;
    if (stats) stats.rays++;
    if (!rayHitsBox(box, _ray.origin, _ray.direction, localFar)) return;
    stamp = stamp === 0x3fffffff ? 1 : stamp + 1;
    const test = t => {
      if (seen[t] === stamp) return;
      seen[t] = stamp;
      if (stats) stats.tests++;
      const depth = intersectTriangle(_ray, tris, t, side);
      if (depth <= 0 || depth > localFar) return;
      _point.copy(_ray.origin).addScaledVector(_ray.direction, depth);
      _world.copy(_point).applyMatrix4(this.matrixWorld);
      const distance = raycaster.ray.origin.distanceTo(_world);
      if (distance < raycaster.near || distance > raycaster.far) return;
      const face = { a: 0, b: 1, c: 2, normal: triangleNormal(tris, t, new THREE.Vector3()), materialIndex: 0 };
      _normal.copy(face.normal);
      if (_normal.dot(_ray.direction) > 0) _normal.multiplyScalar(-1);
      intersects.push({ distance, point: _world.clone(), object: this, face, faceIndex: t, normal: _normal.clone() });
    };
    for (let i = 0; i < huge.length; i++) test(huge[i]);
    // Every hit along the ray, not just the nearest one: callers rely on
    // intersectObjects returning the full sorted list (a wall face may be nearer
    // than the floor a probe looks for).
    visitCells(grid, _ray.origin, _ray.direction, localFar, (cell, entry) => {
      if (entry > localFar) return false;
      const end = offsets[cell + 1];
      if (stats) stats.cells++;
      for (let i = offsets[cell]; i < end; i++) test(items[i]);
      return true;
    });
  };
  raycast.isColliderGrid = true;
  mesh.raycast = raycast;
  return mesh.userData.colliderGrid;
}

export function installColliderGrids(meshes, options) {
  let installed = 0, triangles = 0;
  for (const mesh of meshes) {
    const info = installColliderGrid(mesh, options);
    if (info) { installed++; triangles += info.triangles; }
  }
  return { installed, triangles };
}

// StaticColliderIndex decides "near" from whole-object bounding boxes, so a map
// authored as a few map-wide meshes ends up with almost every collider in its
// `large` list -- which is handed to *every* probe. Retail maps never hit that
// because their geometry arrives as hundreds of small objects.
//
// This index keeps the same XZ-only "which colliders can this column touch"
// contract, but fills cells from the triangles themselves, so one huge mesh only
// shows up where it actually has geometry. Degenerate triangles that cover the
// whole map (ground planes, big river slabs) go into `always`.
export class ColliderCoverageIndex {
  constructor(objects, { cellSize = CELL_COVERAGE } = {}) {
    this.objects = objects;
    this.length = objects.length;
    this.cellSize = cellSize;
    this.cells = new Map();
    this.always = [];
    if (!objects.length) { this.cells = new Map(); this.nx = this.nz = this.minX = this.minZ = 0; return; }
    ensureWorldMatrices(objects);
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const object of objects) {
      const box = worldBox(object);
      if (!box) continue;
      if (box.min.x < minX) minX = box.min.x; if (box.max.x > maxX) maxX = box.max.x;
      if (box.min.z < minZ) minZ = box.min.z; if (box.max.z > maxZ) maxZ = box.max.z;
    }
    this.minX = Math.floor(minX / cellSize); this.minZ = Math.floor(minZ / cellSize);
    // A map of colliders without usable geometry would leave the extents at
    // +/-Infinity; treat every one of them as always-near instead.
    if (!Number.isFinite(minX + minZ + maxX + maxZ)) {
      this.minX = 0; this.minZ = 0; this.nx = 1; this.nz = 1; this.stamps = new Int32Array(0);
      for (let i = 0; i < objects.length; i++) this.always.push(i);
      return;
    }
    this.nx = Math.max(1, Math.ceil(maxX / cellSize) - this.minX + 1);
    this.nz = Math.max(1, Math.ceil(maxZ / cellSize) - this.minZ + 1);
    // One stamp per cell lets a mesh with thousands of triangles in the same
    // cell register only once.
    this.stamps = new Int32Array(this.nx * this.nz);
    let stamp = 0;
    for (let i = 0; i < objects.length; i++) {
      stamp++;
      fillObject(this, objects[i], i, stamp);
    }
  }
  near(x, z, radius = 1) {
    if (!Number.isFinite(x + z + radius) || radius < 0) return this.objects;
    const size = this.cellSize;
    const x0 = Math.floor((x - radius) / size), x1 = Math.floor((x + radius) / size);
    const z0 = Math.floor((z - radius) / size), z1 = Math.floor((z + radius) / size);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) return this.objects;
    const found = new Set(this.always);
    const ax = Math.max(x0, this.minX), bx = Math.min(x1, this.minX + this.nx - 1);
    const az = Math.max(z0, this.minZ), bz = Math.min(z1, this.minZ + this.nz - 1);
    for (let ix = ax; ix <= bx; ix++) {
      for (let iz = az; iz <= bz; iz++) {
        const list = this.cells.get((ix - this.minX) * this.nz + (iz - this.minZ));
        if (list) for (let i = 0; i < list.length; i++) found.add(list[i]);
      }
    }
    const out = new Array(found.size);
    let cursor = 0;
    for (const slot of found) out[cursor++] = this.objects[slot];
    return out;
  }
}
