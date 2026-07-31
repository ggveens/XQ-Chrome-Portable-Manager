#!/usr/bin/env node
/**
 * XQ Chrome Portable Launcher
 * Sử dụng: node launcher/launcher.mjs <profile_id>
 * Hoặc để tạo Desktop shortcut: node launcher/launcher.mjs --shortcut <profile_id>
 */

import { spawn } from 'child_process';
import fs from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { homedir } from 'os';

const __dirname  = dirname(fileURLToPath(import.meta.url));
const ROOT       = resolve(__dirname, '..');
const DB_FILE    = resolve(ROOT, 'data', 'profiles.json');   // ← data/
const CHROME_BIN = process.env.CHROME_BIN || 'google-chrome';

async function readProfiles() {
  const raw = await fs.readFile(DB_FILE, 'utf-8');
  return JSON.parse(raw).profiles || [];
}

async function launchByID(id) {
  const profiles = await readProfiles();
  const profile  = profiles.find(p => p.id === id);
  if (!profile) {
    console.error(`❌ Profile không tồn tại: ${id}`);
    process.exit(1);
  }

  await fs.mkdir(profile.path, { recursive: true });

  console.log(`🌐 Mở Chrome: ${profile.name}`);
  console.log(`📁 Profile: ${profile.path}`);

  const chrome = spawn(CHROME_BIN, [
    `--user-data-dir=${profile.path}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--window-title=XQ | ${profile.name}`,
  ], { detached: true, stdio: 'ignore' });

  chrome.unref();
  console.log(`✅ PID: ${chrome.pid}`);
}

async function createShortcut(id) {
  const profiles = await readProfiles();
  const profile  = profiles.find(p => p.id === id);
  if (!profile) {
    console.error(`❌ Profile không tồn tại: ${id}`);
    process.exit(1);
  }

  const desktopDir   = resolve(homedir(), 'Desktop');
  const shortcutPath = resolve(desktopDir, `XQ-${profile.name}.desktop`);

  const content = `[Desktop Entry]
Version=1.0
Type=Application
Name=XQ | ${profile.name}
Comment=Chrome Profile: ${profile.name}
Exec=${CHROME_BIN} --user-data-dir=${profile.path} --no-first-run
Icon=google-chrome
Terminal=false
Categories=Network;WebBrowser;
`;

  await fs.mkdir(desktopDir, { recursive: true });
  await fs.writeFile(shortcutPath, content);
  await fs.chmod(shortcutPath, '755');

  console.log(`✅ Đã tạo shortcut: ${shortcutPath}`);
}

// ─── CLI ─────────────────────────────────────────────
const args = process.argv.slice(2);

if (args[0] === '--shortcut' && args[1]) {
  await createShortcut(args[1]);
} else if (args[0]) {
  await launchByID(args[0]);
} else {
  const profiles = await readProfiles();
  console.log('\n🌐 XQ Chrome Portable Manager - Launcher');
  console.log('─'.repeat(50));
  if (profiles.length === 0) {
    console.log('Chưa có profile nào.');
  } else {
    profiles.forEach((p) => {
      const status = p.isRunning ? '🟢' : '⚫';
      console.log(`${status} [${p.id}] ${p.avatar} ${p.name} (${p.group})`);
    });
    console.log('\nSử dụng: node launcher/launcher.mjs <profile_id>');
    console.log('Shortcut: node launcher/launcher.mjs --shortcut <profile_id>');
  }
}
