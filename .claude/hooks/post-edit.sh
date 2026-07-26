#!/usr/bin/env bash
# PostToolUse hook (Edit|Write). Two jobs on TS/JS files:
#   1. Auto-format the file Claude just wrote with oxfmt (import + tailwind sort
#      come from .oxfmtrc.json).
#   2. Run oxlint --type-check over the whole repo — one command covers lint,
#      type-aware rules, and full TS diagnostics for both tsconfig projects
#      (app + scripts), replacing the old parallel oxlint+tsc pair.
#   3. Surface any problems back to Claude via exit 2 (stderr → model feedback).
# Exit 0 is silent. The whole-repo run takes a few seconds — that's the
# immediate-feedback tradeoff; scope it down if it drags.
set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# Remote/CI containers have pnpm but not the `pn` alias.
if ! command -v pn >/dev/null 2>&1; then
  pn() { pnpm "$@"; }
fi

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
