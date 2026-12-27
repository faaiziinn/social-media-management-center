#!/usr/bin/env node
/**
 * scripts/build.mjs
 * Siapkan folder dist/ untuk deploy statis (GitHub Pages).
 */
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve(process.cwd());
const dist = resolve(root, 'dist');
const SKIP = new Set(['.git', 'node_modules', 'dist', 'shots', 'scripts']);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const entry of readdirSync(root)) {
  if (SKIP.has(entry)) continue;
  if (entry.startsWith('.') && entry !== '.github') continue;
  cpSync(join(root, entry), join(dist, entry), { recursive: true });
}
// salin .github/workflows agar Pages tetap bisa jalan dari dist? Tidak perlu;
// tapi simpan .nojekyll.
writeFileSync(join(dist, '.nojekyll'), '');

const stamp = new Date().toISOString();
const configPath = resolve(dist, 'config/app-config.js');
let config = readFileSync(configPath, 'utf8');
config = config.replace(/createdAt: null,/, `createdAt: '${stamp}',`);
writeFileSync(configPath, config);

console.log(`Build selesai: ${dist}`);
console.log(`Waktu build: ${stamp}`);
console.log('Jalankan "SMIC_HTML_PASSWORD=... npm run encrypt" bila ingin mengenkripsi index.html.');
