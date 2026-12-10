import * as THREE from './vendor/three.module.js';

export function createSwordEnvironment(renderer) {
  if (!renderer || typeof document === 'undefined' || typeof THREE.PMREMGenerator !== 'function') return null;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#f7fcff'); sky.addColorStop(.42, '#9dbfd2');
  sky.addColorStop(.62, '#2b3f4e'); sky.addColorStop(1, '#080e14');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 256);
  const blob = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  blob(148, 66, 96, 'rgba(255,247,226,.96)');   // 暖亮点：剑脊上的一条暖高光
  blob(392, 88, 74, 'rgba(188,232,255,.88)');   // 冷亮点：刃口青高光
  blob(258, 176, 132, 'rgba(96,168,220,.34)');  // 地面反光，避免下半截死黑
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target = null;
  try { target = pmrem.fromEquirectangular(texture); } catch (error) { console.warn('环境贴图生成失败，回落为纯灯光材质：', error); }
  texture.dispose(); pmrem.dispose();
  return target ? target.texture : null;
}

