import fs from 'fs/promises';
import { resolve } from 'path';

/**
 * Tính dung lượng thực tế của 1 thư mục (đệ quy).
 */
export async function getDirSize(dir) {
  let total = 0;
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) {
        total += await getDirSize(full);
      } else {
        const stat = await fs.stat(full);
        total += stat.size;
      }
    }
  } catch { /* ignore */ }
  return total;
}

/**
 * Copy toàn bộ thư mục (đệ quy).
 */
export async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath  = resolve(src,  entry.name);
    const destPath = resolve(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}
