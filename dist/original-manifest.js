import { readGameAsset } from './game-assets.js';
const url = new URL('./assets/original/manifest.json?v=20261204-suchou-maps', import.meta.url);
let pending;

export function loadOriginalManifest() {
  return pending ||= readGameAsset(url).catch(error => {
    pending = null;
    throw error;
  });
}
