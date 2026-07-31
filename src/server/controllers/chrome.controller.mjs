/**
 * chrome.controller.mjs — Controller mở/đóng Chrome
 *
 * FIX v4.2:
 *  ① Không lấy profile từ DB rồi truyền thẳng vào launchChrome
 *     → chrome.service.launchChrome tự resolve path đúng nội bộ
 *  ② Log rõ từng bước: id nhận được, profile tìm được, kết quả
 *  ③ Trả error message rõ ràng từ service (thay vì chỉ success/fail)
 *  ④ closeChrome: kết hợp killChrome + setRunningState để đảm bảo DB đồng bộ
 */

import { getProfile, setRunningState } from '../services/profile.service.mjs';
import { launchChrome, killChrome, isRunning } from '../services/chrome.service.mjs';

const LOG = '[chrome.controller]';

export async function openChrome(req, res, io) {
  try {
    const { id } = req.body;
    console.log(`${LOG} ← POST /api/profile/open  id="${id}"`);

    if (!id) {
      return res.status(400).json({ success: false, error: 'Thiếu profile id' });
    }

    const profile = await getProfile(id);
    if (!profile) {
      console.warn(`${LOG} ⚠️  Profile không tìm thấy: id="${id}"`);
      return res.status(404).json({ success: false, error: 'Không tìm thấy profile' });
    }

    if (profile.locked) {
      console.warn(`${LOG} 🔒 Profile bị khóa: "${profile.name}" (${id})`);
      return res.status(403).json({ success: false, error: 'Profile đang bị khóa' });
    }

    console.log(`${LOG} → launchChrome: "${profile.name}" (${id}) path="${profile.path}"`);
    const result = await launchChrome(profile, io);

    if (result.success) {
      io.emit('profile:opened', { id });
      console.log(`${LOG} ✅ Đã mở Chrome PID=${result.pid} cho "${profile.name}" (${id})`);
    } else {
      console.warn(`${LOG} ⚠️  launchChrome thất bại: ${result.message}`);
    }

    res.json(result);
  } catch (e) {
    console.error(`${LOG} ❌ openChrome lỗi:`, e.message);
    res.status(500).json({ success: false, error: e.message });
  }
}

export async function closeChrome(req, res, io) {
  try {
    const { id } = req.body;
    console.log(`${LOG} ← POST /api/profile/close  id="${id}"`);

    if (!id) {
      return res.status(400).json({ success: false, error: 'Thiếu profile id' });
    }

    const killed = killChrome(id);

    // FIX ④: luôn reset DB dù process có tồn tại hay không
    // → tránh trường hợp DB stuck isRunning=true sau crash
    await setRunningState(id, false);
    io?.emit('profile:closed', { id });

    if (killed) {
      console.log(`${LOG} 🛑 Đã kill Chrome cho profile ${id}`);
    } else {
      console.warn(`${LOG} ⚠️  Không có Chrome đang chạy cho profile ${id} — đã reset DB state.`);
    }

    res.json({
      success: true,
      message: killed ? 'Đã đóng Chrome' : 'Không có Chrome đang chạy (đã reset trạng thái)',
    });
  } catch (e) {
    console.error(`${LOG} ❌ closeChrome lỗi:`, e.message);
    res.status(500).json({ success: false, error: e.message });
  }
}
