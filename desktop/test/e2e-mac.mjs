// End-to-end verification for the packaged macOS client.
//   node desktop/test/e2e-mac.mjs [--app=<path to .app>] [--shots=<dir>] [--no-sandbox] [--updates-only]
// Launches the real bundle with an isolated profile, drives it through CDP and
// checks: offline load, signed updates + full download page, skip/later, fullscreen,
// lobby multiplayer error surface, offline sparring, settings/localStorage
// persistence across relaunches.
import { spawn } from 'node:child_process';
import { createHash, sign } from 'node:crypto';
import { gzipSync } from 'node:zlib';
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
const { productName: PRODUCT_NAME, version: PRODUCT_VERSION } = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'app', 'package.json'), 'utf8'));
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
const EXPECTED_RELEASE = 'https://linfengya.cn/lx/updates/desktop/download.html';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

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
delete baseEnv.METEOR_UPDATE_FORCE;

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

async function launchWithSkippedVersion() {
  const previousCheck = readSettings().lastUpdateCheckAt;
  await launch();
  await page.locator('#lobby[data-page="home"]').waitFor();
  // A missing dialog alone would also pass if startup never checked the feed.
  await waitFor(() => readSettings().lastUpdateCheckAt > previousCheck, { label: 'automatic check after skip' });
  await sleep(400);
  check('重启后再次检查并尊重「跳过此版本」', readSettings().skippedVersion === FEED_VERSION && !(await overlayOpen()));
}

async function main() {
  await fsp.mkdir(profileDir, { recursive: true });
  await fsp.mkdir(shotsDir, { recursive: true });
  const { baseId, version: baseVersion } = JSON.parse(fs.readFileSync(path.join(appPath, 'Contents/Resources/lan/update-base.json')));
  const key = fs.readFileSync(path.join(ROOT, '.deploy', 'desktop-update-private.pem'));
  const signed = release => JSON.stringify({ release, signature: sign(null, Buffer.from(JSON.stringify(release)), key).toString('base64') });
  const release = {
    schema: 1, version: FEED_VERSION, title: PRODUCT_NAME + ' 桌面版 v' + FEED_VERSION,
    notes: '本地测试\n\n- 新增两把可切换的演武兵器皮肤\n- 修复部分设备全屏切换后画面偏移的问题',
    fullUrl: EXPECTED_RELEASE, publishedAt: '2026-12-24T08:00:00Z',
    patches: [{ baseId, baseVersion, bytes: 20_000_001, sha256: 'a'.repeat(64), path: FEED_VERSION + '/' + 'a'.repeat(64) + '.patch' }],
  };
  fs.writeFileSync(feedFile, signed(release));
  fs.writeFileSync(path.join(workDir, 'empty-feed.json'), signed({ ...release, version: baseVersion, patches: [] }));
  console.log(`App: ${appPath}`);
  console.log(`Work dir: ${workDir}`);

  // ---------- Launch 1 ----------
  // Seed the matching cache ID too, or first-run cache invalidation resets the timestamp.
  const recentCheck = Date.now() - 10000;
  fs.writeFileSync(settingsPath, JSON.stringify({
    resourceCacheId: `${baseId}/${baseVersion}`, lastUpdateCheckAt: recentCheck,
  }));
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
    status: document.querySelector('.mdl-status')?.textContent,
    focused: document.activeElement?.getAttribute('data-mdl'),
    hasScrollHint: document.querySelector('.mdl-notes')?.classList.contains('is-scrollable') || false,
  }));
  check('刚检查过更新，启动时仍自动检查并弹窗', popup.title?.includes('v' + FEED_VERSION) &&
    readSettings().lastUpdateCheckAt > recentCheck, popup.title);
  check('弹窗显示当前版本与发布日期', popup.current?.includes(`v${PRODUCT_VERSION}`) && popup.current?.includes('2026-12-24'), popup.current);
  check('更新说明来自 release notes', popup.notes.includes('新增两把可切换的演武兵器皮肤'), `${popup.notes.length} 字`);
  check('超过 20 MB 引导下载完整客户端', popup.status?.includes('补丁超过 20 MB') && popup.hint?.includes('在下载页选择对应系统的客户端'), popup.status);
  check('弹窗标题显示游戏名和副标题', popup.title?.includes(PRODUCT_NAME), popup.title);
  check('下载按钮默认获得焦点', popup.focused === 'download', String(popup.focused));
  await page.screenshot({ path: path.join(shotsDir, 'e2e-02-update-popup.png') });

  // Download -> opens our full download page in external browser
  await page.evaluate(() => document.querySelector('#mdl-root [data-mdl="download"]').click());
  await waitOverlay(false, 5000);
  await sleep(400);
  check('点击下载只打开自有服务器下载页', externalLines().length === 1 && externalLines()[0] === EXPECTED_RELEASE, externalLines().at(-1) || '(未记录)');
  const toastAfterDownload = await page.evaluate(() => ({ text: document.querySelector('#mdl-toast')?.textContent, visible: document.querySelector('#mdl-toast')?.classList.contains('is-visible') }));
  check('外链提示出现', toastAfterDownload.visible && toastAfterDownload.text.includes('客户端下载页'), toastAfterDownload.text);

  const checkedBeforeF8 = readSettings().lastUpdateCheckAt;
  await page.keyboard.press('F8');
  await sleep(800);
  check('F8 不再触发检查或弹窗', !(await overlayOpen()) && readSettings().lastUpdateCheckAt === checkedBeforeF8);

  // Exercise both visible entry points instead of invoking the bridge directly.
  await page.locator('#lobby[data-page="home"] [data-check-update]:visible').click();
  await waitOverlay(true, 5000);
  check('首页点击检查更新显示新版本', (await page.locator('#mdl-title').innerText()).includes('v' + FEED_VERSION));
  await page.keyboard.press('Escape');
  await waitOverlay(false, 3000);
  check('Esc 关闭更新弹窗', true);

  await page.locator('[data-open="settings"]:visible').first().click();
  const settingsPage = page.locator('#page-content:has([data-settings-tab])');
  await page.screenshot({ path: path.join(shotsDir, 'e2e-settings-update.png') });
  await settingsPage.locator('[data-check-update]:visible').click();
  await waitOverlay(true, 5000);
  check('设置页点击检查更新显示新版本', (await page.locator('#mdl-title').innerText()).includes('v' + FEED_VERSION));
  await page.locator('#mdl-root [data-mdl="skip"]').click();
  await waitOverlay(false, 3000);
  await sleep(350);
  check('跳过此版本写入设置', readSettings().skippedVersion === FEED_VERSION, readSettings().skippedVersion);
  const skipToast = await page.evaluate(() => document.querySelector('#mdl-toast')?.textContent || '');
  check('跳过提示出现', skipToast.includes('已跳过') && skipToast.includes(FEED_VERSION), skipToast);
  if (opts.has('updates-only')) {
    // Exercise the native dialog stack used when opening Settings from pause.
    await page.evaluate(() => {
      const modal = document.querySelector('#modal');
      modal.dataset.kind = 'settings';
      modal.querySelector('#modal-content').replaceChildren(document.querySelector('#page-content .modal-desc').cloneNode(true));
      modal.showModal();
    });
    await page.locator('#modal [data-check-update]').click();
    await waitOverlay(true, 5000);
    await page.locator('#mdl-root button[data-mdl="later"]').click();
    await waitOverlay(false, 3000);
    check('关闭更新弹窗后原设置窗口仍在', await page.locator('#modal:modal').isVisible());
    await page.evaluate(() => document.querySelector('#modal').close());
  }
  await settingsPage.locator('[data-route="home"]').click();
  if (opts.has('updates-only')) {
    await quit();
    await launchWithSkippedVersion();
  }
  const manual = await page.evaluate(() => window.meteorDesktop.checkForUpdates());
  check('手动检查更新返回可用版本', manual.status === 'available' && manual.version === FEED_VERSION, JSON.stringify(manual));
  await waitOverlay(true, 5000);
  await sleep(300);
  await page.evaluate(() => document.querySelector('#mdl-root .mdl-secondary').click());
  await waitOverlay(false, 3000);
  check('手动检查仍可看到已跳过的版本，稍后再说可关闭', true);

  if (opts.has('updates-only')) {
    const version = '9.9.10';
    const content = Buffer.from('signed content for isolated E2E');
    const probe = 'desktop-update-probe.txt';
    const header = { schema: 1, baseId, baseVersion, version,
      files: [{ path: probe, bytes: content.length, sha256: digest(content) }], deleted: [] };
    const packed = gzipSync(Buffer.concat([Buffer.from(JSON.stringify(header) + '\n'), content]));
    const filename = digest(packed) + '.patch';
    fs.mkdirSync(path.join(workDir, version));
    fs.writeFileSync(path.join(workDir, version, filename), packed);
    fs.writeFileSync(feedFile, signed({ ...release, version, title: '本地更新测试',
      patches: [{ baseVersion, baseId, bytes: packed.length, sha256: digest(packed), path: version + '/' + filename }] }));
    await page.locator('#lobby[data-page="home"] [data-check-update]:visible').click();
    await waitOverlay(true);
    await page.locator('#mdl-root [data-mdl="download"]').click();
    await page.waitForSelector('#mdl-root[data-stage="ready"]', { timeout: 10000 });
    check('小补丁已就绪，本次游戏继续使用原版本', externalLines().length === 1 &&
      await page.evaluate(() => window.meteorDesktop.info.version) === baseVersion);
    await page.locator('#mdl-root .mdl-secondary').click();
    await waitOverlay(false);
    await quit();

    const cache = path.join(profileDir, 'desktop-updates', baseId);
    await launch();
    await waitFor(() => JSON.parse(fs.readFileSync(path.join(cache, 'state.json'))).active?.release.version === version,
      { label: 'lobby confirming patch' });
    const applied = await page.evaluate(async name => ({
      version: window.meteorDesktop.info.version,
      label: document.querySelector('[data-game-version]')?.textContent,
      text: await (await fetch('./' + name)).text(),
    }), probe);
    check('重启后大厅显示补丁版本并读到新增资源', applied.version === version && applied.label === 'v' + version &&
      applied.text === content.toString(), JSON.stringify(applied));
    await quit();

    // Damage only our temporary profile. Real game files stay untouched.
    fs.writeFileSync(path.join(cache, filename), 'damaged');
    await launch({ feed: false });
    const fallback = await page.evaluate(async name => ({
      version: window.meteorDesktop.info.version, status: (await fetch('./' + name)).status,
    }), probe);
    check('损坏的补丁自动回退至完整包', fallback.version === baseVersion && fallback.status === 404, JSON.stringify(fallback));
    await page.locator('.moon-footer [data-check-update]').click();
    await page.locator('#mdl-toast.is-visible', { hasText: '已是最新版本' }).waitFor({ timeout: 5000 });
    check('没有新版时手动检查显示当前版本', (await page.locator('#mdl-toast').innerText()).includes(baseVersion));
    fs.writeFileSync(path.join(workDir, 'empty-feed.json'), '{}');
    await page.locator('.moon-footer [data-check-update]').click();
    await page.locator('#mdl-toast.is-visible', { hasText: '检查更新失败' }).waitFor({ timeout: 5000 });
    check('无效清单返回可见错误，大厅仍可操作', await page.locator('.moon-footer [data-check-update]').isEnabled());
    await quit();
    if (results.some(item => !item.ok)) process.exitCode = 1;
    return;
  }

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
  await launchWithSkippedVersion();
  const second = await page.evaluate(async () => ({
    probe: localStorage.getItem('meteor-e2e-probe'),
    fullscreen: await window.meteorDesktop.isFullscreen(),
  }));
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
  await fsp.rm(workDir, { recursive: true, force: true });
  process.exit(process.exitCode || 0);
}
