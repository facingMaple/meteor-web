import { readGameAsset } from './game-assets.js';
const url = new URL('./assets/original/manifest.json?v=solstice-2-starvault2-terrain1-icecourt3-jin1-peng1-imperial1-cast3-stand1-crucible2-ferry1-archives1', import.meta.url);
let pending;

export function loadOriginalManifest() {
  return pending ||= readGameAsset(url).catch(error => {
    pending = null;
    throw error;
  });
}
