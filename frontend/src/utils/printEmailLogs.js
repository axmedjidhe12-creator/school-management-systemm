const escapeHtml = (val = '') =>
  String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Opens a clean print-ready window for email audit logs.
 */
export const printEmailLogsReport = (logs = [], title = 'Email Audit Trail Report') => {
  const win = window.open('', '_blank', 'width=980,height=720');
  if (!win) {
    alert('Fadlan u oggolow pop-ups browser-ka si aad u daabacdo (Print).');
    return;
  }

  const rowsHtml = logs.length === 0
    ? '<tr><td colspan="6" style="text-align:center;padding:20px;color:#64748b;">No email logs found.</td></tr>'
    : logs
        .map(
          (log, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(log.school_name || `School #${log.school_id || '-'}`)}</td>
            <td><strong>${escapeHtml(log.recipient_email)}</strong></td>
            <td>${escapeHtml(log.event_type)}</td>
            <td>${escapeHtml(log.subject)}</td>
            <td>${escapeHtml(new Date(log.sent_at).toLocaleString())}</td>
            <td style="font-weight:700;color:${log.status === 'sent' ? '#047857' : '#dc2626'};">
              ${escapeHtml((log.status || '').toUpperCase())}
            </td>
          </tr>`
        )
        .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
    h1 { font-size: 20px; margin: 0 0 4px 0; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    @media print { body { margin: 10px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">Printed on: ${escapeHtml(new Date().toLocaleString())} • Total Records: ${logs.length}</div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>School</th>
        <th>Recipient Email</th>
        <th>Event Type</th>
        <th>Subject</th>
        <th>Date &amp; Time</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 250);
};
