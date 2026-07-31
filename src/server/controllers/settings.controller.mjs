/**
 * settings.controller.mjs — Cài đặt hệ thống
 *
 * Nâng cấp (v2): dùng verifyPassword() để xác thực mật khẩu hiện tại,
 * setPassword() tự động hash mật khẩu mới trước khi lưu.
 * Logic flow giữ nguyên 100%.
 */

import { getPassword, setPassword } from '../services/profile.service.mjs';
import { verifyPassword } from '../utils/password.utils.mjs';

export async function changePassword(req, res) {
  try {
    const { current, newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
    }

    const stored = await getPassword();

    // verifyPassword hỗ trợ cả DB cũ (plain-text) lẫn DB mới (bcrypt hash)
    const isCorrect = await verifyPassword(current, stored);
    if (!isCorrect) {
      return res.status(403).json({ error: 'Mật khẩu hiện tại không đúng' });
    }

    // setPassword tự hash bằng bcrypt+pepper → ghi vào DB
    await setPassword(newPassword);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
