import * as ProfileService from '../services/profile.service.mjs';
import * as BackupService  from '../services/backup.service.mjs';

// ── Danh sách ─────────────────────────────────────────────────
export async function listProfiles(req, res) {
  try {
    const { search, group, sort } = req.query;
    let profiles = await ProfileService.getAllProfiles();

    if (search) profiles = profiles.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
    if (group && group !== 'all') profiles = profiles.filter(p => p.group === group);

    if (sort === 'name')   profiles.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'date')   profiles.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    else if (sort === 'opened') profiles.sort((a, b) => new Date(b.lastOpenedAt || 0) - new Date(a.lastOpenedAt || 0));

    res.json({ success: true, profiles });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Thống kê ──────────────────────────────────────────────────
export async function getStatistics(req, res) {
  try {
    const stats = await ProfileService.getStats();
    res.json({ success: true, stats });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Tạo mới ───────────────────────────────────────────────────
export async function createProfile(req, res, io) {
  try {
    const profile = await ProfileService.createProfile(req.body);
    io.emit('profile:created', profile);
    res.json({ success: true, profile });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Cập nhật ──────────────────────────────────────────────────
export async function updateProfile(req, res, io) {
  try {
    const { id, ...updates } = req.body;
    const profile = await ProfileService.updateProfile(id, updates);
    io.emit('profile:updated', profile);
    res.json({ success: true, profile });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Xóa ───────────────────────────────────────────────────────
export async function deleteProfile(req, res, io) {
  try {
    const { id } = req.body;
    await ProfileService.deleteProfile(id);
    io.emit('profile:deleted', { id });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Clone ─────────────────────────────────────────────────────
export async function cloneProfile(req, res, io) {
  try {
    const { id } = req.body;
    const clone = await ProfileService.cloneProfile(id);
    io.emit('profile:created', clone);
    res.json({ success: true, profile: clone });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Backup ────────────────────────────────────────────────────
export async function backupProfile(req, res) {
  try {
    const { id } = req.body;
    const result = await BackupService.backupProfile(id);
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Export ────────────────────────────────────────────────────
export async function exportProfile(req, res) {
  try {
    const { id } = req.body;
    const result = await BackupService.exportProfile(id);
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── Import / Restore ──────────────────────────────────────────
export async function importProfile(req, res, io) {
  try {
    if (!req.file) return res.status(400).json({ error: 'Không có file được upload' });
    const profile = await BackupService.restoreProfile(req.file.path);
    io.emit('profile:created', profile);
    res.json({ success: true, profile });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
