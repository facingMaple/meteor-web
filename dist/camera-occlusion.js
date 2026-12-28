import { Matrix4, Vector4 } from './vendor/three.module.js';

// Test the *rendered* scenery, including details missing from collision meshes.
// Work after project_vertex so batches, instances and wind deformers all use
// the position rendered by Three. No per-frame scene traversal or readback.
const projection = '#include <project_vertex>';
const clipping = '#include <clipping_planes_fragment>';
const varying = 'varying vec4 vHeroSight;\n';
// The cave pool and JinHua puddles render the map again from a mirrored
// camera. Ignore those passes but allow the main view's small impact kick.
const project = `
  vHeroSight = heroBasis * mvPosition;
  if (abs(cameraPosition.y - heroEyeY) > .1) vHeroSight.z = -1.0;
`;
const mask = `
  {
    // x,y are metres in the plane facing the camera. z is the fraction of
    // camera-to-chest depth. w is signed horizontal distance to the player
    // plane, which prevents a pitched camera revealing a wall beyond them.
    vec4 s = vHeroSight;
    if (heroSight.w > 0.0 && s.z > 0.0 && s.z < 1.0 && s.w > 0.0 && abs(s.x) < .84*s.z) {
      float aboveFeet = dot(s.yz, heroSight.xy) + heroSight.z;
      vec2 local = s.xy / s.z;
      local.y = max(abs(local.y) - .72*heroSight.x, 0.0);
      float fade = (1.0 - smoothstep(.16, .7056, dot(local,local)))
        * smoothstep(.12, .48, aboveFeet) * smoothstep(.0, .22, s.w) * heroSight.w;
      // Stable screen coordinates give the same holes through several layers
      // of roof tiles, without transparent sorting or flickering frame noise.
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      if (grain < fade) discard;
    }
  }
`;

function sceneryMaterials(map) {
  const selected = new Set(), excluded = new Set();
  function visit(node, protectedNode = false) {
    if (!node.visible && node !== map.model) return;
    // JinHua's moving bridge spans share the stone and rail materials of
    // the fixed bridge. Everything else under DES belongs to gameplay.
    if (node === map.props?.group || node.userData.nativeSceneModels) {
      for (const child of node.children) visit(child, !/^D_bridge0[12]$/i.test(child.name));
      return;
    }
    const skip = protectedNode || node.isSkinnedMesh || node.userData.nativeSceneInstance;
    if (node.isMesh) {
      for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
        if (!m?.visible || !m.depthTest || !m.depthWrite || (m.transparent && !m.alphaTest)) continue;
        if (m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshStandardMaterial)
          (skip ? excluded : selected).add(m);
      }
    }
    for (const child of node.children) visit(child, skip);
  }
  visit(map.model);
  for (const m of excluded) selected.delete(m);
  return selected;
}

export function createCameraOcclusion(map) {
  const basis = { value: new Matrix4() }, sight = { value: new Vector4(0, 0, 0, 0) };
  const eyeY = { value: 0 }, rotation = new Matrix4(), restore = [];
  for (const material of sceneryMaterials(map)) {
    const compile = material.onBeforeCompile, cache = material.customProgramCacheKey;
    const key = cache.call(material);
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      if (!shader.vertexShader.includes(projection) || !shader.fragmentShader.includes(clipping)) return;
      shader.uniforms.heroBasis = basis;
      shader.uniforms.heroSight = sight;
      shader.uniforms.heroEyeY = eyeY;
      shader.vertexShader = varying + 'uniform mat4 heroBasis;\nuniform float heroEyeY;\n' +
        shader.vertexShader.replace(projection, projection + project);
      shader.fragmentShader = varying + 'uniform vec4 heroSight;\n' +
        shader.fragmentShader.replace(clipping, clipping + mask);
    };
    material.customProgramCacheKey = () => key + ':hero-sight-v1';
    material.needsUpdate = true;
    restore.push(() => {
      material.onBeforeCompile = compile;
      material.customProgramCacheKey = cache;
      material.needsUpdate = true;
    });
  }
  return {
    update(camera, feet, dt, active) {
      const params = sight.value;
      if (!active || !feet) { params.w = 0; return; }
      const eye = camera.position, x = feet.x - eye.x, z = feet.z - eye.z;
      const height = eye.y - feet.y, y = 1.2 - height;
      const flat = Math.hypot(x, z), length = Math.hypot(flat, y);
      if (length < .5) { params.w = 0; return; }
      const dx = flat > 0 ? x / flat : 0, dz = flat > 0 ? z / flat : 1;
      const cos = flat / length, sin = y / length;
      eyeY.value = eye.y;
      // Near the vertical, ease the cutoff from the near side of the
      // body to just above the head. No side flips when passing overhead.
      const side = Math.min(1, flat / .55), top = 1 - side;
      // Map a view-space position to the camera-to-player basis. Aim may be
      // off-centre during lock-on. Use the live quaternion before render().
      basis.value.set(
        dz, 0, -dx, 0,
        -dx*sin, cos, -dz*sin, 0,
        dx*cos/length, sin/length, dz*cos/length, 0,
        -dx*side, -Math.sign(y)*top, -dz*side, flat*side + top*(Math.abs(y)-1.15)
      );
      basis.value.multiply(rotation.makeRotationFromQuaternion(camera.quaternion));
      params.set(cos, y, height, Math.min(.94, params.w + dt * 6));
    },
    dispose() {
      sight.value.w = 0;
      for (const undo of restore) undo();
      restore.length = 0;
    }
  };
}
