// src/server/routes/backup.routes.mjs
import { Router }   from 'express';
import { requireAuth } from '../middlewares/auth.middleware.mjs';
import * as BackupController from '../controllers/backup.controller.mjs';

export const mountPath  = '/api';
export const mountOrder = 40;

export function backupRouter(io) {
  const router = Router();

  // ── GET: danh sách backup ──────────────────────────────────────
  router.get('/backups',
    requireAuth,
    BackupController.listBackups
  );

  // ── POST: tạo backup từ profile id ────────────────────────────
  // Body: { id: "profile_id" }
  router.post('/backup/create',
    requireAuth,
    BackupController.createBackup
  );

  // ── POST: restore từ file zip trong backup dir ─────────────────
  // PHẢI đặt TRƯỚC route /backup/:name để tránh conflict
  router.post('/backup/restore/:name',
    requireAuth,
    (req, res) => BackupController.restoreBackup(req, res, io)
  );

  // ── GET: download file zip ─────────────────────────────────────
  // PHẢI đặt TRƯỚC route DELETE /backup/:name
  router.get('/backup/download/:name',
    requireAuth,
    BackupController.downloadBackup
  );

  // ── DELETE: xóa backup ─────────────────────────────────────────
  router.delete('/backup/:name',
    requireAuth,
    BackupController.deleteBackup
  );

  return router;
}
