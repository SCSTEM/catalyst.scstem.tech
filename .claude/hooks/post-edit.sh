#!/usr/bin/env bash
# PostToolUse hook (Edit|Write). Two jobs:
#   1. Auto-format the file Claude just wrote with oxfmt (import + tailwind sort
#      come from .oxfmtrc.json).
#   2. Surface oxlint (per-file) + tsc (project) problems back to Claude.
# Exit code 2 feeds stderr to the model as actionable feedback; exit 0 is silent.
#
# Note: tsc --noEmit type-checks the whole project on every TS edit (a few
# seconds). That's the "immediate typecheck feedback" ask — delete the tsc block
# below if the per-edit latency becomes annoying and rely on `mise run typecheck`.
set -uo pipefail

file=$(jq -r '.tool_input.file_path // empty' 2>/dev/null)
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

case "$file" in
  *.ts | *.tsx | *.js | *.jsx) ;;
  *) exit 0 ;;
esac

# 1. Format Claude's output.
pnpm exec oxfmt "$file" >/dev/null 2>&1 || true

# 2. Lint the edited file + type-check the project.
lint_out=$(pnpm exec oxlint "$file" 2>&1)
lint_rc=$?
type_out=$(pnpm exec tsc --noEmit 2>&1)
type_rc=$?

if [ "$lint_rc" -ne 0 ] || [ "$type_rc" -ne 0 ]; then
  {
    if [ "$lint_rc" -ne 0 ]; then
      echo "── oxlint ($file) ──"
      echo "$lint_out"
    fi
    if [ "$type_rc" -ne 0 ]; then
      echo "── tsc --noEmit ──"
      echo "$type_out" | grep -E 'error TS' | head -40
    fi
  } >&2
  exit 2
fi
exit 0
