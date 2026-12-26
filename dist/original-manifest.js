import { MINGSHA_MAP } from './mingsha-map.js';
import { readGameAsset } from './game-assets.js';
const url = new URL('./assets/original/manifest.json?v=caldera-name-v1-karst1-gorge1', import.meta.url);
let pending;

export function loadOriginalManifest() {
  return pending ||= readGameAsset(url).then(manifest => {
    // Change display names only. Leave the original archive and hashes intact.
    const entry = manifest.maps?.find(map => map.id === MINGSHA_MAP.id);
    if (entry) {
      const oldName = entry.name;
      entry.name = MINGSHA_MAP.name;
      for (const track of manifest.sounds?.music || []) {
        if (track.mapNames) track.mapNames = track.mapNames.map(name => name === oldName ? entry.name : name);
      }
    }
    return manifest;
  }).catch(error => {
    pending = null;
    throw error;
  });
}
