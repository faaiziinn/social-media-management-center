/**
 * js/modules/campaigns.js
 * Kampanye: tujuan, status, anggaran, biaya nyata, pendapatan, dan tautan konten.
 *
 * Hasil kampanye dihitung dari:
 * - jumlah konten tertaut per status
 * - biaya dan pendapatan yang Anda isi sendiri
 *
 * Metrik per konten (jangkauan, klik, konversi) belum tersedia karena
 * store metricsContent baru terisi lewat API platform (Fase 7).
 * Kekosongan itu ditampilkan apa adanya, bukan diisi angka karangan.
 */

import { campaignsRepo, contentRepo, auditRepo } from '../db/repositories.js';
import { PLATFORMS, getPlatform } from '../../config/platforms.js';
import { toast, confirmDialog, openFormModal } from '../ui/components.js';
import { field, numberField, readForm, validateRequired } from '../ui/forms.js';
import { formatNumber } from '../services/analytics.js';

const GOALS = [
  { value: 'awareness', label: 'Kesadaran merek' },
  { value: 'engagement', label: 'Engagement' },
  { value: 'followers', label: 'Pertumbuhan follower' },
  { value: 'traffic', label: 'Kunjungan tautan' },
  { value: 'conversion', label: 'Konversi / penjualan' },
  { value: 'leads', label: 'Prospek' },
];

const STATUSES = [
  { value: 'planning', label: 'Rencana' },
  { value: 'active', label: 'Berjalan' },
  { value: 'paused', label: 'Jeda' },
  { value: 'completed', label: 'Selesai' },
  { value: 'archived', label: 'Arsip' },
];

const state = { campaigns: [], content: [], filter: '' };
const els = {};

const labelOf = (list, value) => list.find((item) => item.value === value)?.label || value || '—';

function money(value) {
  if (value === null || value === undefined) return '—';
  return formatNumber(value);
}

function roiOf(campaign) {
  if (!campaign.spend || campaign.spend <= 0) return null;
  if (campaign.revenue === null || campaign.revenue === undefined) return null;
  return ((campaign.revenue - campaign.spend) / campaign.spend) * 100;
}

/* ---------------------------------------------------------------- muat */

async function load() {
  const [campaigns, content] = await Promise.all([campaignsRepo.list(), contentRepo.list()]);
  state.campaigns = campaigns;
  state.content = content;
}

/* -------------------------------------------------------------- render */

function campaignCard(item) {
  const card = document.createElement('article');
  card.className = 'content-card';
  card.dataset.id = item.id;

  const head = document.createElement('div');
  head.className = 'content-head';

  const title = document.createElement('strong');
  title.className = 'content-title';
  title.textContent = item.name || '(tanpa nama)';

  const badge = document.createElement('span');
  badge.className = `badge badge-${item.status === 'active' ? 'ok' : item.status === 'paused' ? 'warn' : 'neutral'}`;
  badge.textContent = labelOf(STATUSES, item.status);
  head.append(title, badge);

  const meta = document.createElement('p');
  meta.className = 'content-meta';
  const period = item.startDate || item.endDate
    ? `${item.startDate || '…'} – ${item.endDate || '…'}`
    : 'Tanpa tanggal';
  meta.textContent = `${labelOf(GOALS, item.goal)} · ${period}`;

  const chips = document.createElement('div');
  chips.className = 'chip-row';

  const addChip = (text) => {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain';
    chip.textContent = text;
    chips.appendChild(chip);
  };

  addChip(`Anggaran ${money(item.budget ?? null)}`);
  if (item.spend !== null && item.spend !== undefined) addChip(`Biaya ${money(item.spend)}`);
  if (item.revenue !== null && item.revenue !== undefined) addChip(`Pendapatan ${money(item.revenue)}`);

  const roi = roiOf(item);
  if (roi !== null) addChip(`ROI ${roi >= 0 ? '+' : '−'}${Math.abs(roi).toFixed(0)}%`);

  const linked = (item.contentIds || []).filter((id) => state.content.some((row) => row.id === id));
  addChip(`${linked.length} konten tertaut`);

  if ((item.platforms || []).length) {
    addChip(item.platforms.map((platform) => getPlatform(platform)?.name || platform).join(', '));
  }

  /* Hasil dari konten tertaut: hanya status yang bisa dihitung. */
  const results = document.createElement('div');
  results.className = 'content-meta';
  if (!linked.length) {
    results.textContent = 'Belum ada konten tertaut. Tautkan konten agar hasil kampanye terlihat.';
  } else {
    const counts = new Map();
    linked.forEach((id) => {
      const row = state.content.find((entry) => entry.id === id);
      const status = row?.status || 'tanpa status';
      counts.set(status, (counts.get(status) || 0) + 1);
    });
    const parts = [...counts.entries()].map(([status, total]) => `${total} ${status}`).join(' · ');
    results.textContent = `Konten tertaut: ${parts}. Jangkauan dan konversi per konten belum ada.`;
  }

  const actions = document.createElement('div');
  actions.className = 'content-actions';
  const makeButton = (label, action, className = 'btn btn-sm') => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.dataset.action = action;
    button.textContent = label;
    return button;
  };
  actions.append(
    makeButton('Ubah', 'edit', 'btn btn-sm btn-primary'),
    makeButton('Hapus', 'delete', 'btn btn-sm btn-ghost text-danger')
  );

  card.append(head, meta, chips, results, actions);
  return card;
}

function render() {
  if (!els.list) return;
  const rows = state.campaigns
    .filter((item) => !state.filter || item.status === state.filter)
    .sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')));

  if (!state.campaigns.length) {
    els.list.replaceChildren();
    els.summary.textContent = 'Belum ada kampanye. Buat kampanye pertama Anda.';
    els.totals.textContent = '';
    return;
  }

  els.list.replaceChildren(...rows.map(campaignCard));

  const active = state.campaigns.filter((item) => item.status === 'active').length;
  const spend = state.campaigns.reduce((sum, item) => sum + (Number(item.spend) || 0), 0);
  const revenue = state.campaigns.reduce((sum, item) => sum + (Number(item.revenue) || 0), 0);
  const counts = new Map();
  state.campaigns.forEach((item) => counts.set(item.status, (counts.get(item.status) || 0) + 1));
  const breakdown = [...counts.entries()].map(([status, total]) => `${labelOf(STATUSES, status)}: ${total}`).join(' · ');

  els.summary.textContent = `${rows.length} dari ${state.campaigns.length} kampanye ditampilkan. ${breakdown}.`;
  els.totals.textContent = `Berjalan: ${active} · Biaya: ${money(spend)} · Pendapatan: ${money(revenue)}`;
}

export async function refreshCampaigns() {
  try {
    await load();
    render();
  } catch (error) {
    console.error('[campaigns] Gagal memuat data:', error);
    if (els.summary) els.summary.textContent = 'Gagal memuat kampanye.';
  }
}

/* ---------------------------------------------------------------- form */

function checkboxGroup(title, items, selected, name) {
  const wrap = document.createElement('fieldset');
  wrap.className = 'check-group';
  const legend = document.createElement('legend');
  legend.className = 'field-label';
  legend.textContent = title;
  wrap.appendChild(legend);

  const grid = document.createElement('div');
  grid.className = 'check-grid';
  items.forEach((item) => {
    const label = document.createElement('label');
    label.className = 'check-item';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = name;
    input.value = item.value;
    input.checked = selected.includes(item.value);
    const text = document.createElement('span');
    text.textContent = item.label;
    label.append(input, text);
    grid.appendChild(label);
  });
  wrap.appendChild(grid);
  return wrap;
}

function readChecks(container, name) {
  return [...container.querySelectorAll(`input[name="${name}"]:checked`)].map((input) => input.value);
}

async function openCampaignForm(item = null) {
  const form = document.createElement('div');
  form.className = 'form-grid';

  form.appendChild(field({
    label: 'Nama kampanye',
    name: 'name',
    value: item?.name || '',
    placeholder: 'Contoh: Promo Akhir Tahun',
    required: true,
  }));

  const row = document.createElement('div');
  row.className = 'form-grid two-col';
  row.appendChild(field({
    label: 'Tujuan',
    name: 'goal',
    value: item?.goal || 'engagement',
    options: GOALS,
  }));
  row.appendChild(field({
    label: 'Status',
    name: 'status',
    value: item?.status || 'planning',
    options: STATUSES,
  }));
  form.appendChild(row);

  const dates = document.createElement('div');
  dates.className = 'form-grid two-col';
  dates.appendChild(field({ label: 'Mulai', name: 'startDate', type: 'date', value: item?.startDate || '' }));
  dates.appendChild(field({ label: 'Selesai', name: 'endDate', type: 'date', value: item?.endDate || '' }));
  form.appendChild(dates);

  const moneyRow = document.createElement('div');
  moneyRow.className = 'form-grid three-col';
  moneyRow.appendChild(numberField({ label: 'Anggaran', name: 'budget', value: item?.budget ?? '', placeholder: '0' }));
  moneyRow.appendChild(numberField({ label: 'Biaya nyata', name: 'spend', value: item?.spend ?? '', placeholder: '0' }));
  moneyRow.appendChild(numberField({ label: 'Pendapatan', name: 'revenue', value: item?.revenue ?? '', placeholder: '0' }));
  form.appendChild(moneyRow);

  form.appendChild(field({
    label: 'Audiens sasaran',
    name: 'audience',
    type: 'textarea',
    rows: 2,
    value: item?.audience || '',
    placeholder: 'Contoh: wanita 20–30 tahun, kota besar',
  }));

  form.appendChild(checkboxGroup(
    'Platform',
    PLATFORMS.map((platform) => ({ value: platform.id, label: platform.name })),
    item?.platforms || [],
    'platforms'
  ));

  const contentItems = state.content.slice(0, 40).map((row) => ({
    value: row.id,
    label: `${row.title || '(tanpa judul)'} — ${row.status || 'tanpa status'}`,
  }));
  if (contentItems.length) {
    form.appendChild(checkboxGroup('Konten tertaut', contentItems, item?.contentIds || [], 'contentIds'));
  } else {
    const note = document.createElement('p');
    note.className = 'muted small';
    note.textContent = 'Belum ada konten. Tambahkan konten dulu untuk menautkannya ke kampanye.';
    form.appendChild(note);
  }

  form.appendChild(field({
    label: 'Catatan',
    name: 'note',
    type: 'textarea',
    rows: 2,
    value: item?.note || '',
    placeholder: 'Hipotesis, hasil sementara, atau hal yang perlu diingat.',
  }));

  const saved = await openFormModal({
    title: item ? 'Ubah kampanye' : 'Kampanye baru',
    body: form,
    confirmText: item ? 'Simpan' : 'Buat',
    onSubmit: async () => {
      const missing = validateRequired(form, ['name']);
      if (missing) throw new Error(missing);

      const values = readForm(form);
      if (values.startDate && values.endDate && values.endDate < values.startDate) {
        throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      }
      if (values.budget !== null && values.spend !== null && values.spend > values.budget * 5 && values.budget > 0) {
        throw new Error('Biaya nyata jauh di atas anggaran. Periksa angkanya.');
      }

      const payload = {
        name: values.name,
        goal: values.goal,
        status: values.status,
        startDate: values.startDate || null,
        endDate: values.endDate || null,
        budget: values.budget,
        spend: values.spend,
        revenue: values.revenue,
        audience: values.audience,
        note: values.note,
        platforms: readChecks(form, 'platforms'),
        contentIds: readChecks(form, 'contentIds'),
      };

      if (item) {
        await campaignsRepo.update(item.id, payload);
        await auditRepo.append('campaign.update', 'campaigns', item.id, { name: payload.name });
      } else {
        const created = await campaignsRepo.create(payload);
        await auditRepo.append('campaign.create', 'campaigns', created.id, { name: payload.name });
      }
    },
  });

  if (saved) {
    await refreshCampaigns();
    toast(item ? 'Kampanye diperbarui.' : 'Kampanye dibuat.', { type: 'ok' });
  }
}

async function deleteCampaign(item) {
  const ok = await confirmDialog(
    `Kampanye "${item.name || '(tanpa nama)'}" akan dihapus. Konten yang tertaut tidak dihapus.`,
    { title: 'Hapus kampanye?', confirmText: 'Hapus', danger: true }
  );
  if (!ok) return;
  await campaignsRepo.remove(item.id);
  await auditRepo.append('campaign.delete', 'campaigns', item.id, {});
  await refreshCampaigns();
  toast('Kampanye dihapus.', { type: 'ok' });
}

/* ---------------------------------------------------------------- init */

export function initCampaigns() {
  els.list = document.getElementById('campaign-list');
  els.summary = document.getElementById('campaign-summary');
  els.totals = document.getElementById('campaign-totals');
  const filter = document.getElementById('campaign-filter');

  if (filter && !filter.options.length) {
    filter.add(new Option('Semua status', ''));
    STATUSES.forEach((status) => filter.add(new Option(status.label, status.value)));
  }

  filter?.addEventListener('change', () => {
    state.filter = filter.value;
    render();
  });

  document.getElementById('campaign-new')?.addEventListener('click', () => openCampaignForm(null));

  els.list?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.content-card');
    if (!button || !card) return;
    const item = state.campaigns.find((row) => row.id === card.dataset.id);
    if (!item) return;
    if (button.dataset.action === 'edit') openCampaignForm(item);
    if (button.dataset.action === 'delete') deleteCampaign(item);
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'campaigns') refreshCampaigns();
  });
  document.addEventListener('data:content-changed', () => refreshCampaigns());

  refreshCampaigns();
}
