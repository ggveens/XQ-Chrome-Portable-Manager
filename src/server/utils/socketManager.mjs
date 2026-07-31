/**
 * Đăng ký các Socket.IO event handlers.
 * Thêm event mới chỉ cần khai báo ở đây, không sửa server.mjs.
 */
export function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    console.log(`🔌 Client kết nối: ${socket.id}`);

    socket.on('disconnect', () => {
      console.log(`❌ Client ngắt kết nối: ${socket.id}`);
    });

    // Mở rộng: thêm event handlers ở đây
    // socket.on('custom:event', (data) => { ... });
  });
}
