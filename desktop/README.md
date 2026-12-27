# 《流星续剑录·江湖遗梦》2027 · 桌面客户端（Electron）

`desktop/` 是 `Windows_Mac/` 中两个平台离线客户端的源码与构建工具，不改动游戏本身的 `dist/` 代码。

## 目录

```
desktop/
  app/                     ← 打进客户端的运行时源码（无第三方依赖）
    package.json            应用名（productName=流星续剑录·江湖遗梦 2027）、版本（发版时改这里的 version）
    main.cjs                主进程：窗口、全屏、设置、菜单、更新检查、IPC
    preload.cjs             预加载：window.meteorDesktop 桥 + 更新弹窗/提示 UI + 按键隔离
    local-server.cjs        内置 HTTP 服务：静态资源 + /api/* 反向代理
    lan.cjs                 局域网房间发现和房主服务
    update-check.cjs        GitHub Releases 更新检查（纯逻辑，可单测）
    assets/icon.(png|icns|ico) 打包用图标（由 make-icon.mjs 生成）
    assets/icon-source.png     方形图标原稿，画面铺满至四边
  usage/windows.txt         随 Windows 安装包分发的「使用说明.txt」
  scripts/
    icon.html               图标排版（macOS 透明留边和圆角，Windows 满幅圆角）
    make-icon.mjs           Chrome 无头渲染 PNG → sips/iconutil 生成 icns/ico
    zip_dir.py              UTF-8 文件名的 zip（Windows 资源管理器兼容）
  test/
    update-check.test.cjs   更新检查单测
    lan.test.cjs            局域网地址与双客户端房间测试
    local-server.test.cjs   静态服务与联机代理单测
    e2e-mac.mjs             打包后 macOS 客户端端到端验证
  build.mjs                 构建 + 签名 + 部署到 Windows_Mac + 压缩/校验
  release-github.sh         用 gh CLI 发布 GitHub Release
```

## 启动流程

窗口、系统菜单、更新弹窗、可执行文件与压缩包统一使用 `app/package.json` 的 `productName`。新安装使用以该名称命名的数据目录。已有玩家继续使用原数据目录，保留窗口、游戏设置和本地存储。

1. 主进程在 `127.0.0.1:47173` 启动内置 HTTP 服务（端口被占则 47174/47175，最终退回随机端口；可用 `METEOR_PORT` 指定）。
2. `BrowserWindow` 加载 `http://127.0.0.1:<port>/`，使用 `preload.cjs` + `contextIsolation` + `sandbox`，不向页面暴露 Node。
3. 静态请求读取 `Resources/game`（macOS）或 `resources/game`（Windows）；开发模式指向仓库 `dist/`（也可用 `METEOR_GAME_ROOT` 覆盖）。
4. 在线房间的 `/api/rooms/*` 请求反向代理到 `remoteServer`（默认 `https://www.linfengya.cn/lx`）：重写 `Origin` 与 `Host` 通过上游同源校验，POST 体原样转发，`application/x-ndjson` 与 `/events` 以流式透传（不压缩、不缓冲），非 JSON 的上游响应（静态站 404 HTML 等）翻译成中文 JSON 错误供联机面板直接显示；上游 3xx 会保持方法跟随并缓存解析后的基址，减少后续轮询的跳转。
5. 固定端口带来的稳定来源是本地存储得以保留的关键（Chromium 的 localStorage 按 origin=host:port 隔离），请不要改成随机端口，否则老玩家的游戏内设置会“丢失”。

## 双人联机

在「联机」中选择「服务器联机」或「局域网联机」。网页、Mac 和 Windows 通用，每间最多两人。公网服务器出口为 3 Mbps，限为双人可减少多人同步造成的延迟。局域网沿用相同的对决规则。

- **服务器联机** 在同一服务器内创建房间，另一方从列表加入或填写六位房间号。网页使用所在站点的房间服务，常规桌面版默认连接 `https://www.linfengya.cn/lx` 的房间接口。自建网页在本地运行时，由本地 Node 进程管理房间。
- **局域网联机** 接入同一个可信网络。两台桌面端可使用「桌面自动发现」，刷新后加入，或粘贴房主提供的 IP 和房间号。只要一方使用网页，桌面房主就要选择「跨端直连（含网页）」。网页建房自动使用跨端直连。客人粘贴跨端邀请，点击加入，把回执发回房主，房主粘贴后点击「确认直连」。浏览器使用 WebRTC 数据通道，连接时保持页面在前台。
- **备战** 双方各自选择角色和兵器，准备后选择锁定。需要修改时取消准备。双方准备完毕后房主点击「开始对战」，在「云海晨光 · 玄玉八卦台」载入完成后开战。支持盟主和死斗。房主退出会关闭房间。

首次连接时，请允许 macOS 的本地网络权限，或在 Windows 防火墙中允许游戏访问专用网络。自动发现使用 UDP 47178，房间使用 TCP 47177。手动邀请可以绕过广播限制。如果仍无法加入，请检查两台设备是否在同一 IPv4 子网，路由器是否开启了访客网络隔离。局域网房间对同网段玩家可见，建议只在可信网络建房。

桌面客户端将 `/api/lan/` 请求交给本机处理，独立于 `remoteServer`。房主只在选中的局域网地址开放房间接口。游戏资源、开发者工具和更新服务不通过该端口提供。打包时房间服务和共用规则放在与 `game` 同级的 `lan` 目录。

在仓库根目录执行 `METEOR_TEST_LAN=1 node --test desktop/test/lan.test.cjs` 可临时开启房间并验证发现、加入、实时推送、开局和关闭。默认测试不发送发现广播。

## 游戏内开发者模式

常规 macOS 和 Windows 包均内置游戏调试工具。第一次使用时，在「游戏设置 → 开发者模式」输入 `debugger`，点击「开启」。客户端将开关保存到本机 `settings.json` 的 `gameDebugger` 字段。换端口或重启仍保留，可以在同一页面关闭。

在自由演武或单机任务中，按 L 打开招式演示，按 O 进入自由飞行，再按 H 配置环绕镜头。联机对战禁用这些功能。这个开关不会开启 Chromium DevTools。

打包前需要本地 `dist/debugger/` 下的 `tools.js`、`tools.css`、`playback.js`、`orbit.js` 和 `orbit-panel.js`。这个目录仍由 Git 忽略，换机器打包时需同步这五个文件。常规构建和 `--skip-stage` 均校验这份清单。

## 窗口与输入

- 默认全屏（`settings.json` 的 `fullscreen`）；`F11`、macOS 菜单「切换全屏（F11）」以及游戏内 `#fullscreen` 按钮（preload 捕获点击后转 IPC）统一调用 `toggleFullscreen()`，并保存用户选择与窗口位置（全屏切换动画期间不记录中间尺寸）。
- 拦截 `F5`、`Ctrl/Cmd+R`、`Ctrl/Cmd+W`、`Ctrl/Cmd+±0`、页面缩放、拖放导航、`window.open` 与外部跳转（外链交给系统浏览器）；`F8` 手动检查更新；开发模式可用 `F12` 或 `METEOR_DEVTOOLS=1` 打开 DevTools。
- `backgroundThrottling: false` + 禁用后台节流开关，窗口失焦时游戏/房主模拟仍继续运行；窗口获得焦点时阻止显示器休眠。
- 单实例锁（`--allow-multiple` 或 `METEOR_ALLOW_MULTIPLE=1` 可多开做本机联机测试）。

## 更新检查

- `update-check.cjs` 只检查正式发布的 `desktop-v<X.Y.Z>` 标签，选出高于当前版本的最高版本。
- 点击「前往 GitHub 下载」后，系统浏览器会打开该版本的 GitHub 发布页。用户可在 Assets 中自行选择 Windows 或 macOS 安装包，也可以为其他设备下载。
- 主进程：启动后 `AUTO_UPDATE_DELAY_MS`（默认 4.5s）检查一次，之后每 6 小时；成功才写 `lastUpdateCheckAt`（失败 6 小时内重试）；自动检查遵守 `skippedVersion`，手动检查不受限。
- `preload.cjs`：弹窗在指针锁定时会等到解锁后再出现，显示期间在捕获阶段截断键盘/滚轮事件，避免误触游戏快捷键；提供「前往 GitHub 下载」「稍后再说」「跳过此版本」，支持 `Esc`、`Enter`、`空格`、`Tab`。
- 更新弹窗的下载链接只允许 `https://github.com/...` / `*.githubusercontent.com`，其余协议或域名会被主进程拒绝。

## 开发与测试

```bash
cd desktop
npm install
# 开发模式运行（直接使用仓库根目录的 dist/）
env -u ELECTRON_RUN_AS_NODE -u NODE_OPTIONS \
  ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron app --no-sandbox
# 单元测试
node --test test/*.test.cjs
# 打包后端到端（需先构建 macOS arm64 产物）
node test/e2e-mac.mjs --no-sandbox --shots=/tmp/meteor-e2e-shots
```

说明：WorkBuddy 的开发沙箱禁止嵌套 Chromium 沙箱（报 `sandbox initialization failed: Operation not permitted`），所以沙箱内的开发/E2E 运行需要 `--no-sandbox`；通过 Finder 或 `open` 启动打包好的 `.app` 不需要该参数，已实测可正常启动。

可用的调试环境变量：`METEOR_USER_DATA`（独立数据目录）、`METEOR_PORT`、`METEOR_GAME_ROOT`、`METEOR_REMOTE_SERVER`、`METEOR_ALLOW_MULTIPLE`、`METEOR_UPDATE_FEED`（`file://` 或 URL，替换 GitHub API 数据源）、`METEOR_UPDATE_FORCE=1`（忽略 6 小时缓存）、`METEOR_UPDATE_AUTO_DELAY_MS`、`METEOR_EXTERNAL_LOG`（把要打开的外链写入文件而不真正打开，用于测试）、`METEOR_DEVTOOLS=1`、`METEOR_DESKTOP_DEBUG=1`。

## 构建与发布

备份和归档时请排除已打包的桌面应用、发行 ZIP、`desktop/build/` 和桌面构建依赖。用 rsync 备份仓库时可加 `--exclude-from=.backup-exclude`。保留 `desktop/app/` 源码、构建脚本和发布说明。

默认生成三个平台的发布 ZIP，只有 Apple 芯片版在 `Windows_Mac/macOS · Apple 芯片/` 保留可运行的应用。Intel 版验签后直接压缩，Windows 版压缩前会加入 `usage/windows.txt` 作为「使用说明.txt」。每个平台压缩后即清理临时应用。旧的 Intel 和 Windows 解压目录不会更新，请以发布 ZIP 为准。

`--no-zip` 只构建所选目标中的 Apple 芯片版，跳过 Intel 和 Windows，已有 ZIP 保持不变。`--keep-stage` 可保留暂存资源和 Apple 芯片版中间文件。

在 macOS 上构建时，脚本会将构建目录、Apple 芯片版应用目录和新生成的 ZIP 标记为 Time Machine 排除项。新 ZIP 和校验清单写入成功后，只清理同一输出目录中本次重建的同产品、同平台、同架构的较低版本 ZIP。

更换图标时，将无留边的方形 PNG 放入 `desktop/app/assets/icon-source.png`，在 macOS 的 `desktop/` 目录运行 `npm run icon`。脚本使用本机 Chrome、Chromium 或 Edge 渲染两种布局，再用 `sips` 和 `iconutil` 生成 `icon.png`、`icon.icns` 和 `icon.ico`。可用 `CHROME_PATH` 指定浏览器。重新打包后，macOS 应用和 Windows 程序会使用各自的图标。

该命令同时将未经圆角裁剪的原稿缩放为 32、180、192 和 512 像素的方形 PNG，校验尺寸后写入 `dist/assets/icons/`，供浏览器和移动设备主屏幕使用。

见上级目录 `Windows_Mac/README.md` 的「重新构建」「发布到 GitHub Releases」。要点：

- 构建前设置 `ELECTRON_MIRROR`（例如 `https://npmmirror.com/mirrors/electron/`）可显著加快 Electron 预编译包下载；`@electron/packager` 会按目标平台下载对应的 Electron zip。
- macOS 产物在构建脚本内用 `codesign --force --deep --sign -` 做 ad-hoc 签名并 `codesign --verify --deep --strict` 校验；Windows 产物用 packager 内置的 `resedit` 写入图标与版本资源（纯 JS，无需 wine）。
- 桌面端和离线 Web 包共用 `desktop/scripts/stage-game.mjs` 和 `scripts/private-runtime-files.json`。桌面端保留上面列出的 5 个调试文件，另排除 `performance-lab.html`、`pose-lab.html`、`.map` 和 `.miora`。
### 交互式版本确认

在仓库根目录运行以下命令。

1. 运行 `sh Windows_Mac/_scripts/package-all.sh`，输入如 `1.2.5` 或 `v1.2.5`，也可直接回车沿用当前版本。输入 `y` 确认后，脚本先更新 `desktop/app/package.json` 和发布说明中当前版本的标题、下载文件名，再打包三个平台。构建失败时保留已确认的版本，方便重试。
2. 在 `Windows_Mac/GitHub-Releases/RELEASE_NOTES.md` 补充本次更新内容。脚本保留“版本历史”里的旧条目。
3. 运行 `sh Windows_Mac/_scripts/publish-github.sh`，回车沿用打包版本或输入同一版本，核对标签 `desktop-v<版本号>` 后输入 `y` 公开发布。加 `--draft` 仅上传草稿。如果需要另一个版本，先重新打包。

输入版本号时可按 `q` 退出，确认时直接回车会取消。`--help` 和 `--dry-run` 都跳过输入，后者只预览构建命令或离线校验发布文件。

## 离线资源与体积验证

在仓库根目录运行以下命令。带 `--local` 的构建写入 `artifacts/compact/`，保留 `Windows_Mac/` 下的已有发行包。

```sh
node desktop/build.mjs --local --stage-only
node desktop/build.mjs --local --skip-stage
npm run package -- --local
```

第一条只生成 `desktop/build/game/`。第二条会复用此目录，校验资源清单和人物数据后打包。若修改了游戏代码或资产，请重新执行第一条，或去掉第二条的 `--skip-stage`。本机已下载 Electron 时，可把 `ELECTRON_ZIP_DIR` 设为含对应版本 ZIP 的目录，构建器会校验 SHA-256。

游戏目录按文件字节合计须小于 700,000,000 字节，桌面壳与局域网服务另计。离线 Web ZIP 同时检查全部解压文件。人物网格和适配数据只存一份 gzip，构建时逐字节对比解压结果。桌面和 Web 本地服务继续提供原来的 JSON 地址。浏览器不接受 gzip 时，服务端流式解压。请通过随包启动器运行，直接托管压缩目录的普通静态服务器无法自动映射这些地址。

离线清单保留特效声音事件和音乐选项。已转换的源贴图、已解析的 EF 文件和旧 COB 文件留在开发目录。七夜听雪两条音乐内容相同时共用一个文件。独立动作包 `character.v1.ambpack.gz` 与原始动作回退路径均保留。线上 `dist/` 仍然使用原始文件和按需生成的预压缩副本。

## 未做的加固（如有需要可后续补充）

- Windows / macOS 均未做商业代码签名与 Apple 公证；企业分发需自行配置证书（`@electron/packager` 的 `osxSign` / `windowsSign`，或构建后 `codesign` + `notarytool`）。
- 未实现应用内下载/静默替换安装包（更新按钮按需求跳转 GitHub 发布页）。
- 未包含 Windows ARM64 与 Linux 构建目标。
