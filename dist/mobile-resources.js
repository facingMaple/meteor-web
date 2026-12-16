// Keep the policy stable across orientation changes and Bluetooth mouse pairing.
export const mobileGraphics = !!(globalThis.navigator?.userAgentData?.mobile ||
  globalThis.matchMedia?.('(pointer: coarse)').matches);

// Queue the load itself, not just the resize. Starting every image request before
// shrinking any of them can leave dozens of full-resolution decodes in memory.
export function createLoadQueue(limit) {
  let active = 0;
  const waiting = [];
  function runNext() {
    if (!waiting.length || active >= limit) return;
    const { task, resolve, reject } = waiting.shift();
    active++;
    Promise.resolve().then(task).then(resolve, reject).finally(() => {
      active--;
      runNext();
    });
  }
  return task => new Promise((resolve, reject) => {
    waiting.push({ task, resolve, reject });
    runNext();
  });
}

const decodeTexture = createLoadQueue(2);
export const loadCharacter = mobileGraphics ? createLoadQueue(1) : task => task();

export function loadGameTexture(loader, url, maxEdge = 512) {
  if (!mobileGraphics) return loader.loadAsync(url);
  return decodeTexture(async () => {
    const texture = await loader.loadAsync(url);
    const image = texture.image;
    const scale = maxEdge / Math.max(image.width, image.height);
    if (scale >= 1) return texture;

    // Keep a small source for context restoration. A canvas follows the same
    // WebGL flipY convention as HTMLImageElement (including normal maps).
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('无法分配移动端贴图画布');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    texture.image = canvas;
    texture.needsUpdate = true;
    return texture;
  });
}
