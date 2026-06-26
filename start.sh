#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

# Resolve pip / pip3
if   command -v pip3   &>/dev/null; then PIP=pip3
elif command -v pip    &>/dev/null; then PIP=pip
else echo "ERROR: pip not found. Install Python 3." && exit 1; fi

# Resolve uvicorn — may be in user-local Python bin
if   command -v uvicorn &>/dev/null; then UVICORN=uvicorn
elif [ -x "$HOME/Library/Python/3.9/bin/uvicorn" ]; then UVICORN="$HOME/Library/Python/3.9/bin/uvicorn"
elif [ -x "$HOME/Library/Python/3.11/bin/uvicorn" ]; then UVICORN="$HOME/Library/Python/3.11/bin/uvicorn"
else UVICORN="$($PIP show uvicorn 2>/dev/null | grep Location | awk '{print $2"/../../../bin/uvicorn"}')"
fi

# Resolve node / npm
if   command -v node &>/dev/null && command -v npm &>/dev/null; then
  NODE=node; NPM=npm
elif [ -d "$HOME/.nvm" ]; then
  export NVM_DIR="$HOME/.nvm"
  source "$NVM_DIR/nvm.sh" 2>/dev/null || true
  NODE=node; NPM=npm
elif [ -d "$HOME/.volta" ]; then
  export PATH="$HOME/.volta/bin:$PATH"
  NODE=node; NPM=npm
else
  NODE=""; NPM=""
fi

echo "======================================"
echo "  BLOOMBERG TERMINAL — STARTUP"
echo "======================================"

# ── Backend ──────────────────────────────
echo ""
echo "[1/4] Installing Python dependencies..."
cd "$BACKEND"
$PIP install -r requirements.txt --quiet

echo "[2/4] Starting FastAPI backend on :8000..."
$UVICORN main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!
echo "       Backend PID: $BACKEND_PID"

for i in $(seq 1 20); do
  if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    echo "       Backend ready ✓"
    break
  fi
  sleep 0.5
done

# ── Frontend ─────────────────────────────
if [ -z "$NPM" ]; then
  echo ""
  echo "⚠  Node.js not found. Backend is running at http://localhost:8000"
  echo ""
  echo "   To start the frontend, install Node.js first:"
  echo "   Option A: https://nodejs.org  (download installer)"
  echo "   Option B: brew install node   (if Homebrew is installed)"
  echo "   Option C: curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash"
  echo "             nvm install --lts"
  echo ""
  echo "   Then run:"
  echo "   cd $FRONTEND && npm install && npm run dev"
  echo ""
  echo "   Backend API is available at http://localhost:8000/docs"
  trap "kill $BACKEND_PID 2>/dev/null; echo 'Backend stopped.'" EXIT INT TERM
  wait $BACKEND_PID
else
  echo ""
  echo "[3/4] Installing npm dependencies..."
  cd "$FRONTEND"
  $NPM install --silent

  echo "[4/4] Starting React frontend on :3000..."
  $NPM run dev &
  FRONTEND_PID=$!
  echo "       Frontend PID: $FRONTEND_PID"

  echo ""
  echo "======================================"
  echo "  OPEN: http://localhost:3000"
  echo "======================================"
  echo ""
  echo "  CTRL+C to stop both servers"

  trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo 'Servers stopped.'" EXIT INT TERM
  wait
fi
