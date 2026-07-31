/**
 * share.routes.mjs — Routes cho tính năng Share Workspace
 *
 * Auto-loader metadata:
 *   mountPath  = '/api/share'    → tất cả API endpoints
 *   mountOrder = 40              → sau profile (30), trước backup (50)
 *
 * Route riêng cho trang public /share được mount trực tiếp trong registerRoutes
 * thông qua app.get('/share', ...) — xem file index.mjs để hiểu thêm.
 */

import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.mjs';
import * as ShareController from '../controllers/share.controller.mjs';

// ── Auto-loader metadata ──────────────────────────────────────────────
export const mountPath  = '/api/share';
export const mountOrder = 40;

export function shareRouter(io) {
  const router = Router();

  // ── Admin: quản lý share codes (cần đăng nhập) ─────────────────────
  router.post('/create',          requireAuth, ShareController.createShareCode);
  router.get('/list',             requireAuth, ShareController.listShares);
  router.post('/revoke',          requireAuth, (req, res) => ShareController.revokeShare(req, res));
  router.delete('/:shareId',      requireAuth, ShareController.deleteShare);

  // ── Admin: quản lý sessions ─────────────────────────────────────────
  router.get('/sessions',         requireAuth, ShareController.listSessions);
  router.post('/session/close',   requireAuth, (req, res) => ShareController.adminCloseSession(req, res, io));
  router.post('/cleanup',         requireAuth, ShareController.cleanupSessions);
  router.post('/project-cleanup', requireAuth, ShareController.cleanupProject);

  // ── Public: học sinh tham gia (không cần đăng nhập) ────────────────
  router.post('/validate',        ShareController.validateCode);
  router.post('/join',            (req, res) => ShareController.joinWorkspace(req, res, io));
  router.post('/launch/:sessionId', (req, res) => ShareController.launchSession(req, res, io));
  router.post('/close/:sessionId',  (req, res) => ShareController.closeSession(req, res, io));
  router.get('/session/:sessionId', ShareController.getSessionStatus);

  return router;
}
