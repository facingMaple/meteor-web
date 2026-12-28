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
let patch = null;
let toastEl = null;
let toastCopy = null;
let toastTimer = null;
let lastFocused = null;

const CSS = `
html.desktop-client #load-details > small:last-child{display:none}
#mdl-root,#mdl-toast{
  --mdl-ink:#262522;
  --mdl-muted:#524e46;
  --mdl-bronze:#756246;
  --mdl-line:#67564073;
  --mdl-paper:linear-gradient(112deg,#e9e6e0,#e2dfd7 72%,#dcd9d1);
  --mdl-brush:linear-gradient(112deg,#242321,#363432 40%,#242321 85%,#403e3c);
  --mdl-type:var(--moon-type,"Songti SC",STSong,"Noto Serif CJK SC",SimSun,serif);
  box-sizing:border-box;
  color-scheme:light;
  color:var(--mdl-ink);
  font:14px/1.55 "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;
  overflow-wrap:anywhere;
}
#mdl-root{
  position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;
  width:100%;height:100%;max-width:none;max-height:none;margin:0;
  border:none;background:transparent;box-shadow:none;
  grid-template: minmax(0,1fr) / minmax(0,1fr);
  padding:clamp(8px,3vmin,24px);
}
#mdl-root::backdrop{background:none;backdrop-filter:none}
#mdl-root *,#mdl-root *::before,#mdl-root *::after{box-sizing:border-box;margin:0;padding:0}
#mdl-root [hidden]{display:none!important}
#mdl-root .mdl-backdrop{position:absolute;inset:0;background:#15141299;animation:mdl-fade .2s ease both}
#mdl-root .mdl-card{
  position:relative;width:min(600px,100%);max-height:100%;display:flex;flex-direction:column;
  padding:9px;border:1px solid var(--mdl-line);
  background:radial-gradient(circle at calc(100% - 66px) 45px,
    #756a5410 0,#756a5406 74px,#756a5436 75px,transparent 76px 86px,#756a5426 87px,transparent 88px),
    radial-gradient(ellipse at 0 0,#fcfaf566,transparent 65%),var(--mdl-paper);
  box-shadow:inset 0 0 0 6px #c6c1b955,inset 0 0 0 7px #74685764,0 22px 54px #15160f64;
  animation:mdl-rise .25s ease-out both;user-select:none;
}
#mdl-root .mdl-corner{position:absolute;width:15px;height:15px;border:1px solid var(--mdl-bronze);pointer-events:none}
#mdl-root .mdl-corner-tl{top:6px;left:6px;border-right:0;border-bottom:0}
#mdl-root .mdl-corner-tr{top:6px;right:6px;border-left:0;border-bottom:0}
#mdl-root .mdl-corner-bl{bottom:6px;left:6px;border-right:0;border-top:0}
#mdl-root .mdl-corner-br{bottom:6px;right:6px;border-left:0;border-top:0}
#mdl-root .mdl-content{
  min-height:0;overflow:auto;overscroll-behavior:contain;
  padding:clamp(14px,3.2vmin,26px) clamp(11px,4vw,30px) 14px;
}
#mdl-root .mdl-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
#mdl-root .mdl-head>div{min-width:0}
#mdl-root .mdl-eyebrow{font:600 14px/1.5 var(--mdl-type);letter-spacing:.13em;color:#594e3f;margin-bottom:7px}
#mdl-root .mdl-title{
  font:400 clamp(22px,5.7vw,32px)/1.28 var(--moon-brush,"Kaiti SC",KaiTi,var(--mdl-type));
  color:var(--mdl-ink);letter-spacing:.045em;text-shadow:none;
}
#mdl-root .mdl-version{display:block;margin-top:4px;font:600 16px/1.4 var(--mdl-type);color:#59482e;letter-spacing:0;font-variant-numeric:tabular-nums}
#mdl-root .mdl-current{margin-top:8px;font-size:13px;color:var(--mdl-muted)}
#mdl-root .mdl-seal{
  flex:none;display:grid;place-items:center;width:44px;height:44px;margin-top:3px;
  background:var(--mdl-brush);border:1px solid var(--mdl-bronze);
  box-shadow:inset 0 0 0 2px #282622,inset 0 0 0 3px #dfd2af91;
  color:#f7ecd3;font:24px/1 var(--moon-brush,KaiTi,var(--mdl-type));transform:rotate(3deg);
}
#mdl-root:lang(en) :is(.mdl-eyebrow,.mdl-btn){letter-spacing:0}
#mdl-root:lang(en) .mdl-seal{font:600 15px/1 var(--mdl-type)}
#mdl-root .mdl-notes{
  margin-top:20px;padding:13px 16px;max-height:clamp(96px,30vh,218px);overflow:auto;
  line-height:1.85;white-space:pre-wrap;background:#f7f5f061;
  border:1px solid #49433b38;border-left:2px solid var(--mdl-bronze);user-select:text;
}
#mdl-root .mdl-notes.is-empty{color:var(--mdl-muted)}
#mdl-root .mdl-status{margin-top:14px;color:#59482e;font-weight:500;font-variant-numeric:tabular-nums}
#mdl-root[data-stage="error"] .mdl-status{color:#852d20}
#mdl-root .mdl-progress{display:block;width:100%;height:8px;margin-top:8px;accent-color:#695438}
#mdl-root .mdl-notes.is-scrollable:not(.at-end){mask-image:linear-gradient(to bottom,#000 calc(100% - 24px),#0004)}
#mdl-root :is(.mdl-content,.mdl-notes){scrollbar-width:thin;scrollbar-color:#756246a3 #928b7d26}
#mdl-root .mdl-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
#mdl-root .mdl-btn{
  appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;
  min-height:46px;min-width:0;padding:9px 15px;border:1px solid var(--mdl-line);
  font:600 16px/1.4 var(--mdl-type);letter-spacing:.06em;cursor:pointer;
}
#mdl-root :is(.mdl-btn,.mdl-link,.mdl-notes):focus-visible{outline:2px solid #4a3e30;outline-offset:3px}
#mdl-root .mdl-primary{
  flex:1.6 1 190px;color:#fbf9f3;background:var(--mdl-brush);border-color:#33312e;
  box-shadow:inset 0 0 0 3px #2c2a28,inset 0 0 0 4px #e0d8c96b;
}
#mdl-root .mdl-primary:hover{background:#1b1a18}
#mdl-root .mdl-primary[aria-disabled="true"]{opacity:.7;cursor:progress}
#mdl-root .mdl-primary svg{width:17px;height:17px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#mdl-root .mdl-secondary{flex:1 1 125px;color:var(--mdl-ink);background:#eae8e2}
#mdl-root .mdl-secondary:hover{background:#d3cfc6;border-color:var(--mdl-bronze)}
#mdl-root .mdl-foot{
  display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;
  gap:4px 12px;margin-top:12px;font-size:12px;color:var(--mdl-muted);
}
#mdl-root .mdl-link{
  appearance:none;background:none;border:0;padding:5px 0;color:#52432d;
  font:inherit;font-size:13px;cursor:pointer;text-decoration:underline;text-underline-offset:3px;
}
#mdl-root .mdl-link:hover{color:var(--mdl-ink)}
@keyframes mdl-fade{from{opacity:0}to{opacity:1}}
@keyframes mdl-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
#mdl-toast{
  position:fixed;top:clamp(8px,4vh,26px);left:50%;z-index:2147483601;
  width:max-content;max-width:min(calc(100vw - 24px),620px);padding:11px 20px;
  transform:translate(-50%,-8px);opacity:0;pointer-events:none;text-align:center;
  background:var(--mdl-paper);border:1px solid var(--mdl-line);border-left:3px solid var(--mdl-bronze);
  box-shadow:0 8px 30px #17161345;transition:opacity .2s ease,transform .2s ease;
}
#mdl-toast.is-visible{opacity:1;transform:translate(-50%,0)}
@media(max-width:440px),(max-height:520px){
  #mdl-root .mdl-content{padding:10px 12px}
  #mdl-root .mdl-seal{width:38px;height:38px}
  #mdl-root .mdl-notes{margin-top:12px;padding:9px 11px}
  #mdl-root .mdl-actions{margin-top:12px;gap:8px}
  #mdl-root .mdl-foot{margin-top:7px}
  #mdl-root .mdl-btn{min-height:42px;font-size:15px}
}
@media(prefers-reduced-motion:reduce){#mdl-root .mdl-card,#mdl-root .mdl-backdrop{animation:none}#mdl-toast{transition:none}}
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

// The isolated preload follows the same language as the page. Keep the
// original release notes out of the page translator.
function copy(zh, en) {
  return /^en(?:-|$)/i.test(document.documentElement.lang) ? en : zh;
}

function formatBytes(bytes) {
  if (bytes < 1000) return `${bytes} B`;
  const [scale, unit] = bytes < 1_000_000 ? [1000, 'KB'] : [1_000_000, 'MB'];
  return `${Number((bytes / scale).toFixed(2))} ${unit}`;
}

function isPatch(payload) {
  return payload.kind === 'patch' && Number.isSafeInteger(payload.bytes) &&
    payload.bytes > 0 && payload.bytes <= 20_000_000;
}

function fullDownloadMessage(payload) {
  if (payload.reason === 'size' || (payload.kind === 'patch' && payload.bytes > 20_000_000)) {
    return copy('补丁超过 20 MB，请下载完整客户端。', 'This patch exceeds 20 MB. Download the full client.');
  }
  if (payload.reason === 'incompatible') {
    return copy('当前客户端与本次补丁不兼容，请下载完整版。', 'This patch is incompatible with your client. Download the full version.');
  }
  if (payload.reason === 'missing') {
    return copy('当前版本没有可用的补丁，请下载完整客户端。', 'No patch is available for your version. Download the full client.');
  }
  return copy('本次更新需要下载完整客户端。', 'This update requires the full client.');
}

function renderProgress(root) {
  const { received, total } = patch;
  const progress = root.querySelector('.mdl-progress');
  progress.max = total;
  progress.value = received;
  progress.setAttribute('aria-label', copy('补丁下载进度', 'Patch download progress'));
  const label = received < total
    ? copy('正在下载', 'Downloading') + ` ${Math.floor(received / total * 100)}% · ${formatBytes(received)} / ${formatBytes(total)}`
    : copy('下载完成，正在准备更新…', 'Download complete. Preparing the update…');
  root.querySelector('.mdl-status').textContent = label;
}

function renderActions(root, payload) {
  const small = isPatch(payload);
  const stage = small && patch?.payload.version === payload.version ? patch.stage : 'available';
  const installing = stage === 'installing';
  const readyToRestart = stage === 'ready' || stage === 'restarting';
  const busy = installing || stage === 'restarting';
  root.setAttribute('data-stage', stage);
  root.querySelector('.mdl-primary').setAttribute('aria-disabled', String(busy));
  root.querySelector('.mdl-primary svg').toggleAttribute('hidden', readyToRestart || busy);
  root.querySelector('.mdl-progress').hidden = !installing;
  root.querySelector('.mdl-link').hidden = busy || readyToRestart;
  root.querySelector('.mdl-link').textContent = copy('跳过此版本', 'Skip this version');
  const secondary = root.querySelector('.mdl-secondary');
  secondary.hidden = stage === 'restarting';
  secondary.textContent = installing ? copy('后台下载', 'Run in background')
    : readyToRestart ? copy('稍后重启', 'Restart later') : copy('稍后再说', 'Remind me later');
  const primary = root.querySelector('.mdl-primary span');
  const status = root.querySelector('.mdl-status');
  const hint = root.querySelector('.mdl-foot span');
  if (!small) {
    primary.textContent = copy('前往下载页', 'Open download page');
    status.textContent = fullDownloadMessage(payload);
    hint.textContent = copy('在下载页选择对应系统的客户端', 'Choose the client for your operating system');
  } else if (readyToRestart) {
    primary.textContent = busy ? copy('正在重启…', 'Restarting…') : copy('立即重启', 'Restart now');
    status.textContent = copy('补丁已就绪，重启游戏后生效。', 'Your update is ready. Restart the game to apply it.');
    hint.textContent = copy('立即重启会结束当前对局', 'Restarting now will end the current match');
  } else {
    hint.textContent = copy('下载完成后可选择重启时间', 'Choose when to restart after the download');
    if (installing) {
      primary.textContent = copy('正在更新…', 'Updating…');
      renderProgress(root);
    } else if (stage === 'error') {
      primary.textContent = copy('重试下载', 'Retry download');
      status.textContent = copy('补丁下载或校验失败，原版本仍可使用。请稍后重试。',
        'The patch could not be downloaded or verified. You can keep playing and try again later.');
    } else {
      primary.textContent = copy('下载补丁', 'Download patch');
      status.textContent = copy('增量更新', 'Patch size') + ' · ' + formatBytes(payload.bytes);
    }
  }
}

function fillOverlay(root, payload, languageChange = false) {
  root.querySelector('.mdl-eyebrow').textContent = copy('桌面版更新', 'Desktop update');
  root.querySelector('.mdl-name').textContent = info.appName;
  root.querySelector('.mdl-seal').textContent = copy('新', 'New');
  renderActions(root, payload);
  const version = root.querySelector('.mdl-version');
  if (version) version.textContent = `v${payload.version || ''}`;
  const current = root.querySelector('.mdl-current');
  if (current) {
    let text = payload.currentVersion
      ? `${copy('当前版本', 'Installed')} v${payload.currentVersion}`
      : copy('桌面版', 'Desktop edition');
    const published = typeof payload.publishedAt === 'string' ? payload.publishedAt.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(published)) text += ` · ${copy('发布于', 'Released')} ${published}`;
    current.textContent = text;
  }
  const notes = root.querySelector('.mdl-notes');
  if (notes) {
    const body = typeof payload.notes === 'string' ? payload.notes.trim() : '';
    if (!languageChange || !body) {
      notes.textContent = body || copy(
        '本次更新包含体验改进与问题修复。',
        'This update includes improvements and fixes.'
      );
    }
    notes.classList.toggle('is-empty', !body);
    if (!languageChange) notes.scrollTop = 0;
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
  // A native modal can sit above the in-match settings dialog without
  // closing it or resuming combat.
  const root = document.createElement('dialog');
  root.id = 'mdl-root';
  root.setAttribute('aria-labelledby', 'mdl-title');
  root.setAttribute('aria-describedby', 'mdl-status mdl-notes');
  root.addEventListener('cancel', event => {
    event.preventDefault();
    handleOverlayAction('later');
  });
  root.setAttribute('translate', 'no');
  root.setAttribute('data-meteor-desktop', 'update');
  root.innerHTML = `
    <div class="mdl-backdrop" data-mdl="later"></div>
    <section class="mdl-card">
      <span class="mdl-corner mdl-corner-tl" aria-hidden="true"></span>
      <span class="mdl-corner mdl-corner-tr" aria-hidden="true"></span>
      <span class="mdl-corner mdl-corner-bl" aria-hidden="true"></span>
      <span class="mdl-corner mdl-corner-br" aria-hidden="true"></span>
      <div class="mdl-content">
        <div class="mdl-head">
          <div>
            <p class="mdl-eyebrow"></p>
            <h2 class="mdl-title" id="mdl-title">
              <span class="mdl-name" lang="zh-CN"></span>
              <em class="mdl-version"></em>
            </h2>
            <p class="mdl-current"></p>
          </div>
          <span class="mdl-seal" aria-hidden="true"></span>
        </div>
        <div class="mdl-notes" id="mdl-notes" tabindex="0" role="document"></div>
        <p class="mdl-status" id="mdl-status" role="status"></p>
        <progress class="mdl-progress" hidden></progress>
        <div class="mdl-actions">
          <button type="button" class="mdl-btn mdl-primary" data-mdl="download">
            <span></span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14"/></svg>
          </button>
          <button type="button" class="mdl-btn mdl-secondary" data-mdl="later"></button>
        </div>
        <div class="mdl-foot">
          <button type="button" class="mdl-link" data-mdl="skip"></button>
          <span></span>
        </div>
      </div>
    </section>`;
  fillOverlay(root, payload);
  return root;
}

function closeOverlay() {
  if (!overlay) return;
  overlay.close();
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

// Keep the download state when Esc closes the dialog. A manual check reopens the
// same download, but only a click on the ready screen requests a restart.
async function installPatch(payload) {
  const job = patch = { payload, stage: 'installing', received: 0, total: payload.bytes };
  renderActions(overlay, payload);
  let result;
  try {
    result = await ipcRenderer.invoke('desktop:install-patch', payload.version);
  } catch {}
  if (patch !== job) return;
  job.stage = result?.status === 'ready' ? 'ready' : 'error';
  if (overlay && overlayPayload.version === payload.version) {
    renderActions(overlay, overlayPayload);
  } else if (job.stage === 'ready') {
    showToast('补丁已就绪，重启游戏后生效。', 'Patch ready. Restart to apply it.');
  } else {
    showToast('补丁下载或校验失败，原版本仍可使用。点击「检查更新」重试。',
      'The update failed. You can keep playing. Select “Check for updates” to retry.');
  }
}

async function restartUpdated() {
  const job = patch;
  job.stage = 'restarting';
  renderActions(overlay, overlayPayload);
  try {
    const result = await ipcRenderer.invoke('desktop:restart-updated');
    if (result !== false && result?.status !== 'error') return;
  } catch {}
  if (patch !== job) return;
  job.stage = 'ready';
  if (overlay) renderActions(overlay, overlayPayload);
  showToast('无法自动重启，请手动重启游戏', 'Could not restart automatically. Please restart the game manually.');
}

async function handleOverlayAction(action) {
  if (!overlayPayload) return;
  const stage = overlay.getAttribute('data-stage');
  if (stage === 'restarting' || (stage === 'installing' && action !== 'later')) return;
  if (action === 'download') {
    if (stage === 'ready') return restartUpdated();
    if (isPatch(overlayPayload)) return installPatch(overlayPayload);
    const payload = overlayPayload;
    let opened = false;
    try {
      opened = payload.htmlUrl && await ipcRenderer.invoke('desktop:open-release', payload.htmlUrl);
    } catch {}
    if (overlayPayload !== payload) return;
    if (!opened) {
      showToast('无法打开客户端下载页，请稍后重试', 'Could not open the download page. Please try again later.');
      return;
    }
    closeOverlay();
    showToast('已在浏览器打开客户端下载页', 'Opened the download page in your browser');
  } else if (action === 'skip') {
    if (stage === 'ready') return;
    const version = overlayPayload.version;
    if (version) ipcRenderer.invoke('desktop:skip-version', version);
    closeOverlay();
    showToast(`已跳过 v${version || ''}，后续版本发布时会再次提醒`,
      `Skipped v${version || ''}. You’ll be notified of the next release.`);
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
  overlay.showModal();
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
  // Only an explicit check in Settings may interrupt a game dialog.
  if (document.pointerLockElement) return;
  if (document.querySelector('dialog[open]:not(#mdl-root)') &&
      !(pendingUpdate.manual && document.querySelector('#modal[open][data-kind="settings"]'))) return;
  if (!pendingUpdate.manual && document.querySelector('#lobby.hidden')) return;
  if (document.readyState === 'loading') return;
  const payload = pendingUpdate;
  pendingUpdate = null;
  openOverlay(payload);
}

function showToast(zh, en, duration = 2800) {
  ready(() => {
    injectStyle();
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'mdl-toast';
      toastEl.setAttribute('translate', 'no');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
    }
    const host = document.querySelector('#modal[open][data-kind="settings"]') || document.body;
    if (toastEl.parentElement !== host) host.appendChild(toastEl);
    toastCopy = [zh, en];
    toastEl.textContent = copy(zh, en);
    toastEl.classList.remove('is-visible');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('is-visible');
      toastCopy = null;
    }, duration);
  });
}

// ---- Receive update events from the main process -------------------------

ipcRenderer.on('desktop:update-available', (_event, payload) => {
  if (!payload) return;
  if (isPatch(payload) && (payload.stage === 'installing' || payload.stage === 'ready')) {
    // A manual check can arrive while installation is in progress. Preserve
    // the local progress and promise when it reports the same operation.
    if (patch?.payload.version !== payload.version || patch.stage === 'error') {
      patch = { payload, stage: payload.stage, received: 0, total: payload.bytes };
    } else if (payload.stage === 'ready' && patch.stage === 'installing') {
      patch.stage = 'ready';
    }
  }
  if (patch && patch.stage !== 'error') payload = { ...patch.payload, manual: payload.manual };
  if (toastEl) toastEl.classList.remove('is-visible');
  pendingUpdate = payload;
  ready(flushPendingUpdate);
});

ipcRenderer.on('desktop:patch-progress', (_event, progress) => {
  if (patch?.stage !== 'installing' || progress?.version !== patch.payload.version) return;
  const { received, total } = progress;
  if (!Number.isFinite(received) || !Number.isFinite(total) || total <= 0) return;
  patch.total = total;
  patch.received = Math.min(total, Math.max(0, received));
  if (overlay && overlayPayload.version === progress.version) renderProgress(overlay);
});

ipcRenderer.on('desktop:update-status', (_event, payload) => {
  if (!payload) return;
  if (payload.status === 'checking') {
    showToast('正在检查更新…', 'Checking for updates…', 2400);
  } else if (payload.status === 'current') {
    const version = payload.currentVersion ? ` v${payload.currentVersion}` : '';
    showToast(`已是最新版本${version}`, `You’re up to date${version}`);
  } else if (payload.status === 'error') {
    const detail = String(payload.error || '');
    const english = {
      '连接更新服务超时': 'The update service timed out.',
      '更新数据格式无效': 'The release data was invalid.',
      '当前版本号无效': 'The installed version number is invalid.',
      '当前环境不支持网络请求': 'Network requests are unavailable.',
      '检查更新失败': 'Please try again later.',
    }[detail] || detail.replace(/^更新服务返回 HTTP /, 'HTTP ');
    showToast(`检查更新失败：${detail || '请稍后再试'}`,
      `Couldn’t check for updates. ${english || 'Please try again later.'}`, 3800);
  }
});

// ---- Keep game input away from the dialog --------------------------------

window.addEventListener('keydown', (event) => {
  if (!overlay) return;
  const key = event.key;
  if (key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    handleOverlayAction('later');
    return;
  }
  if (key === 'Tab') {
    event.preventDefault();
    event.stopImmediatePropagation();
    const targets = [...overlay.querySelectorAll('.mdl-notes, button:not([hidden])')];
    const active = targets.indexOf(document.activeElement);
    const next = active < 0 ? 0 : (active + (event.shiftKey ? -1 : 1) + targets.length) % targets.length;
    targets[next]?.focus();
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
  // At small window heights the action buttons can be below the notes.
  const content = overlay.querySelector('.mdl-content');
  if (content && event.target && content.contains(event.target)) {
    event.stopImmediatePropagation();
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
}, { capture: true, passive: false });

document.addEventListener('pointerlockchange', flushPendingUpdate, true);
document.addEventListener('close', flushPendingUpdate, true);

// The isolated world observes the user's click before the game requests
// getUserMedia. Do not expose an IPC method for arming capture to page JS.
window.addEventListener('click', event => {
  if (event.isTrusted && event.target?.closest?.('button[data-room-mic="start"]')) {
    ipcRenderer.send('desktop:room-mic-click', /^en(?:-|$)/i.test(document.documentElement.lang));
  }
}, true);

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
  const lobby = document.querySelector('#lobby');
  if (lobby) new MutationObserver(flushPendingUpdate).observe(lobby, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => {
    if (overlay) fillOverlay(overlay, overlayPayload, true);
    if (toastCopy) toastEl.textContent = copy(...toastCopy);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  window.addEventListener('resize', () => {
    if (overlay) syncNotesFade(overlay);
  });
  flushPendingUpdate();
});

contextBridge.exposeInMainWorld('meteorDesktop', {
  isDesktop: true,
  // Resource patches can change info.version, but cannot add native permissions.
  supportsRoomMicrophone: true,
  reportReady: () => ipcRenderer.send('desktop:game-ready'),
  setGameDebugger: enabled => ipcRenderer.invoke('desktop:set-game-debugger', enabled),
  info,
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-updates'),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-release', String(url || '')),
  toggleFullscreen: (force) => ipcRenderer.invoke('desktop:toggle-fullscreen', typeof force === 'boolean' ? force : undefined),
  isFullscreen: () => ipcRenderer.invoke('desktop:is-fullscreen'),
});
