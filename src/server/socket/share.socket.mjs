/**
 * share.socket.mjs — Socket module cho Share/Session events
 *
 * Lắng nghe và broadcast các sự kiện:
 *   share:joined           — học sinh tham gia workspace
 *   share:session:closed   — session bị đóng (admin hoặc học sinh)
 *   share:session:launched — Chrome đã launch trong session
 *
 * Tính năng room-based:
 *   Client có thể join room theo sessionId để nhận notification riêng.
 *   socket.emit('share:watch', { sessionId }) → client join room session:{sessionId}
 *   socket.emit('share:unwatch', { sessionId }) → client leave room
 *
 * src/server/socket/share.socket.mjs
 */

export const namespace = '/';
export const loadOrder = 20;

/**
 * @param {import('socket.io').Server}  io
 * @param {import('socket.io').Socket}  socket
 * @param {object}                      context  — shared context từ index.mjs
 */
export function register(io, socket, context) {
  // ── Admin theo dõi session cụ thể (room-based) ───────────────────
  socket.on('share:watch', ({ sessionId } = {}) => {
    if (!sessionId) return;
    const room = `session:${sessionId}`;
    socket.join(room);

    // Track rooms trong context
    const clientInfo = context.clients.get(socket.id);
    if (clientInfo) clientInfo.rooms.add(room);

    console.log(`👁️  [share.socket] ${socket.id} watching session ${sessionId}`);
  });

  socket.on('share:unwatch', ({ sessionId } = {}) => {
    if (!sessionId) return;
    const room = `session:${sessionId}`;
    socket.leave(room);

    const clientInfo = context.clients.get(socket.id);
    if (clientInfo) clientInfo.rooms.delete(room);
  });

  // ── Học sinh join page /share: lắng nghe trạng thái của mình ─────
  socket.on('share:session:subscribe', ({ sessionId } = {}) => {
    if (!sessionId) return;
    socket.join(`session:${sessionId}`);
    console.log(`📡 [share.socket] ${socket.id} subscribed to session:${sessionId}`);
  });
}
