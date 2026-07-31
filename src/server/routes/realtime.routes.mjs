/**
 * ════════════════════════════════════════════════════════════
 *  REALTIME SIDEBAR API ROUTES
 * ════════════════════════════════════════════════════════════
 *  Cung cấp REST API đơn giản để persist:
 *    GET  /api/rt/notes       — lấy danh sách ghi chú
 *    POST /api/rt/notes       — lưu toàn bộ ghi chú (replace)
 *    POST /api/rt/log         — append 1 log entry vào activity_log
 *    GET  /api/rt/session     — lấy session tracker
 *    POST /api/rt/session     — cập nhật session tracker
 *
 *  Dữ liệu lưu tại: data/realtime/*.json
 *
 *  src/server/routes/realtime.routes.mjs
 * ════════════════════════════════════════════════════════════
 */

import { Router }     from 'express';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { resolve, dirname }           from 'path';
import { fileURLToPath }              from 'url';
import { requireAuth }                from '../middlewares/auth.middleware.mjs';

// ── Auto-loader metadata ──────────────────────────────────
export const mountPath  = '/api/rt';
export const mountOrder = 55;

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR  = resolve(__dirname, '../../../data/realtime');

// ── Helpers ───────────────────────────────────────────────
async function ensureDir() {
  await mkdir(DATA_DIR, { recursive: true });
}

async function readJson(filename, fallback = []) {
  try {
    const raw = await readFile(resolve(DATA_DIR, filename), 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeJson(filename, data) {
  await ensureDir();
  await writeFile(
    resolve(DATA_DIR, filename),
    JSON.stringify(data, null, 2),
    'utf-8'
  );
}

// ── Router factory ────────────────────────────────────────
export function realtimeRouter(io) {
  const router = Router();

  // ── GET /api/rt/notes — lấy toàn bộ ghi chú ────────────
  router.get('/notes', requireAuth, async (req, res) => {
    try {
      const notes = await readJson('work_notes.json', []);
      res.json(notes);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── POST /api/rt/notes — lưu toàn bộ ghi chú (replace) ─
  router.post('/notes', requireAuth, async (req, res) => {
    try {
      const notes = Array.isArray(req.body) ? req.body : [];
      // Giới hạn 500 ghi chú gần nhất
      const trimmed = notes.slice(0, 500);
      await writeJson('work_notes.json', trimmed);
      res.json({ ok: true, count: trimmed.length });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── POST /api/rt/log — append log entry ─────────────────
  router.post('/log', requireAuth, async (req, res) => {
    try {
      const { entry } = req.body;
      if (!entry) return res.json({ ok: true }); // bỏ qua nếu rỗng

      const today    = new Date().toISOString().slice(0, 10);
      const filename = `activity_${today}.json`;

      const logs = await readJson(filename, []);
      logs.push({
        ...entry,
        savedAt: new Date().toISOString(),
      });

      // Giữ tối đa 1000 entry mỗi ngày
      const trimmed = logs.slice(-1000);
      await writeJson(filename, trimmed);

      // Cũng cập nhật activity_log.json tổng hợp (200 entry gần nhất)
      const allLogs = await readJson('activity_log.json', []);
      allLogs.push(entry);
      await writeJson('activity_log.json', allLogs.slice(-200));

      res.json({ ok: true });
    } catch (err) {
      // Log API là best-effort, không cần trả lỗi cho client
      res.json({ ok: false, error: err.message });
    }
  });

  // ── GET /api/rt/session — lấy session tracker ───────────
  router.get('/session', requireAuth, async (req, res) => {
    try {
      const data = await readJson('session_tracker.json', { sessions: [] });
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── POST /api/rt/session — cập nhật session ─────────────
  router.post('/session', requireAuth, async (req, res) => {
    try {
      const data = req.body || { sessions: [] };
      await writeJson('session_tracker.json', data);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── GET /api/rt/log/today — lấy log hôm nay ─────────────
  router.get('/log/today', requireAuth, async (req, res) => {
    try {
      const today    = new Date().toISOString().slice(0, 10);
      const filename = `activity_${today}.json`;
      const logs     = await readJson(filename, []);
      res.json(logs);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── GET /api/rt/log/dates — danh sách ngày có log ────────
  // Trả về mảng string date 'YYYY-MM-DD' đã có file, mới nhất trước
  router.get('/log/dates', requireAuth, async (req, res) => {
    try {
      await ensureDir();
      const { readdir } = await import('fs/promises');
      const files = await readdir(DATA_DIR);
      const dates = files
        .filter(f => f.startsWith('activity_') && f.endsWith('.json'))
        .map(f => f.replace('activity_', '').replace('.json', ''))
        .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort()
        .reverse();          // mới nhất trước
      res.json(dates);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ── GET /api/rt/log/:date — lấy log theo ngày cụ thể ─────
  // :date dạng YYYY-MM-DD, vd: /api/rt/log/2026-07-31
  router.get('/log/:date', requireAuth, async (req, res) => {
    try {
      const { date } = req.params;
      // Validate định dạng để tránh path traversal
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: 'Định dạng ngày không hợp lệ (YYYY-MM-DD)' });
      }
      const filename = `activity_${date}.json`;
      const logs     = await readJson(filename, []);
      res.json(logs);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}