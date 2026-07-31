/**
 * profile.service.mjs — Service quản lý profiles và mật khẩu
 *
 * FIX v4.2:
 *  ① resetAllRunningStates(): export mới — reset isRunning=true khi startup
 *     (được gọi từ chrome.service.startupReset để fix bug "bị treo đang chạy")
 *  ② getAllProfiles(): luôn resolve path từ dirName + PROFILES_DIR
 *  ③ getProfile(): cũng resolve path — fix bug "profile open rồi đóng ngay"
 *     khi restore từ backup (path cũ trong DB ≠ path hiện tại)
 *  ④ Logging chi tiết hơn ở các bước quan trọng
 *
 * Bảo mật (giữ nguyên từ v2):
 *  - getPassword()  : trả về giá trị thô từ DB (hash hoặc plain).
 *  - setPassword()  : tự động hash bằng bcrypt+pepper trước khi lưu.
 *  - readDB()       : tự động migrate plain-text → hash khi phát hiện.
 */

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { CONFIG } from '../../../config/default.mjs';
import { getDirSize, copyDir } from '../utils/fs.utils.mjs';
import { hashPassword, isBcryptHash } from '../utils/password.utils.mjs';

const LOG = '[profile.service]';

const AVATARS = ['🦁','🐯','🦊','🐺','🐻','🐼','🦄','🐸','🦋','🦅','🐬','🦈','🌟','🔥','💎','🎯','🚀','🎮','🎨','🎵'];

// ── Database helpers ──────────────────────────────────────────────────

async function readDB() {
  try {
    if (!existsSync(CONFIG.DB_FILE)) {
      const hashedDefault = await hashPassword(CONFIG.DEFAULT_PASSWORD);
      const init = {
        profiles: [],
        password: hashedDefault,
        created:  new Date().toISOString(),
      };
      await fs.writeFile(CONFIG.DB_FILE, JSON.stringify(init, null, 2));
      console.log(`🔐 ${LOG} Đã khởi tạo DB với mật khẩu đã hash.`);
      return init;
    }

    const raw = await fs.readFile(CONFIG.DB_FILE, 'utf-8');
    const db  = JSON.parse(raw);

    if (db.password && !isBcryptHash(db.password)) {
      console.log(`🔄 ${LOG} Phát hiện mật khẩu plain-text → đang migrate sang bcrypt hash...`);
      db.password = await hashPassword(db.password);
      await writeDB(db);
      console.log(`✅ ${LOG} Migrate thành công — mật khẩu đã được hash.`);
    }

    return db;
  } catch (err) {
    console.error(`${LOG} ❌ readDB lỗi:`, err.message, '→ dùng DB rỗng fallback');
    const hashedDefault = await hashPassword(CONFIG.DEFAULT_PASSWORD);
    return { profiles: [], password: hashedDefault };
  }
}

async function writeDB(data) {
  await fs.writeFile(CONFIG.DB_FILE, JSON.stringify(data, null, 2));
}

// ─── FIX ①: Reset tất cả isRunning=true (dùng khi startup) ──────────
/**
 * Xóa isRunning=true khỏi tất cả profiles trong DB.
 * Gọi 1 lần khi server khởi động để fix trạng thái bị kẹt.
 * @returns {number} số profiles đã được reset
 */
export async function resetAllRunningStates() {
  const db = await readDB();
  let count = 0;
  for (const p of db.profiles) {
    if (p.isRunning) {
      p.isRunning = false;
      count++;
      console.log(`${LOG} 🔄 Reset isRunning: profile="${p.name}" (${p.id})`);
    }
  }
  if (count > 0) {
    await writeDB(db);
    console.log(`${LOG} ✅ Đã reset ${count} profile(s) về isRunning=false.`);
  }
  return count;
}

// ── Exports — Password ────────────────────────────────────────────────

export async function getPassword() {
  const db = await readDB();
  return db.password || await hashPassword(CONFIG.DEFAULT_PASSWORD);
}

export async function setPassword(newPlainPass) {
  const db = await readDB();
  db.password = await hashPassword(newPlainPass);
  await writeDB(db);
}

// ─── FIX ②③: Luôn resolve path từ dirName + PROFILES_DIR ─────────────
function resolveProfilePath(p) {
  return p.dirName ? resolve(CONFIG.PROFILES_DIR, p.dirName) : p.path;
}

// ── Exports — Profiles ────────────────────────────────────────────────

export async function getAllProfiles() {
  const db = await readDB();
  return Promise.all(db.profiles.map(async (p) => {
    const resolvedPath = resolveProfilePath(p);
    try {
      const size = await getDirSize(resolvedPath);
      return { ...p, path: resolvedPath, size };
    } catch {
      return { ...p, path: resolvedPath };
    }
  }));
}

// FIX ③: getProfile cũng phải resolve path (được dùng trong chrome.controller)
export async function getProfile(id) {
  const db = await readDB();
  const p = db.profiles.find(p => p.id === id);
  if (!p) return null;
  const resolvedPath = resolveProfilePath(p);
  if (p.path !== resolvedPath) {
    console.log(`${LOG} ℹ️  getProfile "${p.name}" (${id}): path resolved từ "${p.path}" → "${resolvedPath}"`);
  }
  return { ...p, path: resolvedPath };
}

export async function createProfile({ name, group = 'Mặc định', note = '', avatar = '' }) {
  const db = await readDB();
  const id = uuidv4().slice(0, 8);
  const safeName = name.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF ]/g, '').trim();
  const dirName = `profile_${id}`;
  const profilePath = resolve(CONFIG.PROFILES_DIR, dirName);

  await fs.mkdir(profilePath, { recursive: true });
  console.log(`${LOG} ➕ Tạo profile mới: name="${safeName || `Profile ${id}`}" id=${id} path="${profilePath}"`);

  const profile = {
    id,
    name: safeName || `Profile ${id}`,
    avatar: avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)],
    group,
    path: profilePath,
    dirName,
    note,
    createdAt:    new Date().toISOString(),
    lastOpenedAt: null,
    size:      0,
    openCount: 0,
    isRunning: false,
    locked:    false,
  };

  db.profiles.push(profile);
  await writeDB(db);
  return profile;
}

export async function updateProfile(id, updates) {
  const db = await readDB();
  const idx = db.profiles.findIndex(p => p.id === id);
  if (idx === -1) throw new Error('Profile không tồn tại');

  const allowed = ['name', 'avatar', 'group', 'note', 'locked'];
  allowed.forEach(k => {
    if (updates[k] !== undefined) db.profiles[idx][k] = updates[k];
  });

  await writeDB(db);
  console.log(`${LOG} ✏️  Cập nhật profile "${db.profiles[idx].name}" (${id})`);
  return { ...db.profiles[idx], path: resolveProfilePath(db.profiles[idx]) };
}

export async function deleteProfile(id) {
  const db = await readDB();
  const idx = db.profiles.findIndex(p => p.id === id);
  if (idx === -1) throw new Error('Profile không tồn tại');

  const profile = db.profiles[idx];
  const resolvedPath = resolveProfilePath(profile);

  console.log(`${LOG} 🗑️  Xóa profile "${profile.name}" (${id}) → "${resolvedPath}"`);

  try {
    await fs.rm(resolvedPath, { recursive: true, force: true });
    if (resolvedPath !== profile.path) {
      await fs.rm(profile.path, { recursive: true, force: true }).catch(() => {});
    }
  } catch (err) {
    console.warn(`${LOG} ⚠️  Không xóa được thư mục profile: ${err.message}`);
  }

  db.profiles.splice(idx, 1);
  await writeDB(db);
}

export async function cloneProfile(id) {
  const original = await getProfile(id);
  if (!original) throw new Error('Profile không tồn tại');

  const newId   = uuidv4().slice(0, 8);
  const dirName = `profile_${newId}`;
  const newPath = resolve(CONFIG.PROFILES_DIR, dirName);

  const srcPath = resolveProfilePath(original);
  console.log(`${LOG} 📋 Clone profile "${original.name}" (${id}) → "${newPath}"`);
  await copyDir(srcPath, newPath);

  const db = await readDB();
  const clone = {
    ...original,
    id:      newId,
    name:    `${original.name} (Copy)`,
    dirName,
    path:    newPath,
    createdAt:    new Date().toISOString(),
    lastOpenedAt: null,
    openCount: 0,
    isRunning: false,
  };

  db.profiles.push(clone);
  await writeDB(db);
  return clone;
}

export async function markOpened(id) {
  const db = await readDB();
  const idx = db.profiles.findIndex(p => p.id === id);
  if (idx !== -1) {
    db.profiles[idx].lastOpenedAt = new Date().toISOString();
    db.profiles[idx].openCount    = (db.profiles[idx].openCount || 0) + 1;
    await writeDB(db);
    console.log(`${LOG} 📌 markOpened: "${db.profiles[idx].name}" (${id}) → openCount=${db.profiles[idx].openCount}`);
  }
}

export async function setRunningState(id, state) {
  const db = await readDB();
  const idx = db.profiles.findIndex(p => p.id === id);
  if (idx !== -1) {
    db.profiles[idx].isRunning = state;
    await writeDB(db);
    console.log(`${LOG} 🔘 setRunningState: "${db.profiles[idx].name}" (${id}) → isRunning=${state}`);
  }
}

export async function getStats() {
  const profiles  = await getAllProfiles();
  const totalSize = profiles.reduce((s, p) => s + (p.size || 0), 0);
  const groups    = [...new Set(profiles.map(p => p.group))];
  const running   = profiles.filter(p => p.isRunning).length;
  return {
    total:     profiles.length,
    running,
    totalSize,
    groups:    groups.length,
    groupList: groups,
  };
}
