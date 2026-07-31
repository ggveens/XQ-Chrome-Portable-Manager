/**
 * _TEMPLATE.socket.mjs — Template tạo socket module mới
 * ════════════════════════════════════════════════════════════════════
 *
 * Cách dùng:
 *   1. Sao chép file này → đổi tên thành xxx.socket.mjs
 *   2. Điền namespace, loadOrder, và logic trong register()
 *   3. Khởi động lại server — module tự được load, không cần sửa gì khác
 *
 * src/server/socket/_TEMPLATE.socket.mjs
 */

// ── Auto-loader metadata ─────────────────────────────────────────────
export const namespace = '/';   // '/' = default namespace. Có thể dùng '/admin', '/share', v.v.
export const loadOrder = 50;    // Thứ tự load (nhỏ = load trước). system=1, profile=10, share=20

/**
 * Được gọi mỗi khi 1 client MỚI kết nối.
 *
 * @param {import('socket.io').Server}  io      — Socket.IO server instance
 * @param {import('socket.io').Socket}  socket  — Socket của client vừa kết nối
 * @param {object}                      context — Shared context (xem socket/index.mjs)
 *   context.io          — server instance
 *   context.clients     — Map của tất cả clients đang online
 *   context.emit(event, data)         — broadcast tới tất cả
 *   context.emitTo(room, event, data) — gửi tới room
 *   context.onlineCount               — số client đang kết nối
 */
export function register(io, socket, context) {
  // ── Lắng nghe event từ CLIENT ────────────────────────────────────
  socket.on('xxx:action', (data) => {
    console.log(`[xxx.socket] nhận từ ${socket.id}:`, data);

    // Xử lý logic...

    // Broadcast kết quả tới TẤT CẢ client:
    context.emit('xxx:result', { ...data, processedAt: new Date().toISOString() });

    // Hoặc chỉ gửi lại cho chính client này:
    // socket.emit('xxx:result', { ... });

    // Hoặc gửi tới room:
    // context.emitTo('room-name', 'xxx:result', { ... });
  });

  // ── Tham gia room ─────────────────────────────────────────────────
  socket.on('xxx:join', ({ roomId }) => {
    if (!roomId) return;
    socket.join(`xxx:${roomId}`);
    console.log(`[xxx.socket] ${socket.id} joined room xxx:${roomId}`);
  });

  // ── Rời room ──────────────────────────────────────────────────────
  socket.on('xxx:leave', ({ roomId }) => {
    socket.leave(`xxx:${roomId}`);
  });

  // ── KHÔNG cần xử lý 'disconnect' ở đây ──────────────────────────
  // Đã được xử lý tập trung trong socket/index.mjs
}

// ── HELPERS (tuỳ chọn — export để dùng từ controllers) ───────────────
// Controllers có thể import trực tiếp để emit event mà không cần io:
//
//   import { emitXxxResult } from '../socket/xxx.socket.mjs';
//   // sau đó gọi trong controller:
//   emitXxxResult(io, data);
//
// export function emitXxxResult(io, data) {
//   io.emit('xxx:result', data);
// }
