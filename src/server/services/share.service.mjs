/**
 * share.service.mjs — Dịch vụ Share Workspace / Chrome Profile
 *
 * Luồng hoạt động:
 *   Admin → tạo Share Code (6 số) cho 1 profile
 *   Học sinh → nhập code → preview → clone profile → launch Chrome
 *   Đóng session → clone bị xóa tự động
 *
 * Không ghi đè profile gốc — luôn clone ra bản riêng.
 *
 * v3: shares.json + share_sessions.json dời vào data/
 */

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { CONFIG } from '../../../config/default.mjs';
import { getProfile, cloneProfile } from './profile.service.mjs';
import { launchChrome, killChrome } from './chrome.service.mjs';
import { getDirSize } from '../utils/fs.utils.mjs';

// ── Đường dẫn file lưu trữ (nằm trong data/) ─────────────────────────
const SHARE_DB_PATH    = () => resolve(CONFIG.DATA_DIR, 'shares.json');
const SESSION_DB_PATH  = () => resolve(CONFIG.DATA_DIR, 'share_sessions.json');

// ── Default DB objects ─────────────────────────────────────────────────
const defaultShareDB    = () => ({ shares: [] });
const defaultSessionDB  = () => ({ sessions: [] });

// ── Helpers DB ────────────────────────────────────────────────────────

async function readJSON(path, defaults) {
  try {
    if (!existsSync(path)) {
      await fs.writeFile(path, JSON.stringify(defaults(), null, 2));
      return defaults();
    }
    const raw = await fs.readFile(path, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return defaults();
  }
}

async function writeJSON(path, data) {
  await fs.writeFile(path, JSON.stringify(data, null, 2));
}

// ── Share Code ────────────────────────────────────────────────────────

/**
 * Tạo Share Code 6 số cho một profile.
 */
export async function createShareCode({ profileId, maxJoins = 0, ttlMinutes = 60, permissions = {} }) {
  const profile = await getProfile(profileId);
  if (!profile) throw new Error('Profile không tồn tại');

  const db = await readJSON(SHARE_DB_PATH(), defaultShareDB);

  let code;
  let attempts = 0;
  do {
    code = String(Math.floor(100000 + Math.random() * 900000));
    attempts++;
    if (attempts > 100) throw new Error('Không thể sinh code unique — hãy thử lại');
  } while (db.shares.some(s => s.code === code && !isShareExpired(s)));

  const now = new Date();
  const expiresAt = ttlMinutes > 0
    ? new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString()
    : null;

  const share = {
    id:          uuidv4().slice(0, 12),
    code,
    profileId,
    profileName: profile.name,
    profileAvatar: profile.avatar,
    maxJoins,
    joinCount: 0,
    ttlMinutes,
    expiresAt,
    permissions: {
      readOnly:        false,
      devTools:        true,
      incognito:       false,
      extensionAccess: true,
      ...permissions,
    },
    createdAt: now.toISOString(),
    revokedAt: null,
    active:    true,
  };

  db.shares.push(share);
  await writeJSON(SHARE_DB_PATH(), db);
  return share;
}

/**
 * Kiểm tra code có hợp lệ không.
 */
export async function validateShareCode(code) {
  const db = await readJSON(SHARE_DB_PATH(), defaultShareDB);
  const share = db.shares.find(s => s.code === code);

  if (!share)           return { valid: false, error: 'Mã không tồn tại' };
  if (!share.active)    return { valid: false, error: 'Mã đã bị thu hồi' };
  if (isShareExpired(share)) return { valid: false, error: 'Mã đã hết hạn' };
  if (share.maxJoins > 0 && share.joinCount >= share.maxJoins) {
    return { valid: false, error: `Mã đã đạt giới hạn ${share.maxJoins} lượt tham gia` };
  }

  return { valid: true, share };
}

function isShareExpired(share) {
  if (!share.expiresAt) return false;
  return new Date() > new Date(share.expiresAt);
}

export async function getAllShares() {
  const db = await readJSON(SHARE_DB_PATH(), defaultShareDB);
  return db.shares.map(s => ({
    ...s,
    expired: isShareExpired(s),
  }));
}

export async function revokeShareCode(shareId) {
  const db = await readJSON(SHARE_DB_PATH(), defaultShareDB);
  const idx = db.shares.findIndex(s => s.id === shareId);
  if (idx === -1) throw new Error('Share code không tồn tại');
  db.shares[idx].active = false;
  db.shares[idx].revokedAt = new Date().toISOString();
  await writeJSON(SHARE_DB_PATH(), db);
  return db.shares[idx];
}

export async function deleteShareCode(shareId) {
  const db = await readJSON(SHARE_DB_PATH(), defaultShareDB);
  db.shares = db.shares.filter(s => s.id !== shareId);
  await writeJSON(SHARE_DB_PATH(), db);
}

// ── Join Session ───────────────────────────────────────────────────────

export async function joinWorkspace({ code, clientIp, clientName = '' }, io) {
  const { valid, share, error } = await validateShareCode(code);
  if (!valid) throw new Error(error);

  const profile = await getProfile(share.profileId);
  if (!profile) throw new Error('Profile gốc không còn tồn tại');

  const sessionId = uuidv4().slice(0, 16);
  const cloneName = `share_clone_${sessionId}`;
  const clonePath = resolve(CONFIG.PROFILES_DIR, cloneName);

  const { copyDir } = await import('../utils/fs.utils.mjs');
  await copyDir(profile.path, clonePath);

  const sessionDB = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  const session = {
    id:           sessionId,
    shareId:      share.id,
    shareCode:    code,
    profileId:    share.profileId,
    profileName:  share.profileName,
    profileAvatar: share.profileAvatar,
    clonePath,
    cloneName,
    clientIp:     clientIp || 'unknown',
    clientName:   clientName || `Học sinh ${Date.now()}`,
    permissions:  share.permissions,
    status:       'running',
    chromePid:    null,
    joinedAt:     new Date().toISOString(),
    closedAt:     null,
  };

  sessionDB.sessions.push(session);
  await writeJSON(SESSION_DB_PATH(), sessionDB);

  const shareDB = await readJSON(SHARE_DB_PATH(), defaultShareDB);
  const shareIdx = shareDB.shares.findIndex(s => s.id === share.id);
  if (shareIdx !== -1) {
    shareDB.shares[shareIdx].joinCount++;
    await writeJSON(SHARE_DB_PATH(), shareDB);
  }

  io?.emit('share:joined', {
    sessionId,
    shareCode: code,
    profileName: share.profileName,
    clientName: session.clientName,
    clientIp,
  });

  return session;
}

export async function launchShareSession(sessionId, io) {
  const sessionDB = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  const idx = sessionDB.sessions.findIndex(s => s.id === sessionId);
  if (idx === -1) throw new Error('Session không tồn tại');

  const session = sessionDB.sessions[idx];
  if (session.status === 'closed') throw new Error('Session đã đóng');

  const fakeProfile = {
    id:   `share_${sessionId}`,
    name: `[Share] ${session.profileName} — ${session.clientName}`,
    path: session.clonePath,
  };

  const extraArgs = buildChromeArgs(session.permissions);
  const result = await launchChrome(fakeProfile, io, extraArgs);

  if (result.success) {
    sessionDB.sessions[idx].chromePid = result.pid;
    await writeJSON(SESSION_DB_PATH(), sessionDB);
  }

  return result;
}

function buildChromeArgs(permissions) {
  const args = [];
  if (permissions?.incognito) args.push('--incognito');
  return args;
}

export async function closeShareSession(sessionId, io) {
  const sessionDB = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  const idx = sessionDB.sessions.findIndex(s => s.id === sessionId);
  if (idx === -1) throw new Error('Session không tồn tại');

  const session = sessionDB.sessions[idx];
  killChrome(`share_${sessionId}`);

  if (session.clonePath) {
    try {
      await fs.rm(session.clonePath, { recursive: true, force: true });
    } catch (err) {
      console.warn(`[share.service] Không xóa được clone: ${err.message}`);
    }
  }

  sessionDB.sessions[idx].status   = 'closed';
  sessionDB.sessions[idx].closedAt = new Date().toISOString();
  await writeJSON(SESSION_DB_PATH(), sessionDB);

  io?.emit('share:session:closed', { sessionId });
  return { success: true };
}

export async function getAllSessions() {
  const db = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  return Promise.all(db.sessions.map(async s => {
    let cloneSize = 0;
    try {
      if (s.clonePath && existsSync(s.clonePath)) {
        cloneSize = await getDirSize(s.clonePath);
      }
    } catch { /* ignore */ }
    return { ...s, cloneSize };
  }));
}

export async function getSession(sessionId) {
  const db = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  return db.sessions.find(s => s.id === sessionId) || null;
}

export async function cleanupClosedSessions() {
  const db = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  let removed = 0;
  for (const s of db.sessions) {
    if (s.status === 'closed' && s.clonePath) {
      try {
        await fs.rm(s.clonePath, { recursive: true, force: true });
      } catch { /* ignore */ }
      removed++;
    }
  }
  db.sessions = db.sessions.filter(s => s.status !== 'closed');
  await writeJSON(SESSION_DB_PATH(), db);
  return { removed };
}

// ── Làm sạch dự án (khởi động mới) ──────────────────────────────────
/**
 * cleanupProject():
 *   1. Reset toàn bộ shares.json → rỗng
 *   2. Reset toàn bộ share_sessions.json → rỗng (sau khi xóa clone folders)
 *   3. Xóa tất cả thư mục clone (share_clone_*) trong PROFILES_DIR
 *   4. Xóa temp files trong IMPORT_DIR và EXPORT_DIR
 *   5. Reset isRunning=false cho tất cả profiles (gọi từ profile.service)
 *
 * Trả về object thống kê.
 */
export async function cleanupProject() {
  const { resetAllRunningStates } = await import('./profile.service.mjs');
  const stats = {
    sharesReset:   0,
    sessionsReset: 0,
    clonesDeleted: 0,
    tempFilesDeleted: 0,
    profilesReset: 0,
  };

  // ── 1. Đọc sessions để lấy danh sách clone paths trước khi reset ──
  const sessionDB = await readJSON(SESSION_DB_PATH(), defaultSessionDB);
  for (const s of sessionDB.sessions) {
    if (s.clonePath) {
      try {
        await fs.rm(s.clonePath, { recursive: true, force: true });
        stats.clonesDeleted++;
      } catch { /* ignore */ }
    }
  }

  // ── 2. Quét thêm thư mục PROFILES_DIR để bắt clone còn sót ───────
  try {
    const entries = await fs.readdir(CONFIG.PROFILES_DIR, { withFileTypes: true });
    for (const e of entries) {
      if (e.isDirectory() && e.name.startsWith('share_clone_')) {
        const clonePath = resolve(CONFIG.PROFILES_DIR, e.name);
        try {
          await fs.rm(clonePath, { recursive: true, force: true });
          stats.clonesDeleted++;
        } catch { /* ignore */ }
      }
    }
  } catch { /* PROFILES_DIR chưa tồn tại — bỏ qua */ }

  // ── 3. Reset shares.json ──────────────────────────────────────────
  await writeJSON(SHARE_DB_PATH(), defaultShareDB());
  stats.sharesReset = sessionDB.sessions.length || 0;

  // ── 4. Reset share_sessions.json ─────────────────────────────────
  await writeJSON(SESSION_DB_PATH(), defaultSessionDB());
  stats.sessionsReset = sessionDB.sessions.length;

  // ── 5. Xóa temp files trong IMPORT_DIR và EXPORT_DIR ─────────────
  for (const dir of [CONFIG.IMPORT_DIR, CONFIG.EXPORT_DIR]) {
    try {
      const items = await fs.readdir(dir, { withFileTypes: true });
      for (const item of items) {
        try {
          const fullPath = resolve(dir, item.name);
          await fs.rm(fullPath, { recursive: true, force: true });
          stats.tempFilesDeleted++;
        } catch { /* ignore */ }
      }
    } catch { /* thư mục chưa tồn tại — bỏ qua */ }
  }

  // ── 6. Reset isRunning cho tất cả profiles ────────────────────────
  stats.profilesReset = await resetAllRunningStates();

  console.log(`[share.service] 🧹 cleanupProject xong:`, stats);
  return stats;
}
