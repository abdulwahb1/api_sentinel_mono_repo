#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "Stopping servers..."
  [[ -n "$BACKEND_PID" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  [[ -n "$FRONTEND_PID" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}

trap cleanup EXIT INT TERM

if [[ ! -d "$BACKEND/.venv" ]]; then
  echo "Backend not set up. Run ./scripts/setup.sh first." >&2
  exit 1
fi

if [[ ! -d "$FRONTEND/node_modules" ]]; then
  echo "Frontend not set up. Run ./scripts/setup.sh first." >&2
  exit 1
fi

if [[ ! -f "$BACKEND/.env" ]]; then
  echo "Missing backend/.env — run ./scripts/setup.sh or copy backend/.env.example" >&2
  exit 1
fi

if [[ ! -f "$FRONTEND/.env.local" ]]; then
  echo "Missing frontend/.env.local — run ./scripts/setup.sh or copy frontend/.env.example" >&2
  exit 1
fi

echo "Starting backend  → http://localhost:5000"
cd "$BACKEND"
# shellcheck disable=SC1091
source .venv/bin/activate
python run.py &
BACKEND_PID=$!

echo "Starting frontend → http://localhost:3000"
cd "$FRONTEND"
npm run dev &
FRONTEND_PID=$!

echo ""
echo "Both servers running. Press Ctrl+C to stop."
wait
