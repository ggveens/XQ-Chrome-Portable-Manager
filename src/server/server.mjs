// src/server/server.mjs
// FIX v4.2: gọi startupReset() sau khi server khởi động
// → xóa isRunning=true còn sót trong DB từ lần chạy trước (crash/restart)

import express from 'express';
import { createServer as createHttpServer } from 'http';
import { Server as SocketIO } from 'socket.io';
import session from 'express-session';
import expressLayouts from 'express-ejs-layouts';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import { CONFIG } from '../../config/default.mjs';
import { registerRoutes } from './routes/index.mjs';
import { registerSocketHandlers } from './socket/index.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOG = '[server]';

export async function createServer() {
  // ── Khởi tạo thư mục dữ liệu ─────────────────────────────────
  await Promise.all([
    fs.mkdir(CONFIG.DATA_DIR,     { recursive: true }),
    fs.mkdir(CONFIG.PROFILES_DIR, { recursive: true }),
    fs.mkdir(CONFIG.BACKUP_DIR,   { recursive: true }),
    fs.mkdir(CONFIG.IMPORT_DIR,   { recursive: true }),
    fs.mkdir(CONFIG.EXPORT_DIR,   { recursive: true }),
  ]);

  const app = express();
  const httpServer = createHttpServer(app);
  const io = new SocketIO(httpServer, { cors: { origin: '*' } });

  // ── Middleware cơ bản ─────────────────────────────────────────
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(session({
    secret: CONFIG.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: CONFIG.SESSION_MAX_AGE },
  }));

  // ── Template engine + Layout ──────────────────────────────────
  app.set('view engine', 'ejs');
  app.set('views', resolve(__dirname, '../views'));
  app.use(expressLayouts);
  app.set('layout', false);

  // ── Static assets ─────────────────────────────────────────────
  app.use('/public', express.static(resolve(__dirname, '../public')));

  // ── Đăng ký tất cả routes ────────────────────────────────────
  await registerRoutes(app, io);

  // ── Route public: trang tham gia workspace ────────────────────
  const { renderSharePage } = await import('./controllers/share.controller.mjs');
  app.get('/share', renderSharePage);

  // ── Socket.IO — Auto-loader ───────────────────────────────────
  await registerSocketHandlers(io);

  // ── FIX v4.2: Startup Reset ──────────────────────────────────
  // Xóa isRunning=true còn sót trong DB sau crash/restart
  // Import động để tránh circular dependency với profile.service
  try {
    const { startupReset } = await import('./services/chrome.service.mjs');
    await startupReset();
    console.log(`${LOG} ✅ Startup reset hoàn tất.`);
  } catch (err) {
    console.error(`${LOG} ❌ Startup reset lỗi (không ảnh hưởng server):`, err.message);
  }

  return { app, server: httpServer, io };
}
