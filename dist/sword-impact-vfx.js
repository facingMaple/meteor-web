import * as THREE from './vendor/three.module.js';

const up = new THREE.Vector3(0, 1, 0);
const unit = x => Math.min(1, Math.max(0, x));
const smooth = x => unit(x) ** 2 * (3 - 2 * unit(x));
function seed(n) {
  const k = Math.sin(n * 351.41 + 166.2) * 3775.733;
  return k - Math.floor(k);
}

function radialMap(dust) {
  const side = 96, data = new Uint8Array(side * side * 4);
  function noise(x, y) {
    const u = Math.floor(x), v = Math.floor(y), k = u + v * 321;
    const a = smooth(x - u), b = smooth(y - v);
    return (seed(k)*(1-a) + seed(k+1)*a)*(1-b) + (seed(k+321)*(1-a) + seed(k+322)*a)*b;
  }
  data.fill(255);
  for (let i = 0; i < side * side; i++) {
    const x = (i % side + .5) * 2 / side - 1, y = (Math.floor(i / side) + .5) * 2 / side - 1;
    const r = x*x + y*y;
    let alpha = Math.exp(-r*6)*.66 + Math.exp(-r*44)*.34;
    if (dust) {
      const f = noise(x*4,y*4)*.45 + noise(x*9,y*9)*.27 + noise(x*19,y*19)*.17 + noise(x*30,y*30)*.11;
      alpha = smooth(1 - r*1.15 + (f-.53)*1.7) * unit(f*1.86 - .38);
    }
    data[i*4+3] = Math.round(255 * alpha);
  }
  const map = new THREE.DataTexture(data, side, side);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// One upload per material across all fighters. A clash never creates GPU objects per frame.
class Batch {
  constructor(scene, count, order, map = null, additive = true) {
    const geometry = new THREE.BufferGeometry();
    const attr = size => new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    this.positions = attr(3);
    this.colors = attr(4);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('color', this.colors);
    if (map) {
      const uv = new Float32Array(count * 2);
      for (let i = 0; i < uv.length; i += 12) uv.set([0,0, 1,0, 1,1, 0,0, 1,1, 0,1], i);
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide
    }));
    this.mesh.material.forceSinglePass = true;
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = order;
    this.tint = new THREE.Color();
    this.count = 0;
    scene.add(this.mesh);
  }
  vertex(p, alpha) {
    const {r,g,b} = this.tint;
    this.positions.setXYZ(this.count, p.x,p.y,p.z);
    this.colors.setXYZW(this.count++, r,g,b,unit(alpha));
  }
  submit() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0, this.count);
    if (this.count) for (const attr of [this.positions, this.colors]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * attr.itemSize);
      attr.needsUpdate = true;
    }
    this.count = 0;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}

export class SwordImpactVfx {
  constructor(scene, limit) {
    this.streaks = new Batch(scene, limit * 91 * 6, 71);
    this.glow = new Batch(scene, limit * 18 * 6, 68, radialMap(false));
    this.dust = new Batch(scene, limit * 20 * 6, 34, radialMap(true), false);
    this.batches = [this.streaks, this.glow, this.dust];
    this.right = new THREE.Vector3();
    this.top = new THREE.Vector3();
    this.corner = new THREE.Vector3();
    this.span = new THREE.Vector3();
    this.mid = new THREE.Vector3();
  }
  billboard(batch, p, color, width, height, alpha) {
    if (alpha <= .002) return;
    batch.tint.setHex(color);
    const v = (x,y) => batch.vertex(this.corner.copy(p).addScaledVector(this.right,width*x).addScaledVector(this.top,height*y),alpha);
    v(-.5,-.5); v(.5,-.5); v(.5,.5); v(-.5,-.5); v(.5,.5); v(-.5,.5);
  }
  lance(view, a, b, w, color, alpha, core = .38) {
    const edge = this.streaks;
    const mid = this.mid.lerpVectors(a,b,core);
    const span = this.span.subVectors(b,a).cross(view).setLength(w);
    edge.tint.setHex(color);
    const side = s => edge.vertex(this.corner.copy(mid).addScaledVector(span,s),alpha);
    edge.vertex(a,0); side(1); side(-1);
    side(1); edge.vertex(b,.17*alpha); side(-1);
  }
  flash({ point:p, cut, age:t, kind }, camera) {
    if (t > .22) return;
    const steel = kind === 'guard', strong = kind === 'break';
    const scale = strong ? 1.41 : steel ? 1.05 : kind === 'finish' ? .91 : .58;
    const view = camera.position.clone().sub(p).normalize();
    const ortho = new THREE.Vector3().crossVectors(view,cut).normalize();
    const hot = Math.exp(-t*21);
    if (t < .15) {
      this.billboard(this.glow,p,steel ? 0x80dbff : 0xffa341,scale*1.31,scale*1.31,.98*hot);
      this.billboard(this.glow,p,steel ? 0xecfdff : 0xffedc3,.52,.52,1.24*hot);
      const tail = p.clone().addScaledVector(cut,(-.69+t*2.7)*scale);
      const end = p.clone().addScaledVector(cut,(1.14+t*3.1)*scale);
      this.lance(view,tail,end,.078*scale,steel ? 0x82deff : 0xff9125,hot*.83);
      this.lance(view,tail,end,.023*scale,0xfffbe4,hot*1.45);
      this.lance(view,p.clone().addScaledVector(ortho,-.33),p.clone().addScaledVector(ortho,.33),.016,0xffdc89,hot);
    }
    const total = strong ? 44 : steel ? 32 : 18;
    for (let i=0; i<total; i++) {
      const n = (strong ? 313 : steel ? 0 : 626) + i*13, r = seed(n+1);
      const life = t / ((.104+seed(n+4)*.112)*(strong ? 1.24 : 1));
      if (life >= 1) continue;
      const angle = (seed(n+2)-.5)*(i%5===0 ? 4.9 : 1.83) + (i%3===0 ? Math.PI : 0);
      const dir = cut.clone().multiplyScalar(Math.cos(angle)).addScaledVector(ortho,Math.sin(angle))
        .addScaledVector(view,(seed(n+3)-.4)*.55).normalize();
      const speed = (5.2+r*12.5)*scale;
      const at = u => p.clone().addScaledVector(dir,.035+speed*(1-Math.exp(-5*u))/5).addScaledVector(up,-9*u*u);
      const start = at(Math.max(0,t+.009-.023*(1+r))), end = at(t+.01+.024*r);
      const fade = 1-life**1.25, width = (.006+.012*seed(n+5))*scale*(1.2-life*.65);
      this.lance(view,start,end,width*2.4,steel ? 0x7ab0ee : 0xff6e28,fade*.58,.77);
      this.lance(view,start,end,width,steel ? (i%3 ? 0xdffbff : 0xffe3a3) : (i%3 ? 0xffdf88 : 0xfff8ed),fade*1.33,.73);
      if (i%3===0) this.billboard(this.glow,end,steel ? 0x78edff : 0xff9528,.19,.19,fade*.53);
    }
  }
  landing({ point, age:t }) {
    const spread = 1-Math.exp(-7*t);
    for (let i=0; i<20; i++) {
      const b = i*127+1, angle = 2*Math.PI*(i+seed(b)*.83)/20, r = seed(b+2), u = seed(b+3);
      const delta = t-.058*seed(b+4);
      if (delta<0) continue;
      const dist = .34+(1-Math.exp(-7*delta))*(.98+r*1.58), h = .135+Math.sin(delta*5.1)*(.11+u*.39);
      const p = point.clone().set(point.x+Math.cos(angle)*dist,point.y+h,point.z+Math.sin(angle)*dist);
      const alpha = (1-smooth(delta/(.39+.31*r)))*(.49+.29*u)*smooth((delta+.005)*26);
      const length = (.78+spread*1.43)*(.65+u*.7);
      this.billboard(this.dust,p,i%3===0 ? 0x858579 : i%2 ? 0xe6d7b9 : 0xc2beb0,length,length*(.36+.27*r),alpha);
    }
  }
  draw(active, camera) {
    this.visible = active.length > 0;
    if (!this.visible) { for (const batch of this.batches) batch.submit(); return; }
    this.right.set(1,0,0).applyQuaternion(camera.quaternion);
    this.top.set(0,1,0).applyQuaternion(camera.quaternion);
    for (const effect of active) {
      if (effect.kind === 'land') this.landing(effect);
      else this.flash(effect,camera);
    }
    for (const batch of this.batches) batch.submit();
  }
  dispose() { for (const batch of this.batches) batch.dispose(); }
}
