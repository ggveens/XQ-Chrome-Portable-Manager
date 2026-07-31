import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.mjs';
import * as DashboardController from '../controllers/dashboard.controller.mjs';

// ── Auto-loader metadata ──────────────────────────────────────
export const mountPath  = '/';
export const mountOrder = 20;

export function dashboardRouter() {
  const router = Router();

  router.get('/', requireAuth, DashboardController.showDashboard);

  return router;
}
