import * as THREE from './vendor/three.module.js';

// Native meshes share the same local scale, with the long axis along Z.
// Keep the ice in object space so the grain travels with the equipped mesh.
const varyings = `
  varying vec3 icePosition;
  varying vec3 iceNormal;
  varying vec3 iceView;
`;

export const iceNoise = `
  vec2 iceHash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float haze(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(iceHash(i).x, iceHash(i+vec2(1,0)).x, f.x),
               mix(iceHash(i+vec2(0,1)).x, iceHash(i+1.0).x, f.x), f.y);
  }

  // Distorted crystal cells. The two nearest distances meet at a hairline
  // fracture. Fade fine lines as the weapon shrinks to a few pixels.
  vec2 crystal(vec2 p, float pixel) {
    vec2 cell = floor(p), f = fract(p), d = vec2(8.);
    float facet = 0.;
    for (int i=-1; i<=1; ++i) for (int j=-1; j<=1; ++j) {
      vec2 offset = vec2(float(i), float(j));
      vec2 seed = iceHash(cell + offset);
      vec2 v = offset + .14 + .72 * seed - f;
      float r = dot(v,v);
      if (r < d.x) facet = seed.x;
      d = vec2(min(d.x,r), min(d.y,max(d.x,r)));
    }
    float crack = 1.-smoothstep(0.,.011+pixel, d.y-d.x);
    return vec2(facet, crack * .014/(.014+pixel));
  }

`;

const frost = `
  ${iceNoise}
  // Feather ice growing from the base in opposite directions.
  float rime(vec2 p, float pixel) {
    float t = p.x;
    float width = .23 * smoothstep(0.,.6,t) * (1.-smoothstep(.6,2.8,t));
    float y = abs(p.y-.085*sin(2.6*t));
    float vein = abs(fract(9.*(t-1.25*y))-.5);
    float leaf = (1.-smoothstep(.025,.19+pixel*7.,vein)) * (1.-smoothstep(.0,width+.002,y));
    float stem = 1.-smoothstep(0.,.025+pixel,y);
    return max(leaf,stem)*smoothstep(0.,.2,t)*(1.-smoothstep(2.25,2.8,t))*(1.-smoothstep(.015,.09,pixel));
  }

  vec3 frostColor() {
    vec3 n = normalize(iceNormal);
    vec3 eye = isOrthographic ? vec3(0,0,1) : normalize(iceView);
    vec3 ray = reflect(-eye,n);
    vec2 p = icePosition.zx + icePosition.y*vec2(.41,.73);
    float pixel = max(length(dFdx(icePosition)), length(dFdy(icePosition)));
    float detail = 1.-smoothstep(.03,.33,pixel);
    vec2 q = p*vec2(.68,2.6);
    q.y += .58*sin(q.x*1.9) + .27*sin(q.x*3.1);
    float mist = haze(q) + .44*haze(q*2.8) + .2*haze(q*6.3);
    vec2 ice = crystal(p*vec2(.58,1.14) + .19*mist, pixel);
    float core = 1.-smoothstep(.0,.61,abs(p.y+.08*sin(p.x*1.8)+.13*(mist-.8)));
    float rim = pow(max(0.,1.-abs(dot(n,eye))), 2.);
    float glint = pow(max(0.,1.-abs(ray.y-.38*ray.x-.24)), 8.);
    float light = .47 + .15*n.y + .27*core + .38*rim + .22*glint;
    float fleck = smoothstep(.962,1.,iceHash(floor(p*32.)).y);
    float silk = abs(fract(mist*2.3 + .15*q.y)-.5);
    light += detail * (.57*(mist-.8) + .35*(ice.x-.5) + .25*(1.-smoothstep(.0,.12,silk))) + ice.y;
    light += fleck * .55 * (1.-smoothstep(.01,.038,pixel));
    light += .57*rime(vec2(abs(p.x-1.),abs(p.y)-.24),pixel);
    vec3 silver = mix(vec3(.09,.17,.30),vec3(.94,.98,1.),clamp(light,0.,1.));
    return silver + vec3(.17*glint+.21*rim+.16*ice.y);
  }
`;

// Retain Three's standard alpha mask, fog and opacity paths, including when
// the stealth effect clones a material. No scene capture or refraction pass.
export class FrostMaterial extends THREE.MeshBasicMaterial {
  constructor(options) {
    super({ toneMapped: false, ...options });
    this.name = '霜魄';
  }
  onBeforeCompile(shader) {
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      icePosition = position;
      iceNormal = normalize(normalMatrix * normal);
      iceView = -(modelViewMatrix * vec4(position,1.)).xyz;
    `);
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <common>', `
      #include <common>
      ${frost}
    `).replace('#include <color_fragment>', 'diffuseColor.rgb = frostColor();');
  }
}

// Cache per renderer. Paired claws are double-sided and the wheel has a cutout.
export function applyFrost(model, materials) {
  model.userData.frozen = true;
  const freeze = source => {
    const key = source.alphaMap || source.side;
    if (!materials.has(key)) materials.set(key, new FrostMaterial({
      side: source.side, alphaMap: source.alphaMap, alphaTest: source.alphaTest
    }));
    return materials.get(key);
  };
  model.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const slots = mesh.material;
    mesh.material = mesh.geometry.groups.length === 1
      ? freeze(slots[mesh.geometry.groups[0].materialIndex]) : slots.map(freeze);
  });
}
