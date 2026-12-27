/**
 * js/modules/calendar.js
 * Kalender editorial bulanan.
 *
 * Sumber data: store `content` (field scheduledAt).
 * - Klik tanggal kosong: buka form konten baru dengan tanggal itu.
 * - Seret kartu konten ke tanggal lain: scheduledAt diperbarui (jam dipertahankan).
 * - Tidak ada publikasi otomatis. Jadwal hanya pengingat.
 */

import { contentRepo, auditRepo } from '../db/repositories.js';
import { toast } from '../ui/components.js';
import { openContentForm, CONTENT_STATUS } from './content.js';

const STATUS_META = Object.fromEntries(CONTENT_STATUS.map((item) => [item.value, item]));
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const state = {
  cursor: startOfMonth(new Date()),
  items: [],
};

const els = {};
let draggedId = null;

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function isoDate(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function toLocalInput(dateString, time = '09:00') {
  return `${dateString}T${time}`;
}

function itemsOnDate(dateIso) {
  return state.items.filter((item) => String(item.scheduledAt || '').slice(0, 10) === dateIso);
}

/* ------------------------------------------------------------ render */

function buildGrid() {
  if (!els.grid) return;
  const year = state.cursor.getFullYear();
  const month = state.cursor.getMonth();

  els.label.textContent = state.cursor.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  const firstDay = new Date(year, month, 1);
  // Senin = 0
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells = [];
  DOW.forEach((day) => {
    const head = document.createElement('div');
    head.className = 'calendar-dow';
    head.textContent = day;
    cells.push(head);
  });

  const todayIso = isoDate(new Date());

  for (let i = 0; i < 42; i++) {
    const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateIso = isoDate(date);
    const inMonth = date.getMonth() === month;

    const cell = document.createElement('div');
    cell.className = 'calendar-day';
    cell.dataset.date = dateIso;
    cell.setAttribute('role', 'gridcell');
    if (!inMonth) cell.classList.add('is-out');
    if (dateIso === todayIso) cell.classList.add('is-today');

    const number = document.createElement('span');
    number.className = 'calendar-num';
    number.textContent = String(date.getDate());
    cell.appendChild(number);

    itemsOnDate(dateIso).forEach((item) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'calendar-chip';
      chip.draggable = true;
      chip.dataset.id = item.id;
      chip.dataset.status = item.status;
      chip.textContent = item.title || '(tanpa judul)';
      chip.title = `${item.title || ''} — ${STATUS_META[item.status]?.label || item.status}`;
      chip.addEventListener('click', (event) => {
        event.stopPropagation();
        openContentForm(item);
      });
      chip.addEventListener('dragstart', (event) => {
        draggedId = item.id;
        event.dataTransfer.effectAllowed = 'move';
        try {
          event.dataTransfer.setData('text/plain', item.id);
        } catch (error) {
          /* sebagian browser membatasi setData */
        }
      });
      chip.addEventListener('dragend', () => {
        draggedId = null;
      });
      cell.appendChild(chip);
    });

    cell.addEventListener('click', () => {
      if (draggedId) return;
      openContentForm(null, { scheduledAt: toLocalInput(dateIso) });
    });

    cell.addEventListener('dragover', (event) => {
      event.preventDefault();
      cell.classList.add('is-drop');
    });
    cell.addEventListener('dragleave', () => cell.classList.remove('is-drop'));
    cell.addEventListener('drop', async (event) => {
      event.preventDefault();
      cell.classList.remove('is-drop');
      const id = draggedId || event.dataTransfer?.getData('text/plain');
      if (!id) return;
      await moveContent(id, dateIso);
    });

    cells.push(cell);
  }

  els.grid.replaceChildren(...cells);

  const monthItems = state.items.filter((item) => {
    const value = String(item.scheduledAt || '');
    return value && Number(value.slice(0, 4)) === year && Number(value.slice(5, 7)) === month + 1;
  });
  els.count.textContent = `${monthItems.length} konten`;
  renderAgenda(monthItems);
}

async function moveContent(id, dateIso) {
  const item = state.items.find((row) => row.id === id);
  if (!item) return;
  const oldDate = String(item.scheduledAt || '').slice(0, 10);
  if (oldDate === dateIso) return;

  const time = String(item.scheduledAt || '').slice(11, 16) || '09:00';
  const scheduledAt = `${dateIso}T${time}`;

  try {
    await contentRepo.update(id, { scheduledAt, status: item.status === 'idea' ? 'scheduled' : item.status });
    await auditRepo.append('content.reschedule', 'content', id, { from: item.scheduledAt, to: scheduledAt });
    await refreshCalendar();
    toast(`Jadwal dipindah ke ${dateIso}.`, { type: 'ok' });
  } catch (error) {
    toast(error.message || 'Gagal memindahkan jadwal.', { type: 'error' });
  }
}

function renderAgenda(monthItems) {
  if (!els.agenda) return;
  if (!monthItems.length) {
    const empty = document.createElement('p');
    empty.className = 'muted small';
    empty.textContent = 'Belum ada konten terjadwal bulan ini.';
    els.agenda.replaceChildren(empty);
    return;
  }

  const sorted = [...monthItems].sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));
  const rows = sorted.map((item) => {
    const row = document.createElement('div');
    row.className = 'agenda-row';

    const when = document.createElement('span');
    when.className = 'agenda-when';
    const date = new Date(item.scheduledAt);
    when.textContent = Number.isNaN(date.getTime())
      ? item.scheduledAt
      : date.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

    const title = document.createElement('span');
    title.className = 'agenda-title';
    title.textContent = item.title || '(tanpa judul)';

    const status = STATUS_META[item.status] || STATUS_META.idea;
    const badge = document.createElement('span');
    badge.className = `badge ${status.badge}`;
    badge.textContent = status.label;

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn btn-sm';
    edit.textContent = 'Ubah';
    edit.addEventListener('click', () => openContentForm(item));

    row.append(when, title, badge, edit);
    return row;
  });

  els.agenda.replaceChildren(...rows);
}

export async function refreshCalendar() {
  try {
    state.items = await contentRepo.list();
    buildGrid();
  } catch (error) {
    console.error('[calendar] Gagal memuat konten:', error);
    if (els.grid) {
      const notice = document.createElement('p');
      notice.className = 'small text-danger';
      notice.textContent = 'Gagal memuat jadwal.';
      els.grid.replaceChildren(notice);
    }
  }
}

/* ---------------------------------------------------------------- init */

export function initCalendar() {
  els.grid = document.getElementById('cal-grid');
  els.label = document.getElementById('cal-label');
  els.count = document.getElementById('cal-count');
  els.agenda = document.getElementById('cal-agenda');

  document.getElementById('cal-prev')?.addEventListener('click', () => {
    state.cursor = new Date(state.cursor.getFullYear(), state.cursor.getMonth() - 1, 1);
    buildGrid();
  });
  document.getElementById('cal-next')?.addEventListener('click', () => {
    state.cursor = new Date(state.cursor.getFullYear(), state.cursor.getMonth() + 1, 1);
    buildGrid();
  });
  document.getElementById('cal-today')?.addEventListener('click', () => {
    state.cursor = startOfMonth(new Date());
    buildGrid();
  });

  document.addEventListener('data:content-changed', () => refreshCalendar());
  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'calendar') refreshCalendar();
  });

  refreshCalendar();
}
