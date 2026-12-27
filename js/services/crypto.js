/**
 * js/services/crypto.js
 * Enkripsi dan dekripsi file backup memakai Web Crypto API.
 *
 * Skema:
 * - Kunci diturunkan dari password dengan PBKDF2-SHA256, 310.000 iterasi.
 * - Enkripsi AES-GCM 256 bit. IV acak 12 byte untuk setiap file.
 * - Checksum SHA-256 atas data asli untuk memeriksa keutuhan.
 *
 * Tidak ada kunci yang disimpan. Password salah akan gagal saat dekripsi
 * (AES-GCM mengembalikan error autentikasi).
 */

const KDF_ITERATIONS = 310000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Apakah Web Crypto tersedia. */
export function isCryptoSupported() {
  return Boolean(globalThis.crypto?.subtle);
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(password, salt, iterations) {
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** SHA-256 dalam bentuk hex. */
export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Enkripsi objek menjadi berkas backup terenkripsi.
 * @returns {Promise<{meta: object, payload: string}>}
 */
export async function encryptJson(value, password) {
  if (!isCryptoSupported()) throw new Error('Browser ini tidak mendukung Web Crypto.');
  if (!password || password.length < 8) throw new Error('Password minimal 8 karakter.');

  const plaintext = JSON.stringify(value);
  const checksum = await sha256Hex(plaintext);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt, KDF_ITERATIONS);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plaintext));

  return {
    meta: {
      app: 'smic',
      encrypted: true,
      algorithm: 'AES-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: KDF_ITERATIONS,
      salt: toBase64(salt),
      iv: toBase64(iv),
      checksum,
      createdAt: new Date().toISOString(),
    },
    payload: toBase64(cipher),
  };
}

/**
 * Dekripsi berkas backup. Melempar error bila password salah atau file rusak.
 */
export async function decryptJson(file, password) {
  if (!isCryptoSupported()) throw new Error('Browser ini tidak mendukung Web Crypto.');
  const { meta, payload } = file || {};
  if (!meta?.encrypted || !payload) throw new Error('File ini bukan backup terenkripsi.');

  let buffer;
  try {
    buffer = fromBase64(payload);
  } catch (error) {
    throw new Error('Isi file rusak: payload tidak dapat dibaca.');
  }

  const salt = fromBase64(meta.salt);
  const iv = fromBase64(meta.iv);
  const key = await deriveKey(password, salt, meta.iterations || KDF_ITERATIONS);

  let plaintextBuffer;
  try {
    plaintextBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, buffer);
  } catch (error) {
    throw new Error('Password salah atau file sudah diubah.');
  }

  const plaintext = decoder.decode(plaintextBuffer);
  const checksum = await sha256Hex(plaintext);
  if (meta.checksum && checksum !== meta.checksum) {
    throw new Error('Checksum tidak cocok. File mungkin rusak.');
  }

  try {
    return JSON.parse(plaintext);
  } catch (error) {
    throw new Error('Isi backup bukan JSON yang valid.');
  }
}
