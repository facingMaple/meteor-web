'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, powerSaveBlocker, screen, session, shell, systemPreferences } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { LanRooms } = require('./lan.cjs');
const { startLocalServer } = require('./local-server.cjs');
const updates = require('./update-check.cjs');
const { createPatchStore } = require('./patch-store.cjs');
const { isFullUrl } = require('./update-format.cjs');
const { createMicrophonePermission } = require('./microphone.cjs');

const { productName: APP_NAME } = require('./package.json');
const APP_ID = 'cn.linfengya.meteor-sword';
const REPO_URL = 'https://github.com/facingMaple/meteor-web';
const DEFAULT_REMOTE_SERVER = 'https://www.linfengya.cn/lx';
const DEFAULT_PORT = 47173;
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const AUTO_UPDATE_DELAY_MS = Number(process.env.METEOR_UPDATE_AUTO_DELAY_MS) > 0
  ? Number(process.env.METEOR_UPDATE_AUTO_DELAY_MS)
  : 0;
const ENABLE_DEVTOOLS = process.env.METEOR_DEVTOOLS === '1' || !app.isPackaged;
const ALLOW_MULTIPLE = process.argv.includes('--allow-multiple') || process.env.METEOR_ALLOW_MULTIPLE === '1';

app.setName(APP_NAME);
// Keep existing profiles in place so a name change preserves both settings
// and Chromium localStorage. Explicit test profiles always take precedence.
const legacyProfile = path.join(app.getPath('appData'), '流星蝴蝶剑-2027重制版');
const hasProfile = dir => ['settings.json', 'Local Storage'].some(name => fs.existsSync(path.join(dir, name)));
const profile = process.env.METEOR_USER_DATA
  ? path.resolve(process.env.METEOR_USER_DATA)
  : !hasProfile(app.getPath('userData')) && hasProfile(legacyProfile) ? legacyProfile : null;
if (profile) {
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
}
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Games should keep simulating and playing audio even when focus moves away;
// hardware autoplay keeps title/lobby sounds working without a prior click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

const DEFAULT_SETTINGS = Object.freeze({
  fullscreen: true,
  gameDebugger: false,
  windowBounds: null,
  skippedVersion: '',
  lastUpdateCheckAt: 0,
  remoteServer: DEFAULT_REMOTE_SERVER,
});

let settings = { ...DEFAULT_SETTINGS };
let settingsFile = '';
let saveTimer = null;

let mainWindow = null;
let localServer = null;
const lan = new LanRooms(app.isPackaged
  ? path.join(process.resourcesPath,'lan','network-server.mjs')
  : path.resolve(__dirname,'../../network-server.mjs'));
let pageReady = false;
let pendingPageMessages = [];
const baseVersion = app.getVersion();
let runningVersion = baseVersion;
let baseId, patchStore, gameOverlay, confirmTrial, trialTimer;
let offer = null;
let installStage = '';
let checkingUpdates = null;
let manualCheckRequested = false;
let autoUpdateTimer = null;
let updateIntervalTimer = null;
let powerBlockerId = 0;
let ignoreBoundsUntil = 0;
let windowedBoundsTimer = null;

function loadSettings() {
  settings = { ...DEFAULT_SETTINGS };
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    if (raw && typeof raw === 'object') settings = { ...DEFAULT_SETTINGS, ...raw };
  } catch {}
  settings.gameDebugger = settings.gameDebugger === true;
  if (typeof settings.fullscreen !== 'boolean') settings.fullscreen = true;
  if (typeof settings.skippedVersion !== 'string') settings.skippedVersion = '';
  if (!Number.isFinite(Number(settings.lastUpdateCheckAt))) settings.lastUpdateCheckAt = 0;
  else settings.lastUpdateCheckAt = Number(settings.lastUpdateCheckAt);
  if (typeof settings.remoteServer !== 'string' || settings.remoteServer === 'http://43.142.241.129/lx') settings.remoteServer = DEFAULT_REMOTE_SERVER;
}

function saveSettingsNow() {
  if (!settingsFile) return;
  try {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    const temporary = `${settingsFile}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(settings, null, 2)}\n`);
    fs.renameSync(temporary, settingsFile);
    return true;
  } catch (error) {
    console.error('[meteor-desktop] 无法保存设置：', error.message);
  }
}

function saveSettings() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveSettingsNow();
  }, 120);
}

function flushSettings() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (windowedBoundsTimer) {
    clearTimeout(windowedBoundsTimer);
    windowedBoundsTimer = null;
  }
  saveSettingsNow();
}

function resolveGameRoot() {
  if (process.env.METEOR_GAME_ROOT) return path.resolve(process.env.METEOR_GAME_ROOT);
  if (app.isPackaged) return path.join(process.resourcesPath, 'game');
  return path.resolve(__dirname, '..', '..', 'dist');
}

function openExternal(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  const logFile = process.env.METEOR_EXTERNAL_LOG;
  if (logFile) {
    try {
      fs.appendFileSync(logFile, `${url.href}\n`);
      return true;
    } catch {}
  }
  shell.openExternal(url.href).catch((error) => console.error('[meteor-desktop] 无法打开外部链接：', error.message));
  return true;
}

function sendToPage(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && pageReady) mainWindow.webContents.send(channel, payload);
  else pendingPageMessages.push([channel, payload]);
}

function flushPageMessages() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const queued = pendingPageMessages;
  pendingPageMessages = [];
  for (const [channel, payload] of queued) mainWindow.webContents.send(channel, payload);
}

// ---- Window geometry & fullscreen ---------------------------------------

function sanitizeBounds(candidate) {
  if (!candidate || typeof candidate !== 'object') return null;
  const { x, y, width, height } = candidate;
  if (![x, y, width, height].every((value) => Number.isFinite(Number(value)))) return null;
  if (Number(width) < 960 || Number(height) < 600) return null;
  const bounds = { x: Math.round(Number(x)), y: Math.round(Number(y)), width: Math.round(Number(width)), height: Math.round(Number(height)) };
  let visible = false;
  try {
    visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      const overlapX = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
      const overlapY = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y);
      return overlapX >= 160 && overlapY >= 120;
    });
  } catch {
    visible = true;
  }
  return visible ? bounds : null;
}

function rememberWindowedBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (Date.now() < ignoreBoundsUntil) return;
  if (mainWindow.isFullScreen() || mainWindow.isMinimized() || mainWindow.isMaximized()) return;
  const bounds = mainWindow.getBounds();
  const previous = settings.windowBounds;
  if (previous && previous.x === bounds.x && previous.y === bounds.y && previous.width === bounds.width && previous.height === bounds.height) return;
  settings.windowBounds = bounds;
  saveSettings();
}

// Fullscreen animations report a stream of intermediate sizes; capture the
// windowed geometry only after the transition has settled.
function scheduleWindowedBoundsCapture(delay = 0) {
  clearTimeout(windowedBoundsTimer);
  const wait = Math.max(delay, ignoreBoundsUntil - Date.now() + 100, 0);
  windowedBoundsTimer = setTimeout(() => {
    windowedBoundsTimer = null;
    rememberWindowedBounds();
  }, wait);
}

function applyWindowedBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = sanitizeBounds(settings.windowBounds);
  if (bounds) mainWindow.setBounds(bounds);
  scheduleWindowedBoundsCapture();
}

function toggleFullscreen(force) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const current = mainWindow.isFullScreen();
  const next = typeof force === 'boolean' ? force : !current;
  if (next === current) return next;
  if (next) {
    rememberWindowedBounds();
    clearTimeout(windowedBoundsTimer);
    windowedBoundsTimer = null;
    ignoreBoundsUntil = 0;
    if (settings.fullscreen !== true) {
      settings.fullscreen = true;
      saveSettings();
    }
    mainWindow.setFullScreen(true);
  } else {
    if (settings.fullscreen !== false) {
      settings.fullscreen = false;
      saveSettings();
    }
    ignoreBoundsUntil = Date.now() + 800;
    mainWindow.setFullScreen(false);
    applyWindowedBounds();
  }
  return next;
}

// ---- Update checks -------------------------------------------------------

async function prepareUpdates() {
  if (app.isPackaged && !process.env.METEOR_GAME_ROOT) {
    try {
      const meta = JSON.parse(await fs.promises.readFile(path.join(process.resourcesPath, 'lan', 'update-base.json'), 'utf8'));
      if (meta.version !== baseVersion) throw new Error('完整包版本与资源清单不符');
      const store = createPatchStore({
        userData: app.getPath('userData'), baseId: meta.baseId, baseVersion, feed: process.env.METEOR_UPDATE_FEED || undefined
      });
      const opened = await store.open();
      baseId = meta.baseId;
      patchStore = store;
      gameOverlay = opened.overlay;
      confirmTrial = opened.confirm;
      runningVersion = gameOverlay?.version || baseVersion;
    } catch (error) {
      console.warn('补丁未启用，使用内置资源：', error.message);
    }
  }
  const cacheId = (baseId || 'development') + '/' + runningVersion;
  if (settings.resourceCacheId !== cacheId) {
    try {
      await session.defaultSession.clearCache();
      settings.resourceCacheId = cacheId;
      settings.lastUpdateCheckAt = 0;
      saveSettings();
    } catch (error) { console.warn('无法刷新资源缓存：', error.message); }
  }
}

function restartClient() {
  flushSettings();
  app.relaunch();
  app.quit();
}

function rollbackTrial() {
  if (!confirmTrial) return false;
  clearTimeout(trialTimer);
  confirmTrial = null;
  dialog.showErrorBox(APP_NAME, '新版未能进入大厅，将重启并恢复上一个可用版本。');
  restartClient();
  return true;
}

function showOffer(manual) {
  // The renderer receives display information only. Download paths and
  // signatures stay in the main process.
  const { envelope, ...display } = offer;
  sendToPage('desktop:update-available', { ...display, manual, stage: installStage || 'available' });
}

async function runUpdateCheck({ manual = false } = {}) {
  if (installStage) {
    if (manual) showOffer(true);
    return offer;
  }
  // A click during the startup request should get its result, even when
  // this version was skipped for automatic prompts.
  if (manual) {
    manualCheckRequested = true;
    clearTimeout(autoUpdateTimer);
    sendToPage('desktop:update-status', { status: 'checking' });
  }
  if (confirmTrial) return { status: 'checking' };
  if (checkingUpdates) return checkingUpdates;
  checkingUpdates = updates.checkForUpdates({
    currentVersion: runningVersion, baseVersion, baseId,
    feed: process.env.METEOR_UPDATE_FEED || undefined,
  }).then(result => {
    if (installStage) return offer;
    if (result.status !== 'error') {
      settings.lastUpdateCheckAt = result.checkedAt;
      saveSettings();
    }
    if (result.status === 'available') {
      offer = result;
      if (manualCheckRequested || settings.skippedVersion !== result.version) showOffer(manualCheckRequested);
    } else if (manualCheckRequested) {
      sendToPage('desktop:update-status', {
        status: result.status, error: result.error || '', currentVersion: runningVersion
      });
    }
    return result;
  }).finally(() => {
    checkingUpdates = null;
    manualCheckRequested = false;
  });
  return checkingUpdates;
}

function manualUpdateCheck() {
  return runUpdateCheck({ manual: true });
}

function scheduleAutoUpdateChecks() {
  // Check once when the lobby is ready on every launch, including relaunches
  // within six hours. Returning from a match does not start another timer.
  if (updateIntervalTimer) return;
  const check = () => runUpdateCheck().catch(() => {});
  autoUpdateTimer = setTimeout(check, AUTO_UPDATE_DELAY_MS);
  autoUpdateTimer.unref?.();
  updateIntervalTimer = setInterval(check, UPDATE_INTERVAL_MS);
  updateIntervalTimer.unref?.();
}

// ---- App menu (macOS only; Windows runs menu-less like a native game) ----

function buildAppMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  const template = [
    {
      label: APP_NAME,
      submenu: [
        { role: 'about', label: `关于 ${APP_NAME}` },
        { type: 'separator' },
        { label: '检查更新…', click: () => manualUpdateCheck() },
        { label: 'GitHub 项目主页', click: () => openExternal(REPO_URL) },
        { type: 'separator' },
        { role: 'hide', label: `隐藏 ${APP_NAME}` },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: `退出 ${APP_NAME}` },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '显示',
      submenu: [
        { label: '切换全屏（F11）', click: () => toggleFullscreen() },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { type: 'separator' },
        { role: 'front', label: '前置全部窗口' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---- Browser window ------------------------------------------------------

const microphone = createMicrophonePermission({
  getWindow: () => mainWindow,
  getGameURL: () => localServer?.url,
  dialog, systemPreferences,
});

function configurePermissions() {
  const allowed = new Set(['clipboard-read', 'clipboard-sanitized-write', 'pointerLock', 'fullscreen']);
  ipcMain.on('desktop:room-mic-click', (event, english) => microphone.arm(event, english));
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    if (permission === 'media') {
      microphone.request(contents, details).then(callback, () => callback(false));
      return;
    }
    callback(allowed.has(permission));
  });
  // No persistent media grant. Each microphone capture requires its own request.
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => allowed.has(permission));
}

function attachInputRules(win) {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    const primaryModifier = input.control || input.meta;
    if (key === 'F11') {
      event.preventDefault();
      toggleFullscreen();
      return;
    }
    if (ENABLE_DEVTOOLS && (key === 'F12' || (primaryModifier && input.shift && lower === 'i'))) {
      event.preventDefault();
      win.webContents.toggleDevTools();
      return;
    }
    // Reload (F5 / Ctrl+R), close-window (Ctrl+W) and browser zoom shortcuts
    // would interrupt a match; the desktop client deliberately swallows them.
    if (key === 'F5' || (primaryModifier && ['r', 'w', '+', '-', '=', '0'].includes(lower))) {
      event.preventDefault();
    }
  });
  win.webContents.on('zoom-changed', (event) => event.preventDefault());
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
}

function createWindow(port) {
  const gameOrigin = `http://127.0.0.1:${port}`;
  const gameUrl = `${gameOrigin}/`;
  const fullscreen = settings.fullscreen === true;
  const windowedBounds = sanitizeBounds(settings.windowBounds);
  const options = {
    width: windowedBounds ? windowedBounds.width : 1440,
    height: windowedBounds ? windowedBounds.height : 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    fullscreen,
    fullscreenable: true,
    backgroundColor: '#0c1215',
    title: APP_NAME,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      backgroundThrottling: false,
      spellcheck: false,
      zoomFactor: 1,
      devTools: ENABLE_DEVTOOLS,
    },
  };
  if (process.platform === 'win32') options.icon = path.join(__dirname, 'assets', 'icon.ico');
  if (windowedBounds) {
    options.x = windowedBounds.x;
    options.y = windowedBounds.y;
  }
  const win = new BrowserWindow(options);
  mainWindow = win;
  pageReady = false;
  win.removeMenu();
  win.setMenuBarVisibility(false);

  win.on('page-title-updated', (event) => {
    event.preventDefault();
  });
  win.setTitle(APP_NAME);

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    if (settings.fullscreen === true && !win.isFullScreen()) win.setFullScreen(true);
    win.focus();
  });

  win.on('enter-full-screen', () => {
    clearTimeout(windowedBoundsTimer);
    windowedBoundsTimer = null;
    ignoreBoundsUntil = 0;
    if (settings.fullscreen !== true) {
      settings.fullscreen = true;
      saveSettings();
    }
  });
  win.on('leave-full-screen', () => {
    if (settings.fullscreen !== false) {
      settings.fullscreen = false;
      saveSettings();
    }
    // The transition reports intermediate sizes; don't store those as the
    // user's windowed geometry.
    ignoreBoundsUntil = Math.max(ignoreBoundsUntil, Date.now() + 600);
    applyWindowedBounds();
  });
  win.on('resize', () => {
    rememberWindowedBounds();
  });
  win.on('move', () => {
    rememberWindowedBounds();
  });
  win.on('close', () => {
    rememberWindowedBounds();
    flushSettings();
  });
  win.on('closed', () => {
    microphone.reset();
    lan.close();
    if (mainWindow === win) mainWindow = null;
    pageReady = false;
  });
  win.on('focus', () => {
    if (!powerBlockerId) powerBlockerId = powerSaveBlocker.start('prevent-display-sleep');
  });
  win.on('blur', () => {
    if (powerBlockerId) {
      powerSaveBlocker.stop(powerBlockerId);
      powerBlockerId = 0;
    }
  });

  const { webContents } = win;
  webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) openExternal(url);
    return { action: 'deny' };
  });
  webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl === gameOrigin || targetUrl.startsWith(`${gameOrigin}/`)) return;
    event.preventDefault();
    if (/^https?:/i.test(targetUrl)) openExternal(targetUrl);
  });
  webContents.on('will-redirect', (event, targetUrl) => {
    if (targetUrl === gameOrigin || targetUrl.startsWith(`${gameOrigin}/`)) return;
    event.preventDefault();
  });
  webContents.on('did-start-loading', () => {
    microphone.reset();
    lan.close();
    pageReady = false;
  });
  webContents.on('did-finish-load', () => {
    pageReady = true;
    flushPageMessages();
  });
  webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || rollbackTrial()) return;
    if (win.isDestroyed()) return;
    if (!win.isVisible()) win.show();
    dialog.showMessageBox(win, {
      type: 'error',
      title: APP_NAME,
      message: '游戏页面加载失败',
      detail: `无法载入本地游戏资源（${errorDescription || errorCode}）。\n\n地址：${validatedURL || gameUrl}\n请确认客户端文件完整，然后重试。`,
      buttons: ['重试', '退出'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    }).then(({ response }) => {
      if (win.isDestroyed()) return;
      if (response === 0) win.loadURL(gameUrl).catch(() => {});
      else app.quit();
    }).catch(() => {});
  });
  webContents.on('render-process-gone', (_event, details) => {
    lan.close();
    if (win.isDestroyed() || details.reason === 'clean-exit' || rollbackTrial()) return;
    dialog.showMessageBox(win, {
      type: 'error',
      title: APP_NAME,
      message: '游戏进程意外退出',
      detail: `原因：${details.reason || '未知'}\n\n重新载入会回到大厅，未保存的对局进度会丢失。`,
      buttons: ['重新载入', '退出'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    }).then(({ response }) => {
      if (win.isDestroyed()) return;
      if (response === 0) win.reload();
      else app.quit();
    }).catch(() => {});
  });

  attachInputRules(win);
  win.loadURL(gameUrl).catch(() => {});
  return win;
}

// ---- IPC -----------------------------------------------------------------

function registerIpc() {
  ipcMain.on('desktop:info-sync', (event) => {
    event.returnValue = {
      appName: APP_NAME,
      version: runningVersion,
      platform: process.platform,
      arch: process.arch,
      isPackaged: app.isPackaged,
      lan: true,
      hasGameDebugger: fs.existsSync(path.join(resolveGameRoot(), 'debugger', 'tools.js')),
      gameDebugger: settings.gameDebugger,
      repoUrl: REPO_URL,
      releasesUrl: updates.RELEASES_PAGE,
    };
  });
  // This preference controls the game's camera and demo tools only.
  // Keep it in the app profile even when the loopback port changes.
  ipcMain.handle('desktop:set-game-debugger', (event, enabled) => {
    if (typeof enabled !== 'boolean' || !localServer || !mainWindow ||
        event.sender !== mainWindow.webContents || event.senderFrame !== event.sender.mainFrame ||
        !event.senderFrame.url.startsWith(localServer.url)) return false;
    const previous = settings.gameDebugger;
    settings.gameDebugger = enabled;
    if (saveSettingsNow()) return true;
    settings.gameDebugger = previous;
    return false;
  });
  ipcMain.handle('desktop:check-updates', async () => {
    const result = await runUpdateCheck({ manual: true });
    if (!result) return { status: 'error', error: '检查更新失败' };
    return { status: result.status, version: result.version || '', error: result.error || '' };
  });
  function fromGame(event) {
    return localServer && mainWindow && event.sender === mainWindow.webContents &&
      event.senderFrame === event.sender.mainFrame && event.senderFrame.url.startsWith(localServer.url);
  }
  let lobbyReady = false;
  ipcMain.on('desktop:game-ready', async event => {
    if (!fromGame(event) || lobbyReady) return;
    lobbyReady = true;
    if (confirmTrial) {
      clearTimeout(trialTimer);
      try {
        await confirmTrial();
        confirmTrial = null;
      } catch (error) {
        console.warn('更新状态保存失败：', error.message);
        rollbackTrial();
        return;
      }
    }
    scheduleAutoUpdateChecks();
  });
  ipcMain.handle('desktop:open-release', (event, url) => {
    if (!fromGame(event) || !isFullUrl(url) || url !== (offer?.htmlUrl || updates.RELEASES_PAGE)) return false;
    return openExternal(url);
  });
  ipcMain.handle('desktop:install-patch', async (event, version) => {
    if (!fromGame(event) || !patchStore || installStage || offer?.kind !== 'patch' ||
        offer.version !== version) return { status: 'error' };
    installStage = 'installing';
    try {
      await patchStore.install(offer.envelope, progress => sendToPage('desktop:patch-progress', progress));
      installStage = 'ready';
      return { status: 'ready' };
    } catch (error) {
      installStage = '';
      console.warn('补丁安装失败：', error.message);
      return { status: 'error' };
    }
  });
  ipcMain.handle('desktop:restart-updated', event => {
    if (!fromGame(event) || installStage !== 'ready') return false;
    setImmediate(restartClient);
    return true;
  });
  ipcMain.handle('desktop:skip-version', (_event, version) => {
    const normalized = updates.normalizeVersion(version);
    if (normalized) {
      settings.skippedVersion = normalized;
      saveSettings();
    }
    return true;
  });
  ipcMain.handle('desktop:toggle-fullscreen', (_event, force) => {
    return toggleFullscreen(typeof force === 'boolean' ? force : undefined);
  });
  ipcMain.handle('desktop:is-fullscreen', () => Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()));
}

// ---- Startup -------------------------------------------------------------

async function start() {
  loadSettings();
  await prepareUpdates();
  nativeTheme.themeSource = 'dark';
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock.setIcon(path.join(__dirname, 'assets', 'icon.png'));
  }
  app.setAboutPanelOptions({
    applicationName: APP_NAME,
    applicationVersion: runningVersion,
    version: runningVersion,
    copyright: `${APP_NAME} 桌面离线版`,
    credits: REPO_URL,
  });
  configurePermissions();
  registerIpc();
  buildAppMenu();

  const gameRoot = resolveGameRoot();
  if (!fs.existsSync(path.join(gameRoot, 'index.html'))) {
    dialog.showErrorBox(`${APP_NAME} 无法启动`, `找不到游戏资源文件：\n${path.join(gameRoot, 'index.html')}\n\n请重新解压或重新下载完整的客户端。`);
    app.quit();
    return;
  }

  const envPort = process.env.METEOR_PORT;
  const preferredPort = envPort !== undefined && Number.isFinite(Number(envPort)) ? Number(envPort) : DEFAULT_PORT;
  try {
    localServer = await startLocalServer({
      root: gameRoot,
      gameOverlay: gameOverlay || { files: new Set(), deleted: new Set(), version: runningVersion },
      lan,
      preferredPort,
      getRemoteServer: () => process.env.METEOR_REMOTE_SERVER || settings.remoteServer || DEFAULT_REMOTE_SERVER,
    });
  } catch (error) {
    dialog.showErrorBox(`${APP_NAME} 无法启动`, `本地游戏服务启动失败：${error.message}\n\n请关闭占用端口的程序后重试，或重启电脑。`);
    app.quit();
    return;
  }
  console.log(`[meteor-desktop] 版本 ${runningVersion} · 平台 ${process.platform}/${process.arch} · 资源目录 ${gameRoot}`);
  if (confirmTrial) trialTimer = setTimeout(rollbackTrial, 60000);
  createWindow(localServer.port);
}

function shutdown() {
  clearTimeout(trialTimer);
  if (gameOverlay?.root) {
    try { fs.rmSync(gameOverlay.root, { recursive: true, force: true }); } catch {}
  }
  clearTimeout(autoUpdateTimer);
  clearInterval(updateIntervalTimer);
  if (powerBlockerId) {
    powerSaveBlocker.stop(powerBlockerId);
    powerBlockerId = 0;
  }
  flushSettings();
  if (localServer) {
    localServer.close().catch(() => {});
    localServer = null;
  }
}

if (!ALLOW_MULTIPLE && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  });
  app.whenReady().then(start).catch((error) => {
    console.error('[meteor-desktop] 启动失败：', error);
    dialog.showErrorBox(`${APP_NAME} 无法启动`, String(error && error.message ? error.message : error));
    app.quit();
  });
  app.on('activate', () => {
    if (!mainWindow && localServer) createWindow(localServer.port);
  });
  app.on('window-all-closed', () => {
    app.quit();
  });
  app.on('before-quit', () => {
    flushSettings();
  });
  app.on('will-quit', () => {
    shutdown();
  });
}
