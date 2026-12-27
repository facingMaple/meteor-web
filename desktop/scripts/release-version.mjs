import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const versionPattern = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const packageFile = fileURLToPath(new URL('../app/package.json', import.meta.url));
const gamePage = fileURLToPath(new URL('../../dist/index.html', import.meta.url));
const notesFile = fileURLToPath(new URL('../../Windows_Mac/GitHub-Releases/RELEASE_NOTES.md', import.meta.url));

export async function confirmVersion(current, action, packaging = false) {
  const lines = createInterface({ input: process.stdin, output: process.stdout, crlfDelay: Infinity });
  const answers = lines[Symbol.asyncIterator]();
  async function ask(prompt) {
    process.stdout.write(prompt);
    const { value, done } = await answers.next();
    if (done) throw new Error('未收到确认，已取消。');
    return value.trim();
  }

  try {
    console.log(packaging ? `当前桌面版 v${current}` : `已打包版本 v${current}`);
    let version;
    do {
      const input = await ask(`请输入版本号（回车沿用 ${current}，输入 q 取消）：`);
      if (/^q$/i.test(input)) throw new Error('已取消。');
      version = input ? input.replace(/^v/i, '') : current;
      if (versionPattern.test(version)) break;
      console.log('版本号应为三段数字，例如 1.2.5。');
    } while (true);
    if (!packaging && version !== current) {
      throw new Error(`安装包为 v${current}，不能发布为 v${version}。请先运行 package-all.sh 重新打包。`);
    }
    const target = packaging ? `v${version}（同步项目版本和发布说明）` : `desktop-v${version}`;
    const answer = await ask(`确认${action} ${target}？[y/N] `);
    if (!/^(y|yes|是|确认)$/i.test(answer)) throw new Error('已取消。');
    return version;
  } finally {
    lines.close();
  }
}

function writeIfChanged(file, original, updated) {
  if (updated === original) return;
  if (readFileSync(file, 'utf8') !== original) throw new Error(`${file} 已变更，请重试。`);
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, updated, { flag: 'wx' });
  renameSync(temporary, file);
}

async function preparePackage() {
  const original = readFileSync(packageFile, 'utf8');
  const pkg = JSON.parse(original);
  const version = await confirmVersion(pkg.version, '打包', true);
  // The public download links keep their published version until release.
  const html = readFileSync(gamePage, 'utf8');
  const marker = /<meta name="game-version" content="[^"]+">/;
  if (!marker.test(html)) throw new Error('dist/index.html 缺少游戏版本标识。');
  writeIfChanged(gamePage, html, html.replace(marker, `<meta name="game-version" content="${version}">`));
  if (existsSync(notesFile)) {
    const notes = readFileSync(notesFile, 'utf8');
    // Update current release headings and installer names, never the changelog.
    const history = notes.search(/^##\s+版本历史/m);
    const end = history < 0 ? notes.length : history;
    const header = notes.slice(0, end)
      .replace(/^(#{1,2} [^\n]*?桌面版 v)\d+\.\d+\.\d+/gm, (_, prefix) => prefix + version)
      .replace(/-\d+\.\d+\.\d+-(?=Mac (?:Apple|Intel)芯片\.zip|win-x64-portable\.zip)/g, `-${version}-`);
    writeIfChanged(notesFile, notes, header + notes.slice(end));
  }
  if (pkg.version !== version) {
    pkg.version = version;
    writeIfChanged(packageFile, original, JSON.stringify(pkg, null, 2) + '\n');
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await preparePackage().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
