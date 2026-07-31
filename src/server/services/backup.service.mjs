// src/server/services/backup.service.mjs
/**
 * Backup / Restore / Export / Import service
 *
 * Root-cause fixes:
 *  ① extractZip: unzipper.Extract emit 'finish' (KHÔNG phải 'close')
 *     → dùng 'finish' + fallback timeout để tránh Promise treo mãi → 500
 *  ② restoreProfile: tạo tmpDir → extract → đọc meta → createProfile → moveDir
 *     (move thay vì copy để tránh double I/O với file 83 MB)
 *  ③ resolveProfilePath: luôn tính từ dirName + PROFILES_DIR hiện tại
 *     tránh path tuyệt đối máy cũ lưu trong DB
 */

import fs              from 'fs/promises';
import { createWriteStream, createReadStream, existsSync } from 'fs';
import { resolve, join } from 'path';
import archiver         from 'archiver';
import unzipper         from 'unzipper';
import { CONFIG }       from '../../../config/default.mjs';
import { getProfile, createProfile } from './profile.service.mjs';

// ─────────────────────────────────────────────────────────────
//  Helpers nội bộ
// ─────────────────────────────────────────────────────────────

/** Timestamp dạng 2026-07-29T09-09-28 (dùng trong tên file zip) */
function makeTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

/** Lấy basename của path (cross-platform) */
function pathBasename(p) {
  return p.split(/[\\/]/).pop();
}

/**
 * Resolve đường dẫn thực của profile từ dirName + PROFILES_DIR hiện tại.
 * Tránh lỗi khi profile.path trong DB là path tuyệt đối của máy cũ.
 */
function resolveProfilePath(profile) {
  return profile.dirName
    ? resolve(CONFIG.PROFILES_DIR, profile.dirName)
    : profile.path;
}

/**
 * Tạo tên profile random dạng AlphaFox247
 * → đảm bảo mỗi lần restore là một profile độc lập, không đè tên cũ
 */
function randomProfileName() {
  const adj = ['Alpha','Beta','Delta','Echo','Foxtrot','Gamma','Nova','Omega','Sigma','Zeta'];
  const ani = ['Fox','Bear','Eagle','Tiger','Wolf','Hawk','Lion','Panda','Shark','Lynx'];
  const a = adj[Math.floor(Math.random() * adj.length)];
  const b = ani[Math.floor(Math.random() * ani.length)];
  const n = String(Math.floor(Math.random() * 900) + 100);
  return `${a}${b}${n}`;
}

/**
 * Nén thư mục sourceDir thành file zip tại outPath.
 * Nếu có meta object → ghi thêm file _xq_meta.json vào zip.
 */
function zipDirectory(sourceDir, outPath, { meta } = {}) {
  return new Promise((resolve, reject) => {
    const output  = createWriteStream(outPath);
    const archive = archiver('zip', { zlib: { level: 6 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    if (meta) {
      archive.append(JSON.stringify(meta, null, 2), { name: '_xq_meta.json' });
    }
    archive.directory(sourceDir, false);
    archive.finalize();
  });
}

/**
 * Giải nén file zip vào destDir.
 *
 * FIX ①: unzipper.Extract KHÔNG emit 'close' trên WriteStream cấp cao —
 *         nó emit 'finish' trên Writable phía trong.
 *         Dùng unzipper.Open.file() để xử lý từng entry → reliable hơn.
 *         Fallback: nếu Open.file không available → dùng Extract + lắng nghe 'finish'.
 */
async function extractZip(zipFilePath, destDir) {
  await fs.mkdir(destDir, { recursive: true });

  // Phương pháp 1 (ưu tiên): unzipper.Open — parse entries chuẩn xác
  if (unzipper.Open && typeof unzipper.Open.file === 'function') {
    const directory = await unzipper.Open.file(zipFilePath);
    await directory.extract({ path: destDir });
    return;
  }

  // Phương pháp 2 (fallback): Extract stream — lắng nghe 'finish' (KHÔNG phải 'close')
  await new Promise((res, rej) => {
    const TIMEOUT_MS = 5 * 60 * 1000; // 5 phút cho file lớn
    const timer = setTimeout(() => rej(new Error('extractZip timeout sau 5 phút')), TIMEOUT_MS);

    const stream = createReadStream(zipFilePath)
      .pipe(unzipper.Extract({ path: destDir }));

    // unzipper.Extract emit 'finish' khi xong — KHÔNG emit 'close'
    stream.on('finish', () => { clearTimeout(timer); res(); });
    stream.on('close',  () => { clearTimeout(timer); res(); }); // phòng hờ
    stream.on('error',  (err) => { clearTimeout(timer); rej(err); });

    // Đọc và drain mọi data để đảm bảo stream không bị block
    stream.resume();
  });
}

/**
 * Di chuyển toàn bộ nội dung từ srcDir vào destDir (rename nếu cùng filesystem,
 * fallback copy+delete nếu khác filesystem).
 */
async function moveDir(srcDir, destDir) {
  try {
    // Thử rename trước (nhanh, cùng filesystem)
    await fs.rename(srcDir, destDir);
  } catch (e) {
    if (e.code === 'EXDEV') {
      // Khác filesystem → copy rồi xóa
      await copyDir(srcDir, destDir);
      await fs.rm(srcDir, { recursive: true, force: true });
    } else {
      throw e;
    }
  }
}

/** Copy đệ quy toàn bộ srcDir → destDir */
async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = join(src,  entry.name);
    const d = join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

// ─────────────────────────────────────────────────────────────
//  BACKUP
// ─────────────────────────────────────────────────────────────

export async function backupProfile(id) {
  const profile = await getProfile(id);
  if (!profile) throw new Error('Profile không tồn tại');

  const srcPath   = resolveProfilePath(profile);
  const timestamp = makeTimestamp();
  const zipName   = `backup_${profile.dirName}_${timestamp}.zip`;
  const zipPath   = resolve(CONFIG.BACKUP_DIR, zipName);

  await fs.mkdir(CONFIG.BACKUP_DIR, { recursive: true });

  await zipDirectory(srcPath, zipPath, {
    meta: {
      profileName: profile.name,
      group:       profile.group,
      note:        profile.note,
      dirName:     profile.dirName,
      backupDate:  new Date().toISOString(),
    },
  });

  const stat = await fs.stat(zipPath);
  return { zipName, zipPath, size: stat.size };
}

// ─────────────────────────────────────────────────────────────
//  EXPORT
// ─────────────────────────────────────────────────────────────

export async function exportProfile(id, dest) {
  const profile = await getProfile(id);
  if (!profile) throw new Error('Profile không tồn tại');

  const srcPath   = resolveProfilePath(profile);
  const timestamp = makeTimestamp();
  const zipName   = `export_${profile.dirName}_${timestamp}.zip`;
  const outDir    = dest || CONFIG.EXPORT_DIR;
  const zipPath   = resolve(outDir, zipName);

  await fs.mkdir(outDir, { recursive: true });

  await zipDirectory(srcPath, zipPath, {
    meta: {
      profileName: profile.name,
      group:       profile.group,
      note:        profile.note,
      dirName:     profile.dirName,
      exportDate:  new Date().toISOString(),
    },
  });

  const stat = await fs.stat(zipPath);
  return { zipName, zipPath, size: stat.size };
}

// ─────────────────────────────────────────────────────────────
//  RESTORE  (từ backup list hoặc upload file)
// ─────────────────────────────────────────────────────────────

/**
 * Khôi phục dữ liệu từ file zip backup/export.
 *
 * Logic:
 *  1. Extract zip vào tmpDir tạm
 *  2. Đọc metadata _xq_meta.json nếu có
 *  3. createProfile() với tên RANDOM → tạo thư mục profile mới rỗng
 *  4. Move toàn bộ nội dung tmpDir vào profile.path (giữ 100% dữ liệu Chrome)
 *  5. Cleanup tmpDir
 *
 * FIX ②: createProfile() tạo thư mục trước → ta cần xóa thư mục rỗng đó
 *         rồi moveDir(tmpDir → profile.path) để di chuyển dữ liệu Chrome vào.
 */
export async function restoreProfile(zipFilePath) {
  if (!existsSync(zipFilePath)) {
    throw new Error(`File backup không tồn tại: ${zipFilePath}`);
  }

  // Đảm bảo IMPORT_DIR tồn tại
  await fs.mkdir(CONFIG.IMPORT_DIR, { recursive: true });

  const tmpDir = resolve(CONFIG.IMPORT_DIR, `restore_${Date.now()}`);

  try {
    // Bước 1: Extract zip → tmpDir
    console.log(`[Restore] Extract ${pathBasename(zipFilePath)} → ${tmpDir}`);
    await extractZip(zipFilePath, tmpDir);
    console.log(`[Restore] Extract xong`);

    // Bước 2: Đọc metadata
    let meta = {};
    const metaPath = resolve(tmpDir, '_xq_meta.json');
    if (existsSync(metaPath)) {
      try {
        const raw = await fs.readFile(metaPath, 'utf-8');
        meta = JSON.parse(raw);
        // Xóa file meta khỏi tmpDir trước khi copy data Chrome
        await fs.unlink(metaPath);
        console.log(`[Restore] Meta: profileName="${meta.profileName}", group="${meta.group}"`);
      } catch {
        meta = {};
      }
    }

    // Bước 3: Tạo profile mới với tên RANDOM (không đè profile gốc)
    const newName = randomProfileName();
    const profile = await createProfile({
      name:   newName,
      group:  meta.group  || 'Restored',
      note:   meta.note   ? `[Restored] ${meta.note}` : `Restored from ${pathBasename(zipFilePath)}`,
      avatar: '', // createProfile tự pick random avatar
    });
    console.log(`[Restore] Tạo profile mới: id=${profile.id}, name=${newName}, path=${profile.path}`);

    // Bước 4: createProfile() đã tạo thư mục profile.path rỗng
    //         → xóa thư mục rỗng đó → moveDir(tmpDir → profile.path)
    await fs.rm(profile.path, { recursive: true, force: true });
    await moveDir(tmpDir, profile.path);
    console.log(`[Restore] Đã move dữ liệu Chrome vào ${profile.path}`);

    return profile;

  } catch (err) {
    // Cleanup tmpDir nếu lỗi
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    console.error(`[Restore] Lỗi:`, err.message);
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────
//  LIST BACKUPS
// ─────────────────────────────────────────────────────────────

export async function listBackups() {
  try {
    await fs.mkdir(CONFIG.BACKUP_DIR, { recursive: true });
    const files = await fs.readdir(CONFIG.BACKUP_DIR);
    const backups = await Promise.all(
      files
        .filter(f => f.endsWith('.zip'))
        .map(async (f) => {
          const filePath = resolve(CONFIG.BACKUP_DIR, f);
          const stat     = await fs.stat(filePath);
          return {
            name:      f,
            path:      filePath,
            size:      stat.size,
            createdAt: stat.birthtime || stat.mtime,
          };
        })
    );
    // Sắp xếp mới nhất lên đầu
    return backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────
//  DELETE BACKUP
// ─────────────────────────────────────────────────────────────

export async function deleteBackup(name) {
  // Sanitize: chỉ cho phép tên file, không cho path traversal
  if (name.includes('/') || name.includes('\\') || name.includes('..')) {
    throw new Error('Tên backup không hợp lệ');
  }
  const filePath = resolve(CONFIG.BACKUP_DIR, name);
  if (!existsSync(filePath)) throw new Error('Backup không tồn tại');
  await fs.unlink(filePath);
}
