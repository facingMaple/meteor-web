# shellcheck shell=sh
# 公共变量与函数，由同目录下的脚本 source 使用，不要直接执行。
# 依赖脚本所在位置：<repo>/Windows_Mac/_scripts/xxx.sh

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)"
DESKTOP_DIR="$ROOT_DIR/desktop"
OUT_DIR="$ROOT_DIR/Windows_Mac"
RELEASES_DIR="$OUT_DIR/GitHub-Releases"
DEFAULT_ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"

log() { printf '[desktop] %s\n' "$*"; }
warn() { printf '[desktop] 警告：%s\n' "$*" >&2; }
die() { printf '[desktop] 错误：%s\n' "$*" >&2; exit 1; }

app_version() {
  sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$DESKTOP_DIR/app/package.json" | head -n 1
}

product_name() {
  sed -n 's/.*"productName"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$DESKTOP_DIR/app/package.json" | head -n 1
}

require_node() {
  command -v node >/dev/null 2>&1 || die "未找到 node，请先安装 Node.js 20 或更新版本：https://nodejs.org/zh-cn"
  command -v npm >/dev/null 2>&1 || die "未找到 npm，请安装完整 Node.js（含 npm）"
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "${NODE_MAJOR:-0}" -lt 20 ] 2>/dev/null; then
    warn "当前 Node.js $(node -v)，建议使用 20 或更新版本"
  fi
}

# 首次运行或 node_modules 不完整时安装桌面构建依赖并补下载 Electron 二进制。
ensure_desktop_deps() {
  [ -f "$DESKTOP_DIR/package.json" ] || die "找不到 $DESKTOP_DIR/package.json，脚本位置可能不对"
  if [ ! -f "$DESKTOP_DIR/node_modules/@electron/packager/package.json" ] || [ ! -s "$DESKTOP_DIR/node_modules/electron/path.txt" ]; then
    log "安装桌面构建依赖（首次约需几分钟）…"
    (
      cd "$DESKTOP_DIR" || exit 1
      unset ELECTRON_RUN_AS_NODE NODE_OPTIONS
      ELECTRON_MIRROR="${ELECTRON_MIRROR:-$DEFAULT_ELECTRON_MIRROR}" npm install --no-audit --no-fund
    ) || die "npm install 失败，请检查网络后重试（可用 ELECTRON_MIRROR 指定镜像）"
  fi
  if [ ! -s "$DESKTOP_DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" ]; then
    log "补下载 Electron 预编译二进制（镜像：${ELECTRON_MIRROR:-$DEFAULT_ELECTRON_MIRROR}）…"
    (
      cd "$DESKTOP_DIR" || exit 1
      unset ELECTRON_RUN_AS_NODE NODE_OPTIONS
      ELECTRON_MIRROR="${ELECTRON_MIRROR:-$DEFAULT_ELECTRON_MIRROR}" node node_modules/electron/install.js
    ) || die "Electron 下载失败，请检查网络后重试（可用 ELECTRON_MIRROR 指定镜像）"
  fi
}
