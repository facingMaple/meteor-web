#!/bin/sh
set -eu
dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
exec sh "$dir/../Windows_Mac/_scripts/publish-github.sh" "$@"
