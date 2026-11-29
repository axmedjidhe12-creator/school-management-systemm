// Auto‑initialization script for required tables & seed data
// Runs once at server start‑up. Guarantees platform_settings exists.

const pool = require('./config/db');

const initDatabase = async () => {
  try {
    console.log('🔄 Running DB auto‑init...');
    // 1️⃣ Ensure platform_settings table (key‑value) exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS platform_settings (
        setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
        setting_value TEXT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 2️⃣ Seed default platform settings (INSERT IGNORE avoids duplicates)
    const defaultSettings = [
      ['platform_name', 'School Cloud Platform'],
      ['platform_tagline', 'Enterprise Multi‑Tenant SaaS Platform'],
      ['platform_motto', 'Amni, Hufnaan & Horumar Waxbarasho'],
      ['theme_color', '#2563eb'],
      ['banner_announcement', 'Ku soo dhowow Nidaamka Guud ee Maamulka Dugsiyada ee Casriga ah.'],
      ['contact_email', 'axmedjidhe12@gmail.com'],
      ['contact_phone', '+252 61 5000000'],
      ['logo_url', ''],
      ['footer_text', '2026 School Cloud Platform. Xuquuqda oo dhan way dhowran tahay.']
    ];

    for (const [key, value] of defaultSettings) {
      await pool.query(
        `INSERT INTO platform_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value]
      );
    }

    console.log('✅ DB auto‑init complete.');
  } catch (err) {
    console.error('❌ DB auto‑init failed:', err.message);
    if (err.code) console.error('Code:', err.code);
    if (err.sqlMessage) console.error('SQL:', err.sqlMessage);
    // Rethrow to stop server start if critical
    throw err;
  }
};

module.exports = initDatabase;