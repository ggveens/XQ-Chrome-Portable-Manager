import { Router } from 'express';
import multer from 'multer';
import { CONFIG } from '../../../config/default.mjs';
import { requireAuth } from '../middlewares/auth.middleware.mjs';
import * as ProfileController from '../controllers/profile.controller.mjs';
import * as ChromeController  from '../controllers/chrome.controller.mjs';

// ── Auto-loader metadata ──────────────────────────────────────
export const mountPath  = '/api/profile';
export const mountOrder = 30;

const upload = multer({ dest: CONFIG.IMPORT_DIR });

export function profileRouter(io) {
  const router = Router();

  // ── Danh sách & thống kê ─────────────────────────────────────
  router.get('/list',       requireAuth, ProfileController.listProfiles);
  router.get('/statistics', requireAuth, ProfileController.getStatistics);

  // ── CRUD ─────────────────────────────────────────────────────
  router.post('/create', requireAuth, (req, res) => ProfileController.createProfile(req, res, io));
  router.post('/update', requireAuth, (req, res) => ProfileController.updateProfile(req, res, io));
  router.post('/delete', requireAuth, (req, res) => ProfileController.deleteProfile(req, res, io));
  router.post('/clone',  requireAuth, (req, res) => ProfileController.cloneProfile(req, res, io));

  // ── Chrome lifecycle ─────────────────────────────────────────
  router.post('/open',  requireAuth, (req, res) => ChromeController.openChrome(req, res, io));
  router.post('/close', requireAuth, ChromeController.closeChrome);

  // ── Backup / Import ──────────────────────────────────────────
  router.post('/backup', requireAuth, ProfileController.backupProfile);
  router.post('/export', requireAuth, ProfileController.exportProfile);
  router.post('/import', requireAuth, upload.single('file'), (req, res) => ProfileController.importProfile(req, res, io));

  return router;
}
