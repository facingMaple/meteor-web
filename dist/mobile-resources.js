import { loadTextureSource, readGameAsset } from './game-assets.js';
// Keep the policy stable across orientation changes and Bluetooth mouse pairing.
export const mobileGraphics = !!(globalThis.navigator?.userAgentData?.mobile ||
  globalThis.matchMedia?.('(pointer: coarse)').matches);

// Resource policy is fixed for the lifetime of a renderer. A mid-round
// preference change can adjust the drawing buffer without mixing asset tiers.
export let desktopLiteGraphics = false;
export function setDesktopLiteGraphics(enabled) {
  desktopLiteGraphics = !mobileGraphics && !!enabled;
}

export function pictureQuality(value) {
  if (value === 'low' || value === 'high' || (!mobileGraphics && value === 'ultra-low')) return value;
  return mobileGraphics ? 'low' : 'high';
}

export function useLiteMapDetails() {
  return desktopLiteGraphics || (mobileGraphics && mobileTextureQuality === 'low');
}

// A live scene keeps a single texture tier until it is replaced. High doubles
// the long edge but retains the mobile queues and a hard cap on large maps.
export let mobileTextureQuality = 'low';
export function setMobileTextureQuality(value) {
  mobileTextureQuality = value === 'high' ? 'high' : 'low';
}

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
const loadOneCharacter = createLoadQueue(1);
export function loadCharacter(task) {
  return mobileGraphics || desktopLiteGraphics ? loadOneCharacter(task) : task();
}

// Retain the compressed source until the first desktop upload. Decoding a
// large WebP directly from an HTMLImageElement can block WebGL for hundreds
// of milliseconds, even after image.decode() has resolved.
const desktopImages = new WeakMap();
async function loadDesktopImage(loader, url) {
  const blob = await readGameAsset(url, 'blob');
  const src = URL.createObjectURL(blob);
  try {
    const texture = await loader.loadAsync(src);
    const {width, height} = texture.image;
    if (width * height >= 1024 * 1024) desktopImages.set(texture.image, blob);
    return texture;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function uploadDesktopTexture(renderer, texture, current) {
  const image = texture.image;
  const blob = desktopImages.get(image);
  if (!blob) return renderer.initTexture(texture);
  let bitmap;
  try {
    // WebGL ignores UNPACK_FLIP_Y and premultiplication for ImageBitmap.
    bitmap = await createImageBitmap(blob, {
      imageOrientation: texture.flipY ? 'flipY' : 'none',
      premultiplyAlpha: texture.premultiplyAlpha ? 'premultiply' : 'none',
      colorSpaceConversion: 'none'
    }).catch(() => null);
    if (!current()) return;
    if (bitmap) texture.image = bitmap;
    renderer.initTexture(texture);
    desktopImages.delete(image);
  } finally {
    // Keep the original source usable for another renderer or context restore.
    texture.image = image;
    bitmap?.close();
  }
}

export function loadGameTexture(loader, url, maxEdge = 512) {
  if (!mobileGraphics && !desktopLiteGraphics) {
    if (globalThis.meteorDesktop?.isDesktop && globalThis.createImageBitmap && /\.webp(?:[?#]|$)/i.test(url)) {
      return loadDesktopImage(loader, url);
    }
    return loader.loadAsync(url);
  }
  const limit = desktopLiteGraphics ? Math.min(1024, maxEdge * 2)
    : mobileTextureQuality === 'high' ? maxEdge * 2 : maxEdge;
  return decodeTexture(async () => {
    const texture = await loadTextureSource(loader, url);
    const image = texture.image;
    const scale = limit / Math.max(image.width, image.height);
    if (scale >= 1) return texture;

    // Keep a small source for context restoration. A canvas follows the same
    // WebGL flipY convention as HTMLImageElement (including normal maps).
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('无法分配贴图画布');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    texture.image = canvas;
    texture.needsUpdate = true;
    return texture;
  });
}
