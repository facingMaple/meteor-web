#!/bin/sh
# 双击即发布。终端传入 --dry-run 时仅预览。
cd -- "$(dirname -- "$0")" || exit 1
export PATH="$PATH:$HOME/.volta/bin:/opt/homebrew/bin:/usr/local/bin"
unset ELECTRON_RUN_AS_NODE NODE_OPTIONS
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' '未找到 Node.js，请安装 Node.js 20 或更新版本。'
  exit 1
fi
if [ "$#" -eq 0 ]; then set -- --publish; fi
exec node desktop/scripts/release-patch.mjs "$@"
