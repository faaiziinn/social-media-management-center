/**
 * js/modules/notifications.js
 * Pusat notifikasi: daftar, filter, tandai dibaca, hapus, pengaturan jenis.
 *
 * Notifikasi dibuat oleh js/services/notifications.js dari data nyata.
 * Tidak ada notifikasi contoh.
 */

import { notificationsRepo } from '../db/repositories.js';
import {
  NOTIFICATION_RULES,
  getPrefs,
  setPref,
  generateNotifications,
  markAllRead,
  unreadCount,
} from '../services/notifications.js';
import { toast, confirmDialog } from '../ui/components.js';

const state = {
  items: [],
  filter: 'all',
};

const els = {};

const LEVEL_BADGE = { info: 'badge-info', warn: 'badge-warn', error: 'badge-danger' };

/* --------------------------------------------------------------- render */

async function load() {
  state.items = (await notificationsRepo.list()).sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );
}

async function updateNavBadge() {
  const badge = document.getElementById('nav-unread');
  const count = await unreadCount();
  if (!badge) return;
  badge.textContent = count ? String(count) : '';
  badge.hidden = count === 0;
  badge.className = 'nav-lock nav-badge';
}

function renderList() {
  if (!els.list) return;
  const rows = state.filter === 'unread' ? state.items.filter((item) => !item.read) : state.items;

  if (!rows.length) {
    els.list.replaceChildren();
    els.summary.textContent = state.filter === 'unread'
      ? 'Tidak ada notifikasi yang belum dibaca.'
      : 'Belum ada notifikasi. Notifikasi muncul dari data yang Anda isi.';
    return;
  }

  const items = rows.map((item) => {
    const card = document.createElement('article');
    card.className = `notif-card ${item.read ? '' : 'is-unread'}`;
    card.dataset.id = item.id;

    const dot = document.createElement('span');
    dot.className = 'notif-dot';
    dot.setAttribute('aria-hidden', 'true');

    const body = document.createElement('div');
    body.className = 'notif-body';

    const title = document.createElement('strong');
    title.textContent = item.title || 'Notifikasi';

    const text = document.createElement('p');
    text.className = 'muted small';
    text.textContent = item.body || '';

    const meta = document.createElement('p');
    meta.className = 'notif-meta';
    meta.textContent = item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : '';

    body.append(title, text, meta);

    const badge = document.createElement('span');
    badge.className = `badge ${LEVEL_BADGE[item.level] || 'badge-neutral'}`;
    badge.textContent = item.level === 'error' ? 'Penting' : item.level === 'warn' ? 'Perhatian' : 'Info';

    const actions = document.createElement('div');
    actions.className = 'notif-actions';

    if (item.link) {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn btn-sm';
      go.dataset.action = 'open';
      go.textContent = 'Buka';
      actions.appendChild(go);
    }
    if (!item.read) {
      const read = document.createElement('button');
      read.type = 'button';
      read.className = 'btn btn-sm';
      read.dataset.action = 'read';
      read.textContent = 'Tandai dibaca';
      actions.appendChild(read);
    }
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-sm btn-ghost text-danger';
    del.dataset.action = 'delete';
    del.textContent = 'Hapus';
    actions.appendChild(del);

    card.append(dot, body, badge, actions);
    return card;
  });

  els.list.replaceChildren(...items);
  const unread = state.items.filter((item) => !item.read).length;
  els.summary.textContent = `${rows.length} notifikasi ditampilkan · ${unread} belum dibaca.`;
}

async function refresh() {
  await load();
  renderList();
  await updateNavBadge();
}

/* ------------------------------------------------------------- preferensi */

async function renderPrefs() {
  if (!els.prefs) return;
  const prefs = await getPrefs();
  const rows = NOTIFICATION_RULES.map((rule) => {
    const label = document.createElement('label');
    label.className = 'switch-row';
    label.setAttribute('for', `notif-pref-${rule.key}`);

    const text = document.createElement('span');
    const strong = document.createElement('strong');
    strong.textContent = rule.label;
    text.appendChild(strong);

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'switch';
    input.id = `notif-pref-${rule.key}`;
    input.checked = Boolean(prefs[rule.key]);
    input.addEventListener('change', async () => {
      await setPref(rule.key, input.checked);
      const created = await generateNotifications();
      await refresh();
      toast(input.checked ? 'Jenis notifikasi diaktifkan.' : 'Jenis notifikasi dimatikan.', { type: 'ok' });
      if (created) toast(`${created} notifikasi baru dibuat.`, { type: 'info' });
    });

    label.append(text, input);
    return label;
  });
  els.prefs.replaceChildren(...rows);
}

/* ---------------------------------------------------------------- init */

export function initNotifications() {
  els.list = document.getElementById('notif-list');
  els.summary = document.getElementById('notif-summary');
  els.prefs = document.getElementById('notif-prefs');

  document.getElementById('notif-filter')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    state.filter = button.dataset.filter;
    document.querySelectorAll('#notif-filter [data-filter]').forEach((item) => {
      item.setAttribute('aria-checked', String(item.dataset.filter === state.filter));
    });
    renderList();
  });

  document.getElementById('notif-read-all')?.addEventListener('click', async () => {
    const count = await markAllRead();
    await refresh();
    toast(count ? `${count} notifikasi ditandai dibaca.` : 'Tidak ada yang perlu ditandai.', { type: 'ok' });
  });

  document.getElementById('notif-generate')?.addEventListener('click', async () => {
    const created = await generateNotifications();
    await refresh();
    toast(created ? `${created} notifikasi baru dibuat.` : 'Tidak ada notifikasi baru.', { type: 'ok' });
  });

  els.list?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.notif-card');
    if (!button || !card) return;
    const item = state.items.find((row) => row.id === card.dataset.id);
    if (!item) return;

    if (button.dataset.action === 'read') {
      await notificationsRepo.update(item.id, { read: 1 });
      await refresh();
    }
    if (button.dataset.action === 'delete') {
      const ok = await confirmDialog('Notifikasi ini akan dihapus dari daftar.', {
        title: 'Hapus notifikasi?',
        confirmText: 'Hapus',
        danger: true,
      });
      if (!ok) return;
      await notificationsRepo.remove(item.id);
      await refresh();
    }
    if (button.dataset.action === 'open') {
      await notificationsRepo.update(item.id, { read: 1 });
      window.SMIC?.router?.navigate(String(item.link).replace('#/', '').split('?')[0]);
      await refresh();
    }
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'notifications') refresh();
  });
  document.addEventListener('data:accounts-changed', () => refresh());
  document.addEventListener('data:content-changed', () => refresh());

  refresh();
  renderPrefs();
  updateNavBadge();
}

// Dipakai js/app.js setelah database siap.
export { updateNavBadge };
