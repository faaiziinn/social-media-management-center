/**
 * js/ui/forms.js
 * Pembuat field formulir dan pembaca nilai formulir.
 * Dipakai modul yang menampilkan form di dalam modal.
 *
 * Semua nilai dibaca dari atribut `name` pada kontrol.
 */

/**
 * Buat satu field lengkap (label + kontrol + hint).
 * @param {{label: string, name: string, type?: string, value?: string|number,
 *   placeholder?: string, options?: Array<{value: string, label: string}>,
 *   hint?: string, required?: boolean, min?: number, step?: number,
 *   rows?: number, max?: string}} config
 */
export function field(config) {
  const {
    label, name, type = 'text', value = '', placeholder = '',
    options = null, hint = '', required = false, min, step, rows = 3, max,
  } = config;

  const wrap = document.createElement('label');
  wrap.className = 'field';

  const labelEl = document.createElement('span');
  labelEl.className = 'field-label';
  labelEl.textContent = label;
  wrap.appendChild(labelEl);

  let control;
  if (options) {
    control = document.createElement('select');
    options.forEach((option) => {
      const opt = document.createElement('option');
      opt.value = option.value;
      opt.textContent = option.label;
      control.appendChild(opt);
    });
  } else if (type === 'textarea') {
    control = document.createElement('textarea');
    control.rows = rows;
  } else {
    control = document.createElement('input');
    control.type = type;
    if (min !== undefined) control.min = String(min);
    if (step !== undefined) control.step = String(step);
    if (max !== undefined) control.max = max;
  }

  control.className = 'input';
  control.name = name;
  control.id = `field-${name}`;
  if (placeholder) control.placeholder = placeholder;
  if (required) control.required = true;
  control.value = value === null || value === undefined ? '' : String(value);
  wrap.appendChild(control);

  if (hint) {
    const hintEl = document.createElement('small');
    hintEl.className = 'field-hint';
    hintEl.textContent = hint;
    wrap.appendChild(hintEl);
  }

  return wrap;
}

/** Field angka. Mengembalikan nilai kosong sebagai string kosong. */
export function numberField(config) {
  return field({ type: 'number', min: 0, step: 1, ...config });
}

/**
 * Baca nilai semua kontrol bernama di dalam container.
 * Input angka dikembalikan sebagai Number, atau null bila kosong.
 */
export function readForm(container) {
  const values = {};
  container.querySelectorAll('[name]').forEach((control) => {
    const key = control.name;
    if (control.type === 'number') {
      values[key] = control.value.trim() === '' ? null : Number(control.value);
    } else if (control.tagName === 'SELECT' && control.dataset.number === 'true') {
      values[key] = control.value === '' ? null : Number(control.value);
    } else {
      values[key] = control.value.trim();
    }
  });
  return values;
}

/** Tandai field tidak valid dan kembalikan pesan pertama. */
export function validateRequired(container, names) {
  for (const name of names) {
    const control = container.querySelector(`[name="${name}"]`);
    if (!control) continue;
    if (!control.value || !String(control.value).trim()) {
      control.classList.add('is-invalid');
      control.setAttribute('aria-invalid', 'true');
      control.focus();
      return 'Lengkapi kolom yang wajib diisi.';
    }
    control.classList.remove('is-invalid');
    control.removeAttribute('aria-invalid');
  }
  return null;
}
