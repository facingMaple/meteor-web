#!/bin/sh
# 桌面离线版统一打包入口：调用 desktop/build.mjs 重新打包 exe / macOS app / zip。
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
. "$SCRIPT_DIR/_common.sh"

usage() {
  cat <<'EOF'
用法：
  sh Windows_Mac/_scripts/package.sh [目标] [build.mjs 选项...]

目标（默认 all）：
  all         三个平台全部：macOS arm64 + macOS x64 + Windows x64
  win         Windows x64（流星蝴蝶剑-2027重制版.exe）
  mac         两个 macOS 包（arm64 + x64）
  mac-arm64   macOS Apple 芯片（arm64）
  mac-x64     macOS Intel（x64）

其余参数原样传给 desktop/build.mjs，例如：
  --no-zip        只生成应用目录，不压缩 zip
  --skip-stage    复用 desktop/build/game（只改了客户端壳时更快；不存在会自动重打资源）
  --keep-stage    构建完保留中间目录
  --dry-run       只打印将执行的命令，不实际构建
  -h, --help      显示本说明

示例：
  sh Windows_Mac/_scripts/package.sh
  sh Windows_Mac/_scripts/package.sh win
  sh Windows_Mac/_scripts/package.sh mac-arm64 --no-zip
  sh Windows_Mac/_scripts/package.sh all --dry-run
EOF
}

TARGET=""
if [ "$#" -gt 0 ]; then
  case "$1" in
    -h|--help) usage; exit 0 ;;
    -*) : ;;
    *) TARGET="$1"; shift ;;
  esac
fi
[ -n "$TARGET" ] || TARGET="all"

DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    -h|--help) usage; exit 0 ;;
    --dry-run) DRY_RUN=1 ;;
    --targets=*) die "请不要直接传 --targets=，改用目标参数：all / win / mac / mac-arm64 / mac-x64" ;;
  esac
done

case "$TARGET" in
  all)
    TARGETS="darwin-arm64,darwin-x64,win32-x64"
    LABEL="全部平台（macOS arm64 + macOS x64 + Windows x64）" ;;
  win|windows|win-x64|win32-x64)
    TARGETS="win32-x64"
    LABEL="Windows x64" ;;
  mac|macos|mac-all)
    TARGETS="darwin-arm64,darwin-x64"
    LABEL="macOS（arm64 + x64）" ;;
  mac-arm64|arm64|darwin-arm64)
    TARGETS="darwin-arm64"
    LABEL="macOS Apple 芯片（arm64）" ;;
  mac-x64|intel|darwin-x64)
    TARGETS="darwin-x64"
    LABEL="macOS Intel（x64）" ;;
  *)
    usage >&2
    die "未知目标：$TARGET" ;;
esac

VERSION="$(app_version)"
[ -n "$VERSION" ] || die "无法读取 desktop/app/package.json 中的 version"
PRODUCT_NAME="$(product_name)"
[ -n "$PRODUCT_NAME" ] || die "无法读取 desktop/app/package.json 中的 productName"

if [ "$DRY_RUN" = 1 ]; then
  SHOWN_ARGS=""
  for arg in "$@"; do
    case "$arg" in
      --dry-run) continue ;;
    esac
    SHOWN_ARGS="${SHOWN_ARGS} ${arg}"
  done
  log "版本 ${VERSION} · 目标：${LABEL}（${TARGETS}）"
  log "将执行：cd \"${DESKTOP_DIR}\" && node build.mjs --targets=${TARGETS}${SHOWN_ARGS}"
  exit 0
fi

require_node
ensure_desktop_deps

log "开始打包：${LABEL}（版本 ${VERSION}）"
(
  cd "$DESKTOP_DIR" || exit 1
  unset ELECTRON_RUN_AS_NODE NODE_OPTIONS
  ELECTRON_MIRROR="${ELECTRON_MIRROR:-$DEFAULT_ELECTRON_MIRROR}" node build.mjs --targets="$TARGETS" "$@"
) || die "打包失败（详见上方输出）。可先运行 clean-build.sh 清理 desktop/build 后重试。"

list_output() {
  if [ -e "$1" ]; then
    printf '  %s\n' "$1"
  fi
}

log "打包完成（版本 ${VERSION}），产物："
case "$TARGETS" in
  *win32-x64*) list_output "$OUT_DIR/Windows-x64/${PRODUCT_NAME}/${PRODUCT_NAME}.exe" ;;
esac
case "$TARGETS" in
  *darwin-arm64*) list_output "$OUT_DIR/macOS · Apple 芯片/${PRODUCT_NAME}.app" ;;
esac
case "$TARGETS" in
  *darwin-x64*) list_output "$OUT_DIR/macOS · Intel 芯片/${PRODUCT_NAME}.app" ;;
esac
for zip in "$RELEASES_DIR"/"${PRODUCT_NAME}-${VERSION}"-*.zip; do
  list_output "$zip"
done
log "压缩包与校验文件目录：$RELEASES_DIR"
