/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║          env.config.mjs — Bộ tải biến môi trường thông minh       ║
 * ╠══════════════════════════════════════════════════════════════════════╣
 * ║  Tự động tìm và load file .env theo thứ tự ưu tiên:               ║
 * ║    1. .env.local   (override cá nhân — không commit)               ║
 * ║    2. .env.<NODE_ENV>  (vd: .env.production, .env.development)     ║
 * ║    3. .env         (file chính)                                     ║
 * ║                                                                      ║
 * ║  Biến đã có trong process.env (shell / Docker) luôn được ưu tiên. ║
 * ║  Validate các biến bắt buộc và cảnh báo nếu dùng giá trị mặc định.║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */

import fs from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// ── Tìm thư mục gốc dự án từ vị trí file này ────────────────────────
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../../');  // src/server/config → src/server → src → ROOT

// ── Hàm parse .env thuần (không cần thư viện dotenv) ────────────────
function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};

  const lines = fs.readFileSync(filePath, 'utf-8').split('\n');
  const result = {};

  for (const raw of lines) {
    const line = raw.trim();

    // Bỏ qua comment và dòng trống
    if (!line || line.startsWith('#')) continue;

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();

    // Xử lý giá trị có dấu nháy bao quanh: "value" hoặc 'value'
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    // Xử lý escape sequences trong double-quote
    if (raw.slice(eqIdx + 1).trim().startsWith('"')) {
      value = value.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
    }

    result[key] = value;
  }

  return result;
}

// ── Load theo thứ tự ưu tiên (file sau không ghi đè biến đã có) ─────
function loadEnvFiles() {
  const nodeEnv = process.env.NODE_ENV || 'development';

  // Thứ tự: càng cao = càng ưu tiên
  const candidates = [
    resolve(ROOT, '.env'),
    resolve(ROOT, `.env.${nodeEnv}`),
    resolve(ROOT, '.env.local'),
  ];

  let loadedCount = 0;
  const loadedFiles = [];

  for (const filePath of candidates) {
    const parsed = parseEnvFile(filePath);
    let injected = 0;

    for (const [key, value] of Object.entries(parsed)) {
      // Không ghi đè biến đã có trong môi trường (shell / Docker / CI)
      if (process.env[key] === undefined) {
        process.env[key] = value;
        injected++;
      }
    }

    if (Object.keys(parsed).length > 0) {
      loadedFiles.push({ file: filePath.replace(ROOT, '.'), injected, total: Object.keys(parsed).length });
      loadedCount++;
    }
  }

  return { loadedCount, loadedFiles };
}

// ── Validate và cảnh báo ─────────────────────────────────────────────
const WARN_DEFAULTS = {
  SESSION_SECRET: 'xq-chrome-super-secret-key-change-me-in-production-2024',
};

const REQUIRED_VARS = ['SESSION_SECRET', 'DEFAULT_PASSWORD'];

function validate() {
  const errors = [];
  const warnings = [];

  // Kiểm tra biến bắt buộc
  for (const key of REQUIRED_VARS) {
    if (!process.env[key]) {
      errors.push(`  ❌ Thiếu biến bắt buộc: ${key}`);
    }
  }

  // Cảnh báo nếu dùng giá trị mặc định không an toàn trong production
  if (process.env.NODE_ENV === 'production') {
    for (const [key, defaultVal] of Object.entries(WARN_DEFAULTS)) {
      if (process.env[key] === defaultVal) {
        warnings.push(`  ⚠️  ${key} đang dùng giá trị mặc định — KHÔNG AN TOÀN cho production!`);
      }
    }

    if ((process.env.DEFAULT_PASSWORD || '').length < 8) {
      warnings.push('  ⚠️  DEFAULT_PASSWORD quá ngắn (< 8 ký tự)');
    }
  }

  return { errors, warnings };
}

// ── Entry point: gọi khi import file này ─────────────────────────────
const { loadedCount, loadedFiles } = loadEnvFiles();
const { errors, warnings } = validate();

// Log kết quả load
const isQuiet = process.env.LOG_LEVEL === 'error';
if (!isQuiet) {
  if (loadedFiles.length > 0) {
    console.log('🔧 [env.config] Đã load biến môi trường:');
    for (const { file, injected, total } of loadedFiles) {
      console.log(`   📄 ${file}  (${injected}/${total} biến được áp dụng)`);
    }
  } else {
    console.log('🔧 [env.config] Không tìm thấy file .env — dùng biến môi trường hệ thống.');
  }
}

// Hiển thị cảnh báo
if (warnings.length > 0) {
  console.warn('\n🟡 [env.config] Cảnh báo bảo mật:');
  warnings.forEach(w => console.warn(w));
  console.warn('');
}

// Dừng nếu có lỗi nghiêm trọng
if (errors.length > 0) {
  console.error('\n🔴 [env.config] Lỗi cấu hình — không thể khởi động:');
  errors.forEach(e => console.error(e));
  console.error('\n👉 Hãy tạo file .env từ .env.example và điền đủ các biến bắt buộc.\n');
  process.exit(1);
}

// ── Export thông tin để các module khác có thể kiểm tra ─────────────
export const envInfo = {
  nodeEnv:     process.env.NODE_ENV || 'development',
  loadedFiles: loadedFiles.map(f => f.file),
  isProduction: (process.env.NODE_ENV || 'development') === 'production',
};