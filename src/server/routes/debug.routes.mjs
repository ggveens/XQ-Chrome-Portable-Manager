/**
 * debug.routes.mjs — Debug & Health Check endpoints
 *
 * GET /api/debug/status
 *   → Trả về trạng thái tổng hợp: profiles trong DB vs processes đang thực sự chạy
 *   → Dùng để chẩn đoán bug "bị treo isRunning" hoặc "profile không mở được"
 *
 * POST /api/debug/reset-running
 *   → Force reset isRunning=false cho tất cả profiles trong DB
 *   → Dùng khi DB bị stuck mà không muốn restart server
 *
 * Chỉ cho phép khi NODE_ENV !== 'production' hoặc có session auth
 */

import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware.mjs';
import { getAllProfiles, resetAllRunningStates } from '../services/profile.service.mjs';
import { getRunningList, getRunningCount } from '../services/chrome.service.mjs';
import { CONFIG } from '../../../config/default.mjs';

export const mountPath  = '/api/debug';
export const mountOrder = 99;

export function debugRouter(io) {
  const router = Router();

  // ── GET /api/debug/status ─────────────────────────────────────────
  router.get('/status', requireAuth, async (req, res) => {
    try {
      const profiles     = await getAllProfiles();
      const runningInMem = getRunningList();   // processes thực sự đang chạy trong RAM
      const runningInDB  = profiles.filter(p => p.isRunning);

      // So sánh: có mismatch không?
      const memIds = new Set(runningInMem.map(p => p.profileId));
      const dbIds  = new Set(runningInDB.map(p => p.id));

      const stuckInDB   = [...dbIds].filter(id => !memIds.has(id));   // DB=true nhưng không có process
      const missingInDB = [...memIds].filter(id => !dbIds.has(id));   // có process nhưng DB=false

      const status = {
        ok: stuckInDB.length === 0 && missingInDB.length === 0,
        server: {
          nodeEnv:    CONFIG.NODE_ENV,
          chromeBin:  CONFIG.CHROME_BIN,
          profilesDir: CONFIG.PROFILES_DIR,
          timestamp:  new Date().toISOString(),
        },
        memory: {
          runningCount: getRunningCount(),
          processes:    runningInMem,
        },
        database: {
          totalProfiles:  profiles.length,
          runningInDB:    runningInDB.map(p => ({ id: p.id, name: p.name })),
        },
        mismatch: {
          stuckInDB:    stuckInDB,    // cần reset
          missingInDB:  missingInDB,  // không thường xảy ra
        },
      };

      if (!status.ok) {
        console.warn(`[debug.routes] ⚠️  Mismatch phát hiện! stuckInDB=${stuckInDB} missingInDB=${missingInDB}`);
      }

      res.json({ success: true, status });
    } catch (e) {
      console.error('[debug.routes] status error:', e);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // ── POST /api/debug/reset-running ────────────────────────────────
  router.post('/reset-running', requireAuth, async (req, res) => {
    try {
      console.log('[debug.routes] → Manual reset-running triggered');
      const count = await resetAllRunningStates();
      if (io) io.emit('debug:reset-running', { count, ts: new Date().toISOString() });
      res.json({ success: true, message: `Đã reset ${count} profile(s) về isRunning=false`, count });
    } catch (e) {
      console.error('[debug.routes] reset-running error:', e);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  return router;
}
