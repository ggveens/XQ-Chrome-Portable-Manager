/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║         SMART SOCKET AUTO-LOADER — Socket Registry                  ║
 * ╠══════════════════════════════════════════════════════════════════════╣
 * ║  Tự động quét toàn bộ file *.socket.mjs trong thư mục này          ║
 * ║  và đăng ký vào Socket.IO — KHÔNG cần sửa server.mjs.              ║
 * ║                                                                      ║
 * ║  Cách thêm socket module mới:                                        ║
 * ║    1. Tạo file: src/server/socket/xxx.socket.mjs                    ║
 * ║    2. Export 3 thứ trong file đó:                                   ║
 * ║       • export const namespace  = '/';   // hoặc '/admin'           ║
 * ║       • export const loadOrder  = 50;    // thứ tự ưu tiên          ║
 * ║       • export function register(io, socket, context) { ... }       ║
 * ║    3. Xong — server tự nhận khi khởi động lại.                     ║
 * ║                                                                      ║
 * ║  Context (shared state) được inject vào mọi module:                 ║
 * ║    context.io       — instance Socket.IO                            ║
 * ║    context.clients  — Map<socketId, { socket, joinedAt, rooms }>    ║
 * ║    context.emit     — helper broadcast toàn cục                     ║
 * ║    context.emitTo   — helper gửi theo room                          ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 *
 * src/server/socket/index.mjs
 */

import { readdir } from 'fs/promises';
import { resolve, dirname, basename } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Shared context — được inject vào mọi socket module ──────────────
function createContext(io) {
  /** Map lưu trạng thái client đang kết nối */
  const clients = new Map();

  return {
    io,
    clients,

    /** Broadcast sự kiện tới TẤT CẢ client đang kết nối */
    emit(event, data) {
      io.emit(event, data);
    },

    /** Gửi sự kiện tới một room cụ thể */
    emitTo(room, event, data) {
      io.to(room).emit(event, data);
    },

    /** Lấy danh sách socket IDs đang online */
    getOnlineIds() {
      return [...clients.keys()];
    },

    /** Số lượng client đang kết nối */
    get onlineCount() {
      return clients.size;
    },
  };
}

// ── Core: tự động load tất cả *.socket.mjs ──────────────────────────
export async function registerSocketHandlers(io) {
  const socketDir = __dirname;
  const context   = createContext(io);

  // 1. Đọc danh sách file trong thư mục socket/
  const allFiles   = await readdir(socketDir);
  const socketFiles = allFiles.filter(
    f => f.endsWith('.socket.mjs')   // chỉ lấy *.socket.mjs
  );

  if (socketFiles.length === 0) {
    console.warn('⚠️  [Socket] Không tìm thấy file *.socket.mjs nào!');
    return context;
  }

  // 2. Dynamic import từng file, thu thập metadata
  const modules = [];
  for (const file of socketFiles) {
    const filePath = pathToFileURL(resolve(socketDir, file)).href;
    try {
      const mod = await import(filePath);

      if (typeof mod.register !== 'function') {
        console.warn(`⚠️  [Socket] ${file}: thiếu export function "register" — bỏ qua.`);
        continue;
      }

      modules.push({
        file,
        namespace: mod.namespace  ?? '/',
        loadOrder: mod.loadOrder  ?? 99,
        register:  mod.register,
      });
    } catch (err) {
      console.error(`❌  [Socket] Lỗi khi load ${file}:`, err.message);
    }
  }

  // 3. Sắp xếp theo loadOrder (nhỏ trước)
  modules.sort((a, b) => a.loadOrder - b.loadOrder);

  // 4. Đăng ký connection handler — gọi register() của từng module
  io.on('connection', (socket) => {
    // Thêm client vào shared context
    context.clients.set(socket.id, {
      socket,
      joinedAt: new Date(),
      rooms: new Set(),
    });

    console.log(`🔌 [Socket] Client kết nối: ${socket.id} (online: ${context.onlineCount})`);

    // Broadcast online count tới tất cả client
    io.emit('server:online', { count: context.onlineCount });

    // Gọi register() của từng module với (io, socket, context)
    for (const { file, register } of modules) {
      try {
        register(io, socket, context);
      } catch (err) {
        console.error(`❌  [Socket] Lỗi khi register ${file}:`, err.message);
      }
    }

    // Xử lý disconnect tập trung
    socket.on('disconnect', (reason) => {
      context.clients.delete(socket.id);
      console.log(`❌ [Socket] Client ngắt kết nối: ${socket.id} (${reason}) (còn lại: ${context.onlineCount})`);
      io.emit('server:online', { count: context.onlineCount });
    });
  });

  // 5. Log kết quả
  console.log(`\n🔌 [Socket] Đã đăng ký ${modules.length} socket module:`);
  for (const { file, loadOrder, namespace } of modules) {
    console.log(`   ✅  ${file.padEnd(30)} namespace=${namespace}  order=${loadOrder}`);
  }
  console.log('');

  return context;
}
