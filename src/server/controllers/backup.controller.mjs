// src/server/controllers/backup.controller.mjs

import { resolve } from 'path';
import { CONFIG }  from '../../../config/default.mjs';
import * as BackupService from '../services/backup.service.mjs';

// ── Liệt kê danh sách backup ────────────────────────────────────
export async function listBackups(req, res) {
  try {
    const backups = await BackupService.listBackups();
    res.json({ success: true, backups });
  } catch (e) {
    console.error('[BackupController] listBackups:', e);
    res.status(500).json({ error: e.message });
  }
}

// ── Tạo backup từ profile ID ─────────────────────────────────────
// POST /api/backup/create   body: { id }
export async function createBackup(req, res) {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'Thiếu profile id' });
    const result = await BackupService.backupProfile(id);
    res.json({ success: true, ...result });
  } catch (e) {
    console.error('[BackupController] createBackup:', e);
    res.status(500).json({ error: e.message });
  }
}

// ── Restore backup theo tên file zip ────────────────────────────
// POST /api/backup/restore/:name
export async function restoreBackup(req, res, io) {
  try {
    const { name } = req.params;
    if (!name) return res.status(400).json({ error: 'Thiếu tên backup' });

    // Bảo vệ path traversal
    if (name.includes('..') || name.includes('/') || name.includes('\\')) {
      return res.status(400).json({ error: 'Tên backup không hợp lệ' });
    }

    const zipPath = resolve(CONFIG.BACKUP_DIR, name);
    console.log(`[BackupController] restoreBackup: ${zipPath}`);

    const profile = await BackupService.restoreProfile(zipPath);

    // Notify clients qua Socket.IO
    if (io) io.emit('profile:created', profile);

    res.json({ success: true, profile });
  } catch (e) {
    console.error('[BackupController] restoreBackup ERROR:', e);
    res.status(500).json({ error: e.message });
  }
}

// ── Xóa backup ──────────────────────────────────────────────────
export async function deleteBackup(req, res) {
  try {
    await BackupService.deleteBackup(req.params.name);
    res.json({ success: true });
  } catch (e) {
    console.error('[BackupController] deleteBackup:', e);
    res.status(500).json({ error: e.message });
  }
}

// ── Download backup ─────────────────────────────────────────────
export function downloadBackup(req, res) {
  const filePath = resolve(CONFIG.BACKUP_DIR, req.params.name);
  res.download(filePath, req.params.name, (err) => {
    if (err) {
      console.error('[BackupController] downloadBackup:', err);
      if (!res.headersSent) res.status(500).json({ error: 'Không thể tải file' });
    }
  });
}
