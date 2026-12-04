const pool = require('../config/db');

/**
 * Per-student phone formatting & individualized WhatsApp / SMS dispatch helper.
 * Supports zero-cost wa.me links and optional API/SMS auto-loop via .env.
 * Respects per-school whatsapp_paused flag so messaging can be paused/resumed cleanly.
 */

const normalizePhone = (rawPhone = '') => {
  const cleaned = String(rawPhone || '').replace(/[\s\-().]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('09') || cleaned.startsWith('07')) {
    return `+251${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('251')) {
    return `+${cleaned}`;
  }
  return cleaned;
};

const buildWhatsAppLink = (phone, message) => {
  const normalized = normalizePhone(phone);
  const digits = normalized.replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
};

const isWhatsAppPaused = async (schoolId) => {
  if (!schoolId) return true;
  try {
    const [rows] = await pool.query(
      `SELECT whatsapp_paused FROM schools WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [schoolId]
    );
    if (rows.length === 0) return true;
    return Number(rows[0].whatsapp_paused) !== 0;
  } catch (err) {
    return true;
  }
};

/**
 * Builds individualized per-student dispatch items.
 * If school's whatsapp_paused is true, returns paused items without sending.
 * If WHATSAPP_API_URL or SMS_API_URL is configured in .env, dispatches automatically in a loop.
 * Otherwise returns the queue for zero-cost one-by-one wa.me sending on the frontend.
 */
const dispatchPhoneNotifications = async (items = [], options = {}) => {
  const paused = options.paused !== undefined
    ? Boolean(options.paused)
    : await isWhatsAppPaused(options.schoolId);

  const queue = items.map((item) => {
    const formattedPhone = normalizePhone(item.phone);
    const waLink = paused ? null : buildWhatsAppLink(formattedPhone, item.message);
    return {
      student_id: item.student_id || null,
      student_name: item.student_name || 'Student',
      admission_no: item.admission_no || '',
      phone: formattedPhone,
      message: item.message,
      wa_link: waLink,
      paused,
      status: paused ? 'paused' : (waLink ? 'pending' : 'no_phone')
    };
  });

  if (paused) {
    return queue;
  }

  const apiUrl = process.env.WHATSAPP_API_URL || process.env.SMS_API_URL;
  const apiToken = process.env.WHATSAPP_API_TOKEN || process.env.SMS_API_TOKEN;

  if (apiUrl) {
    for (const entry of queue) {
      if (!entry.phone) continue;
      try {
        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {})
          },
          body: JSON.stringify({
            to: entry.phone,
            message: entry.message,
            student_name: entry.student_name,
            admission_no: entry.admission_no
          })
        });
        entry.status = res.ok ? 'sent_api' : 'failed_api';
      } catch (err) {
        console.error(`Phone API dispatch failed for ${entry.phone}:`, err.message);
        entry.status = 'failed_api';
      }
    }
  }

  return queue;
};

module.exports = {
  normalizePhone,
  buildWhatsAppLink,
  isWhatsAppPaused,
  dispatchPhoneNotifications
};
