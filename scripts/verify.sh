#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo_root"

echo "==> nsh check ."
nsh check .

echo "==> node --test src/core/*.test.mjs"
node --test src/core/*.test.mjs

echo "==> nsh test ."
nsh test .

echo "==> nsh build ."
nsh build .

status="$(git status --short || true)"
if [[ -n "$status" ]]; then
  echo "==> Notice: working tree has uncommitted changes:"
  echo "$status"
else
  echo "==> Working tree clean."
fi

echo "==> Full local verification passed."
