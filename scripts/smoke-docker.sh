#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
remote="${1:-$(git -C "$repo_root" remote get-url origin)}"
temp_root="$(mktemp -d)"
cleanup() {
  if [[ -d "$temp_root/repo" ]]; then docker compose -f "$temp_root/repo/docker-compose.yml" down -v --remove-orphans >/dev/null 2>&1 || true; fi
  rm -rf "$temp_root"
}
trap cleanup EXIT

git clone --depth 1 "$remote" "$temp_root/repo"
cd "$temp_root/repo"
docker compose up --build -d

ready=0
for _ in $(seq 1 90); do
  if docker compose ps --status running app | grep -q app; then
    if curl -fsS http://localhost:3000/api/health > "$temp_root/health.json"; then ready=1; break; fi
  fi
  sleep 2
done
[[ "$ready" == 1 ]] || { docker compose logs app; echo "Health check did not pass." >&2; exit 1; }

curl -fsS http://localhost:3000/ > "$temp_root/home.html"
grep -q 'data-testid="landing-hero"' "$temp_root/home.html"
grep -q 'Manan AI' "$temp_root/home.html"
node -e 'const h=require(process.argv[1]); if(h.status!=="ok"||h.mongodb!=="connected"||Object.values(h.features).some(f=>f.configured)) process.exit(1)' "$temp_root/health.json"
for path in dashboard record chat settings; do
  status="$(curl -sS -o "$temp_root/$path.html" -w '%{http_code}' "http://localhost:3000/$path")"
  [[ "$status" == 200 ]]
  grep -q 'Manan' "$temp_root/$path.html"
  grep -q 'Setup status' "$temp_root/$path.html"
  if [[ "$path" == record ]]; then
    grep -q 'AssemblyAI key not set' "$temp_root/$path.html"
    grep -q 'Authentication key not set' "$temp_root/$path.html"
  elif [[ "$path" == chat ]]; then
    grep -q 'Google API key not set' "$temp_root/$path.html"
  elif [[ "$path" == settings ]]; then
    grep -q 'Google Calendar credentials not set' "$temp_root/$path.html"
  fi
done
if docker compose logs app | grep -Ei 'unhandled exception|uncaught exception|server failed to start'; then exit 1; fi
echo "Docker smoke check passed."
