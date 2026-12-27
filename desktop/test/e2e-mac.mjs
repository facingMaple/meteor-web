// End-to-end verification for the packaged macOS client.
//   node desktop/test/e2e-mac.mjs [--app=<path to .app>] [--shots=<dir>] [--no-sandbox]
// Launches the real bundle with an isolated profile, drives it through CDP and
// checks: offline load, update popup + GitHub link, skip/later, fullscreen,
// lobby multiplayer error surface, offline sparring, settings/localStorage
// persistence across relaunches.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const electron = await import(path.join(ROOT, 'node_modules', 'playwright-core', 'index.mjs'));
const { chromium } = electron;

const opts = new Map(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, '').split('=');
  return [key, rest.length ? rest.join('=') : 'true'];
}));
const PRODUCT_NAME = '流星蝴蝶剑-2027重制版';
const PRODUCT_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'app', 'package.json'), 'utf8')).version;
const appPath = path.resolve(opts.get('app') || path.join(ROOT, 'Windows_Mac', 'macOS · Apple 芯片', `${PRODUCT_NAME}.app`));
const shotsDir = path.resolve(opts.get('shots') || path.join(os.tmpdir(), 'meteor-e2e-shots'));
const useNoSandbox = opts.has('no-sandbox');
const PORT = Number(opts.get('port')) || 47191;
const CDP_PORT = Number(opts.get('cdp')) || 9565;
const executable = path.join(appPath, 'Contents', 'MacOS', PRODUCT_NAME);
const workDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'meteor-e2e-'));
const profileDir = path.join(workDir, 'profile');
const externalLog = path.join(workDir, 'external.log');
const feedFile = path.join(workDir, 'feed.json');
const FEED_VERSION = '9.9.9';
const FEED_MAC_ASSET = `${PRODUCT_NAME}-${FEED_VERSION}-Mac Apple芯片.zip`;
const FEED_WIN_ASSET = `${PRODUCT_NAME}-${FEED_VERSION}-win-x64-portable.zip`;
const MAC_DOWNLOAD_URL = `https://github.com/facingMaple/meteor-web/releases/download/desktop-v${FEED_VERSION}/${FEED_MAC_ASSET}`;
const EXPECTED_RELEASE = `https://github.com/facingMaple/meteor-web/releases/tag/desktop-v${FEED_VERSION}`;

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(fn, { timeout = 20000, interval = 150, label = 'condition' } = {}) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeout) {
    try {
      last = await fn();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(interval);
  }
  throw new Error(`Timed out waiting for ${label} (last: ${last && last.message ? last.message : JSON.stringify(last)})`);
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, (response) => {
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (error) { reject(error); }
      });
    });
    request.on('error', reject);
    request.setTimeout(1500, () => request.destroy(new Error('timeout')));
  });
}

const baseEnv = { ...process.env };
delete baseEnv.ELECTRON_RUN_AS_NODE;
delete baseEnv.NODE_OPTIONS;

let child = null;
let browser = null;
let page = null;
let pageErrors = [];
let logs = '';

async function launch({ feed = true, env = {} } = {}) {
  fs.writeFileSync(path.join(workDir, 'launch.log'), '');
  const out = fs.openSync(path.join(workDir, 'launch.log'), 'a');
  const args = [`--remote-debugging-port=${CDP_PORT}`];
  if (useNoSandbox) args.push('--no-sandbox');
  child = spawn(executable, args, {
    env: {
      ...baseEnv,
      METEOR_USER_DATA: profileDir,
      METEOR_PORT: String(PORT),
      METEOR_ALLOW_MULTIPLE: '1',
      METEOR_EXTERNAL_LOG: externalLog,
      METEOR_UPDATE_FORCE: '1',
      METEOR_UPDATE_AUTO_DELAY_MS: '1800',
      ...(feed ? { METEOR_UPDATE_FEED: `file://${feedFile}` } : { METEOR_UPDATE_FEED: `file://${path.join(workDir, 'empty-feed.json')}` }),
      ...env,
    },
    stdio: ['ignore', out, out],
  });
  child.on('exit', (code, signal) => { logs += `\n[child exit] code=${code} signal=${signal}`; });
  const targets = await waitFor(async () => {
    const list = await getJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const hit = Array.isArray(list) && list.find((item) => item.type === 'page' && item.url.startsWith(`http://127.0.0.1:${PORT}/`));
    return hit ? list : null;
  }, { timeout: 30000, label: 'CDP page target' });
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
  const contexts = browser.contexts();
  let pages = contexts.flatMap((context) => context.pages());
  if (!pages.length) pages = await waitFor(() => browser.contexts().flatMap((c) => c.pages()).length ? browser.contexts().flatMap((c) => c.pages()) : null, { timeout: 15000, label: 'page' });
  page = pages.find((item) => item.url().startsWith(`http://127.0.0.1:${PORT}/`)) || pages[0];
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error).slice(0, 300)));
  page.on('console', (message) => { if (message.type() === 'error') pageErrors.push(`console: ${message.text().slice(0, 240)}`); });
  await page.waitForFunction(() => document.readyState === 'complete' && Boolean(window.meteorDesktop), null, { timeout: 20000 });
  return page;
}

async function quit() {
  if (page) {
    await page.close({ runBeforeUnload: false }).catch(() => {});
    page = null;
  }
  const exited = await waitFor(() => !child || child.exitCode !== null || child.signalCode !== null, { timeout: 6000, interval: 100, label: 'app exit' }).catch(() => false);
  if (!exited && child) {
    child.kill('SIGTERM');
    await waitFor(() => child.exitCode !== null || child.signalCode !== null, { timeout: 5000, label: 'SIGTERM exit' }).catch(() => {});
  }
  if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  child = null;
  browser = null;
  await sleep(300);
}

const settingsPath = path.join(profileDir, 'settings.json');
const readSettings = () => JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
const externalLines = () => fs.existsSync(externalLog) ? fs.readFileSync(externalLog, 'utf8').trim().split('\n').filter(Boolean) : [];
const store = (value) => page.evaluate((data) => window.meteorDesktop.toggleFullscreen(data), value);
const isFullscreen = () => page.evaluate(() => window.meteorDesktop.isFullscreen());
const overlayOpen = () => page.evaluate(() => Boolean(document.querySelector('#mdl-root .mdl-card')));
const waitOverlay = (open, timeout = 15000) => waitFor(async () => (await overlayOpen()) === open, { timeout, label: `overlay ${open ? 'open' : 'closed'}` });
const waitFullscreen = (value, timeout = 8000) => waitFor(async () => (await isFullscreen()) === value, { timeout, interval: 120, label: `fullscreen=${value}` });

async function main() {
  await fsp.mkdir(profileDir, { recursive: true });
  await fsp.mkdir(shotsDir, { recursive: true });
  const feed = [
    {
      tag_name: `v0.8.0`, name: 'web release', draft: false, prerelease: false, body: 'web only', html_url: 'https://github.com/facingMaple/meteor-web/releases/tag/v0.8.0', assets: [],
    },
    {
      tag_name: `desktop-v${FEED_VERSION}`, name: `流星蝴蝶剑 桌面版 v${FEED_VERSION}`, draft: false, prerelease: false,
      body: '本次更新\n\n- 新增两把可切换的演武兵器皮肤，并在战前整装中记住上次选择\n- 修复部分 Windows 设备全屏切换后画面偏移的问题\n- 优化联机房间推送在弱网下的重连速度\n- 调整大厅背景轮换的过渡节奏，减少偶发起伏\n\n完整更新说明与校验值请见 GitHub 发布页。',
      html_url: `https://github.com/facingMaple/meteor-web/releases/tag/desktop-v${FEED_VERSION}`,
      published_at: '2026-12-24T08:00:00Z',
      assets: [
        { name: FEED_MAC_ASSET, browser_download_url: MAC_DOWNLOAD_URL, size: 820000000 },
        { name: FEED_WIN_ASSET, browser_download_url: `https://github.com/facingMaple/meteor-web/releases/download/desktop-v${FEED_VERSION}/${FEED_WIN_ASSET}`, size: 830000000 },
      ],
    },
  ];
  fs.writeFileSync(feedFile, JSON.stringify(feed));
  fs.writeFileSync(path.join(workDir, 'empty-feed.json'), JSON.stringify(feed.map((item) => ({ ...item, tag_name: `desktop-v${PRODUCT_VERSION}` }))));
  console.log(`App: ${appPath}`);
  console.log(`Work dir: ${workDir}`);

  // ---------- Launch 1 ----------
  await launch();
  const origin = `http://127.0.0.1:${PORT}`;
  await page.waitForFunction(() => !document.querySelector('#lobby').classList.contains('hidden'), null, { timeout: 20000 });
  await sleep(800);
  const first = await page.evaluate(async () => ({
    info: window.meteorDesktop.info,
    href: location.href,
    fullscreen: await window.meteorDesktop.isFullscreen(),
    resources: performance.getEntriesByType('resource').map((entry) => entry.name),
    lobbyClass: document.querySelector('#lobby').className,
  }));
  check('页面从内置本地服务加载', first.href === `${origin}/`, first.href);
  check('打包版版本与标识', first.info.version === PRODUCT_VERSION && first.info.isPackaged === true && first.info.appName === PRODUCT_NAME, JSON.stringify(first.info));
  check('默认全屏启动', first.fullscreen === true, `isFullscreen=${first.fullscreen}`);
  check('大厅资源全部来自本地', first.resources.length > 10 && first.resources.every((url) => url.startsWith(`${origin}/`)), `${first.resources.length} 个资源`);
  await page.screenshot({ path: path.join(shotsDir, 'e2e-01-lobby.png') });

  // Update popup (auto check)
  await waitOverlay(true, 15000);
  await sleep(500);
  const popup = await page.evaluate(() => ({
    title: document.querySelector('#mdl-title')?.innerText,
    current: document.querySelector('.mdl-current')?.textContent,
    notes: document.querySelector('.mdl-notes')?.textContent || '',
    hint: document.querySelector('.mdl-foot span')?.textContent,
    focused: document.activeElement?.getAttribute('data-mdl'),
    hasScrollHint: document.querySelector('.mdl-notes')?.classList.contains('is-scrollable') || false,
  }));
  check('自动检测到更新并弹窗', popup.title?.includes('v9.9.9'), popup.title);
  check('弹窗显示当前版本与发布日期', popup.current?.includes(`v${PRODUCT_VERSION}`) && popup.current?.includes('2026-12-24'), popup.current);
  check('更新说明来自 release notes', popup.notes.includes('新增两把可切换的演武兵器皮肤'), `${popup.notes.length} 字`);
  check('提示用户在发布页选择安装包', popup.hint?.includes('在 GitHub 发布页选择安装包'), popup.hint);
  check('弹窗标题显示游戏名和副标题', popup.title?.includes('流星蝴蝶剑 2027') && popup.title?.includes('疯疯重制版'), popup.title);
  check('下载按钮默认获得焦点', popup.focused === 'download', String(popup.focused));
  await page.screenshot({ path: path.join(shotsDir, 'e2e-02-update-popup.png') });

  // Download -> opens GitHub in external browser
  await page.evaluate(() => document.querySelector('#mdl-root [data-mdl="download"]').click());
  await waitOverlay(false, 5000);
  await sleep(400);
  check('即使有本机安装包，点击下载也只打开对应版本的 GitHub 发布页', externalLines().length === 1 && externalLines()[0] === EXPECTED_RELEASE, externalLines().at(-1) || '(未记录)');
  const toastAfterDownload = await page.evaluate(() => ({ text: document.querySelector('#mdl-toast')?.textContent, visible: document.querySelector('#mdl-toast')?.classList.contains('is-visible') }));
  check('外链提示出现', toastAfterDownload.visible && toastAfterDownload.text.includes('GitHub'), toastAfterDownload.text);

  // Manual check -> Escape closes, game keys are isolated
  const manual = await page.evaluate(() => window.meteorDesktop.checkForUpdates());
  check('手动检查更新返回可用版本', manual.status === 'available' && manual.version === FEED_VERSION, JSON.stringify(manual));
  await waitOverlay(true, 5000);
  await sleep(350);
  await page.keyboard.press('Escape');
  await waitOverlay(false, 3000);
  check('Esc 关闭更新弹窗', true);

  // Skip version
  await page.evaluate(() => window.meteorDesktop.checkForUpdates());
  await waitOverlay(true, 5000);
  await sleep(350);
  await page.evaluate(() => document.querySelector('#mdl-root [data-mdl="skip"]').click());
  await waitOverlay(false, 3000);
  await sleep(350);
  check('跳过此版本写入设置', readSettings().skippedVersion === FEED_VERSION, readSettings().skippedVersion);
  const skipToast = await page.evaluate(() => document.querySelector('#mdl-toast')?.textContent || '');
  check('跳过提示出现', skipToast.includes('已跳过') && skipToast.includes(FEED_VERSION), skipToast);
  await page.evaluate(() => window.meteorDesktop.checkForUpdates());
  await waitOverlay(true, 5000);
  await sleep(300);
  await page.evaluate(() => document.querySelector('#mdl-root .mdl-secondary').click());
  await waitOverlay(false, 3000);
  check('手动检查仍可看到已跳过的版本，稍后再说可关闭', true);

  // Network panel (upstream may be a static-only deployment; the proxy must answer with JSON)
  await page.evaluate(() => document.querySelector('[data-open="network"]').click());
  await sleep(2200);
  const networkText = await page.evaluate(() => document.querySelector('#page-content')?.innerText || '');
  check('联机面板显示可读提示而非 HTML 错误页', /联机|房间/.test(networkText) && !networkText.includes('<html'), (networkText.match(/联机[^\n]{0,60}/) || [''])[0]);
  await page.screenshot({ path: path.join(shotsDir, 'e2e-03-network.png') });
  await page.evaluate(() => document.querySelector('[data-route="home"]')?.click());
  await sleep(400);

  // Enable from the client UI, with no debugger query parameter.
  await page.locator('[data-open="settings"]:visible').first().click();
  await page.locator('[data-settings-tab="developer"]:visible').click();
  const command = page.locator('#developer-command');
  await command.fill('invalid');
  await command.press('Enter');
  check('无效指令不改变开发者模式', (await page.locator('#developer-feedback').innerText()).includes('不正确') && !readSettings().gameDebugger);
  await command.fill('debugger');
  await command.press('Enter');
  await page.locator('.developer-keys').waitFor();
  check('开启游戏开发者模式并写入客户端设置', readSettings().gameDebugger === true && !new URL(page.url()).searchParams.has('debugger'));
  await page.evaluate(() => document.querySelector('[data-route="home"]').click());

  // Offline sparring: prep -> start -> optional audio prompt -> battle
  await page.evaluate(() => document.querySelector('[data-route="prep"]').click());
  await sleep(700);
  await page.evaluate(() => document.querySelector('#start-game').click());
  await sleep(500);
  const audioPrompt = await page.evaluate(() => {
    const modal = document.querySelector('#modal');
    if (!modal || !modal.open) return null;
    const button = [...modal.querySelectorAll('button')].find((item) => item.textContent.includes('开启声音并进入'));
    if (button) { button.click(); return button.textContent.trim(); }
    return null;
  });
  const loadStarted = Date.now();
  await waitFor(() => page.evaluate(() => document.querySelector('#lobby').classList.contains('hidden') && document.querySelector('#load-screen').classList.contains('hidden')), { timeout: 90000, interval: 250, label: 'battle ready' });
  await sleep(2800);
  const battle = await page.evaluate(() => ({
    lobbyHidden: document.querySelector('#lobby').classList.contains('hidden'),
    loadHidden: document.querySelector('#load-screen').classList.contains('hidden'),
    pointerLock: Boolean(document.pointerLockElement),
    hudVisible: Boolean(document.querySelector('.game-hud') && !document.querySelector('.game-hud').classList.contains('hidden')),
    resources: performance.getEntriesByType('resource').map((entry) => entry.name),
    overlay: Boolean(document.querySelector('#mdl-root')),
  }));
  const externalOrigins = [...new Set(battle.resources.filter((url) => !url.startsWith(`${origin}/`)))];
  check('离线进入自由演武（含音效确认）', battle.lobbyHidden && battle.loadHidden, `加载耗时 ${((Date.now() - loadStarted) / 1000).toFixed(1)}s，音效提示=${audioPrompt ? '已确认' : '未出现'}`);
  check('进入战斗后鼠标锁定', battle.pointerLock === true);
  check('战斗资源全部来自本地，无外网依赖', externalOrigins.length === 0, externalOrigins.slice(0, 3).join(', ') || `${battle.resources.length} 个资源均本地`);
  const battleShot = path.join(shotsDir, 'e2e-04-battle.png');
  await page.screenshot({ path: battleShot });
  check('战斗画面已渲染（截图大小）', fs.statSync(battleShot).size > 150000, `${(fs.statSync(battleShot).size / 1024).toFixed(0)} KB`);

  await page.keyboard.press('l');
  await page.locator('#battle-debug[open] #debug-recommend').waitFor();
  check('演武中 L 打开招式演示', await page.locator('#debug-follow').isVisible());
  await page.keyboard.press('Escape');

  // Local storage probe + fullscreen toggle via HUD button
  await page.evaluate(() => localStorage.setItem('meteor-e2e-probe', 'persisted-ok'));
  // Leave pointer lock the way a player does (Escape) so the HUD button is clickable.
  await page.keyboard.press('Escape');
  await sleep(900);
  const hudState = await page.evaluate(() => ({ pauseOpen: Boolean(document.querySelector('#pause-menu, .pause-menu')), hud: Boolean(document.querySelector('.game-hud')) }));
  await page.evaluate(() => document.querySelector('#fullscreen')?.click());
  await waitFullscreen(false, 8000);
  await waitFor(() => readSettings().windowBounds, { timeout: 8000, interval: 150, label: 'windowed bounds saved' });
  const settingsWindowed = readSettings();
  check('游戏内全屏按钮切换为原生窗口模式', settingsWindowed.fullscreen === false && (await page.evaluate(() => !document.fullscreenElement)), JSON.stringify({ fullscreen: settingsWindowed.fullscreen, bounds: settingsWindowed.windowBounds }));
  check('窗口模式尺寸已记录', settingsWindowed.windowBounds && settingsWindowed.windowBounds.width >= 960 && settingsWindowed.windowBounds.height >= 600, JSON.stringify(settingsWindowed.windowBounds));
  await page.evaluate(() => document.querySelector('#fullscreen')?.click());
  await waitFullscreen(true, 8000);
  await waitFor(() => readSettings().fullscreen === true, { timeout: 5000, interval: 120, label: 'fullscreen preference saved' });
  check('再次点击恢复全屏', readSettings().fullscreen === true);
  const failureCount = pageErrors.filter((text) => !text.includes('502') && !text.includes('404')).length;
  check('全程无未预期脚本错误', failureCount === 0, pageErrors.slice(0, 3).join(' | ') || '无');
  await quit();

  // ---------- Launch 2: same profile, skipped version + localStorage ----------
  await launch();
  await page.waitForFunction(() => !document.querySelector('#lobby').classList.contains('hidden'), null, { timeout: 20000 });
  await sleep(4200);
  const second = await page.evaluate(async () => ({
    overlay: Boolean(document.querySelector('#mdl-root')),
    probe: localStorage.getItem('meteor-e2e-probe'),
    fullscreen: await window.meteorDesktop.isFullscreen(),
  }));
  check('重启后自动检查尊重「跳过此版本」', second.overlay === false);
  check('固定本地地址保留游戏设置（localStorage）', second.probe === 'persisted-ok', String(second.probe));
  check('重启后仍为全屏', second.fullscreen === true);

  await page.locator('[data-open="settings"]:visible').first().click();
  await page.locator('[data-settings-tab="developer"]:visible').click();
  check('重启后保留开发者模式', await page.locator('.developer-keys').isVisible());
  await page.locator('#developer-settings button').click();
  await page.locator('#developer-command').waitFor();
  check('关闭开发者模式立即保存', readSettings().gameDebugger === false);

  // Fullscreen preference false persists across launches
  await store(false);
  await waitFullscreen(false, 8000);
  await waitFor(() => readSettings().windowBounds, { timeout: 8000, interval: 150, label: 'windowed bounds saved (launch 2)' });
  await sleep(250);
  const savedWindowed = readSettings();
  check('切换到窗口模式后保存设置', savedWindowed.fullscreen === false && Boolean(savedWindowed.windowBounds), JSON.stringify(savedWindowed.windowBounds));
  await quit();

  // ---------- Launch 3: windowed restore ----------
  await launch();
  await page.waitForFunction(() => !document.querySelector('#lobby').classList.contains('hidden'), null, { timeout: 20000 });
  await sleep(1500);
  check('关闭后重启仍然关闭', await page.evaluate(() => window.meteorDesktop.info.gameDebugger === false));
  const third = await page.evaluate(async () => ({
    fullscreen: await window.meteorDesktop.isFullscreen(),
    outer: [window.outerWidth, window.outerHeight],
    inner: [window.innerWidth, window.innerHeight],
  }));
  check('重启后按记忆以窗口模式启动', third.fullscreen === false, JSON.stringify(third));
  const bounds = readSettings().windowBounds;
  check('窗口尺寸与上次记录一致', bounds && Math.abs(third.outer[0] - bounds.width) <= 4 && Math.abs(third.outer[1] - bounds.height) <= 4, `outer=${third.outer.join('x')} saved=${bounds ? `${bounds.width}x${bounds.height}` : 'n/a'}`);
  await page.screenshot({ path: path.join(shotsDir, 'e2e-05-windowed.png') });
  await store(true);
  await waitFullscreen(true, 8000);
  await waitFor(() => readSettings().fullscreen === true, { timeout: 5000, interval: 120, label: 'fullscreen preference saved (launch 3)' });
  await quit();

  const failed = results.filter((item) => !item.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 项通过`);
  if (failed.length) {
    console.log('失败项：');
    for (const item of failed) console.log(`  - ${item.name} ${item.detail}`);
    process.exitCode = 1;
  } else {
    console.log(`截图目录：${shotsDir}`);
  }
}

try {
  await main();
} catch (error) {
  console.error('E2E aborted:', error);
  console.error('launch.log tail:', fs.existsSync(path.join(workDir, 'launch.log')) ? fs.readFileSync(path.join(workDir, 'launch.log'), 'utf8').slice(-1500) : '');
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  await sleep(200);
  process.exit(process.exitCode || 0);
}
