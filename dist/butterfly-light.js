import * as THREE from './vendor/three.module.js';

const FOREWING = [
  [0, .015], [.13, .25], [.44, .53], [.66, .62], [.58, .34],
  [.57, .21], [.51, .13], [.43, .11], [.36, .047], [.22, .034]
];
const HINDWING = [
  [0, -.017], [.22, .025], [.36, -.018], [.43, -.11], [.41, -.2],
  [.34, -.254], [.27, -.261], [.207, -.386], [.182, -.277], [.101, -.218]
];

function luminousMesh() {
  const positions = [], colors = [];
  const vertex = ([x, y], alpha, [r, g, b]) => {
    positions.push(x, y, 0);
    colors.push(r, g, b, alpha);
  };
  const triangle = (a, b, c, alphas, tint) => {
    vertex(a, alphas[0], tint);
    vertex(b, alphas[1], tint);
    vertex(c, alphas[2], tint);
  };
  const stroke = (points, width, opacity, tint) => {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const length = Math.hypot(dx, dy);
      if (length < 1e-6) continue;
      const x = -dy * width / length, y = dx * width / length;
      const al = [a[0] + x, a[1] + y], ar = [a[0] - x, a[1] - y];
      const bl = [b[0] + x, b[1] + y], br = [b[0] - x, b[1] - y];
      triangle(al, a, bl, [0, opacity, 0], tint);
      triangle(a, b, bl, [opacity, opacity, 0], tint);
      triangle(a, ar, b, [opacity, 0, opacity], tint);
      triangle(ar, br, b, [0, 0, opacity], tint);
    }
  };
  const build = () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    return geometry;
  };
  return { triangle, stroke, build };
}

function curve(points, divisions = 9) {
  return new THREE.SplineCurve(points.map(p => new THREE.Vector2(...p)))
    .getPoints(divisions).map(p => p.toArray());
}

export function createButterflyLightGeometry() {
  const wing = luminousMesh();
  const whiteBlue = [.78, .95, 1], halo = [.33, .66, 1];
  for (const [outline, center, tint] of [
    [FOREWING, [.28, .2], [.21, .55, .9]],
    [HINDWING, [.18, -.13], [.41, .36, .87]]
  ]) {
    const rim = curve([...outline, outline[0]], 38);
    for (let i = 0; i < rim.length - 1; i++) {
      wing.triangle(center, rim[i], rim[i + 1], [.12, .3, .3], tint);
    }
    wing.stroke(rim, .024, .25, halo);
    wing.stroke(rim, .008, .84, whiteBlue);
  }
  for (const points of [
    [[.032, .017], [.22, .18], [.43, .38], [.633, .584]],
    [[.038, .021], [.24, .13], [.44, .21], [.574, .316]],
    [[.046, .008], [.25, .065], [.37, .09], [.518, .144]],
    [[.29, .234], [.31, .315], [.405, .416]],
    [[.388, .189], [.471, .174], [.533, .185]],
    [[.025, -.023], [.125, -.075], [.245, -.129], [.425, -.127]],
    [[.039, -.038], [.131, -.122], [.219, -.206], [.271, -.265]],
    [[.08, -.097], [.123, -.166], [.195, -.293]],
    [[.208, -.111], [.286, -.085], [.337, -.048]],
    [[.224, -.211], [.294, -.205], [.385, -.218]]
  ]) {
    wing.stroke(curve(points), .009, .49, whiteBlue);
  }
  for (const [x, y, r] of [
    [.55, .493, .016], [.508, .42, .011], [.52, .28, .013], [.471, .225, .01],
    [.438, .177, .014], [.337, .106, .009], [.365, -.148, .015],
    [.316, -.193, .008], [.267, -.217, .011], [.2, -.283, .009]
  ]) {
    wing.stroke([[x - r, y], [x + r, y]], r, .86, whiteBlue);
  }
  const body = luminousMesh();
  body.stroke([[0, -.2], [0, .155]], .066, .32, halo);
  body.stroke([[0, -.193], [0, .128]], .027, .97, whiteBlue);
  for (const direction of [-1, 1]) {
    body.stroke(curve([[0, .113], [.035 * direction, .214], [.083 * direction, .265]]),
      .009, .78, whiteBlue);
  }
  return { wing: wing.build(), body: body.build() };
}

export function createLightButterfly(geometry, tint, scale) {
  const material = new THREE.MeshBasicMaterial({
    color: tint, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false
  });
  const group = new THREE.Group();
  const left = new THREE.Mesh(geometry.wing, material), right = new THREE.Mesh(geometry.wing, material);
  right.scale.x = -1;
  group.add(left, right, new THREE.Mesh(geometry.body, material));
  group.scale.setScalar(scale);
  return { group, left, right, material };
}

export function flapLightButterfly(butterfly, phase, bank = 0) {
  const fold = .17 + .98 * (.5 - .5 * Math.cos(phase));
  butterfly.left.rotation.y = fold + bank;
  butterfly.right.rotation.y = -fold + bank;
}
