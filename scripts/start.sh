#!/bin/bash
# Start the BKSearchFiles dev server

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

# Save PID to a file so stop.sh can kill it
PID_FILE="$PROJECT_ROOT/.dev-server.pid"

# Kill any existing dev server
if [ -f "$PID_FILE" ]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    echo "Stopping existing dev server (PID: $OLD_PID)..."
    kill "$OLD_PID"
    sleep 1
  fi
  rm -f "$PID_FILE"
fi

echo "Starting BKSearchFiles dev server..."
npm run dev &
echo $! > "$PID_FILE"
echo "Dev server started (PID: $(cat "$PID_FILE"))"
echo "Open http://127.0.0.1:3000 in your browser"
