/**
 * profile.socket.mjs — Socket module cho Profile events
 *
 * Lắng nghe và broadcast các sự kiện:
 *   profile:created  — profile mới được tạo
 *   profile:updated  — profile được chỉnh sửa
 *   profile:deleted  — profile bị xóa
 *   profile:opened   — Chrome đã mở (profile đang chạy)
 *   profile:closed   — Chrome đã đóng
 *
 * Luồng hoạt động:
 *   Controller → io.emit('profile:created', data) → tất cả clients nhận
 *   Client (dashboard.ejs) → socket.on('profile:created', ...) → auto-switch tab + render card
 *
 * src/server/socket/profile.socket.mjs
 */

export const namespace = '/';
export const loadOrder = 10;

/**
 * @param {import('socket.io').Server}  io
 * @param {import('socket.io').Socket}  socket
 * @param {object}                      context  — shared context từ index.mjs
 */
export function register(io, socket, context) {
  // ── Client yêu cầu đồng bộ lại danh sách (vd: sau khi reconnect) ──
  socket.on('profile:sync', () => {
    console.log(`🔄 [profile.socket] sync request từ ${socket.id}`);
    // Client tự reload qua REST API /api/profile/list sau khi nhận event này.
  });

  // ── Debug log: xác nhận client nhận đúng profile events ─────────
  // Các event được controller broadcast qua io.emit() — mọi client đều nhận.
  const PROFILE_EVENTS = ['profile:created', 'profile:updated', 'profile:deleted', 'profile:opened', 'profile:closed'];

  socket.onAny((event, data) => {
    if (PROFILE_EVENTS.includes(event)) {
      const preview = JSON.stringify(data)?.slice(0, 100);
      console.log(`📡 [profile.socket] socket(${socket.id}) ← "${event}": ${preview}`);
    }
  });

  // ── Luồng server-side:
  //   profile.controller.mjs → io.emit('profile:created', profile)
  //                          → io.emit('profile:updated', profile)
  //                          → io.emit('profile:deleted', { id })
  //                          → io.emit('profile:opened',  { id })
  //                          → io.emit('profile:closed',  { id })
  //
  // ── Luồng client-side (dashboard.ejs):
  //   socket.on('profile:created', p => {
  //     allProfiles.push(p);
  //     showPage('profiles', profilesNavBtn);   // auto-switch tab
  //     filterProfiles();                       // render card mới vào #profiles-grid
  //     updateStats();
  //     scrollIntoView(card-${p.id});           // scroll + highlight
  //     toast('...');
  //   });
}
