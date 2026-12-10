#!/bin/sh
cd -- "$(dirname -- "$0")" || exit 1
if ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' '请先安装 Node.js 20 或更新版本（包含 npm）。' >&2
  exit 1
fi
exec npm start
