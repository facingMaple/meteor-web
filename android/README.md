# 《流星续剑录·江湖遗梦》2027 · Android 在线版

应用地址固定为 https://linfengya.cn/lx/ 。安装后横屏全屏打开游戏，需要联网；地图、人物、音效由服务器加载。网页内容更新不需要重新发 APK。

- 包名：`cn.linfengya.meteorweb`；版本：`0.2.0`。
- Android 8.0（API 26）及以上，需要支持 OpenGL ES 3.0，并保持 Android System WebView 更新。
- 禁用 WebView 页面缩放、双击缩放、Ctrl 滚轮和 Ctrl 加减缩放；页面文字固定 100%。不取消多指触摸事件，游戏移动和攻击可以同时操作。
- 隐藏状态栏和导航栏，允许从屏幕边缘临时呼出系统栏；旋转设备不重新载入对局。
- 返回键优先关闭游戏弹窗、触发游戏暂停或返回大厅；大厅再次返回会提示退出。
- 网络失败提供原生重新连接按钮；应用切到后台时通知网页暂停。
- 打开联机房间不会申请麦克风。首次点击开启语音时，游戏会向 Android 请求录音权限。拒绝后仍可对战和使用文字聊天，需重新开麦时可在系统的应用权限中允许麦克风。
- 仅允许与当前游戏页面同源的 HTTPS 音频请求。切换页面、退出应用或取消请求后，原请求失效。应用不申请相机和存储权限，不使用 JavaScript 原生桥，外部链接由系统浏览器打开。
- 已安装的旧版在线壳缺少录音权限。使用语音需要重新构建并安装含此改动的客户端，单独更新网页无法加入 Android 权限。

## 构建

需要 Python 3.9+、JDK 21，以及 Android SDK Platform 35 / Build Tools 35.0.0。

macOS 可使用已固定版本并验证 Google 公布校验值的下载脚本：

```sh
python3 android/bootstrap.py
python3 android/build.py
```

脚本不依赖 Gradle。若已有 Android SDK：

```sh
python3 android/build.py --sdk /你的/Android/sdk
```

默认在 `android/apk/release/` 下生成以下文件。安装包文件名与手机桌面上的应用名都取自 `app/src/main/res/values/strings.xml` 中的 `app_name`。

- `流星续剑录·江湖遗梦 2027.apk` 是安装包。
- `流星续剑录·江湖遗梦 2027.apk.sha256` 记录安装包校验值。
- `流星续剑录·江湖遗梦 2027.apk.idsig` 是增量安装使用的签名文件。
- `流星续剑录·江湖遗梦 2027.build.json` 记录应用名、包名、版本、地址和体积。

> **下载与使用声明**
>
> 本项目《流星续剑录·江湖遗梦·2027》是一个个人学习性质、AI vibecoding 开发的学习项目，目的仅为学习、技术交流与怀旧体验，非商业、非官方，与原作者及权利人无关联。请下载后24小时内删除，严禁商用、公开运营或未经授权二次传播。第三方素材权利归原权利人所有，如有异议请联系删除。使用后果由使用者自行承担。欢迎大家一起讨论、学习、交流。

可用 `--output 目录` 改存到其他位置。构建时只替换同名产物，保留旧版下载文件。

构建使用 `aapt2 → javac → D8 → zipalign → apksigner`，并校验签名、包元数据和打包后的网页配置脚本。

**请单独备份 `android/.local/signing/`。** 首次构建会在此生成本地签名密钥与随机口令；以后更新需沿用同一密钥。此目录、SDK 和中间产物均已忽略，不要提交 Git，也不要分发签名文件。修改版本时同步递增 Manifest 中的 `versionCode` 与 `versionName`。

## 更新应用图标

Android 和桌面端共用 `desktop/app/assets/icon-source.png`。图标沿用首页的月下双人剪影，下方题写「流星续剑录」和「江湖遗梦 2027」。替换时使用铺满画布、未裁圆角的正方形 PNG，确保两人的面部和两行题字都在中央直径 66 dp 的安全区内。然后在仓库根目录运行以下命令。

```sh
python3 android/make-icons.py
python3 android/build.py
```

首条命令调用 JDK 21 的 `LauncherIcons.java`，生成从 mdpi 到 xxxhdpi 五种密度的常规图标、自适应图层和单色蒙版。圆形和圆角形状交给系统裁切。Android 13 及以上的兼容桌面可以使用单色蒙版显示主题图标。

## 安装

将 APK 发送到安卓手机，打开文件并按提示安装，然后启动《流星续剑录·江湖遗梦》2027。也可以连接自己的设备，用以下命令安装。

```sh
adb install -r "android/apk/release/流星续剑录·江湖遗梦 2027.apk"
```

## Android 自动验收

测试程序只用于开发，不是交付给玩家的 APK。先启动一个 Android 15 测试设备或模拟器，再执行：

```sh
python3 android/build-smoke-test.py
adb install -r "android/apk/release/流星续剑录·江湖遗梦 2027.apk"
adb install -r android/.local/smoke-build/smoke.apk
adb shell am instrument -w cn.linfengya.meteorweb.smoke/.SmokeInstrumentation
```

加上 `-e play true` 可实际载入一场线上自由演武：

```sh
adb shell am instrument -w -e play true cn.linfengya.meteorweb.smoke/.SmokeInstrumentation
```

本包已在 Android 15 ARM64 模拟器、System WebView 124.0.6367.219 上通过 25 项检查，成功载入“四方阵-八卦 · 演武”，战斗画布 854×480、页面缩放为 1，触屏按钮可见。覆盖 Activity 启动、横屏尺寸、沉浸式系统栏、WebGL 2、线上大厅与战斗、视口缩放、两指触摸、返回键与断线重试。验收摘要在 `artifacts/meteor-web-online-v0.1.0.verification.json`。

模拟器检查不能替代不同手机上的帧率和长时间对局测试。
