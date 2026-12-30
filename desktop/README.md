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
    update-check.cjs        检查官网签名清单，选择补丁或完整客户端下载页
    update-format.cjs       版本格式、下载地址和大小限制
    update-public.pem       客户端内置的 Ed25519 验签公钥
    patch-store.cjs         断点续传、补丁校验、试运行和回退
    assets/icon.(png|icns|ico) 打包用图标（由 make-icon.mjs 生成）
    assets/icon-source.png     方形图标原稿，画面铺满至四边
  usage/windows.txt         随 Windows 安装包分发的「使用说明.txt」
  scripts/
    icon.html               图标排版（macOS 透明留边和圆角，Windows 满幅圆角）
    make-icon.mjs           Chrome 无头渲染 PNG → sips/iconutil 生成 icns/ico
    zip_dir.py              UTF-8 文件名的 zip（Windows 资源管理器兼容）
    build-update.mjs        记录完整包基准，按基准生成累积补丁并签署清单
    publish-update.mjs      本地校验，指定 --publish 后经 SSH 发布
  test/
    update-check.test.cjs   更新检查单测
    lan.test.cjs            局域网地址与双客户端房间测试
    local-server.test.cjs   静态服务与联机代理单测
    e2e-mac.mjs             打包后 macOS 客户端端到端验证
  build.mjs                 构建 + 签名 + 部署到 Windows_Mac + 压缩/校验
  release-github.sh         调用 Windows_Mac 的 GitHub 备用发布脚本
```

## 启动流程

窗口、系统菜单、更新弹窗、可执行文件与压缩包统一使用 `app/package.json` 的 `productName`。新安装使用以该名称命名的数据目录。已有玩家继续使用原数据目录，保留窗口、游戏设置和本地存储。

1. 主进程在 `127.0.0.1:47173` 启动内置 HTTP 服务（端口被占则 47174/47175，最终退回随机端口；可用 `METEOR_PORT` 指定）。
2. `BrowserWindow` 加载 `http://127.0.0.1:<port>/`，使用 `preload.cjs` + `contextIsolation` + `sandbox`，不向页面暴露 Node。
3. 本地服务优先读取已校验的补丁文件，未改动的文件来自 `Resources/game`（macOS）或 `resources/game`（Windows）。补丁标记删除的路径返回 404。开发模式读取仓库 `dist/`。开发模式和使用 `METEOR_GAME_ROOT` 的运行均不启用补丁。
4. 在线房间的 `/api/rooms/*` 请求反向代理到 `remoteServer`（默认 `https://www.linfengya.cn/lx`）：重写 `Origin` 与 `Host` 通过上游同源校验，POST 体原样转发，`application/x-ndjson` 与 `/events` 以流式透传（不压缩、不缓冲），非 JSON 的上游响应（静态站 404 HTML 等）翻译成中文 JSON 错误供联机面板直接显示；上游 3xx 会保持方法跟随并缓存解析后的基址，减少后续轮询的跳转。
5. 固定端口带来的稳定来源是本地存储得以保留的关键（Chromium 的 localStorage 按 origin=host:port 隔离），请不要改成随机端口，否则老玩家的游戏内设置会“丢失”。

新版桌面程序将「江湖留言」的列表、留言、评论和点赞请求发到官网根路径 `https://www.linfengya.cn/api/messages` 及其点赞接口。游戏资源补丁不会替换桌面内置代理。旧版使用默认线路时，官网已通过[服务端兼容配置](../deploy/双人联机部署与回滚.md)将 `/lx/api/messages` 及点赞请求转到相应的官网接口。自定义房间服务器需自行提供兼容路由。

## 双人联机

打开「联机」后默认使用「自有线路」，也可以选择「外部线路」或「局域网」。网页、Mac 和 Windows 通用，每间最多两人。

- **自有线路** 在同一服务器内创建房间，另一方从列表加入或填写六位房间号。网页使用所在站点的房间服务，常规桌面版默认连接 `https://www.linfengya.cn/lx` 的房间接口。自建网页在本地运行时，由本地 Node 进程管理房间。
- **外部线路 → 公共房间（兼容 App）** 与「流星 1.3.4」App 联机时，房主创建房间并分享六位房间号。客人选择同一节点后输入房间号，或点「刷新列表」查找正在广播的房间。自动选择会依次尝试 EMQX、Mosquitto、HiveMQ，连接成功后停在该节点。若两边自动选到了不同节点，请按房主界面显示的名称手动选择。房主设备运行房间规则，双方通过 MQTT 同步操作和战斗状态。
- **外部线路 → 加密直连** 房主选择节点，点击「创建房间」并私发完整的「外部邀请」。对手在「加密直连」中粘贴邀请即可加入。邀请含配对密钥，不能只输入六位房间号。配对成功后关闭 MQTT，通过 WebRTC 直连对战。
- **局域网** 接入同一个可信网络。两台桌面端可使用「桌面自动发现」，刷新后加入，或粘贴房主提供的 IP 和房间号。只要一方使用网页，桌面房主就要选择「跨端直连（含网页）」。网页建房自动使用跨端直连。客人粘贴跨端邀请，点击加入，把回执发回房主，房主粘贴后点击「确认直连」。浏览器使用 WebRTC 数据通道，连接时保持页面在前台。
- **备战** 双方各自选择角色和兵器，准备后选择锁定。需要修改时取消准备。双方准备完毕后房主点击「开始对战」，在「云海晨光 · 玄玉八卦台」载入完成后开战。支持盟主和死斗。房主退出会关闭房间。

公共房间的备战页和对战菜单支持文字聊天与语音。点击「开启语音」后允许麦克风访问，双方都开启后即可通话。静音会保留收听，切到后台会自动静音。关闭语音或退出房间会释放麦克风。网页语音与加密直连需要 HTTPS 或 localhost。旧版桌面和 Android 在线客户端要安装包含麦克风权限的新版客户端，单独更新网页资源无法开启麦克风。

公共房间沿用 App 的 `dbtmp-room-v1` 话题。昵称、对战数据、聊天和语音配对信息对公共节点的订阅者可见，六位房间号不提供身份验证。语音音频由 WebRTC 直接传输，配对时可能公开 IP 地址。请勿发送隐私信息。若网络不支持 WebRTC，仍可在公共房间使用文字和对战。

首次连接时，请允许 macOS 的本地网络权限，或在 Windows 防火墙中允许游戏访问专用网络。自动发现使用 UDP 47178，房间使用 TCP 47177。手动邀请可以绕过广播限制。如果仍无法加入，请检查两台设备是否在同一 IPv4 子网，路由器是否开启了访客网络隔离。局域网房间对同网段玩家可见，建议只在可信网络建房。

桌面客户端将 `/api/lan/` 请求交给本机处理，独立于 `remoteServer`。房主只在选中的局域网地址开放房间接口。游戏资源、开发者工具和更新服务不通过该端口提供。打包时房间服务和共用规则放在与 `game` 同级的 `lan` 目录。

在仓库根目录执行 `METEOR_TEST_LAN=1 node --test desktop/test/lan.test.cjs` 可临时开启房间并验证发现、加入、实时推送、开局和关闭。默认测试不发送发现广播。

## 游戏内开发者模式

常规 macOS 和 Windows 包均内置游戏调试工具。第一次使用时，在「游戏设置 → 开发者模式」输入 `debugger`，点击「开启」。客户端将开关保存到本机 `settings.json` 的 `gameDebugger` 字段。换端口或重启仍保留，可以在同一页面关闭。

在自由演武或单机任务中，按 L 打开招式演示，按 O 进入自由飞行，再按 H 配置环绕镜头。联机对战禁用这些功能。这个开关不会开启 Chromium DevTools。

打包前需要本地 `dist/debugger/` 下的 `tools.js`、`tools.css`、`playback.js`、`orbit.js` 和 `orbit-panel.js`。这个目录仍由 Git 忽略，换机器打包时需同步这五个文件。常规构建和 `--skip-stage` 均校验这份清单。

## 窗口与输入

- 默认全屏（`settings.json` 的 `fullscreen`）；`F11`、macOS 菜单「切换全屏（F11）」以及游戏内 `#fullscreen` 按钮（preload 捕获点击后转 IPC）统一调用 `toggleFullscreen()`，并保存用户选择与窗口位置（全屏切换动画期间不记录中间尺寸）。
- 拦截 `F5`、`Ctrl/Cmd+R`、`Ctrl/Cmd+W`、`Ctrl/Cmd+±0`、页面缩放、拖放导航、`window.open` 与外部跳转（外链交给系统浏览器）。开发模式可用 `F12` 或 `METEOR_DEVTOOLS=1` 打开 DevTools。
- `backgroundThrottling: false` + 禁用后台节流开关，窗口失焦时游戏/房主模拟仍继续运行；窗口获得焦点时阻止显示器休眠。
- 单实例锁（`--allow-multiple` 或 `METEOR_ALLOW_MULTIPLE=1` 可多开做本机联机测试）。

> **下载与使用声明**
>
> 本项目《流星续剑录·江湖遗梦·2027》是一个个人学习性质、AI vibecoding 开发的学习项目，目的仅为学习、技术交流与怀旧体验，非商业、非官方，与原作者及权利人无关联。请下载后24小时内删除，严禁商用、公开运营或未经授权二次传播。第三方素材权利归原权利人所有，如有异议请联系删除。使用后果由使用者自行承担。欢迎大家一起讨论、学习、交流。

## 更新检查与回退

**v1.4.2 增量补丁已发布。** Windows x64、Mac Apple 芯片和 Mac Intel 芯片共用游戏资源。v1.3.0、v1.3.2、v1.3.4 完整包可直接更新。已安装 v1.3.3、v1.3.8 或 v1.3.9 补丁的客户端按原始完整包匹配。旧客户端可使用公共房间、文字聊天和对战，语音通话需要支持麦克风授权的新版完整客户端。官网提供[签名清单](https://linfengya.cn/lx/updates/desktop/latest.json)和[下载页](https://linfengya.cn/lx/updates/desktop/download.html)。下载页以 QQ 群和抖音群为主，GitHub Releases 为备用渠道。

1. 从 v1.3.4 完整包起，每次启动客户端，大厅调用 `reportReady()` 后立即检查更新。即使上次成功检查距今不足 6 小时，重新启动也会检查。持续运行期间每 6 小时再检查一次。点击首页左下角或「游戏设置」中的「检查更新」可手动检查，macOS 也可使用应用菜单「检查更新…」。选择「跳过此版本」只关闭该版本的自动提醒，手动检查时仍能看到它。更早的完整包沿用原有检查方式。断网时仍可运行单机和演武。
2. 主进程用内置公钥验证清单，比较当前运行版本。完整包内 `lan/update-base.json` 的 `version` 和 `baseId` 必须同时匹配。每个基准只需下载一个累积补丁。**含文件清单的 gzip 补丁最多 20,000,000 字节，恰好达到上限仍可安装。** 超限、基准不匹配或无补丁时显示「前往下载页」。玩家先退出游戏，再完整解压对应平台的 ZIP 启动。
3. 点击「下载补丁」后可以选择「后台下载」，中断后点击「检查更新」重试，服务器支持时可续传。主进程校验大小、补丁 SHA-256、路径及逐文件摘要，再记录待启用版本。失败可继续使用原版。点击「立即重启」会结束当前对局，也可选「稍后重启」。
4. 重启时重新验证缓存的签名和补丁，在用户数据目录的 `desktop-updates/<baseId>/` 下解出本次运行资源。每次仅启用一份补丁，应用包、局域网服务、存档和设置保留在原处。版本变化会清理 HTTP 缓存。
5. 大厅调用 `reportReady()` 后才确认新版本。试运行时主页面加载失败、渲染进程异常退出或 60 秒内未确认，客户端会提示并重启，恢复上个可用版本。试运行期间异常中断，下次启动也会回退。启动时若补丁损坏，按可用性选择上一补丁或内置完整包。已确认发布后发现玩法问题，应以更高版本发布修复。

## 开发与测试

```bash
cd desktop
npm install
# 开发模式运行（直接使用仓库根目录的 dist/）
env -u ELECTRON_RUN_AS_NODE -u NODE_OPTIONS \
  ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron app
# 单元测试
node --test test/*.test.cjs
# 打包后端到端（需先构建 macOS arm64 产物）
node test/e2e-mac.mjs --shots=/tmp/meteor-e2e-shots
# 仅验证更新流程，使用隔离的本地测试目录，需本机有配套签名密钥
node test/e2e-mac.mjs --updates-only
```

本机的更新端到端测试使用 `node test/e2e-mac.mjs --updates-only`，保留 Chromium 沙箱。游戏正常启动也无需额外参数。

可用的调试环境变量：`METEOR_USER_DATA`（独立数据目录）、`METEOR_PORT`、`METEOR_GAME_ROOT`、`METEOR_REMOTE_SERVER`、`METEOR_ALLOW_MULTIPLE`、`METEOR_UPDATE_FEED`（测试可用 `file://` 指向已签名的本地 latest.json，网络请求仅接受内置官网清单地址）、`METEOR_UPDATE_AUTO_DELAY_MS`（测试用，控制大厅就绪后首次检查的延迟，默认 0 毫秒）、`METEOR_EXTERNAL_LOG`（把要打开的外链写入文件而不真正打开，用于测试）、`METEOR_DEVTOOLS=1`、`METEOR_DESKTOP_DEBUG=1`。

## 构建与发布

备份和归档时请排除已打包的桌面应用、发行 ZIP、`desktop/build/` 和桌面构建依赖。用 rsync 备份仓库时加载 `--exclude-from=.backup-exclude`，其他工具采用等效规则。不要移动或重压旧安装包。保留 `desktop/app/` 源码、构建脚本和发布说明。

默认生成三个平台的发布 ZIP，只有 Apple 芯片版在 `Windows_Mac/macOS · Apple 芯片/` 保留可运行的应用。Intel 版验签后直接压缩，Windows 版压缩前会加入 `usage/windows.txt` 作为「使用说明.txt」。每个平台压缩后即清理临时应用。旧的 Intel 和 Windows 解压目录不会更新，请以发布 ZIP 为准。

`--no-zip` 只构建所选目标中的 Apple 芯片版，跳过 Intel 和 Windows，已有 ZIP 保持不变。`--keep-stage` 可保留暂存资源和 Apple 芯片版中间文件。

在 macOS 上构建时，脚本会将构建目录、Apple 芯片版应用目录和新生成的 ZIP 标记为 Time Machine 排除项。新 ZIP 和校验清单写入成功后，默认清理同一输出目录中本次重建的同产品、同平台、同架构的较低版本 ZIP。加上 `--preserve-releases` 可让已有低版本 ZIP 保留在原位。

更换图标时，将无留边的方形 PNG 放入 `desktop/app/assets/icon-source.png`，在 macOS 的 `desktop/` 目录运行 `npm run icon`。脚本使用本机 Chrome、Chromium 或 Edge 渲染两种布局，再用 `sips` 和 `iconutil` 生成 `icon.png`、`icon.icns` 和 `icon.ico`。可用 `CHROME_PATH` 指定浏览器。重新打包后，macOS 应用和 Windows 程序会使用各自的图标。

该命令同时将未经圆角裁剪的原稿缩放为 32、180、192 和 512 像素的方形 PNG，校验尺寸后写入 `dist/assets/icons/`，供浏览器和移动设备主屏幕使用。

### 发布前准备

以下发布命令均从 **`meteor-web/` 根目录** 执行。版本号仅为示例，实际使用比线上版本更高的三段数字。任选一种发布流程，同一版本只签署一份正式清单。

- 发布机保管 Ed25519 私钥 `.deploy/desktop-update-private.pem`，仅授权发布人员可读，另做加密离线保管。SSH 身份文件 `.deploy/fengfengMac.pem` 用于连接服务器。两者均不得提交、发给玩家、放入发布目录或复制到网站。客户端仅内置 `desktop/app/update-public.pem`。换签名密钥需要安排带新公钥的完整包。
- 正式构建 ZIP 后，按版本保存 `artifacts/desktop-baselines/<版本>.json`。它记录文件清单、摘要、壳标识和基准 ID，不含安装包。将每份仍受支持的基准清单单独妥善保管。同版本重打包若基准有变化，构建器保留原 `<版本>.json`，另存 `<版本>-<baseId>.json`。记录每批实际发放的 ZIP 所对应的基准清单。测试构建用 `--local`。丢失基准后应为该批玩家提供新的完整包。
- 更新服务在 `/var/www/meteor-web/desktop-updates/`，独立于网页版本切换。官网前缀是 `https://linfengya.cn/lx/updates/desktop/`。Nginx 对 `latest.json` 禁用缓存，补丁按 `<版本>/<SHA-256>.patch` 长期缓存。下载页和路由源文件为 `deploy/desktop-download.html`、`deploy/desktop-updates.nginx`。`python3 deploy/install-desktop-endpoint.py` 只预览。仅在需要更新页面或路由时执行 `python3 deploy/install-desktop-endpoint.py --install`，它会连接服务器、更新下载页和 Nginx 配置。常规发布补丁和整包通知都无需重装路由。

### 一键发布增量补丁

在发布用的 Mac 上测试好本次游戏改动后，双击项目根目录的 [一键发布增量补丁.command](../一键发布增量补丁.command)。**双击即执行正式发布**，无需输入版本号。发布包含工作目录中所有符合桌面打包规则的游戏改动，包括尚未提交到 Git 的文件。游戏资源共用一套，Windows 和两种 Mac 同时更新。

脚本从官网读取并验证签名清单，自动把版本号末位加一，检查游戏代码与资源，按线上完整包的基准生成累积补丁。正式发布时先校验并上传补丁，再切换签名清单，最后从官网核对清单和每个补丁的下载大小。整个过程不修改完整包版本，不发布网页或 GitHub Release。

需要先看大小或填写玩家看到的更新说明时，在 `meteor-web/` 中运行以下命令。

```sh
# 仅预览，读取官网版本，临时生成并验证补丁，不上传
npm run patch:preview
# 正式发布，可省略 --notes 使用默认提示
npm run patch:publish -- --notes "修复单机任务中的道具刷新"
```

- 游戏内容没有变化时不发新版本。遇到断网，恢复网络后可重新执行。若已上线，会重新核对官网，避免重复发布。
- 超过 20,000,000 字节、基准缺失或客户端不兼容时，一键发布会停止并保留线上版本。缺少基准时先找回原清单。需要更换完整包时，按下文「发布新完整包」操作，让玩家能拿到新包后再发整包提示。
- 一键入口从官网当前版本或已支持的补丁基准中选择清单。需要手工选择不同批次、指定版本或更换完整包时，使用下面的分步流程。

### 手动发布累积补丁

只改游戏脚本、关卡或素材时，先在 `dist/` 完成改动并测试。以 v1.3.4 完整包上架后发布 v1.3.5 补丁为例，保留完整包版本号，补丁版本由 `--version` 指定。

```sh
node desktop/scripts/build-update.mjs --version 1.3.5 \
  --base artifacts/desktop-baselines/1.3.4.json --notes "修复单机任务中的道具刷新"
node desktop/scripts/publish-update.mjs --dry-run
```

`build-update.mjs` 按桌面打包规则整理资源，输出到 `artifacts/desktop-updates/`。后续 v1.3.6 仍传 v1.3.4 的完整包基准，包含从该基准到目标版本的全部变化和删除记录。若原包与同版本重打包都已发放，在同一条命令中为每个实际分发的基准各传一次 `--base`，包括带 `-<baseId>` 的文件。也可同时支持不同版本的完整包。每个兼容基准分别计算实际传输字节数。

确认所有目标基准的结果。如果某个基准不兼容或超过上限，先确保玩家能从下载页指引取得可升级的完整包。超限记录只保留大小等信息，上传工具跳过相应文件。补丁解压后最多 128 MiB，文件头最多 8 MiB，新增或修改文件与删除项合计最多 10,000 条。

桌面壳、Electron、局域网服务及其共用模块变化时默认需要完整包。`build-update.mjs` 的 `canPatchGame` 只对已验证的三个旧包 `baseId` 和 v1.3.8、v1.3.9、v1.4.2 的指定目标 `shellId` 允许跨桌面壳发布游戏资源。v1.4.2 的局域网共用模块只调整了装备锁定提示，判断条件和 HTTP 409 状态码不变。旧版局域网房主可能仍返回原提示。补丁不会替换桌面程序。目标桌面壳再次变化时需重新核对兼容性。

校验通过、准备上线时执行以下命令。

```sh
node desktop/scripts/publish-update.mjs --publish
```

省略 `--publish` 只做本地校验。可用 `--source`、`--host`、`--identity` 指定清单目录、SSH 目标和身份文件。发布工具仅上传当前已验签清单所需的缺失补丁。服务器逐个校验 SHA-256，核对全部文件后在同一目录原子替换 `latest.json`。中断时使用原来的清单重试。服务器拒绝降级及同版本不同内容，重新生成清单会改变签署的发布时间。上线后，在对应基准的客户端点击「检查更新」，验证下载、重启和大厅版本。

### 发布新完整包

1. 在 macOS 上预览并运行三端构建。执行第二条命令时输入新版本号（例 `1.4.0`）并确认。脚本同步 `desktop/app/package.json`、`dist/index.html` 的版本标识和发布说明中的当前标题、文件名。补充 `Windows_Mac/GitHub-Releases/RELEASE_NOTES.md`，再验证三端产物和新基准。

```sh
sh Windows_Mac/_scripts/package-all.sh --dry-run
sh Windows_Mac/_scripts/package-all.sh
sh Windows_Mac/_scripts/verify.sh
sh Windows_Mac/_scripts/publish-github.sh --dry-run
```

2. 先让玩家在群内能拿到新 ZIP，确认下载页准确。可选用 `sh Windows_Mac/_scripts/publish-github.sh --draft` 上传 GitHub 备用草稿，核对后用 `sh Windows_Mac/_scripts/publish-github.sh` 公开对应的 `desktop-v1.4.0` 发布。该步骤独立于官网更新服务。
3. 确认整包已可获取后再发升级通知。以下 `--full` 只生成完整包提示清单，上传工具不上传安装包。

```sh
node desktop/scripts/build-update.mjs --version 1.4.0 --full --notes "本次更新请下载完整客户端"
node desktop/scripts/publish-update.mjs --dry-run
node desktop/scripts/publish-update.mjs --publish
```

4. 在旧基准客户端手动检查更新，确认出现「前往下载页」，用新完整包确认显示最新版本。后续小补丁改用 `artifacts/desktop-baselines/1.4.0.json`。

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

## 平台限制

- Windows / macOS 均未做商业代码签名与 Apple 公证；企业分发需自行配置证书（`@electron/packager` 的 `osxSign` / `windowsSign`，或构建后 `codesign` + `notarytool`）。
- 增量更新只写用户数据目录。完整客户端需要玩家自行获取和解压，macOS 应用保留构建时的 ad-hoc 签名。
- 未包含 Windows ARM64 与 Linux 构建目标。
