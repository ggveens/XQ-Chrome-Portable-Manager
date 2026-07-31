/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║          SMART AUTO-LOADER — Routes Registry                ║
 * ╠══════════════════════════════════════════════════════════════╣
 * ║  Tự động quét toàn bộ file *.routes.mjs trong thư mục này  ║
 * ║  và mount vào Express — KHÔNG cần import thủ công.          ║
 * ║                                                              ║
 * ║  Cách thêm route mới:                                        ║
 * ║    1. Tạo file: src/server/routes/xxx.routes.mjs            ║
 * ║    2. Export 3 thứ trong file đó:                           ║
 * ║       • export const mountPath  = '/api/xxx';               ║
 * ║       • export const mountOrder = 60;   // thứ tự ưu tiên  ║
 * ║       • export function xxxRouter(io) { ... }               ║
 * ║    3. Xong — server tự nhận khi khởi động lại.             ║
 * ╚══════════════════════════════════════════════════════════════╝
 */

import { readdir } from 'fs/promises';
import { resolve, dirname, basename } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Quy ước tên hàm router từ tên file ──────────────────────
// Vd: "profile.routes.mjs" → "profileRouter"
//     "auth.routes.mjs"    → "authRouter"
function inferRouterFnName(filename) {
  const stem = basename(filename, '.routes.mjs');        // "profile"
  return stem + 'Router';                                 // "profileRouter"
}

// ── Core: tự động load tất cả *.routes.mjs ──────────────────
export async function registerRoutes(app, io) {
  const routesDir = __dirname;

  // 1. Đọc danh sách file trong thư mục routes/
  const allFiles = await readdir(routesDir);
  const routeFiles = allFiles.filter(
    f => f.endsWith('.routes.mjs')                        // chỉ lấy *.routes.mjs
  );

  if (routeFiles.length === 0) {
    console.warn('⚠️  [Router] Không tìm thấy file *.routes.mjs nào!');
    return;
  }

  // 2. Dynamic import từng file, thu thập metadata
  const modules = [];
  for (const file of routeFiles) {
    const filePath = pathToFileURL(resolve(routesDir, file)).href;
    try {
      const mod = await import(filePath);

      // Validate: file phải export mountPath + ít nhất 1 hàm *Router
      if (!mod.mountPath) {
        console.warn(`⚠️  [Router] ${file}: thiếu export "mountPath" — bỏ qua.`);
        continue;
      }

      const routerFnName = inferRouterFnName(file);
      const routerFn = mod[routerFnName];
      if (typeof routerFn !== 'function') {
        console.warn(`⚠️  [Router] ${file}: không tìm thấy function "${routerFnName}" — bỏ qua.`);
        continue;
      }

      modules.push({
        file,
        mountPath:  mod.mountPath,
        mountOrder: mod.mountOrder ?? 99,   // default order nếu không khai báo
        routerFn,
      });
    } catch (err) {
      console.error(`❌  [Router] Lỗi khi load ${file}:`, err.message);
    }
  }

  // 3. Sắp xếp theo mountOrder (nhỏ trước)
  modules.sort((a, b) => a.mountOrder - b.mountOrder);

  // 4. Mount vào Express
  for (const { file, mountPath, routerFn } of modules) {
    app.use(mountPath, routerFn(io));
    console.log(`✅  [Router] Mounted: ${file.padEnd(28)} → ${mountPath}`);
  }

  console.log(`\n📋 [Router] Tổng cộng ${modules.length} route module đã được đăng ký.\n`);
}
