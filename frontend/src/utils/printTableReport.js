const escapeHtml = (val = '') =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Opens a clean print-ready report window for any table or list in the application.
 * @param {Object} opts
 * @param {string} opts.title - Main report heading
 * @param {string} [opts.subtitle] - Optional subtitle (e.g. school name, class, term)
 * @param {string[]} opts.columns - Column headers
 * @param {Array<Array<string|number>>} opts.rows - 2D array of cell values
 */
export const printTableReport = ({ title, subtitle = '', columns = [], rows = [] }) => {
  const win = window.open('', '_blank', 'width=1024,height=740');
  if (!win) {
    alert('Fadlan u oggolow pop-ups browser-ka si aad u daabacdo (Print).');
    return;
  }

  const headHtml = columns.map((col) => `<th>${escapeHtml(col)}</th>`).join('');
  const bodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${columns.length || 1}" style="text-align:center;padding:24px;color:#64748b;">No records available to print.</td></tr>`
      : rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
          )
          .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    h1 { font-size: 20px; margin: 0 0 4px 0; }
    .subtitle { font-size: 13px; color: #334155; font-weight: 600; }
    .meta { color: #475569; font-size: 12px; text-align: right; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    tr:nth-child(even) td { background: #f8fafc; }
    @media print {
      body { margin: 10px; }
      @page { margin: 12mm; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(title)}</h1>
      ${subtitle ? `<div class="subtitle">${escapeHtml(subtitle)}</div>` : ''}
    </div>
    <div class="meta">
      Printed: ${escapeHtml(new Date().toLocaleString())}<br/>
      Total Records: ${rows.length}
    </div>
  </div>
  <table>
    <thead><tr>${headHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 250);
};
