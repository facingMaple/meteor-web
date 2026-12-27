# 《流星续剑录·江湖遗梦》2027 · Android 在线版

应用地址固定为 https://linfengya.cn/lx/ 。安装后横屏全屏打开游戏，需要联网；地图、人物、音效由服务器加载。网页内容更新不需要重新发 APK。

- 包名：`cn.linfengya.meteorweb`；版本：`0.1.0`。
- Android 8.0（API 26）及以上，需要支持 OpenGL ES 3.0，并保持 Android System WebView 更新。
- 禁用 WebView 页面缩放、双击缩放、Ctrl 滚轮和 Ctrl 加减缩放；页面文字固定 100%。不取消多指触摸事件，游戏移动和攻击可以同时操作。
- 隐藏状态栏和导航栏，允许从屏幕边缘临时呼出系统栏；旋转设备不重新载入对局。
- 返回键优先关闭游戏弹窗、触发游戏暂停或返回大厅；大厅再次返回会提示退出。
- 网络失败提供原生重新连接按钮；应用切到后台时通知网页暂停。
- 本包没有麦克风、相机、存储权限和 JavaScript 原生桥；外部链接由系统浏览器打开。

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

默认生成以下文件，位于 `android/apk/release/`。每次构建会先删除并重建该目录，旧安装包及其校验文件不会残留：

- `流星续剑录·江湖遗梦 2027.apk`：安装包。
- `流星续剑录·江湖遗梦 2027.apk.sha256`：安装包校验值。
- `流星续剑录·江湖遗梦 2027.build.json`：包名、版本、地址和体积记录。

可用 `--output 目录` 改存到其他位置；此时只清理该目录里旧的同名产物。

构建使用 `aapt2 → javac → D8 → zipalign → apksigner`，并校验签名、包元数据和打包后的网页配置脚本。

**请单独备份 `android/.local/signing/`。** 首次构建会在此生成本地签名密钥与随机口令；以后更新需沿用同一密钥。此目录、SDK 和中间产物均已忽略，不要提交 Git，也不要分发签名文件。修改版本时同步递增 Manifest 中的 `versionCode` 与 `versionName`。

## 安装

将 APK 发送到安卓手机，打开文件并允许该文件来源安装应用，然后启动《流星续剑录·江湖遗梦》2027。或者使用自己的已连接设备：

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
