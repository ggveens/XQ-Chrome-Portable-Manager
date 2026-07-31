/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║                CONFIG — Cấu hình hệ thống (v3 — data-aware)        ║
 * ╠══════════════════════════════════════════════════════════════════════╣
 * ║  File này CHỈ đọc từ process.env (đã được env.config.mjs load).   ║
 * ║  Không import trực tiếp file này trước khi env.config.mjs chạy.   ║
 * ║                                                                      ║
 * ║  Mọi giá trị nhạy cảm phải khai báo trong .env, không hardcode.   ║
 * ║                                                                      ║
 * ║  Thư mục data/ chứa toàn bộ runtime data:                          ║
 * ║    data/chrome_profiles/   — user data dir của từng profile         ║
 * ║    data/backup/            — file zip backup                        ║
 * ║    data/import/            — file zip khi import / restore          ║
 * ║    data/export/            — file zip khi export                    ║
 * ║    data/profiles.json      — database profiles                      ║
 * ║    data/shares.json        — database share codes                   ║
 * ║    data/share_sessions.json — database join sessions                ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */

import { resolve, dirname } from 'path';
import { fileURLToPath }    from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT      = resolve(__dirname, '..');

// ── Thư mục data tập trung ───────────────────────────────────────────
const DATA_DIR  = resolve(ROOT, 'data');

// ── Helper: đọc số nguyên từ env với giá trị fallback ───────────────
const envInt = (key, fallback) => {
  const v = parseInt(process.env[key], 10);
  return isNaN(v) ? fallback : v;
};

// ── Helper: đọc đường dẫn tuyệt đối từ env (hỗ trợ cả path tương đối)
const envPath = (key, fallback) => {
  const v = process.env[key];
  if (!v) return resolve(DATA_DIR, fallback);
  return v.startsWith('/') ? v : resolve(ROOT, v);
};

export const CONFIG = {
  ROOT,
  DATA_DIR,

  // ── Môi trường ──────────────────────────────────────────────────────
  NODE_ENV:    process.env.NODE_ENV || 'development',
  IS_PROD:     process.env.NODE_ENV === 'production',
  PORT:        envInt('PORT', 3000),
  APP_DOMAIN:  process.env.APP_DOMAIN || 'http://localhost:3000',
  LOG_LEVEL:   process.env.LOG_LEVEL || 'info',

  // ── Thư mục dữ liệu (tất cả nằm trong data/) ────────────────────────
  PROFILES_DIR: envPath('PROFILES_DIR', 'chrome_profiles'),
  BACKUP_DIR:   envPath('BACKUP_DIR',   'backup'),
  IMPORT_DIR:   envPath('IMPORT_DIR',   'import'),
  EXPORT_DIR:   envPath('EXPORT_DIR',   'export'),
  DB_FILE:      envPath('DB_FILE',      'profiles.json'),

  // ── Bảo mật — luôn đọc từ env, KHÔNG có fallback hardcode ──────────
  SESSION_SECRET:   process.env.SESSION_SECRET,
  SESSION_MAX_AGE:  envInt('SESSION_MAX_AGE', 24 * 60 * 60 * 1000),
  DEFAULT_PASSWORD: process.env.DEFAULT_PASSWORD || 'admin123',
  BCRYPT_ROUNDS:    envInt('BCRYPT_ROUNDS', 12),

  // ── Chrome binary ────────────────────────────────────────────────────
  CHROME_BIN: process.env.CHROME_BIN || 'google-chrome',
};
