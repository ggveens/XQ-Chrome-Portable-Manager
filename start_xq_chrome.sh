#!/usr/bin/env bash
# ╔══════════════════════════════════════════════════════════╗
# ║   XQ Chrome Manager — Launcher Script                  ║
# ║   Dự án: /home/ggveens/Desktop/NODEJS/xq_chrome_manager_v4_3_0 ║
# ╚══════════════════════════════════════════════════════════╝

APP_DIR="/home/ggveens/Desktop/NODEJS/xq_chrome_manager_v4_3_0"
APP_URL="http://localhost:3133"
LOG_FILE="$APP_DIR/logs/server.log"
PID_FILE="$APP_DIR/logs/server.pid"

# ── Tạo thư mục logs nếu chưa có ────────────────────────────
mkdir -p "$APP_DIR/logs"

# ── Kiểm tra server đã chạy chưa ────────────────────────────
if [ -f "$PID_FILE" ]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    echo "[XQ] Server đã chạy (PID $OLD_PID) — mở trình duyệt..."
    sleep 0.5
    xdg-open "$APP_URL" &
    exit 0
  else
    echo "[XQ] PID cũ không còn — khởi động lại server..."
    rm -f "$PID_FILE"
  fi
fi

# ── Khởi động Node.js server ────────────────────────────────
echo "[XQ] Khởi động server tại $APP_DIR ..."
cd "$APP_DIR" || { echo "Không tìm thấy thư mục dự án: $APP_DIR"; exit 1; }

# Chạy nền, ghi log
node app.mjs >> "$LOG_FILE" 2>&1 &
SERVER_PID=$!
echo "$SERVER_PID" > "$PID_FILE"
echo "[XQ] Server PID: $SERVER_PID — log: $LOG_FILE"

# ── Chờ server sẵn sàng (tối đa 15 giây) ───────────────────
echo "[XQ] Chờ server khởi động..."
MAX_WAIT=15
COUNT=0
until curl -s --max-time 1 "$APP_URL" > /dev/null 2>&1; do
  sleep 1
  COUNT=$((COUNT + 1))
  if [ $COUNT -ge $MAX_WAIT ]; then
    echo "[XQ] ⚠️  Server chưa sẵn sàng sau ${MAX_WAIT}s — kiểm tra logs: $LOG_FILE"
    # Vẫn thử mở trình duyệt
    break
  fi
done

# ── Mở Chrome / trình duyệt mặc định ───────────────────────
echo "[XQ] Mở dashboard: $APP_URL"
xdg-open "$APP_URL" &

echo "[XQ] Xong!"
