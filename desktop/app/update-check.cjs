'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { verify } = require('node:crypto');
const { fileURLToPath } = require('node:url');
const { DEFAULT_FEED, FULL_URL, MAX_PATCH_BYTES, normalizeVersion, compareVersions, isFullUrl } = require('./update-format.cjs');

const NOTES_LIMIT = 900;
const MAX_FEED_BYTES = 128 * 1024;
const digest = /^[0-9a-f]{64}$/;
const validVersion = value => typeof value === 'string' && normalizeVersion(value) === value;

function notesFromRelease(body) {
  let text = String(body || '').replace(/\r\n?/g, '\n').trim().replace(/\n{3,}/g, '\n\n');
  if (text.length > NOTES_LIMIT) text = text.slice(0, NOTES_LIMIT).trimEnd() + '…';
  return text;
}

function verifyEnvelope(envelope, publicKey = readFileSync(path.join(__dirname, 'update-public.pem'))) {
  const { release, signature } = envelope || {};
  if (!release || typeof signature !== 'string' ||
      !verify(null, Buffer.from(JSON.stringify(release)), publicKey, Buffer.from(signature, 'base64'))) {
    throw new Error('更新清单签名无效');
  }
  if (release.schema !== 1 || !validVersion(release.version) || !isFullUrl(release.fullUrl) ||
      !Array.isArray(release.patches) || release.patches.length > 128) throw new Error('更新数据格式无效');
  const seen = new Set();
  for (const item of release.patches) {
    if (!item || !validVersion(item.baseVersion) || compareVersions(item.baseVersion, release.version) >= 0 ||
        !digest.test(item.baseId) || !digest.test(item.sha256) || seen.has(item.baseId) ||
        !Number.isSafeInteger(item.bytes) || item.bytes <= 0 || item.path !== release.version + '/' + item.sha256 + '.patch') {
      throw new Error('补丁清单格式无效');
    }
    seen.add(item.baseId);
  }
  return release;
}

function selectUpdate(envelope, { currentVersion, baseVersion, baseId, publicKey }) {
  const release = verifyEnvelope(envelope, publicKey);
  if (compareVersions(release.version, currentVersion) <= 0) return { status: 'current' };
  // Every patch is a complete overlay against the installed *bundle*, even
  // when an earlier content update is running. No intermediate patches needed.
  const patch = release.patches.find(p => p.baseVersion === baseVersion && p.baseId === baseId);
  const reason = !patch ? (release.patches.length ? 'incompatible' : 'full')
    : patch.bytes > MAX_PATCH_BYTES ? 'size' : '';
  return {
    status: 'available', kind: reason ? 'full' : 'patch', reason, bytes: patch?.bytes || 0,
    version: release.version, title: String(release.title || 'v' + release.version).slice(0, 180),
    notes: notesFromRelease(release.notes), publishedAt: String(release.publishedAt || ''),
    htmlUrl: release.fullUrl, envelope
  };
}

async function loadEnvelope(feed, fetchImpl, timeoutMs) {
  let bytes;
  if (feed.startsWith('file:')) {
    // Offline release tests use exactly the same signed format.
    const file = fileURLToPath(feed);
    if ((await fs.stat(file)).size > MAX_FEED_BYTES) throw new Error('更新清单过大');
    bytes = await fs.readFile(file);
  } else {
    if (feed !== DEFAULT_FEED) throw new Error('版本检查地址无效');
    const response = await fetchImpl(feed, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache', 'User-Agent': 'MeteorSwordDesktop' },
      signal: AbortSignal.timeout(timeoutMs), redirect: 'error', cache: 'no-store'
    });
    if (!response.ok) throw new Error('更新服务返回 HTTP ' + response.status);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      if ((size += chunk.length) > MAX_FEED_BYTES) throw new Error('更新清单过大');
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks);
  }
  return JSON.parse(bytes.toString('utf8'));
}

async function checkForUpdates({ currentVersion, baseVersion = currentVersion, baseId, feed = DEFAULT_FEED,
  publicKey, fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 9000 } = {}) {
  const current = normalizeVersion(currentVersion);
  if (!current) return { status: 'error', checkedAt: now(), currentVersion: '', error: '当前版本号无效' };
  try {
    const envelope = await loadEnvelope(feed, fetchImpl, timeoutMs);
    const result = selectUpdate(envelope, { currentVersion: current, baseVersion, baseId, publicKey });
    return { ...result, currentVersion: current, checkedAt: now() };
  } catch (error) {
    const message = error.name === 'TimeoutError' ? '连接更新服务超时' :
      error instanceof SyntaxError ? '更新数据格式无效' : error.message || '检查更新失败';
    return { status: 'error', currentVersion: current, checkedAt: now(), error: message };
  }
}

module.exports = { normalizeVersion, compareVersions, verifyEnvelope, selectUpdate, checkForUpdates,
  DEFAULT_FEED, RELEASES_PAGE: FULL_URL, MAX_FEED_BYTES, NOTES_LIMIT, notesFromRelease };
