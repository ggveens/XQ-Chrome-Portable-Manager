/**
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║           password.utils.mjs — Tiện ích hash mật khẩu             ║
 * ╠══════════════════════════════════════════════════════════════════════╣
 * ║  Chiến lược bảo mật 2 lớp:                                         ║
 * ║    1. Pepper (SESSION_SECRET): thêm vào plain-text trước khi hash. ║
 * ║       → Attacker cần cả database LẪN SESSION_SECRET để crack.      ║
 * ║    2. bcrypt: hash chậm + salt ngẫu nhiên riêng cho mỗi mật khẩu. ║
 * ║       → Chống rainbow table và brute-force.                         ║
 * ║                                                                      ║
 * ║  Format nhận dạng:                                                  ║
 * ║    Hash bcrypt bắt đầu bằng "$2b$" — plain-text thì không có.     ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */

import bcrypt from 'bcryptjs';
import { CONFIG } from '../../../config/default.mjs';

// ── Tạo pepper từ SESSION_SECRET ─────────────────────────────────────
// Lấy 32 ký tự đầu của SESSION_SECRET làm pepper cố định.
// Không dùng toàn bộ SECRET để tránh giới hạn 72-byte của bcrypt.
function getPepper() {
  return (CONFIG.SESSION_SECRET || '').slice(0, 32);
}

// ── Ghép pepper vào plain-text trước khi hash ────────────────────────
function applyPepper(plainText) {
  return `${getPepper()}::${plainText}`;
}

// ── Kiểm tra xem chuỗi có phải là bcrypt hash chưa ───────────────────
export function isBcryptHash(str) {
  return typeof str === 'string' && str.startsWith('$2');
}

/**
 * Hash mật khẩu plain-text → bcrypt hash (với pepper).
 * @param {string} plainText  Mật khẩu gốc
 * @returns {Promise<string>} Hash bcrypt
 */
export async function hashPassword(plainText) {
  const peppered = applyPepper(plainText);
  return bcrypt.hash(peppered, CONFIG.BCRYPT_ROUNDS);
}

/**
 * So sánh mật khẩu người dùng nhập với giá trị đã lưu trong DB.
 * Tự động phát hiện DB còn lưu plain-text hay đã hash bcrypt.
 *
 * @param {string} inputPassword  Mật khẩu người dùng nhập
 * @param {string} storedPassword Giá trị trong profiles.json
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(inputPassword, storedPassword) {
  if (isBcryptHash(storedPassword)) {
    // ── Đã hash: so sánh qua bcrypt ──────────────────────────────────
    const peppered = applyPepper(inputPassword);
    return bcrypt.compare(peppered, storedPassword);
  } else {
    // ── Chưa hash (legacy plain-text): so sánh trực tiếp ─────────────
    return inputPassword === storedPassword;
  }
}

/**
 * Migration helper: hash mật khẩu plain-text trong DB khi phát hiện.
 * Trả về hash mới nếu cần upgrade, null nếu đã là hash rồi.
 *
 * @param {string} storedPassword Giá trị hiện tại trong DB
 * @returns {Promise<string|null>} Hash mới hoặc null
 */
export async function migrateIfPlainText(storedPassword) {
  if (isBcryptHash(storedPassword)) return null;  // Đã hash, không cần migrate
  return hashPassword(storedPassword);
}
