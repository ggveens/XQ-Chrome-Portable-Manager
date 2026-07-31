/**
 * Middleware xác thực session.
 * - API routes trả về JSON 401.
 * - Page routes redirect về /login.
 */
export function requireAuth(req, res, next) {
  if (req.session?.auth) return next();
  if (req.path.startsWith('/api/') || req.baseUrl.startsWith('/api')) {
    return res.status(401).json({ error: 'Chưa đăng nhập' });
  }
  return res.redirect('/login');
}
