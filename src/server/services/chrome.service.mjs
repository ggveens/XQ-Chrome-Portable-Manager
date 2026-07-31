/**
 * chrome.service.mjs — Quản lý vòng đời Chrome process
 *
 * FIX v4.2:
 *  ① resolveProfilePath: LUÔN resolve path từ dirName + PROFILES_DIR
 *     → tránh lỗi "tự đóng ngay" khi profile được restore từ backup
 *     (path trong DB là path tuyệt đối máy cũ, dirName luôn đúng)
 *  ② startupReset: xóa isRunning=true còn sót khi server restart
 *     → tránh bug "bị treo đang chạy" sau crash/restart
 *  ③ Logging chi tiết mọi bước: spawn args, PID, close/error reason
 *  ④ isProfilePathValid: kiểm tra path tồn tại trước khi spawn
 *     → trả lỗi rõ ràng thay vì Chrome "âm thầm thoát ngay"
 */

import { spawn }   from 'child_process';
import { existsSync } from 'fs';
import { resolve }  from 'path';
import { CONFIG }   from '../../../config/default.mjs';
import { markOpened, setRunningState, resetAllRunningStates } from './profile.service.mjs';

const LOG = '[chrome.service]';

// Map<profileId, { proc: ChildProcess, pid: number, startedAt: Date, profileName: string }>
const runningProcesses = new Map();

// ─── FIX ①: luôn resolve path từ dirName + PROFILES_DIR ─────────────
function resolveProfilePath(profile) {
  if (profile.dirName) {
    const resolved = resolve(CONFIG.PROFILES_DIR, profile.dirName);
    if (profile.path !== resolved) {
      console.log(`${LOG} ⚠️  Path mismatch! DB path="${profile.path}" → resolved="${resolved}" (dùng resolved)`);
    }
    return resolved;
  }
  return profile.path;
}

// ─── FIX ②: Startup reset — xóa isRunning còn sót khi server khởi động ──
let _startupResetDone = false;
export async function startupReset() {
  if (_startupResetDone) return;
  _startupResetDone = true;
  try {
    const count = await resetAllRunningStates();
    if (count > 0) {
      console.log(`${LOG} 🔄 Startup reset: đã xóa isRunning=true của ${count} profile(s) bị sót từ lần chạy trước.`);
    } else {
      console.log(`${LOG} ✅ Startup reset: không có profile nào bị kẹt isRunning.`);
    }
  } catch (err) {
    console.error(`${LOG} ❌ Startup reset thất bại:`, err.message);
  }
}

// ─── FIX ④: kiểm tra path tồn tại trước khi spawn ───────────────────
function isProfilePathValid(profilePath) {
  return existsSync(profilePath);
}

// ─── Launch Chrome ────────────────────────────────────────────────────
export async function launchChrome(profile, io, extraArgs = []) {
  const profileId   = profile.id;
  const profileName = profile.name || profileId;

  // Đã đang chạy?
  if (runningProcesses.has(profileId)) {
    const existing = runningProcesses.get(profileId);
    console.warn(`${LOG} ⚠️  Profile "${profileName}" (${profileId}) đã có process PID=${existing.pid} — bỏ qua lệnh open.`);
    return { success: false, message: 'Chrome đã đang chạy cho profile này' };
  }

  // FIX ①: resolve path đúng
  const profilePath = resolveProfilePath(profile);
  console.log(`${LOG} 🚀 Mở Chrome: profile="${profileName}" id=${profileId} path="${profilePath}"`);

  // FIX ④: kiểm tra path tồn tại
  if (!isProfilePathValid(profilePath)) {
    console.error(`${LOG} ❌ Path không tồn tại: "${profilePath}"`);
    return { success: false, message: `Thư mục profile không tồn tại: ${profilePath}` };
  }

  const isShareSession = profileId.startsWith('share_');

  if (!isShareSession) {
    await markOpened(profileId);
    await setRunningState(profileId, true);
  }

  const args = [
    `--user-data-dir=${profilePath}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--window-title=XQ | ${profileName}`,
    ...extraArgs,
  ];

  console.log(`${LOG} ⚙️  Chrome binary: "${CONFIG.CHROME_BIN}"`);
  console.log(`${LOG} ⚙️  Args: ${args.join(' ')}`);

  let chrome;
  try {
    chrome = spawn(CONFIG.CHROME_BIN, args, {
      detached: true,
      stdio:    'ignore',
    });
  } catch (spawnErr) {
    console.error(`${LOG} ❌ spawn thất bại:`, spawnErr.message);
    if (!isShareSession) {
      await setRunningState(profileId, false);
    }
    return { success: false, message: `Không thể khởi động Chrome: ${spawnErr.message}` };
  }

  if (!chrome.pid) {
    console.error(`${LOG} ❌ Chrome spawn không có PID — có thể binary không tồn tại: "${CONFIG.CHROME_BIN}"`);
    if (!isShareSession) {
      await setRunningState(profileId, false);
    }
    return { success: false, message: `Chrome không khởi động được (kiểm tra CHROME_BIN="${CONFIG.CHROME_BIN}")` };
  }

  console.log(`${LOG} ✅ Chrome đã spawn: PID=${chrome.pid}, profile="${profileName}" (${profileId})`);

  runningProcesses.set(profileId, {
    proc:      chrome,
    pid:       chrome.pid,
    startedAt: new Date(),
    profileName,
  });

  // ── Event: đóng ──────────────────────────────────────────────────
  chrome.on('close', async (code, signal) => {
    const entry = runningProcesses.get(profileId);
    runningProcesses.delete(profileId);

    const uptime = entry
      ? Math.round((Date.now() - entry.startedAt) / 1000)
      : '?';

    console.log(`${LOG} 🔴 Chrome đóng: profile="${profileName}" (${profileId}) | code=${code} signal=${signal} | uptime=${uptime}s`);

    if (!isShareSession) {
      await setRunningState(profileId, false);
      io?.emit('profile:closed', { id: profileId });
    } else {
      io?.emit('share:chrome:closed', { id: profileId });
    }

    // Cảnh báo nếu Chrome thoát quá nhanh (< 2 giây) — dấu hiệu có lỗi
    if (uptime < 2) {
      console.warn(`${LOG} ⚠️  Chrome thoát sau ${uptime}s — có thể path sai hoặc Chrome bị lỗi.`);
      io?.emit('profile:error', {
        id:      profileId,
        error:   `Chrome thoát đột ngột sau ${uptime}s (code=${code})`,
        hint:    'Kiểm tra CHROME_BIN và đường dẫn profile.',
      });
    }
  });

  // ── Event: lỗi ───────────────────────────────────────────────────
  chrome.on('error', async (err) => {
    runningProcesses.delete(profileId);
    console.error(`${LOG} ❌ Chrome error: profile="${profileName}" (${profileId}):`, err.message);

    if (!isShareSession) {
      await setRunningState(profileId, false);
      io?.emit('profile:error', { id: profileId, error: err.message });
    } else {
      io?.emit('share:chrome:error', { id: profileId, error: err.message });
    }
  });

  chrome.unref();

  return { success: true, pid: chrome.pid };
}

// ─── Kill Chrome ──────────────────────────────────────────────────────
export function killChrome(profileId) {
  const entry = runningProcesses.get(profileId);
  if (!entry) {
    console.warn(`${LOG} ⚠️  killChrome: không có process nào cho profileId=${profileId}`);
    return false;
  }

  try {
    entry.proc.kill('SIGTERM');
    console.log(`${LOG} 🛑 Đã gửi SIGTERM tới PID=${entry.pid} (profile=${entry.profileName})`);
  } catch (err) {
    console.error(`${LOG} ❌ Lỗi khi kill PID=${entry.pid}:`, err.message);
  }

  runningProcesses.delete(profileId);
  return true;
}

// ─── Getters ──────────────────────────────────────────────────────────
export function isRunning(profileId) {
  return runningProcesses.has(profileId);
}

export function getRunningCount() {
  return runningProcesses.size;
}

export function getRunningList() {
  const list = [];
  for (const [id, entry] of runningProcesses) {
    list.push({
      profileId:   id,
      profileName: entry.profileName,
      pid:         entry.pid,
      startedAt:   entry.startedAt,
      uptimeMs:    Date.now() - entry.startedAt,
    });
  }
  return list;
}
