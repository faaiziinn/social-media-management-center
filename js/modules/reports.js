/**
 * js/modules/reports.js
 * Pusat laporan: pilih jenis dan periode, lihat tabel, ekspor CSV, cetak.
 *
 * Data dibaca dari IndexedDB setiap kali laporan dibuat, jadi selalu terbaru.
 */

import { accountsRepo, metricsDailyRepo, contentRepo } from '../db/repositories.js';
import { buildReport, REPORT_TYPES } from '../services/reports.js';
import { downloadCsv } from '../services/exporter.js';
import { toast } from '../ui/components.js';

const state = {
  type: 'accounts',
  days: 30,
  report: null,
};

const els = {};

function renderReport() {
  if (!els.output) return;
  const report = state.report;

  if (!report) {
    els.output.replaceChildren();
    const hint = document.createElement('p');
    hint.className = 'muted small';
    hint.textContent = 'Pilih jenis dan periode, lalu tekan Buat laporan.';
    els.output.appendChild(hint);
    els.exportCsv.disabled = true;
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'report';

  const head = document.createElement('div');
  head.className = 'card-head';
  const title = document.createElement('div');
  const h3 = document.createElement('h3');
  h3.textContent = report.title;
  const sub = document.createElement('p');
  sub.className = 'muted small';
  sub.textContent = report.subtitle;
  title.append(h3, sub);
  head.appendChild(title);
  wrap.appendChild(head);

  const summary = document.createElement('dl');
  summary.className = 'report-summary';
  report.summary.forEach(([label, value]) => {
    const item = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    item.append(dt, dd);
    summary.appendChild(item);
  });
  wrap.appendChild(summary);

  if (!report.rows.length) {
    const empty = document.createElement('p');
    empty.className = 'muted small';
    empty.textContent = report.empty;
    wrap.appendChild(empty);
    els.output.replaceChildren(wrap);
    els.exportCsv.disabled = true;
    return;
  }

  const tableWrap = document.createElement('div');
  tableWrap.className = 'table-wrap';
  const table = document.createElement('table');
  table.className = 'table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  report.columns.forEach((column) => {
    const th = document.createElement('th');
    th.textContent = column.label;
    if (column.align === 'num') th.className = 'num';
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);

  const tbody = document.createElement('tbody');
  report.rows.forEach((row) => {
    const tr = document.createElement('tr');
    report.columns.forEach((column) => {
      const td = document.createElement('td');
      td.textContent = row[column.key] ?? '—';
      if (column.align === 'num') td.className = 'num';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  table.append(thead, tbody);
  tableWrap.appendChild(table);
  wrap.appendChild(tableWrap);

  els.output.replaceChildren(wrap);
  els.exportCsv.disabled = false;
}

async function generate() {
  els.generate.disabled = true;
  try {
    const [accounts, metricsRows, content] = await Promise.all([
      accountsRepo.list(),
      metricsDailyRepo.list(),
      contentRepo.list(),
    ]);
    state.report = buildReport({
      type: state.type,
      days: state.days,
      accounts,
      metricsRows,
      content,
    });
    renderReport();
    toast('Laporan dibuat dari data terbaru.', { type: 'ok' });
  } catch (error) {
    console.error('[reports] Gagal membuat laporan:', error);
    toast('Gagal membuat laporan.', { type: 'error' });
  } finally {
    els.generate.disabled = false;
  }
}

function exportCsv() {
  const report = state.report;
  if (!report?.rows.length) return;
  const size = downloadCsv(report.csvName, report.columns, report.rows);
  toast(`CSV diunduh (${(size / 1024).toFixed(1)} KB).`, { type: 'ok' });
}

/* ---------------------------------------------------------------- init */

export function initReports() {
  els.output = document.getElementById('report-output');
  els.generate = document.getElementById('report-generate');
  els.exportCsv = document.getElementById('report-csv');

  const typeSelect = document.getElementById('report-type');
  if (typeSelect) {
    typeSelect.replaceChildren(...REPORT_TYPES.map((item) => new Option(item.label, item.value)));
    typeSelect.value = state.type;
    typeSelect.addEventListener('change', () => {
      state.type = typeSelect.value;
      generate();
    });
  }

  document.getElementById('report-period')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-days]');
    if (!button) return;
    state.days = Number(button.dataset.days);
    document.querySelectorAll('#report-period [data-days]').forEach((item) => {
      item.setAttribute('aria-checked', String(Number(item.dataset.days) === state.days));
    });
    generate();
  });

  els.generate?.addEventListener('click', generate);
  els.exportCsv?.addEventListener('click', exportCsv);
  document.getElementById('report-print')?.addEventListener('click', () => window.print());

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'reports') generate();
  });

  els.exportCsv.disabled = true;
}
