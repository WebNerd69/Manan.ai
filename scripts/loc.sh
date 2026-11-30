#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

count_lines() {
  local label="$1"; shift
  local total=0
  while IFS= read -r file; do
    [[ -f "$file" ]] || continue
    total=$((total + $(wc -l < "$file")))
  done < <(find "$@" -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.js' -o -name '*.jsx' \) ! -name '*.test.*' ! -name '*.integration.test.*' ! -path '*/node_modules/*' ! -path '*/.next/*' ! -path 'src/components/ui/*' | sort)
  printf '%-24s %6d lines\n' "$label" "$total"
}

count_lines "Agents" app/agents
count_lines "Graph and state" app/graphs
count_lines "Services and repositories" app/services app/repositories
count_lines "Lazy integrations" app/setups
count_lines "Frontend components, hooks, libs" src/components src/hooks src/lib src/providers
count_lines "Research logic" app/services/webSearch app/agents/brainstorming app/agents/classroom app/agents/dayToDay
