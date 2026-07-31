/**
 * app.mjs — Entry point
 *
 * Quy tắc import bắt buộc:
 *   env.config.mjs PHẢI được import ĐẦU TIÊN trước bất kỳ module nào
 *   sử dụng CONFIG — vì nó load .env vào process.env.
 */

// ① Load biến môi trường TRƯỚC TIÊN (parse .env → process.env)
import './src/server/config/env.config.mjs';

// ② Sau đó mới import CONFIG và server
import { CONFIG } from './config/default.mjs';
import { createServer } from './src/server/server.mjs';

const { server } = await createServer();

server.listen(CONFIG.PORT, () => {
  console.log(`\n🚀 XQ Chrome Portable Manager`);
  console.log(`📡 Dashboard: ${CONFIG.APP_DOMAIN}`);
  console.log(`🌍 Môi trường: ${CONFIG.NODE_ENV}`);
  console.log(`💾 Data dir:  ${CONFIG.DATA_DIR}`);
  console.log(`🔐 Bảo mật: bcrypt (${CONFIG.BCRYPT_ROUNDS} rounds) + pepper\n`);
});
