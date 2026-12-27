#!/bin/sh
# 打包全部三个平台：macOS arm64 + macOS x64 + Windows x64（并把参数传给 build.mjs）。
set -eu
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
for arg in "$@"; do
  case "$arg" in
    -h|--help)
      echo "打包前输入并确认桌面版版本号。回车沿用当前版本，--dry-run 不改版本。"
      exec sh "$SCRIPT_DIR/package.sh" all "$@" ;;
    --dry-run|--targets=*) exec sh "$SCRIPT_DIR/package.sh" all "$@" ;;
  esac
done
node "$SCRIPT_DIR/../../desktop/scripts/release-version.mjs"
exec sh "$SCRIPT_DIR/package.sh" all "$@"
