'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname } = require('node:path');
const { execFileSync } = require('node:child_process');

test('only Apple Silicon deploys an unpacked client while all three ZIPs remain usable', t => {
  const root = fs.mkdtempSync(join(tmpdir(), 'desktop-output-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'desktop');
  const out = join(root, 'Windows_Mac');
  function put(file, data = '') {
    const dest = join(cwd, file);
    fs.mkdirSync(dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
  }
  for (const file of ['build.mjs', 'scripts/release-files.mjs', 'app/update-check.cjs', 'app/update-format.cjs', 'scripts/build-update.mjs', 'scripts/zip_dir.py']) {
    put(file, fs.readFileSync(join(__dirname, '..', file)));
  }
  put('app/package.json', '{"productName":"测试 游戏","version":"1.0.0"}');
  put('usage/windows.txt', '江湖传言');
  put('node_modules/electron/package.json', '{"version":"1.0.0"}');
  put('../network-server.mjs');
  put('scripts/stage-game.mjs', `
    import fs from 'node:fs';
    export async function stageGame(src, out) {
      fs.mkdirSync(out, {recursive:true});
      for (const file of ['network-rules','network-rooms','native-weapon-menu','weapon-selections',
        'suchou-style-catalog','character-appearances','character-catalog','native-weapon-appearances'])
        fs.writeFileSync(out + '/' + file + '.js', '');
      return {files:8, bytes:0, packed:0};
    }
    export { stageGame as verifyGame };
  `);
  put('node_modules/@electron/packager/index.js', `
    const fs = require('node:fs');
    exports.packager = async ({out, name, platform, arch}) => {
      const raw = out + '/packager-output', mac = platform === 'darwin';
      const dir = mac ? raw + '/' + name + '.app/Contents' : raw;
      const game = dir + (mac ? '/Resources' : '/resources') + '/game';
      fs.mkdirSync(game, {recursive:true});
      fs.writeFileSync(game + '/index.html', platform);
      if (mac) fs.mkdirSync(dir + '/MacOS');
      fs.writeFileSync(dir + (mac ? '/MacOS/' + name : '/' + name + '.exe'), arch);
      return [raw];
    };
  `);
  // Mock macOS tools in the child only, leaving the real ZIP writer in place.
  put('tools.cjs', `
    const cp = require('node:child_process'), run = cp.execFileSync;
    cp.execFileSync = (cmd, args, opts) => {
      if (['xattr', 'codesign', '/usr/bin/tmutil'].includes(cmd)) return;
      if (cmd === 'ditto') return require('node:fs').cpSync(args[0], args[1], {recursive:true});
      return run(cmd, args, opts);
    };
    require('node:module').syncBuiltinESMExports();
  `);
  const build = (...args) => execFileSync(process.execPath, ['-r', './tools.cjs', 'build.mjs', ...args],
    { cwd, stdio: 'pipe', env: { ...process.env, ELECTRON_ZIP_DIR: '' } });
  build();
  const bases = join(root, 'artifacts/desktop-baselines');
  const originalBase = fs.readFileSync(join(bases, '1.0.0.json'));
  assert.match(JSON.parse(originalBase).baseId, /^[a-f0-9]{64}$/);
  assert.deepEqual(fs.readdirSync(out).sort(), ['GitHub-Releases', 'macOS · Apple 芯片']);
  assert.equal(fs.readFileSync(join(out, 'macOS · Apple 芯片/测试 游戏.app/Contents/MacOS/测试 游戏'), 'utf8'), 'arm64');
  execFileSync('python3', ['-c', `
from zipfile import ZipFile
for chip, arch in [('Apple', b'arm64'), ('Intel', b'x64')]:
    with ZipFile(f'测试 游戏-1.0.0-Mac {chip}芯片.zip') as z:
        assert z.read('测试 游戏.app/Contents/MacOS/测试 游戏') == arch
with ZipFile('测试 游戏-1.0.0-win-x64-portable.zip') as z:
    assert z.read('测试 游戏/测试 游戏.exe') == b'x64'
    assert z.read('测试 游戏/使用说明.txt').decode() == '江湖传言'
  `], { cwd: join(out, 'GitHub-Releases') });

  const legacy = ['macOS · Intel 芯片', 'Windows-x64'];
  for (const dir of legacy) put('../Windows_Mac/' + dir + '/keep.txt', 'existing');
  build();
  for (const dir of legacy) {
    assert.deepEqual(fs.readdirSync(join(out, dir)), ['keep.txt']);
    assert.equal(fs.readFileSync(join(out, dir, 'keep.txt'), 'utf8'), 'existing');
  }
  assert.equal(fs.existsSync(join(cwd, 'build/raw')), false);
  assert.deepEqual(fs.readdirSync(bases), ['1.0.0.json']);
  // A rebuilt shell gets a distinct base even when its display version is unchanged.
  put('app/main.cjs', '/* rebuilt */');
  build('--targets=win32-x64');
  assert.deepEqual(fs.readFileSync(join(bases, '1.0.0.json')), originalBase);
  const extra = fs.readdirSync(bases).find(name => name.startsWith('1.0.0-'));
  const rebuilt = JSON.parse(fs.readFileSync(join(bases, extra)));
  assert.equal(extra, '1.0.0-' + rebuilt.baseId + '.json');
  assert.notEqual(rebuilt.baseId, JSON.parse(originalBase).baseId);

  const local = join(root, 'artifacts/compact/desktop');
  build('--local', '--no-zip');
  assert.deepEqual(fs.readdirSync(local), ['macOS · Apple 芯片']);
  build('--local', '--targets=win32-x64,darwin-x64', '--keep-stage');
  assert.deepEqual(fs.readdirSync(local).sort(), ['GitHub-Releases', 'macOS · Apple 芯片']);
  assert.equal(fs.readdirSync(join(local, 'GitHub-Releases')).filter(f => f.endsWith('.zip')).length, 2);
  assert.deepEqual(fs.readdirSync(join(cwd, 'build/raw')), []);

  // Simulate a Windows packaging failure after the Intel ZIP has been staged.
  fs.unlinkSync(join(cwd, 'usage/windows.txt'));
  assert.throws(() => build('--targets=darwin-x64,win32-x64'), /windows\.txt/);
  assert.deepEqual(fs.readdirSync(join(cwd, 'build/raw')), []);
});
