#!/bin/bash
# Stop the BKSearchFiles dev server

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$PROJECT_ROOT/.dev-server.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "Stopping dev server (PID: $PID)..."
    kill "$PID"
    sleep 1
    if kill -0 "$PID" 2>/dev/null; then
      echo "Force killing dev server..."
      kill -9 "$PID"
    fi
    echo "Dev server stopped"
  else
    echo "Dev server is not running"
  fi
  rm -f "$PID_FILE"
else
  echo "No dev server PID file found. Try: pkill -f 'next dev'"
fi
