/**
 * system.socket.mjs — Socket module cho hệ thống
 *
 * Xử lý các sự kiện hạ tầng:
 *   server:ping   — client ping để kiểm tra kết nối
 *   server:pong   — server trả lời ngay lập tức
 *   server:online — broadcast số lượng client online (tự động từ index.mjs)
 *   server:stats  — client yêu cầu thống kê realtime
 *
 * src/server/socket/system.socket.mjs
 */

export const namespace = '/';
export const loadOrder = 1;   // Load trước tất cả — đây là hạ tầng cơ bản

/**
 * @param {import('socket.io').Server}  io
 * @param {import('socket.io').Socket}  socket
 * @param {object}                      context  — shared context từ index.mjs
 */
export function register(io, socket, context) {
  // ── Gửi trạng thái ban đầu ngay khi client kết nối ───────────────
  socket.emit('server:welcome', {
    socketId:    socket.id,
    onlineCount: context.onlineCount,
    serverTime:  new Date().toISOString(),
  });

  // ── Ping / Pong (heartbeat kiểm tra độ trễ) ──────────────────────
  socket.on('server:ping', (clientTs) => {
    socket.emit('server:pong', {
      clientTs,
      serverTs: Date.now(),
    });
  });

  // ── Stats theo yêu cầu ────────────────────────────────────────────
  socket.on('server:stats', () => {
    socket.emit('server:stats', {
      onlineCount: context.onlineCount,
      socketIds:   context.getOnlineIds(),
      serverTime:  new Date().toISOString(),
    });
  });
}
