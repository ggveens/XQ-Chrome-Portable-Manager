/**
 * share.controller.mjs — Controller xử lý Share Workspace
 *
 * Admin endpoints:
 *   POST /api/share/create      — Tạo share code
 *   GET  /api/share/list        — Danh sách share codes
 *   POST /api/share/revoke      — Thu hồi share code
 *   DELETE /api/share/:shareId  — Xóa share code
 *   GET  /api/share/sessions    — Danh sách sessions đang chạy
 *   POST /api/share/session/close — Admin đóng session
 *   POST /api/share/cleanup     — Dọn dẹp sessions cũ
 *
 * Public endpoints (học sinh — không cần auth):
 *   GET  /share                 — Trang nhập code
 *   POST /api/share/validate    — Kiểm tra code
 *   POST /api/share/join        — Tham gia workspace (clone + tạo session)
 *   POST /api/share/launch/:id  — Mở Chrome
 *   POST /api/share/close/:id   — Đóng session
 *   GET  /api/share/session/:id — Trạng thái session
 */

import * as ShareService from '../services/share.service.mjs';

// ── Admin: tạo share code ─────────────────────────────────────────────
export async function createShareCode(req, res) {
  try {
    const { profileId, maxJoins = 0, ttlMinutes = 60, permissions = {} } = req.body;
    if (!profileId) return res.status(400).json({ error: 'Thiếu profileId' });

    const share = await ShareService.createShareCode({ profileId, maxJoins, ttlMinutes, permissions });
    res.json({ success: true, share });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: danh sách shares ───────────────────────────────────────────
export async function listShares(req, res) {
  try {
    const shares = await ShareService.getAllShares();
    res.json({ success: true, shares });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: thu hồi share code ─────────────────────────────────────────
export async function revokeShare(req, res) {
  try {
    const { shareId } = req.body;
    if (!shareId) return res.status(400).json({ error: 'Thiếu shareId' });
    const share = await ShareService.revokeShareCode(shareId);
    res.json({ success: true, share });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: xóa share code ─────────────────────────────────────────────
export async function deleteShare(req, res) {
  try {
    const { shareId } = req.params;
    await ShareService.deleteShareCode(shareId);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: danh sách sessions ─────────────────────────────────────────
export async function listSessions(req, res) {
  try {
    const sessions = await ShareService.getAllSessions();
    res.json({ success: true, sessions });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: đóng session từ server ─────────────────────────────────────
export async function adminCloseSession(req, res, io) {
  try {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: 'Thiếu sessionId' });
    const result = await ShareService.closeShareSession(sessionId, io);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: cleanup sessions đã đóng ──────────────────────────────────
export async function cleanupSessions(req, res) {
  try {
    const result = await ShareService.cleanupClosedSessions();
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Public: validate code ─────────────────────────────────────────────
export async function validateCode(req, res) {
  try {
    const { code } = req.body;
    if (!code || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ valid: false, error: 'Mã phải là 6 chữ số' });
    }
    const result = await ShareService.validateShareCode(code);
    res.json(result);
  } catch (e) {
    res.status(500).json({ valid: false, error: e.message });
  }
}

// ── Public: tham gia workspace ────────────────────────────────────────
export async function joinWorkspace(req, res, io) {
  try {
    const { code, clientName } = req.body;
    if (!code || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Mã không hợp lệ' });
    }

    const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim()
                  || req.socket.remoteAddress
                  || 'unknown';

    const session = await ShareService.joinWorkspace({ code, clientIp, clientName }, io);
    res.json({ success: true, session });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Public: launch Chrome ─────────────────────────────────────────────
export async function launchSession(req, res, io) {
  try {
    const { sessionId } = req.params;
    const result = await ShareService.launchShareSession(sessionId, io);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Public: đóng session (học sinh tự đóng) ───────────────────────────
export async function closeSession(req, res, io) {
  try {
    const { sessionId } = req.params;
    const result = await ShareService.closeShareSession(sessionId, io);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Public: lấy trạng thái session ───────────────────────────────────
export async function getSessionStatus(req, res) {
  try {
    const { sessionId } = req.params;
    const session = await ShareService.getSession(sessionId);
    if (!session) return res.status(404).json({ error: 'Session không tồn tại' });
    res.json({ success: true, session });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Admin: làm sạch toàn bộ dự án (khởi động mới) ───────────────────
export async function cleanupProject(req, res) {
  try {
    const stats = await ShareService.cleanupProject();
    res.json({ success: true, stats });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Public: render trang /share ───────────────────────────────────────
export function renderSharePage(req, res) {
  res.render('share/index', {
    title: 'XQ Chrome — Tham gia Workspace',
    layout: 'layouts/share',
  });
}
