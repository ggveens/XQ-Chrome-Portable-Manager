import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.mjs';
import * as SettingsController from '../controllers/settings.controller.mjs';

// ── Auto-loader metadata ──────────────────────────────────────
export const mountPath  = '/api/settings';
export const mountOrder = 50;

export function settingsRouter() {
  const router = Router();

  router.post('/password', requireAuth, SettingsController.changePassword);

  return router;
}
