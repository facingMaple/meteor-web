import { readGameAsset } from './game-assets.js';
const url = new URL('./assets/original/manifest.json?v=bagua-name-v2', import.meta.url);
let pending;

export function loadOriginalManifest() {
  return pending ||= readGameAsset(url).catch(error => {
    pending = null;
    throw error;
  });
}
