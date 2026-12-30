#!/usr/bin/env bash
# One command before a push: server tests, both builds, and the main screens opened in a browser by two new accounts.
# Uses its own throwaway database; never touches .env, local.db or the online database.
# Needs: python3 with playwright and its Chromium. Screenshots go to $SHOTS (default /tmp/hopomo-shots).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
export SHOTS="${SHOTS:-/tmp/hopomo-shots}" DB="$work/check.db" PORT=4000
export AUTH_SECRET="$(printf 'x%.0s' $(seq 70))" TURSO_DATABASE_URL="file:$work/check.db" TURSO_AUTH_TOKEN=none
mkdir -p "$SHOTS"

echo "1/4 server tests";  (cd "$root/backend" && npx vitest run >"$work/test.log" 2>&1) || { tail -40 "$work/test.log"; exit 1; }
grep -E "Tests " "$work/test.log"
echo "2/4 server build";  (cd "$root/backend" && npm run build >"$work/be-build.log" 2>&1) || { tail -30 "$work/be-build.log"; exit 1; }
echo "3/4 app build";     (cd "$root/frontend" && npm run build >"$work/fe-build.log" 2>&1) || { tail -30 "$work/fe-build.log"; exit 1; }

echo "4/4 screens"
python3 -I - "$root/backend/drizzle" "$DB" <<'PY'
import glob, sqlite3, sys
db = sqlite3.connect(sys.argv[2])
for name in sorted(glob.glob(sys.argv[1] + '/*.sql')):
    db.executescript(open(name).read().replace('--> statement-breakpoint', ''))
PY
(cd "$root/backend" && exec setsid npx tsx src/server.ts >"$work/be.log" 2>&1) & be=$!
(cd "$root/frontend" && exec setsid npx vite --port 5173 --strictPort >"$work/fe.log" 2>&1) & fe=$!
trap 'kill -- -$be -$fe 2>/dev/null || true' EXIT
for _ in $(seq 40); do curl -sf localhost:5173/api/health >/dev/null && break; sleep 0.5; done
python3 -I "$root/tools/check/screens.py" || { echo "--- server log"; head -30 "$work/be.log"; head -20 "$work/fe.log"; exit 1; }
