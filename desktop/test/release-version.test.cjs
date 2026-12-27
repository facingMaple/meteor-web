'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), '桌面版 release-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const scripts = 'Windows_Mac/_scripts/';
  const releases = 'Windows_Mac/GitHub-Releases/';
  const put = (file, data) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), data);
  };
  const get = file => fs.readFileSync(path.join(root, file), 'utf8');
  for (const file of ['package-all.sh', 'publish-github.sh', 'publish-github.mjs']) {
    put(scripts + file, fs.readFileSync(path.resolve(__dirname, '../..', scripts, file)));
  }
  const helper = 'desktop/scripts/release-version.mjs';
  put(helper, fs.readFileSync(path.resolve(__dirname, '../..', helper)));
  // Record the handoff without building binaries. No zip files or credentials are needed.
  put(scripts + 'package.sh', 'printf "build %s\\n" "$*"\n');
  const pkg = 'desktop/app/package.json';
  const page = 'dist/index.html';
  put(page, '<meta name="game-version" content="1.2.4"><a href="desktop-v1.2.4">Download</a>');
  const notes = releases + 'RELEASE_NOTES.md';
  put(pkg, '{"version":"1.2.4","productName":"流星"}');
  put(notes, '# 流星 桌面版 v1.2.4\n## 桌面版 v1.2.4 玩法指南\n流星-1.2.4-Mac Apple芯片.zip\n流星-1.2.4-win-x64-portable.zip\n## 版本历史\n### v1.2.4\n');
  put(releases + 'artifacts.json', '{"version":"1.2.4","tag":"desktop-v1.2.4","artifacts":[]}');
  const run = (name, input, ...args) => {
    const result = spawnSync('sh', [path.join(root, scripts, name + '.sh'), ...args],
      { input, encoding: 'utf8', timeout: 5000 });
    assert.ifError(result.error);
    return result;
  };
  return { run, packageText: () => get(pkg), notes: () => get(notes), page: () => get(page) };
}

test('package-all confirms a valid version before updating current release details', t => {
  const f = fixture(t);
  const result = f.run('package-all', '1.2\nv1.3.0\ny\n', '--no-zip');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /三段数字/);
  assert.match(result.stdout, /build all --no-zip/);
  assert.deepEqual(JSON.parse(f.packageText()), { version: '1.3.0', productName: '流星' });
  assert.equal(f.page(), '<meta name="game-version" content="1.3.0"><a href="desktop-v1.2.4">Download</a>');
  assert.equal(f.notes().split('1.3.0').length - 1, 4);
  assert.match(f.notes(), /### v1\.2\.4\n$/);
  assert.notEqual(f.run('publish-github', '\ny\n').status, 0);
});

test('cancelling, EOF, help and dry run leave versions unchanged', t => {
  const f = fixture(t);
  const before = [f.packageText(), f.notes(), f.page()];
  for (const input of ['1.3.0\nn\n', '1.3.0\n', 'q\n', '', '\n\n']) {
    const result = f.run('package-all', input);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout, /build all/);
  }
  for (const flag of ['--dry-run', '--help']) {
    assert.equal(f.run('package-all', '', flag).status, 0);
  }
  assert.deepEqual([f.packageText(), f.notes(), f.page()], before);
});

test('publishing confirms the built tag and refuses relabeling', t => {
  const f = fixture(t);
  const mismatch = f.run('publish-github', '1.3.0\ny\n');
  assert.notEqual(mismatch.status, 0);
  assert.match(mismatch.stderr, /请先运行 package-all.sh/);
  for (const args of [[], ['--draft']]) {
    const cancel = f.run('publish-github', '\nn\n', ...args);
    assert.notEqual(cancel.status, 0);
    assert.match(cancel.stdout, args.length ? /上传 GitHub 草稿 desktop-v1\.2\.4/ : /公开发布到 GitHub desktop-v1\.2\.4/);
    assert.match(cancel.stderr, /已取消/);
  }
  const confirmed = f.run('publish-github', '\ny\n', '--draft');
  assert.match(confirmed.stderr, /SHA256SUMS.txt/);
  assert.equal(JSON.parse(f.packageText()).version, '1.2.4');
});
