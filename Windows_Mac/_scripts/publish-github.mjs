// Node 20+. Upload only the build manifest's packages and release metadata.
import {createReadStream, openAsBlob, readFileSync, lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join, basename} from 'node:path';
import {confirmVersion} from '../../desktop/scripts/release-version.mjs';

const repo = 'facingMaple/meteor-web';
const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = join(root, 'Windows_Mac/GitHub-Releases');
const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const draft = args.includes('--draft');
const check = (ok, msg) => { if (!ok) throw Error(msg); };
const read = name => readFileSync(join(dir,name),'utf8');
function token() {
  if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN)
    return process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const opts = {cwd:root, encoding:'utf8', stdio:['pipe','pipe','ignore'],
    env:{...process.env,GIT_TERMINAL_PROMPT:'0'}};
  try {
    const value = execFileSync('gh',['auth','token','--hostname','github.com'],opts).trim();
    if (value) return value;
  } catch {}
  try {
    const result = execFileSync('git',['credential','fill'],{...opts,
      input:'protocol=https\nhost=github.com\npath='+repo+'.git\n\n'});
    const value = result.match(/^password=(.+)$/m)?.[1];
    if (value) return value;
  } catch {}
  throw Error('没有可用的 GitHub 凭据。请运行 gh auth login 或设置 GH_TOKEN（仓库 Contents 读写权限）。');
}

async function main() {
  if (args.includes('--help') || args.includes('-h')) {
    console.log('publish-github.sh [--dry-run | --draft]\n输入并确认打包版本后上传并公开。--draft 仅上传草稿。--dry-run 离线检查。不会覆盖已发布的附件。');
    return;
  }
  check(args.every(x=>['--draft','--dry-run'].includes(x)), '参数错误，请查看 --help');
  const pkg = JSON.parse(readFileSync(join(root,'desktop/app/package.json'),'utf8'));
  const {version,tag,artifacts} = JSON.parse(read('artifacts.json'));
  check(version === pkg.version && tag === 'desktop-v'+version, '版本不一致，请重新打包');
  if (!dry) await confirmVersion(version, draft ? '上传 GitHub 草稿' : '公开发布到 GitHub');
  const notes = read('RELEASE_NOTES.md');
  check(notes.includes('v'+version), '请更新 RELEASE_NOTES.md 中的版本');
  const sums = read('SHA256SUMS.txt').split(/\r?\n/);
  const files = [];
  console.log(repo, tag);
  for (const suffix of ['Mac Apple芯片.zip','Mac Intel芯片.zip','win-x64-portable.zip',
                        'SHA256SUMS.txt','artifacts.json','RELEASE_NOTES.md']) {
    const name = suffix.endsWith('.zip') ? pkg.productName+'-'+version+'-'+suffix : suffix;
    const path = join(dir,name);
    const stat = lstatSync(path);
    check(basename(name)===name && stat.isFile() && stat.size>0 && stat.size<2**31,'文件无效或过大 '+name);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    const sha = hash.digest('hex');
    if (name.endsWith('.zip')) {
      const item = artifacts.find(a=>a.name===name);
      check(item?.bytes===stat.size && item.sha256===sha && sums.includes(sha+'  '+name),'校验失败 '+name);
    }
    files.push({name,path,size:stat.size,digest:'sha256:'+sha});
    console.log('校验通过',name,stat.size);
  }
  if (dry) return console.log('仅检查，未联网');
  const auth = token();
  async function api(method,path,data,file) {
    const host = file ? 'uploads.github.com' : 'api.github.com';
    const res = await fetch('https://'+host+'/repos/'+repo+'/releases'+path,{
      method, redirect:'error',headers:{Authorization:'Bearer '+auth,Accept:'application/vnd.github+json',
        'User-Agent':'meteor-desktop-release','Content-Type':file?'application/octet-stream':'application/json'},
      body:file ? await openAsBlob(file.path) : JSON.stringify(data)
    });
    const result = await res.json();
    check(res.ok, 'GitHub HTTP '+res.status+' '+result.message);
    return result;
  }
  let release;
  for(let page=1; !release; page++){
    const list=await api('GET','?per_page=100&page='+page);
    release=list.find(r=>r.tag_name===tag);
    if(list.length<100) break;
  }
  const meta={name:pkg.productName+' 桌面版 v'+version,body:notes};
  if(!release) release=await api('POST','',{...meta,tag_name:tag,draft:true});
  check(release.draft || !draft,'该版本已公开，不能以草稿模式修改');
  const find=(assets,f)=>assets.find(a=>a.name===f.name || a.name===f.name.replaceAll(' ','.') || a.label===f.name);
  const matches=(a,f)=>a?.state==='uploaded' && a.size===f.size && a.digest===f.digest;
  for(const f of files){
    const existing=find(release.assets,f);
    if(matches(existing,f)){console.log('跳过已上传文件',f.name);continue;}
    check(release.draft && !existing,'版本已公开或同名文件内容不同，请检查发布页后再试 '+f.name);
    console.log('正在上传',f.name);
    const query=new URLSearchParams({name:f.name,label:f.name});
    const asset=await api('POST','/'+release.id+'/assets?'+query,undefined,f);
    check(matches(asset,f),'远端校验失败 '+f.name);
  }
  const assets=await api('GET','/'+release.id+'/assets?per_page=100');
  check(files.every(f=>matches(find(assets,f),f)),'附件不完整，请检查草稿');
  if(release.draft) release=await api('PATCH','/'+release.id,{...meta,draft});
  console.log(release.draft?'草稿已保存':'已发布',release.html_url);
}
main().catch(e=>{console.error(e.message,e.cause?.message||'');process.exitCode=1;});
