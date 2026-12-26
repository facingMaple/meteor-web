import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from './vendor/three.module.js';

// Per scene, shared by live and detached casts. Capacities above 32 are
// downsampled, preserving the sample spread even in crowded fights.
export const STYLE_PARTICLE_LIMITS = Object.freeze({ perEmitter: 32, high: 384, low: 144 });

export function createStyleEmitter(node) {
  const { particle: p, keys, offset } = node.source;
  const count = Math.min(p.capacity, STYLE_PARTICLE_LIMITS.perEmitter);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 4), 4));
  geometry.setDrawRange(0, 0);

  // The particle origin and orientation live in its tail, not in the two
  // empty shape bindings. Only the visual instance receives this override.
  const [position, orientation] = p.references;
  node.source = { ...node.source, bindings: [position, orientation] };
  const window = keys.at(-1)[0] - keys[0][0];
  let seed = (offset + 1) >>> 0;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = ([a, b]) => a + (b - a) * random();
  const particles = Array.from({ length: count }, (_, i) => {
    const direction = new Vector3();
    for (let k = 0; k < 3; k++) {
      const value = p.directionFrom[k] + (p.directionTo[k] - p.directionFrom[k]) * random();
      direction.setComponent(k, value + (2 * random() - 1) * p.directionJitter[k]);
    }
    const life = pick(p.lifetimeRange);
    // A burst launches together. For continuous emitters spread births
    // through the first part of the EF window, then recycle on expiry.
    const delay = p.singleCycle ? 0 : Math.min(life, window * .5) * i / count;
    return { direction: direction.normalize(), speed: pick(p.speedRange), delay, life,
      birth: -1, origin: new Vector3(), velocity: new Vector3() };
  });
  return { count, geometry, particles, previous: new Matrix4(), previousTime: -1,
    size: Math.max(.06, Math.min(.24, (p.sizeRange[0] + p.sizeRange[1]) * .006)) };
}

const origin = new Vector3(), previousOrigin = new Vector3();

// EF seconds are authoritative, including hitstop and late network samples.
// Capture each birth in world space so older puffs don't follow a moving foot.
export function sampleStyleEmitter(node, time, matrix, limit) {
  const { emitter, source } = node, p = source.particle;
  const age = time - source.keys[0][0];
  const { geometry, particles, previous, previousTime } = emitter;
  const { position, color } = geometry.attributes;
  origin.setFromMatrixPosition(matrix);
  previousOrigin.setFromMatrixPosition(previous);
  let drawn = 0;
  for (let i = 0; i < limit; i++) {
    const part = particles[Math.floor(i * emitter.count / limit)];
    const elapsed = age - part.delay;
    if (elapsed < 0 || (p.singleCycle && elapsed >= part.life)) continue;
    const birth = part.delay + Math.floor(elapsed / part.life) * part.life;
    if (part.birth !== birth || age < previousTime) {
      part.birth = birth;
      part.origin.copy(origin);
      if (previousTime >= 0 && previousTime < birth && birth < age)
        part.origin.lerp(previousOrigin, (age - birth) / (age - previousTime));
      part.velocity.copy(part.direction).transformDirection(matrix).multiplyScalar(part.speed * .08);
    }
    const t = age - birth, fraction = t / part.life;
    // Web approximation: linear deceleration integrates to half the initial
    // speed over a lifetime. Original start/end keys still clip the emitter.
    const distanceTime = p.slowDown ? t * (1 - .5 * fraction) : t;
    const a = part.origin, v = part.velocity;
    position.setXYZ(drawn, a.x + v.x * distanceTime, a.y + v.y * distanceTime, a.z + v.z * distanceTime);
    let alpha = 1;
    if (p.fadeIn && p.fadeInRatio > 0) alpha = Math.min(alpha, fraction / p.fadeInRatio);
    if (p.fadeOut && p.fadeOutRatio > 0) alpha = Math.min(alpha, (1 - fraction) / p.fadeOutRatio);
    color.setXYZW(drawn++, 1, 1, 1, alpha);
  }
  previous.copy(matrix);
  emitter.previousTime = age;
  geometry.setDrawRange(0, drawn);
  if (drawn) position.needsUpdate = color.needsUpdate = true;
  return drawn;
}
