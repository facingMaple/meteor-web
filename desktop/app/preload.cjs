'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Runs in the isolated preload world. Everything here only touches the DOM
// and the small IPC bridge exposed as `window.meteorDesktop`; the game code is
// never modified.

const info = ipcRenderer.sendSync('desktop:info-sync') || {};

let styleInjected = false;
let overlay = null;
let overlayPayload = null;
let pendingUpdate = null;
let toastEl = null;
let toastTimer = null;
let lastFocused = null;

const CSS = `
html.desktop-client #load-details > small:last-child{display:none}
#mdl-root{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:24px;font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",system-ui,sans-serif;color:#e9dfc9;-webkit-font-smoothing:antialiased;line-height:1.5}
#mdl-root *,#mdl-root *::before,#mdl-root *::after{box-sizing:border-box;margin:0;padding:0}
#mdl-root .mdl-backdrop{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,rgba(17,26,31,.78),rgba(3,6,8,.93) 72%);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:mdl-fade .25s ease both}
#mdl-root .mdl-card{position:relative;width:min(580px,100%);max-height:calc(100vh - 48px);display:flex;flex-direction:column;padding:36px 40px 22px;border-radius:4px;border:1px solid rgba(214,189,143,.36);background:linear-gradient(155deg,#18242a 0%,#0d161a 42%,#0a1114 100%);box-shadow:0 36px 100px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.05);animation:mdl-rise .36s cubic-bezier(.2,.85,.3,1) both;overflow:hidden;user-select:none;-webkit-user-select:none}
#mdl-root .mdl-card::before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:linear-gradient(90deg,transparent,rgba(226,197,145,.85) 30%,rgba(246,226,184,.95) 50%,rgba(226,197,145,.85) 70%,transparent);opacity:.85;z-index:1}
#mdl-root .mdl-card::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(420px 180px at 82% 0%,rgba(190,74,58,.18),transparent 70%),radial-gradient(360px 220px at 0% 100%,rgba(214,189,143,.07),transparent 70%)}
#mdl-root .mdl-corner{position:absolute;width:16px;height:16px;border:1px solid rgba(214,189,143,.55);pointer-events:none;z-index:2}
#mdl-root .mdl-corner-tl{top:12px;left:12px;border-right:0;border-bottom:0}
#mdl-root .mdl-corner-tr{top:12px;right:12px;border-left:0;border-bottom:0}
#mdl-root .mdl-corner-bl{bottom:12px;left:12px;border-right:0;border-top:0}
#mdl-root .mdl-corner-br{bottom:12px;right:12px;border-left:0;border-top:0}
#mdl-root .mdl-head{position:relative;z-index:1;display:flex;align-items:flex-start;justify-content:space-between;gap:20px}
#mdl-root .mdl-eyebrow{font-size:11px;letter-spacing:.34em;color:#b9a074;margin-bottom:12px}
#mdl-root .mdl-title{font-family:"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif;font-weight:700;font-size:34px;line-height:1.2;color:#f2e6cf;letter-spacing:.02em;text-shadow:0 2px 18px rgba(0,0,0,.5)}
#mdl-root .mdl-version{font-style:normal;color:#e8c98d;margin-left:6px;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-weight:600;font-size:25px;letter-spacing:.01em;white-space:nowrap}
#mdl-root .mdl-current{margin-top:8px;font-size:12px;color:#93a096;letter-spacing:.04em}
#mdl-root .mdl-seal{flex:none;width:46px;height:46px;display:flex;align-items:center;justify-content:center;border-radius:3px;background:linear-gradient(160deg,#a33a2f,#7d2620);border:1px solid rgba(240,210,158,.55);box-shadow:0 6px 18px rgba(0,0,0,.4),inset 0 0 0 2px rgba(120,28,22,.6);color:#f6e8c8;font-family:"Songti SC","STSong","SimSun",serif;font-size:24px;font-weight:700;transform:rotate(3deg);line-height:1}
#mdl-root .mdl-notes{position:relative;z-index:1;margin-top:22px;padding:16px 18px;max-height:200px;overflow-y:auto;font-size:13px;line-height:1.9;color:#c9c3b4;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;background:rgba(4,8,10,.42);border:1px solid rgba(214,189,143,.14);border-left:2px solid rgba(214,189,143,.55);outline:none;user-select:text;-webkit-user-select:text;overscroll-behavior:contain}
#mdl-root .mdl-notes.is-empty{color:#8f9a92}
#mdl-root .mdl-notes.is-scrollable:not(.at-end){-webkit-mask-image:linear-gradient(to bottom,#000 calc(100% - 28px),rgba(0,0,0,.12) 100%);mask-image:linear-gradient(to bottom,#000 calc(100% - 28px),rgba(0,0,0,.12) 100%)}
#mdl-root .mdl-notes:focus-visible{border-color:rgba(214,189,143,.45)}
#mdl-root .mdl-notes::-webkit-scrollbar{width:6px}
#mdl-root .mdl-notes::-webkit-scrollbar-track{background:transparent}
#mdl-root .mdl-notes::-webkit-scrollbar-thumb{background:rgba(214,189,143,.3);border-radius:3px}
#mdl-root .mdl-asset{position:relative;z-index:1;margin-top:12px;font-size:11px;color:#94a094;letter-spacing:.03em;overflow-wrap:anywhere}
#mdl-root .mdl-asset[hidden]{display:none}
#mdl-root .mdl-actions{position:relative;z-index:1;display:flex;gap:12px;margin-top:24px}
#mdl-root .mdl-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:46px;padding:0 22px;border-radius:2px;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;font-weight:600;line-height:1;letter-spacing:.08em;cursor:pointer;outline:none;white-space:nowrap;transition:transform .16s ease,box-shadow .16s ease,background .16s ease,border-color .16s ease,color .16s ease}
#mdl-root .mdl-btn:focus-visible{outline:2px solid rgba(236,210,163,.9);outline-offset:3px}
#mdl-root .mdl-primary{flex:1.6;color:#1d1508;background:linear-gradient(180deg,#efd5a3,#d2ae6c 58%,#b58c4f);border:1px solid #f6e3bd;box-shadow:0 8px 24px rgba(190,150,84,.25),inset 0 1px 0 rgba(255,255,255,.5)}
#mdl-root .mdl-primary:hover{background:linear-gradient(180deg,#f7e0b4,#dcb978 58%,#c1985a);transform:translateY(-1px)}
#mdl-root .mdl-primary:active{transform:translateY(0)}
#mdl-root .mdl-primary svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#mdl-root .mdl-secondary{flex:1;color:#d9cdb5;background:rgba(255,255,255,.03);border:1px solid rgba(214,189,143,.32)}
#mdl-root .mdl-secondary:hover{background:rgba(214,189,143,.1);border-color:rgba(214,189,143,.55);color:#f0e2c8}
#mdl-root .mdl-foot{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:16px;font-size:11px;color:#808c84;letter-spacing:.03em}
#mdl-root .mdl-link{appearance:none;-webkit-appearance:none;background:none;border:0;padding:2px 0;color:#b3a382;font-family:inherit;font-size:inherit;line-height:1.4;cursor:pointer;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px}
#mdl-root .mdl-link:hover{color:#ecd2a0}
#mdl-root .mdl-link:focus-visible{outline:2px solid rgba(236,210,163,.9);outline-offset:3px}
@keyframes mdl-fade{from{opacity:0}to{opacity:1}}
@keyframes mdl-rise{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}
#mdl-toast{position:fixed;top:26px;left:50%;z-index:2147483601;max-width:min(76vw,620px);padding:11px 24px;transform:translate(-50%,-14px);opacity:0;pointer-events:none;font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;font-size:13px;line-height:1.55;letter-spacing:.05em;text-align:center;color:#efdcb6;background:rgba(9,15,18,.95);border:1px solid rgba(214,189,143,.4);border-radius:2px;box-shadow:0 14px 40px rgba(0,0,0,.55);transition:opacity .22s ease,transform .22s ease}
#mdl-toast.is-visible{opacity:1;transform:translate(-50%,0)}
@media (max-width:640px){#mdl-root .mdl-card{padding:28px 22px 18px}#mdl-root .mdl-title{font-size:26px}#mdl-root .mdl-version{font-size:20px}#mdl-root .mdl-actions{flex-direction:column}#mdl-root .mdl-foot{flex-direction:column;align-items:flex-start;gap:6px}}
@media (prefers-reduced-motion:reduce){#mdl-root .mdl-card,#mdl-root .mdl-backdrop{animation:none}#mdl-toast{transition:none}}
`;

function ready(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fn(), { once: true });
  else fn();
}

function injectStyle() {
  if (styleInjected) return;
  styleInjected = true;
  const target = document.head || document.documentElement;
  if (!target) return;
  const style = document.createElement('style');
  style.id = 'meteor-desktop-style';
  style.textContent = CSS;
  target.appendChild(style);
}

function fillOverlay(root, payload) {
  root.querySelector('.mdl-name').textContent = info.appName;
  const version = root.querySelector('.mdl-version');
  if (version) version.textContent = `v${payload.version || ''}`;
  const current = root.querySelector('.mdl-current');
  if (current) {
    let text = payload.currentVersion ? `当前版本 v${payload.currentVersion}` : '桌面版';
    const published = typeof payload.publishedAt === 'string' ? payload.publishedAt.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(published)) text += ` · 发布于 ${published}`;
    current.textContent = text;
  }
  const notes = root.querySelector('.mdl-notes');
  if (notes) {
    const body = typeof payload.notes === 'string' ? payload.notes.trim() : '';
    notes.textContent = body || '本次更新包含体验改进与问题修复，详细说明请见 GitHub 发布页。';
    notes.classList.toggle('is-empty', !body);
    notes.scrollTop = 0;
  }
  const asset = root.querySelector('.mdl-asset');
  if (asset) {
    if (payload.assetName) {
      asset.textContent = `已为你匹配此设备的安装包：${payload.assetName}`;
      asset.hidden = false;
    } else {
      asset.textContent = '';
      asset.hidden = true;
    }
  }
  syncNotesFade(root);
}

// Fades the bottom edge of long release notes until the reader reaches the end.
function syncNotesFade(root) {
  const notes = root.querySelector('.mdl-notes');
  if (!notes) return;
  const scrollable = notes.scrollHeight > notes.clientHeight + 2;
  notes.classList.toggle('is-scrollable', scrollable);
  notes.classList.toggle('at-end', notes.scrollTop + notes.clientHeight >= notes.scrollHeight - 2);
}

function buildOverlay(payload) {
  const root = document.createElement('div');
  root.id = 'mdl-root';
  root.setAttribute('data-meteor-desktop', 'update');
  root.innerHTML = `
    <div class="mdl-backdrop" data-mdl="later"></div>
    <section class="mdl-card" role="dialog" aria-modal="true" aria-labelledby="mdl-title" aria-describedby="mdl-notes">
      <span class="mdl-corner mdl-corner-tl" aria-hidden="true"></span>
      <span class="mdl-corner mdl-corner-tr" aria-hidden="true"></span>
      <span class="mdl-corner mdl-corner-bl" aria-hidden="true"></span>
      <span class="mdl-corner mdl-corner-br" aria-hidden="true"></span>
      <div class="mdl-head">
        <div>
          <p class="mdl-eyebrow">江湖有新篇 · 桌面版更新</p>
          <h2 class="mdl-title" id="mdl-title"><span class="mdl-name" lang="zh-CN"></span> <em class="mdl-version"></em></h2>
          <p class="mdl-current"></p>
        </div>
        <span class="mdl-seal" aria-hidden="true">新</span>
      </div>
      <div class="mdl-notes" id="mdl-notes" tabindex="0" role="document"></div>
      <div class="mdl-asset" hidden></div>
      <div class="mdl-actions">
        <button type="button" class="mdl-btn mdl-primary" data-mdl="download">
          <span>前往 GitHub 下载</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14"/></svg>
        </button>
        <button type="button" class="mdl-btn mdl-secondary" data-mdl="later">稍后再说</button>
      </div>
      <div class="mdl-foot">
        <button type="button" class="mdl-link" data-mdl="skip">跳过此版本</button>
        <span>将在浏览器中打开 GitHub 发布页</span>
      </div>
    </section>`;
  fillOverlay(root, payload);
  return root;
}

function closeOverlay() {
  if (!overlay) return;
  overlay.remove();
  overlay = null;
  overlayPayload = null;
  const previous = lastFocused;
  lastFocused = null;
  if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
    try {
      previous.focus({ preventScroll: true });
    } catch {}
  }
}

function handleOverlayAction(action) {
  if (!overlayPayload) return;
  if (action === 'download') {
    const url = overlayPayload.downloadUrl || overlayPayload.htmlUrl;
    if (url) ipcRenderer.invoke('desktop:open-release', url);
    closeOverlay();
    showToast('已在浏览器打开 GitHub 下载页');
  } else if (action === 'skip') {
    const version = overlayPayload.version;
    if (version) ipcRenderer.invoke('desktop:skip-version', version);
    closeOverlay();
    showToast(`已跳过 v${version || ''}，后续版本发布时会再次提醒`);
  } else {
    closeOverlay();
  }
}

function openOverlay(payload) {
  if (!payload) return;
  injectStyle();
  if (!document.body) {
    pendingUpdate = payload;
    return;
  }
  if (overlay) {
    overlayPayload = payload;
    fillOverlay(overlay, payload);
    return;
  }
  lastFocused = document.activeElement;
  overlay = buildOverlay(payload);
  overlayPayload = payload;
  overlay.addEventListener('click', (event) => {
    const actionEl = event.target && event.target.closest ? event.target.closest('[data-mdl]') : null;
    if (!actionEl) return;
    event.preventDefault();
    handleOverlayAction(actionEl.getAttribute('data-mdl'));
  });
  overlay.addEventListener('scroll', () => syncNotesFade(overlay), true);
  document.body.appendChild(overlay);
  syncNotesFade(overlay);
  const primary = overlay.querySelector('[data-mdl="download"]');
  requestAnimationFrame(() => {
    try {
      (primary || overlay.querySelector('.mdl-card') || overlay).focus?.({ preventScroll: true });
    } catch {}
  });
}

function flushPendingUpdate() {
  if (!pendingUpdate) return;
  if (document.pointerLockElement) return;
  if (document.readyState === 'loading') return;
  const payload = pendingUpdate;
  pendingUpdate = null;
  openOverlay(payload);
}

function showToast(text, duration = 2800) {
  ready(() => {
    injectStyle();
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'mdl-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = String(text || '');
    toastEl.classList.remove('is-visible');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('is-visible');
    }, duration);
  });
}

// ---- Receive update events from the main process -------------------------

ipcRenderer.on('desktop:update-available', (_event, payload) => {
  pendingUpdate = payload;
  ready(flushPendingUpdate);
});

ipcRenderer.on('desktop:update-status', (_event, payload) => {
  if (!payload) return;
  if (payload.status === 'checking') {
    showToast('正在检查更新…', 2400);
  } else if (payload.status === 'current') {
    showToast(payload.currentVersion ? `已是最新版本 v${payload.currentVersion}` : '已是最新版本');
  } else if (payload.status === 'error') {
    showToast(`检查更新失败：${payload.error || '请稍后再试'}`, 3800);
  }
});

// ---- Keep game input away from the dialog --------------------------------

window.addEventListener('keydown', (event) => {
  if (!overlay) return;
  const key = event.key;
  if (key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeOverlay();
    return;
  }
  if (key === 'Tab') {
    // Let focus move inside the dialog, but never reach the game's shortcuts.
    event.stopImmediatePropagation();
    return;
  }
  const active = document.activeElement;
  const notes = overlay.querySelector('.mdl-notes');
  if (active === notes && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(key)) {
    event.stopImmediatePropagation();
    return;
  }
  if (key === 'Enter' || key === ' ') {
    const actionEl = active && overlay.contains(active) && active.closest ? active.closest('[data-mdl]') : null;
    if (actionEl) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) actionEl.click();
      return;
    }
  }
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

window.addEventListener('keyup', (event) => {
  if (!overlay) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

window.addEventListener('wheel', (event) => {
  if (!overlay) return;
  const notes = overlay.querySelector('.mdl-notes');
  if (notes && event.target && notes.contains(event.target)) {
    event.stopImmediatePropagation();
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
}, { capture: true, passive: false });

document.addEventListener('pointerlockchange', flushPendingUpdate, true);

// ---- Native fullscreen for the game's own HUD button ---------------------

window.addEventListener('click', (event) => {
  const target = event.target;
  const button = target && target.closest ? target.closest('#fullscreen') : null;
  if (!button) return;
  // The browser build toggles HTML fullscreen here; the desktop client maps
  // the same button onto the native window so F11 and the HUD stay in sync.
  event.preventDefault();
  event.stopImmediatePropagation();
  ipcRenderer.invoke('desktop:toggle-fullscreen');
}, true);

// Dropping a file on the window must never navigate away from the game.
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());

ready(() => {
  injectStyle();
  document.documentElement.classList.add('desktop-client');
  flushPendingUpdate();
});

contextBridge.exposeInMainWorld('meteorDesktop', {
  isDesktop: true,
  setGameDebugger: enabled => ipcRenderer.invoke('desktop:set-game-debugger', enabled),
  info,
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-updates'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-release', String(url || '')),
  toggleFullscreen: (force) => ipcRenderer.invoke('desktop:toggle-fullscreen', typeof force === 'boolean' ? force : undefined),
  isFullscreen: () => ipcRenderer.invoke('desktop:is-fullscreen'),
});
