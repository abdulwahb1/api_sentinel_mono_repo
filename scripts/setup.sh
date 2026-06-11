#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
INSTALL_ML=false

usage() {
  cat <<USAGE
Usage: ./scripts/setup.sh [--ml]

Sets up backend (Python venv + deps) and frontend (npm install).
Creates .env files from examples if they don't exist.

Options:
  --ml    Also install backend ML dependencies (requires Python 3.12 on Intel Mac)
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ml) INSTALL_ML=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

command -v npm >/dev/null || { echo "npm is required" >&2; exit 1; }

# PyTorch has no pip wheels for Python 3.13+ on Intel Mac (x86_64).
# requirements-ml.txt needs Python 3.12.
PYTHON=""
if $INSTALL_ML; then
  if command -v python3.12 >/dev/null; then
    PYTHON="python3.12"
  else
    echo "ML setup requires Python 3.12 (PyTorch has no wheels for 3.13+ on Intel Mac)." >&2
    echo "Install it with: brew install python@3.12" >&2
    exit 1
  fi
elif command -v python3.12 >/dev/null; then
  PYTHON="python3.12"
elif command -v python3 >/dev/null; then
  PYTHON="python3"
else
  echo "python3 is required" >&2
  exit 1
fi

echo "==> Backend (using $("$PYTHON" --version))"
cd "$BACKEND"

if [[ -d .venv ]]; then
  VENV_PY="$("$BACKEND/.venv/bin/python" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
  WANTED_PY="$("$PYTHON" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
  if [[ "$VENV_PY" != "$WANTED_PY" ]]; then
    echo "    Existing .venv uses Python $VENV_PY but $WANTED_PY is required."
    echo "    Remove it and rerun: rm -rf backend/.venv"
    exit 1
  fi
else
  echo "    Creating virtualenv..."
  "$PYTHON" -m venv .venv
fi

# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q --upgrade pip
pip install -q -r requirements.txt

if $INSTALL_ML; then
  echo "    Installing ML dependencies..."
  pip install -q -r requirements-ml.txt

  if [[ ! -f "$BACKEND/models/codet5p-apisentinel/model.safetensors" ]]; then
    echo "    Warning: backend/models/codet5p-apisentinel is missing."
    echo "    Copy your trained model there (see backend/.env.example MODEL_DIR)."
  else
    echo "    Model found at backend/models/codet5p-apisentinel"
  fi
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "    Created backend/.env — fill in your Supabase credentials"
else
  echo "    backend/.env already exists"
fi

echo "==> Frontend"
cd "$FRONTEND"
npm install

if [[ ! -f .env.local ]]; then
  cp .env.example .env.local
  echo "    Created frontend/.env.local — fill in your Supabase credentials"
else
  echo "    frontend/.env.local already exists"
fi

echo ""
echo "Setup complete."
echo "  Backend:  $BACKEND"
echo "  Frontend: $FRONTEND"
echo ""
echo "Next: ./scripts/run.sh"
