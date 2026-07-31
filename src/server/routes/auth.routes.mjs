import { Router } from 'express';
import * as AuthController from '../controllers/auth.controller.mjs';

// ── Auto-loader metadata ──────────────────────────────────────
// mountPath : đường dẫn prefix khi mount vào Express
// mountOrder: thứ tự ưu tiên (nhỏ hơn = mount trước) — auth phải trước dashboard
export const mountPath  = '/';
export const mountOrder = 10;

export function authRouter() {
  const router = Router();

  router.get('/login',  AuthController.showLogin);
  router.post('/login', AuthController.handleLogin);
  router.get('/logout', AuthController.handleLogout);

  return router;
}
