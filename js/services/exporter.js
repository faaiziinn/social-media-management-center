/**
 * js/services/exporter.js
 * Simpan berkas ke perangkat dan ubah data tabel menjadi CSV.
 *
 * Dipakai oleh backup (JSON) dan laporan (CSV).
 */

/** Simpan isi berkas lewat unduhan browser. Mengembalikan ukuran berkas. */
export function saveFile(content, filename, mime = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return blob.size;
}

/** Escape satu nilai CSV: kutip bila mengandung koma, kutip, atau baris baru. */
function escapeCsv(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\n\r;]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/**
 * Ubah baris data menjadi CSV.
 * @param {Array<{key: string, label: string}>} columns
 * @param {Array<Record<string, any>>} rows
 */
export function toCsv(columns, rows) {
  const header = columns.map((column) => escapeCsv(column.label)).join(',');
  const body = rows.map((row) => columns.map((column) => escapeCsv(row[column.key])).join(','));
  // BOM agar Excel membaca UTF-8 dengan benar.
  return `\uFEFF${[header, ...body].join('\r\n')}`;
}

/** Unduh CSV. */
export function downloadCsv(filename, columns, rows) {
  return saveFile(toCsv(columns, rows), filename, 'text/csv;charset=utf-8');
}
