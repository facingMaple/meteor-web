import { lstat, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { compareVersions } from '../app/update-check.cjs';

// Only replace the version segment of a ZIP actually produced in this run.
export async function pruneReplacedZips(dir, product, version, replacements) {
  const removed = [];
  if (!(await lstat(dir)).isDirectory()) return removed;
  const entries = await readdir(dir, { withFileTypes: true });
  const prefix = product + '-';
  for (const { name, bytes } of replacements) {
    if (!name.startsWith(prefix + version + '-') || !name.endsWith('.zip') || !bytes) continue;
    if (!entries.some(entry => entry.isFile() && entry.name === name)) continue;
    if ((await lstat(join(dir, name))).size !== bytes) continue;
    const suffix = name.slice(prefix.length + version.length);
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.startsWith(prefix) || !entry.name.endsWith(suffix)) continue;
      const old = entry.name.slice(prefix.length, -suffix.length);
      if (!/^\d+\.\d+\.\d+$/.test(old) || compareVersions(old, version) >= 0) continue;
      await unlink(join(dir, entry.name));
      removed.push(entry.name);
    }
  }
  return removed;
}
