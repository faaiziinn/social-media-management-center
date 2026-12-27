#!/usr/bin/env node
/**
 * scripts/encrypt-html.mjs
 * Enkripsi dist/index.html menjadi loader yang meminta kata sandi.
 *
 * Cara kerja:
 * - baca HTML asli
 * - turunkan kunci dari kata sandi dengan PBKDF2-SHA-256 (310.000 iterasi)
 * - enkripsi dengan AES-256-GCM
 * - tulis loader HTML yang mendekripsi di browser
 *
 * Rahasia: kata sandi diambil dari env SMIC_HTML_PASSWORD.
 * Jangan tulis kata sandi ke berkas.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto';

const password = process.env.SMIC_HTML_PASSWORD;
if (!password || password.length < 8) {
  console.error('Set env SMIC_HTML_PASSWORD (min 8 karakter).');
  process.exit(1);
}

const input = process.argv[2] || 'dist/index.html';
const output = process.argv[3] || input;
const html = readFileSync(input, 'utf8');

const salt = randomBytes(16);
const iv = randomBytes(12);
const key = pbkdf2Sync(password, salt, 310000, 32, 'sha256');
const cipher = createCipheriv('aes-256-gcm', key, iv);
const encrypted = Buffer.concat([cipher.update(html, 'utf8'), cipher.final()]);
const tag = cipher.getAuthTag();

const payload = JSON.stringify({
  v: 1,
  alg: 'AES-GCM',
  kdf: 'PBKDF2-SHA-256',
  iterations: 310000,
  salt: salt.toString('base64'),
  iv: iv.toString('base64'),
  tag: tag.toString('base64'),
  data: encrypted.toString('base64'),
});

const loader = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SMIC</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c1118;color:#e8eef8;font:16px/1.5 system-ui,sans-serif}
    .box{width:min(92vw,420px);padding:24px;border:1px solid #263248;border-radius:16px;background:#131a26}
    h1{margin:0 0 8px;font-size:1.3rem}.muted{color:#9aa7bd}
    input,button{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #263248;font:inherit}
    input{margin:14px 0 10px;background:#0c1118;color:#e8eef8}
    button{background:#00c2ff;color:#001018;border:0;font-weight:700;cursor:pointer}
    .err{color:#ff6b6b;min-height:1.2em;margin-top:10px;font-size:.9rem}
  </style>
</head>
<body>
  <main class="box">
    <h1>SMIC</h1>
    <p class="muted">Masukkan kata sandi untuk membuka aplikasi.</p>
    <form id="f">
      <input id="p" type="password" autocomplete="current-password" placeholder="Kata sandi" required>
      <button type="submit">Buka</button>
    </form>
    <p id="e" class="err" role="alert"></p>
  </main>
  <script>
  const payload = ${payload};
  const b64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function decrypt(password) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(payload.salt), iterations: payload.iterations, hash: 'SHA-256' },
      baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
    );
    const data = b64(payload.data);
    const tag = b64(payload.tag);
    const joined = new Uint8Array(data.length + tag.length);
    joined.set(data); joined.set(tag, data.length);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(payload.iv) }, key, joined);
    return new TextDecoder().decode(plain);
  }
  document.getElementById('f').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = document.getElementById('e');
    err.textContent = '';
    try {
      const html = await decrypt(document.getElementById('p').value);
      document.open(); document.write(html); document.close();
    } catch (e) {
      err.textContent = 'Kata sandi salah atau berkas rusak.';
    }
  });
  </script>
</body>
</html>`;

writeFileSync(output, loader);
console.log(`Terenkripsi: ${output}`);
