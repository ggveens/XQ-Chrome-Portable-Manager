/**
 * auth.controller.mjs — Xác thực người dùng
 *
 * Nâng cấp (v2): dùng verifyPassword() thay vì so sánh === trực tiếp.
 * Logic flow giữ nguyên 100%.
 */

import { getPassword } from '../services/profile.service.mjs';
import { verifyPassword } from '../utils/password.utils.mjs';

export async function showLogin(req, res) {
  if (req.session?.auth) return res.redirect('/');
  // Fix: truyền layout để trang login render đúng shell HTML
  res.render('auth/login', { error: null, layout: 'layouts/auth' });
}

export async function handleLogin(req, res) {
  const { password } = req.body;
  const stored = await getPassword();

  // verifyPassword tự xử lý cả plain-text legacy lẫn bcrypt hash
  const isCorrect = await verifyPassword(password, stored);

  if (isCorrect) {
    req.session.auth = true;
    return res.redirect('/');
  }

  res.render('auth/login', { error: 'Mật khẩu không đúng', layout: 'layouts/auth' });
}

export function handleLogout(req, res) {
  req.session.destroy();
  res.redirect('/login');
}
