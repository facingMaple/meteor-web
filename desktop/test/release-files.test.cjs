'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const product = '游戏-测试 2027';
const version = '1.10.0';
const current = `${product}-${version}-Mac Apple芯片.zip`;
const old = `${product}-1.9.0-Mac Apple芯片.zip`;

async function fixture(t) {
  const dir = await fs.mkdtemp(join(tmpdir(), 'desktop-release-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const { pruneReplacedZips } = await import('../scripts/release-files.mjs');
  const put = file => fs.writeFile(join(dir, file), 'zip');
  await put(old);
  return { dir, put, prune: () => pruneReplacedZips(dir, product, version, [{ name: current, bytes: 3 }]) };
}

test('a partial build only removes older regular ZIPs for the exact product and target', async t => {
  const { dir, put, prune } = await fixture(t);
  const keep = [current, old.replace('Apple', 'Intel'), old.replace('Mac Apple芯片', 'win-x64-portable'),
    old.replace(product, product + '-demo'), old.replace('1.9.0', '1.11.0'), old.replace('1.9.0', 'preview'),
    'RELEASE_NOTES.md', 'artifacts.json', '素材.zip'];
  for (const name of keep) await put(name);
  const link = old.replace('1.9.0', '1.8.0');
  const folder = old.replace('1.9.0', '1.7.0');
  await fs.symlink(current, join(dir, link));
  await fs.mkdir(join(dir, folder));
  assert.deepEqual(await prune(), [old]);
  assert.deepEqual((await fs.readdir(dir)).sort(), [...keep, link, folder].sort());
  assert.deepEqual(await prune(), []);
});

test('missing, linked or incomplete replacements leave the last release intact', async t => {
  const { dir, prune } = await fixture(t);
  assert.deepEqual(await prune(), []);
  await fs.symlink(old, join(dir, current));
  assert.deepEqual(await prune(), []);
  await fs.unlink(join(dir, current));
  await fs.writeFile(join(dir, current), 'x');
  assert.deepEqual(await prune(), []);
  assert.equal(await fs.readFile(join(dir, old), 'utf8'), 'zip');
});
