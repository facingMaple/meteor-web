// Restrict retries to static assets. Never replay game commands or room requests.
function assetName(url) {
  let path = new URL(url, import.meta.url).pathname;
  try { path = decodeURIComponent(path); } catch {}
  return path.split('/assets/').pop().split('/').slice(-4).join('/');
}

export async function readGameAsset(url, type = 'json', reload = false) {
  for (let attempt = 0; attempt < 2; attempt++) {
    let response;
    try {
      response = await fetch(url, reload || attempt ? {cache:'reload'} : undefined);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      if (response.headers?.get('content-type')?.includes('text/html')) throw new Error('收到网页而非游戏资源');
      // Await the body too. A dropped connection can still have a 200 header.
      return await response[type]();
    } catch (cause) {
      const status = response?.status;
      const retry = !response || status === 408 || status >= 500 ||
        (response.ok && (cause instanceof TypeError || cause instanceof SyntaxError));
      if (attempt === 0 && retry && cause.name !== 'AbortError' && globalThis.navigator?.onLine !== false) {
        await new Promise(resolve => setTimeout(resolve, 350));
        continue;
      }
      const detail = cause instanceof SyntaxError ? 'JSON 数据不完整或格式错误' :
        cause instanceof TypeError ? '下载中断或无法连接' : cause.message;
      throw new Error(`${assetName(url)} · ${detail}`, {cause});
    }
  }
}

// TextureLoader rejects with a DOM event without a message. A fresh request
// supplies the HTTP status if missing and bypasses a corrupt cached image.
export async function loadTextureSource(loader, url) {
  try {
    return await loader.loadAsync(url);
  } catch (error) {
    if (error?.type !== 'error') throw error;
    const blob = await readGameAsset(url, 'blob', true);
    const objectURL = URL.createObjectURL(blob);
    try {
      return await loader.loadAsync(objectURL);
    } catch {
      throw new Error(`${assetName(url)} · 贴图解码失败`);
    } finally {
      URL.revokeObjectURL(objectURL);
    }
  }
}
