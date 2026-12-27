'use strict';

// Update feed: GitHub Releases of the project. Only releases tagged
// `desktop-v<major>.<minor>.<patch>` are treated as desktop client releases, so
// web/APK releases never trigger a desktop update prompt.

const REPO = 'facingMaple/meteor-web';
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const TAG_PREFIX = 'desktop-v';
const DEFAULT_FEED = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
const NOTES_LIMIT = 900;

function normalizeVersion(value) {
  if (value && typeof value === 'object') value = `${value.major}.${value.minor}.${value.patch}`;
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(value == null ? '' : value).trim());
  if (!match) return null;
  return `${Number(match[1])}.${Number(match[2])}.${Number(match[3])}`;
}

function compareVersions(a, b) {
  const left = normalizeVersion(a);
  const right = normalizeVersion(b);
  if (!left || !right) throw new TypeError('版本号格式无效');
  const x = left.split('.').map(Number);
  const y = right.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}

function versionFromTag(tag) {
  const text = String(tag || '').trim();
  if (text.slice(0, TAG_PREFIX.length).toLowerCase() !== TAG_PREFIX) return null;
  return normalizeVersion(text.slice(TAG_PREFIX.length));
}

function notesFromRelease(body, limit = NOTES_LIMIT) {
  let text = String(body || '').replace(/\r\n?/g, '\n').trim();
  if (!text) return '';
  text = text.replace(/\n{3,}/g, '\n\n');
  if (text.length > limit) text = `${text.slice(0, limit).trimEnd()}…`;
  return text;
}

function selectRelease(releases, currentVersion) {
  const current = normalizeVersion(currentVersion);
  if (!current) throw new TypeError('当前版本号格式无效');
  let best = null;
  for (const release of Array.isArray(releases) ? releases : []) {
    if (!release || release.draft === true || release.prerelease === true) continue;
    const tag = String(release.tag_name || '').trim();
    const version = versionFromTag(tag);
    if (!version || compareVersions(version, current) <= 0) continue;
    if (best && compareVersions(version, best.version) <= 0) continue;
    best = {
      version,
      tag,
      title: String(release.name || tag).trim() || `v${version}`,
      notes: notesFromRelease(release.body),
      // Let users choose any platform on the release page, even on a different device.
      htmlUrl: `${RELEASES_PAGE}/tag/${encodeURIComponent(tag)}`,
      publishedAt: typeof release.published_at === 'string' ? release.published_at : '',
    };
  }
  return best;
}

async function loadReleases({ feed, fetchImpl = globalThis.fetch, timeoutMs = 9000 } = {}) {
  const source = String(feed || DEFAULT_FEED);
  if (source.startsWith('file:')) {
    const { readFile } = require('node:fs/promises');
    const { fileURLToPath } = require('node:url');
    const data = JSON.parse(await readFile(fileURLToPath(source), 'utf8'));
    if (!Array.isArray(data)) throw new Error('更新数据格式无效');
    return data;
  }
  if (typeof fetchImpl !== 'function') throw new Error('当前环境不支持网络请求');
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'MeteorSwordDesktop' };
  if (source.includes('api.github.com')) headers['X-GitHub-Api-Version'] = '2022-11-28';
  const response = await fetchImpl(source, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`更新服务返回 HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('更新数据格式无效');
  return data;
}

async function checkForUpdates({ currentVersion, feed, fetchImpl, now = () => Date.now(), timeoutMs } = {}) {
  const current = normalizeVersion(currentVersion);
  if (!current) return { status: 'error', checkedAt: now(), currentVersion: String(currentVersion || ''), error: '当前版本号无效' };
  try {
    const releases = await loadReleases({ feed, fetchImpl, timeoutMs });
    const release = selectRelease(releases, current);
    if (!release) return { status: 'current', checkedAt: now(), currentVersion: current };
    return {
      status: 'available',
      checkedAt: now(),
      currentVersion: current,
      version: release.version,
      tag: release.tag,
      title: release.title,
      notes: release.notes,
      htmlUrl: release.htmlUrl,
      publishedAt: release.publishedAt,
    };
  } catch (error) {
    const message = error && error.name === 'TimeoutError'
      ? '连接更新服务超时'
      : (error && error.message ? error.message : '检查更新失败');
    return { status: 'error', checkedAt: now(), currentVersion: current, error: message };
  }
}

module.exports = {
  REPO,
  RELEASES_PAGE,
  TAG_PREFIX,
  DEFAULT_FEED,
  NOTES_LIMIT,
  normalizeVersion,
  compareVersions,
  versionFromTag,
  notesFromRelease,
  selectRelease,
  loadReleases,
  checkForUpdates,
};
