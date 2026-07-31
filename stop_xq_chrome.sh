#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════╗
# ║   XQ Chrome Manager — Stop Script                      ║
# ╚══════════════════════════════════════════════════════════╝

APP_DIR="/home/ggveens/Desktop/NODEJS/xq_chrome_manager_v4_3_0"
PID_FILE="$APP_DIR/logs/server.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "[XQ] Đang dừng server (PID $PID)..."
    kill "$PID"
    rm -f "$PID_FILE"
    echo "[XQ] Đã dừng."
  else
    echo "[XQ] Server không còn chạy — xóa PID file."
    rm -f "$PID_FILE"
  fi
else
  echo "[XQ] Không tìm thấy PID file — server có thể chưa chạy."
fi
