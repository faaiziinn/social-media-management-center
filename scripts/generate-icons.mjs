/**
 * scripts/generate-icons.mjs
 * Membuat ikon PWA tanpa dependensi eksternal (Node zlib + PNG encoder kecil).
 *
 * Jalankan: node scripts/generate-icons.mjs
 * Output  : assets/icons/icon-{48,72,96,128,144,192,256,384,512}.png,
 *           assets/icons/maskable-512.png, assets/icons/apple-touch-icon.png
 */

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'assets', 'icons');

const SIZE = 512;

/* ---------------------------------------------------------------- warna */

const BG = [11, 18, 32];          // midnight #0B1220
const ACCENT_A = [34, 211, 238];  // cyan
const ACCENT_B = [52, 211, 153];  // emerald

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [
  Math.round(lerp(c1[0], c2[0], t)),
  Math.round(lerp(c1[1], c2[1], t)),
  Math.round(lerp(c1[2], c2[2], t)),
];

/* ------------------------------------------------------- bentuk bantuan */

/** Apakah titik (x, y) berada di dalam rounded rect. R dalam piksel. */
function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r + 1e-6;
}

/**
 * Gambar ikon pada kanvas RGBA berukuran `n` x `n`.
 * `maskable` = true -> latar penuh (bleed), glif lebih kecil agar aman di dalam safe zone.
 */
function renderIcon(n, maskable = false) {
  const buf = Buffer.alloc(n * n * 4);
  // Maskable: latar harus penuh (bleed) sampai tepi kanvas. Glif tetap di dalam safe zone.
  const pad = 0;
  const radius = maskable ? 0 : n * 0.22;

  // Geometri glif: tiga batang naik, diselaraskan ke bawah, plus garis dasar.
  const glyphW = n * (maskable ? 0.44 : 0.56);
  const glyphX = (n - glyphW) / 2;
  const baseY = n * (maskable ? 0.66 : 0.68);
  const barW = glyphW * 0.24;
  const gap = glyphW * 0.14;
  const heights = [0.30, 0.46, 0.62].map((h) => n * h * (maskable ? 0.82 : 1));
  const barR = barW * 0.35;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      let r = 0, g = 0, b = 0, a = 0;

      // Latar (opsional membulat)
      if (inRoundRect(x, y, pad, pad, n - pad, n - pad, radius)) {
        r = BG[0]; g = BG[1]; b = BG[2]; a = 255;
      }

      // Batang glif
      for (let k = 0; k < 3; k++) {
        const bx0 = glyphX + k * (barW + gap);
        const bx1 = bx0 + barW;
        const top = baseY - heights[k];
        if (inRoundRect(x, y, bx0, top, bx1, baseY, barR)) {
          const t = k / 2;                        // gradasi per batang
          const [cr, cg, cb] = mix(ACCENT_A, ACCENT_B, t);
          r = cr; g = cg; b = cb; a = 255;
        }
      }

      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = a;
    }
  }
  return buf;
}

/* --------------------------------------------------- downsample (anti-alias) */

function downsample(src, srcN, dstN) {
  const factor = srcN / dstN;
  const out = Buffer.alloc(dstN * dstN * 4);
  for (let y = 0; y < dstN; y++) {
    for (let x = 0; x < dstN; x++) {
      let r = 0, g = 0, b = 0, a = 0, count = 0;
      const y0 = Math.floor(y * factor);
      const x0 = Math.floor(x * factor);
      for (let sy = y0; sy < y0 + factor; sy++) {
        for (let sx = x0; sx < x0 + factor; sx++) {
          const i = (sy * srcN + sx) * 4;
          const alpha = src[i + 3] / 255;
          r += src[i] * alpha;
          g += src[i + 1] * alpha;
          b += src[i + 2] * alpha;
          a += src[i + 3];
          count++;
        }
      }
      const o = (y * dstN + x) * 4;
      const avgA = a / count;
      const weight = avgA > 0 ? avgA / 255 : 1;
      out[o] = Math.min(255, Math.round(r / count / weight));
      out[o + 1] = Math.min(255, Math.round(g / count / weight));
      out[o + 2] = Math.min(255, Math.round(b / count / weight));
      out[o + 3] = Math.round(avgA);
    }
  }
  return out;
}

/* --------------------------------------------------------- PNG encoder */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(rgba, n) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(n, 0);
  ihdr.writeUInt32BE(n, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // RGBA
  const raw = Buffer.alloc((n * 4 + 1) * n);
  for (let y = 0; y < n; y++) {
    raw[y * (n * 4 + 1)] = 0; // filter none
    rgba.copy(raw, y * (n * 4 + 1) + 1, y * n * 4, (y + 1) * n * 4);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------------------------------------------ main */

mkdirSync(OUT_DIR, { recursive: true });

const SRC_N = SIZE * 4;
const standard = renderIcon(SRC_N, false);
const maskable = renderIcon(SRC_N, true);

const sizes = [48, 72, 96, 128, 144, 180, 192, 256, 384, 512];
for (const size of sizes) {
  const png = encodePNG(downsample(standard, SRC_N, size), size);
  const name = size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`;
  writeFileSync(join(OUT_DIR, name), png);
  console.log(`  ${name}  ${size}x${size}  ${(png.length / 1024).toFixed(1)} KB`);
}

const maskablePng = encodePNG(downsample(maskable, SRC_N, 512), 512);
writeFileSync(join(OUT_DIR, 'maskable-512.png'), maskablePng);
console.log(`  maskable-512.png  512x512  ${(maskablePng.length / 1024).toFixed(1)} KB`);
console.log('Ikon selesai dibuat.');
