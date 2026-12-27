/**
 * js/core/store.js
 * State global sederhana: satu objek, fungsi setState, dan pendengar perubahan.
 *
 * Dipakai untuk keadaan lintas halaman (rute aktif, status koneksi, status
 * database). Data besar TIDAK disimpan di sini; data besar dibaca dari
 * IndexedDB lewat repo saat dibutuhkan.
 */

/** Buat store baru. */
export function createStore(initialState = {}) {
  let state = { ...initialState };
  const listeners = new Set();

  return {
    getState() {
      return state;
    },

    /**
     * Ubah state. `patch` boleh objek atau fungsi (state) => patch.
     * Pendengar dipanggil setelah state diperbarui.
     */
    setState(patch, reason = null) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      if (!next) return state;
      state = { ...state, ...next };
      listeners.forEach((listener) => {
        try {
          listener(state, reason);
        } catch (error) {
          console.error('[store] Pendengar gagal:', error);
        }
      });
      return state;
    },

    /** Berlangganan perubahan. Mengembalikan fungsi untuk berhenti. */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    reset(next = {}) {
      state = { ...next };
      listeners.forEach((listener) => listener(state, 'reset'));
    },
  };
}

/** Store aplikasi. Hanya keadaan kecil dan cepat berubah. */
export const appStore = createStore({
  route: null,
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  dbReady: false,
  dbError: null,
  alertCount: 0,
});
