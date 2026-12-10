import * as THREE from './vendor/three.module.js';

// BlendGodRays.fx: radial samples, exponential decay and additive blend.
// The original D3D9 glow-object pass is unavailable in the Web host; the
// thresholded scene color below is a browser approximation of its mask.
export const GOD_RAYS_ADAPTER = Object.freeze({ samples: 24, density: .82, weight: .018, decay: .94, exposure: .24, threshold: .82 });
export const GOD_RAYS_FRAGMENT = `
  uniform sampler2D sceneMap;
  uniform vec2 lightPos;
  uniform float density, weight, decay, exposure, threshold, visible;
  varying vec2 vUv;
  void main() {
    vec4 base = texture2D(sceneMap, vUv);
    vec2 coord = vUv;
    vec2 stepUV = (coord - lightPos) * (density / 24.0);
    float initialBrightness = max(max(base.r, base.g), base.b);
    vec3 color = base.rgb * smoothstep(threshold, 1.0, initialBrightness);
    float illuminationDecay = 1.0;
    for (int i = 0; i < 24; ++i) {
      coord -= stepUV;
      vec3 sampleColor = texture2D(sceneMap, clamp(coord, 0.0, 1.0)).rgb;
      float brightness = max(max(sampleColor.r, sampleColor.g), sampleColor.b);
      vec3 mask = sampleColor * smoothstep(threshold, 1.0, brightness);
      color += mask * illuminationDecay * weight;
      illuminationDecay *= decay;
    }
    gl_FragColor = vec4(base.rgb + color * exposure * visible, base.a);
    #include <colorspace_fragment>
  }`;

export class NativeGodRays {
  constructor(renderer) {
    this.renderer=renderer;
    this.target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true});
    this.scene=new THREE.Scene();this.camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const uniforms={sceneMap:{value:this.target.texture},lightPos:{value:new THREE.Vector2(.5,.8)},visible:{value:0}};
    for(const key of ['density','weight','decay','exposure','threshold'])uniforms[key]={value:GOD_RAYS_ADAPTER[key]};
    this.material=new THREE.ShaderMaterial({uniforms,vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',fragmentShader:GOD_RAYS_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false});
    this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material);this.scene.add(this.quad);
    this.size=new THREE.Vector2();this.lightPoint=new THREE.Vector3();
  }
  render(scene,camera,light) {
    const r=this.renderer,previous=r.getRenderTarget();
    r.getDrawingBufferSize(this.size);
    const width=Math.max(1,Math.floor(this.size.x)),height=Math.max(1,Math.floor(this.size.y));
    if(this.target.width!==width||this.target.height!==height)this.target.setSize(width,height);
    camera.updateMatrixWorld();
    // Directional light has no finite position: use its direction at a large
    // distance from the viewer as the screen-space sampling anchor.
    this.lightPoint.copy(light?.position || new THREE.Vector3(-20,50,30)).normalize().multiplyScalar(500).add(camera.position).project(camera);
    const p=this.lightPoint, valid=p.z>=-1&&p.z<=1&&Math.abs(p.x)<1.5&&Math.abs(p.y)<1.5;
    this.material.uniforms.lightPos.value.set(p.x*.5+.5,p.y*.5+.5);
    this.material.uniforms.visible.value=valid?1:0;
    try {r.setRenderTarget(this.target);r.render(scene,camera);r.setRenderTarget(previous);r.render(this.scene,this.camera);}
    finally {r.setRenderTarget(previous);}
  }
  dispose(){this.target.dispose();this.quad.geometry.dispose();this.material.dispose();}
}
