#!/usr/bin/env bash
set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

case "$file" in
  *.ts | *.tsx | *.js | *.jsx) ;;
  *) exit 0 ;;
esac

# 1. Format Claude's output.
pn exec oxfmt "$file" >/dev/null 2>&1 || true

# 2. Lint + type-check.
out=$(mktemp)
trap 'rm -f "$out"' EXIT
if ! pn exec oxlint --type-check --deny-warnings >"$out" 2>&1; then
  {
    echo "── oxlint --type-check ──"
    head -60 "$out"
  } >&2
  exit 2
fi
exit 0
