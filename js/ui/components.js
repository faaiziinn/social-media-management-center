/**
 * js/ui/components.js
 * Komponen UI yang dibuat lewat JavaScript: toast, modal, dialog konfirmasi,
 * dropdown, dan pembuat elemen untuk keadaan kosong/error/memuat.
 *
 * Semua teks masuk ke DOM dengan textContent, bukan innerHTML,
 * agar isi dari pengguna atau API tidak dapat menyisipkan HTML.
 */

/* ------------------------------------------------------------------ toast */

const MAX_TOASTS = 3;

/**
 * Tampilkan notifikasi singkat.
 * @param {string} message - teks pesan
 * @param {{type?: 'ok'|'warn'|'error'|'info', title?: string, duration?: number}} [options]
 */
export function toast(message, options = {}) {
  const { type = 'info', title = '', duration = 4000 } = options;
  const stack = document.getElementById('toast-stack');
  if (!stack) return;

  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  item.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const mark = document.createElement('span');
  mark.className = 'toast-mark';
  mark.setAttribute('aria-hidden', 'true');

  const textWrap = document.createElement('div');
  if (title) {
    const strong = document.createElement('div');
    strong.className = 'toast-title';
    strong.textContent = title;
    textWrap.appendChild(strong);
  }
  const body = document.createElement('div');
  body.className = title ? 'toast-text' : '';
  body.textContent = message;
  textWrap.appendChild(body);

  const close = document.createElement('button');
  close.className = 'toast-close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Tutup notifikasi');
  close.textContent = '×';

  item.append(mark, textWrap, close);
  stack.appendChild(item);

  const remove = () => {
    item.classList.add('is-leaving');
    item.addEventListener('animationend', () => item.remove(), { once: true });
    // Jaring pengaman bila animasi tidak berjalan (prefers-reduced-motion).
    setTimeout(() => item.remove(), 400);
  };

  close.addEventListener('click', remove);
  if (duration > 0) setTimeout(remove, duration);

  // Batasi jumlah toast agar layar tetap rapi.
  while (stack.children.length > MAX_TOASTS) stack.firstElementChild?.remove();

  return remove;
}

/* ------------------------------------------------------------------ modal */

/**
 * Buka modal. Mengembalikan Promise yang selesai dengan nilai tombol yang dipilih.
 * @param {{title: string, body?: string|Node, confirmText?: string, cancelText?: string, danger?: boolean}} options
 * @returns {Promise<boolean>} true = tombol utama ditekan
 */
export function openModal({ title, body = '', confirmText = 'Simpan', cancelText = 'Batal', danger = false }) {
  const dialog = document.getElementById('modal-root');
  if (!dialog) return Promise.resolve(false);

  dialog.replaceChildren();

  const head = document.createElement('div');
  head.className = 'modal-head';
  const heading = document.createElement('h3');
  heading.id = 'modal-title';
  heading.textContent = title;
  head.appendChild(heading);

  const bodyEl = document.createElement('div');
  bodyEl.className = 'modal-body';
  if (body instanceof Node) bodyEl.appendChild(body);
  else bodyEl.textContent = body;

  const foot = document.createElement('div');
  foot.className = 'modal-foot';
  const cancel = document.createElement('button');
  cancel.className = 'btn btn-ghost';
  cancel.type = 'button';
  cancel.textContent = cancelText;
  const confirm = document.createElement('button');
  confirm.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
  confirm.type = 'button';
  confirm.textContent = confirmText;
  foot.append(cancel, confirm);

  dialog.append(head, bodyEl, foot);

  return new Promise((resolve) => {
    let result = false;

    const finish = (value) => {
      result = value;
      close();
    };

    const onCancelEvent = (event) => {
      event.preventDefault();
      finish(false);
    };

    function close() {
      dialog.removeEventListener('cancel', onCancelEvent);
      dialog.close();
      resolve(result);
    }

    dialog.addEventListener('cancel', onCancelEvent);
    cancel.addEventListener('click', () => finish(false));
    confirm.addEventListener('click', () => finish(true));

    dialog.showModal();
    confirm.focus();
  });
}

/**
 * Modal dengan formulir. Modal tetap terbuka bila `onSubmit` melempar error.
 * @param {{title: string, body: Node, confirmText?: string, cancelText?: string,
 *   danger?: boolean, onSubmit?: () => Promise<void>}} options
 * @returns {Promise<boolean>} true bila formulir tersimpan
 */
export function openFormModal({ title, body, confirmText = 'Simpan', cancelText = 'Batal', danger = false, onSubmit }) {
  const dialog = document.getElementById('modal-root');
  if (!dialog) return Promise.resolve(false);

  dialog.replaceChildren();

  const head = document.createElement('div');
  head.className = 'modal-head';
  const heading = document.createElement('h3');
  heading.id = 'modal-title';
  heading.textContent = title;
  head.appendChild(heading);

  const bodyEl = document.createElement('div');
  bodyEl.className = 'modal-body';
  bodyEl.appendChild(body);

  const errorEl = document.createElement('p');
  errorEl.className = 'field-error';
  errorEl.hidden = true;
  errorEl.setAttribute('role', 'alert');
  bodyEl.appendChild(errorEl);

  const foot = document.createElement('div');
  foot.className = 'modal-foot';
  const cancel = document.createElement('button');
  cancel.className = 'btn btn-ghost';
  cancel.type = 'button';
  cancel.textContent = cancelText;
  const confirm = document.createElement('button');
  confirm.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
  confirm.type = 'button';
  confirm.textContent = confirmText;
  foot.append(cancel, confirm);

  dialog.append(head, bodyEl, foot);

  return new Promise((resolve) => {
    let settled = false;

    const close = (value) => {
      if (settled) return;
      settled = true;
      dialog.removeEventListener('cancel', onCancelEvent);
      dialog.close();
      resolve(value);
    };

    const onCancelEvent = (event) => {
      event.preventDefault();
      close(false);
    };

    cancel.addEventListener('click', () => close(false));
    dialog.addEventListener('cancel', onCancelEvent);

    confirm.addEventListener('click', async () => {
      if (!onSubmit) {
        close(true);
        return;
      }
      confirm.disabled = true;
      errorEl.hidden = true;
      try {
        await onSubmit();
        close(true);
      } catch (error) {
        errorEl.textContent = error.message || 'Gagal menyimpan.';
        errorEl.hidden = false;
        confirm.disabled = false;
      }
    });

    // Kirim dengan Enter dari dalam formulir.
    bodyEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.tagName !== 'TEXTAREA') {
        event.preventDefault();
        confirm.click();
      }
    });

    dialog.showModal();
    bodyEl.querySelector('input, select, textarea')?.focus();
  });
}

/** Dialog konfirmasi singkat. Mengembalikan true jika pengguna setuju. */
export function confirmDialog(message, { title = 'Konfirmasi', confirmText = 'Lanjutkan', danger = false } = {}) {
  return openModal({ title, body: message, confirmText, cancelText: 'Batal', danger });
}

/* --------------------------------------------------------------- dropdown */

/**
 * Pasang perilaku buka/tutup pada semua `.dropdown` di dalam root.
 * Tutup saat klik di luar, tekan Escape, atau memilih item.
 */
export function initDropdowns(root = document) {
  const dropdowns = Array.from(root.querySelectorAll('.dropdown'));

  const closeAll = (except) => {
    dropdowns.forEach((dd) => {
      if (dd === except) return;
      const menu = dd.querySelector('.dropdown-menu');
      const trigger = dd.querySelector('[data-dropdown-trigger]');
      if (menu) menu.hidden = true;
      trigger?.setAttribute('aria-expanded', 'false');
    });
  };

  dropdowns.forEach((dd) => {
    const trigger = dd.querySelector('[data-dropdown-trigger]');
    const menu = dd.querySelector('.dropdown-menu');
    if (!trigger || !menu) return;

    trigger.addEventListener('click', () => {
      const willOpen = menu.hidden;
      closeAll(dd);
      menu.hidden = !willOpen;
      trigger.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) menu.querySelector('.dropdown-item')?.focus();
    });

    menu.addEventListener('click', (event) => {
      if (event.target.closest('[data-dropdown-close]')) {
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        trigger.focus();
      }
    });

    dd.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) {
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        trigger.focus();
      }
    });
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.dropdown')) closeAll(null);
  });
}

/* ------------------------------------------------------- keadaan dinamis */

/** Elemen keadaan kosong. `action` opsional: {label, onClick, disabled, reason}. */
export function emptyState({ title, text, action }) {
  const wrap = document.createElement('div');
  wrap.className = 'empty-state';

  const heading = document.createElement('h3');
  heading.textContent = title;
  wrap.appendChild(heading);

  if (text) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = text;
    wrap.appendChild(p);
  }

  if (action) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.type = 'button';
    btn.textContent = action.label;
    btn.disabled = Boolean(action.disabled);
    if (action.reason) btn.dataset.disabledReason = action.reason;
    if (action.onClick) btn.addEventListener('click', action.onClick);
    wrap.appendChild(btn);
  }

  return wrap;
}

/** Elemen keadaan error dengan tombol coba lagi. */
export function errorState({ title = 'Gagal memuat data', text, onRetry } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'empty-state';

  const heading = document.createElement('h3');
  heading.textContent = title;
  wrap.appendChild(heading);

  if (text) {
    const p = document.createElement('p');
    p.className = 'small text-danger';
    p.textContent = text;
    wrap.appendChild(p);
  }

  if (onRetry) {
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.type = 'button';
    btn.textContent = 'Coba lagi';
    btn.addEventListener('click', onRetry);
    wrap.appendChild(btn);
  }

  return wrap;
}

/** Baris skeleton untuk keadaan memuat. */
export function skeletonLines(count = 3) {
  const wrap = document.createElement('div');
  for (let i = 0; i < count; i++) {
    const line = document.createElement('div');
    line.className = 'skeleton skeleton-line';
    if (i === count - 1) line.classList.add('w-70');
    wrap.appendChild(line);
  }
  return wrap;
}
