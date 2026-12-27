/**
 * js/modules/uikit.js
 * Halaman contoh komponen. Berfungsi sebagai uji visual dan uji perilaku:
 * toast, modal, konfirmasi, dropdown, dan isi daftar platform.
 * Data di halaman ini adalah contoh, bukan data aplikasi.
 */

import { PLATFORMS } from '../../config/platforms.js';
import { toast, openModal, confirmDialog, initDropdowns } from '../ui/components.js';

function initToasts() {
  document.querySelectorAll('[data-toast]').forEach((button) => {
    button.addEventListener('click', () => {
      const type = button.dataset.toast;
      const messages = {
        ok: ['Data contoh berhasil disimpan.', { type: 'ok', title: 'Berhasil' }],
        warn: ['Kuota penyimpanan hampir penuh.', { type: 'warn', title: 'Perhatian', duration: 6000 }],
        error: ['Koneksi ke layanan gagal. Coba lagi.', { type: 'error', title: 'Gagal' }],
      };
      const [message, options] = messages[type] || ['Pesan contoh.', { type: 'info' }];
      toast(message, options);
    });
  });
}

function initModals() {
  document.getElementById('open-modal')?.addEventListener('click', async () => {
    const ok = await openModal({
      title: 'Contoh modal',
      body: 'Isi modal dapat berupa teks atau elemen. Tekan Escape atau tombol Batal untuk menutup.',
      confirmText: 'Mengerti',
      cancelText: 'Tutup',
    });
    if (ok) toast('Tombol utama ditekan.', { type: 'ok' });
  });

  document.getElementById('open-confirm')?.addEventListener('click', async () => {
    const ok = await confirmDialog('Contoh tindakan yang tidak dapat dibatalkan.', {
      title: 'Hapus item ini?',
      confirmText: 'Hapus',
      danger: true,
    });
    toast(ok ? 'Pengguna menyetujui.' : 'Pengguna membatalkan.', { type: ok ? 'ok' : 'info' });
  });
}

function fillPlatformSelect() {
  const select = document.getElementById('platform-select');
  if (!select) return;
  select.replaceChildren(
    new Option('Pilih platform…', ''),
    ...PLATFORMS.map((platform) => new Option(platform.name, platform.id))
  );
}

export function initUiKit() {
  initToasts();
  initModals();
  initDropdowns();
  fillPlatformSelect();
}
