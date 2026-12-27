'use strict';

// Shared by the offline packer, release tool and both desktop platforms.
const MAX_PATCH_BYTES = 20_000_000;
const MAX_UNPACKED_BYTES = 128 * 1024 * 1024;
const MAX_HEADER_BYTES = 8 * 1024 * 1024;
const MAX_ENTRIES = 10_000;
const UPDATE_ROOT = 'https://linfengya.cn/lx/updates/desktop/';
const FULL_URL = UPDATE_ROOT + 'download.html';
const DEFAULT_FEED = UPDATE_ROOT + 'latest.json';

function normalizeVersion(value) {
  if (value && typeof value === 'object') value = `${value.major}.${value.minor}.${value.patch}`;
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.every(Number.isSafeInteger) ? parts.join('.') : null;
}

function compareVersions(left, right) {
  const a = normalizeVersion(left), b = normalizeVersion(right);
  if (!a || !b) throw new TypeError('版本号格式无效');
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]);
  return 0;
}

function isFullUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ['linfengya.cn', 'www.linfengya.cn'].includes(url.hostname);
  } catch { return false; }
}

// Only portable relative paths below the game root, including on case-insensitive volumes.
function isSafeGamePath(rel) {
  return typeof rel === 'string' && rel.length <= 1024 &&
    rel.split('/').every(part => part && part.length <= 255 &&
      !/[\x00-\x1f<>:"\\|?*]|[ .]$/.test(part) &&
      !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part));
}

module.exports = { MAX_PATCH_BYTES, MAX_UNPACKED_BYTES, MAX_HEADER_BYTES, MAX_ENTRIES, UPDATE_ROOT, FULL_URL, DEFAULT_FEED,
  normalizeVersion, compareVersions, isFullUrl, isSafeGamePath };
