// Auto‑initialization script for required tables & seed data
// Runs once at server start‑up. Guarantees platform_settings exists.

const pool = require('./config/db');

const initDatabase = async () => {
  try {
    console.log('🔄 Running DB auto‑init...');
    // 1️⃣ Ensure platform_settings table (key‑value) exists with LONGTEXT setting_value
    await pool.query(`
      CREATE TABLE IF NOT EXISTS platform_settings (
        setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
        setting_value LONGTEXT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const [settingValCol] = await pool.query(
      `SELECT DATA_TYPE
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'platform_settings'
         AND COLUMN_NAME = 'setting_value'`
    );
    if (settingValCol.length > 0 && String(settingValCol[0].DATA_TYPE || '').toLowerCase() !== 'longtext') {
      await pool.query(`ALTER TABLE platform_settings MODIFY COLUMN setting_value LONGTEXT NOT NULL`);
      console.log('✅ Altered platform_settings.setting_value to LONGTEXT');
    }

    // Ensure subjects table exists (linked to teacher_id and class_ids JSON array)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS subjects (
        id INT AUTO_INCREMENT PRIMARY KEY,
        school_id INT NOT NULL,
        subject_name VARCHAR(120) NOT NULL,
        subject_code VARCHAR(40) DEFAULT NULL,
        teacher_id INT DEFAULT NULL,
        class_ids TEXT DEFAULT NULL,
        deleted_at DATETIME DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
      ['contact_phone', '+251 77 704 1477'],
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

    const developerDefaults = [
      ['developer_name', 'Ahmed Abdi'],
      ['developer_role', 'Full-Stack Software Engineer & System Architect'],
      ['developer_bio', '2 years of experience architecting scalable multi-tenant school management platforms with React.js, Node.js/Express, and MySQL.'],
      ['developer_photo_url', '']
    ];
    for (const [key, value] of developerDefaults) {
      await pool.query(
        `INSERT IGNORE INTO platform_settings (setting_key, setting_value) VALUES (?, ?)`,
        [key, value]
      );
    }

    await pool.query(
      `UPDATE platform_settings
       SET setting_value = '+251 77 704 1477'
       WHERE setting_key = 'contact_phone' AND (setting_value LIKE '%786954054%' OR setting_value LIKE '%5000000%')`
    );
    await pool.query(
      `UPDATE platform_settings
       SET setting_value = '2 years of experience architecting scalable multi-tenant school management platforms with React.js, Node.js/Express, and MySQL.'
       WHERE setting_key = 'developer_bio' AND setting_value LIKE 'Architecting scalable%'`
    );

    // 3️⃣ Ensure exams_performance has breakdown columns (20 Exam1 + 20 Exam2 + 10 Book Eval + 50 Final = 100)
    const breakdownColumns = [
      { name: 'exam1_marks', def: 'DECIMAL(5, 2) DEFAULT NULL AFTER `subject`' },
      { name: 'exam2_marks', def: 'DECIMAL(5, 2) DEFAULT NULL AFTER `exam1_marks`' },
      { name: 'book_evaluation', def: 'DECIMAL(5, 2) DEFAULT NULL AFTER `exam2_marks`' },
      { name: 'final_marks', def: 'DECIMAL(5, 2) DEFAULT NULL AFTER `book_evaluation`' }
    ];

    for (const col of breakdownColumns) {
      const [existingCols] = await pool.query(
        `SELECT COLUMN_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'exams_performance'
           AND COLUMN_NAME = ?`,
        [col.name]
      );

      if (existingCols.length === 0) {
        await pool.query(`ALTER TABLE exams_performance ADD COLUMN \`${col.name}\` ${col.def}`);
        console.log(`✅ Added column exams_performance.${col.name}`);
      }
    }

    // 4️⃣ Ensure every unconfigured school with 0 classes gets default Grade 1..12 with Sections A, B, C
    const [classCapCol] = await pool.query(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'classes'
         AND COLUMN_NAME = 'capacity'`
    );
    if (classCapCol.length === 0) {
      await pool.query(`ALTER TABLE classes ADD COLUMN capacity INT NOT NULL DEFAULT 40 AFTER teacher_id`);
      console.log('✅ Added column classes.capacity');
    }

    const [schoolCfgCols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'schools'
         AND COLUMN_NAME IN ('whatsapp_paused', 'grade_structure_configured')`
    );
    const existingSchoolCfg = new Set(schoolCfgCols.map((c) => c.COLUMN_NAME));
    if (!existingSchoolCfg.has('whatsapp_paused')) {
      await pool.query(`ALTER TABLE schools ADD COLUMN whatsapp_paused TINYINT(1) NOT NULL DEFAULT 1 AFTER active_term`);
      console.log('✅ Added column schools.whatsapp_paused');
    }
    if (!existingSchoolCfg.has('grade_structure_configured')) {
      await pool.query(`ALTER TABLE schools ADD COLUMN grade_structure_configured TINYINT(1) NOT NULL DEFAULT 0 AFTER whatsapp_paused`);
      console.log('✅ Added column schools.grade_structure_configured');
    }
    // Principal creates/configures classes and sections explicitly when needed (no auto-seeding of extra A/B/C sections)

    // 5️⃣ Ensure users.role ENUM supports 'root_admin' and Master Admin has root_admin role
    const [roleCol] = await pool.query(
      `SELECT COLUMN_TYPE
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'users'
         AND COLUMN_NAME = 'role'`
    );
    if (roleCol.length > 0 && !String(roleCol[0].COLUMN_TYPE).includes('root_admin')) {
      await pool.query(
        `ALTER TABLE users MODIFY COLUMN role ENUM('root_admin', 'super_admin', 'teacher', 'student') NOT NULL`
      );
      console.log('✅ Updated users.role ENUM to include root_admin');
    }

    await pool.query(
      `UPDATE users SET role = 'root_admin' WHERE email = 'axmedjidhe12@gmail.com' AND deleted_at IS NULL AND role != 'root_admin'`
    );

    // 6️⃣ Ensure schools table has per-school school_email, messaging_number, and active_term columns
    const schoolMessagingCols = [
      { name: 'school_email', def: 'VARCHAR(150) DEFAULT NULL AFTER `phone`' },
      { name: 'messaging_number', def: 'VARCHAR(50) DEFAULT NULL AFTER `school_email`' },
      { name: 'active_term', def: "VARCHAR(50) NOT NULL DEFAULT 'Term 1 - 2026' AFTER `motto`" }
    ];
    for (const col of schoolMessagingCols) {
      const [existingCols] = await pool.query(
        `SELECT COLUMN_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'schools'
           AND COLUMN_NAME = ?`,
        [col.name]
      );
      if (existingCols.length === 0) {
        await pool.query(`ALTER TABLE schools ADD COLUMN \`${col.name}\` ${col.def}`);
        console.log(`✅ Added column schools.${col.name}`);
      }
    }

    // 7️⃣ Ensure users.teacher_code column exists and backfill unique 4-digit codes for teachers
    const [teacherCodeCol] = await pool.query(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'users'
         AND COLUMN_NAME = 'teacher_code'`
    );
    if (teacherCodeCol.length === 0) {
      await pool.query(`ALTER TABLE users ADD COLUMN teacher_code VARCHAR(10) DEFAULT NULL AFTER assigned_classes`);
      console.log('✅ Added column users.teacher_code');
    }

    const [avatarCol] = await pool.query(
      `SELECT DATA_TYPE
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'users'
         AND COLUMN_NAME = 'avatar_url'`
    );
    if (avatarCol.length > 0 && String(avatarCol[0].DATA_TYPE || '').toLowerCase() !== 'longtext') {
      await pool.query(`ALTER TABLE users MODIFY COLUMN avatar_url LONGTEXT DEFAULT NULL`);
      console.log('✅ Altered users.avatar_url to LONGTEXT');
    }

    const [existingCodes] = await pool.query(
      `SELECT school_id, teacher_code FROM users WHERE teacher_code IS NOT NULL AND teacher_code != ''`
    );
    const usedBySchool = new Map();
    for (const r of existingCodes) {
      const sid = Number(r.school_id || 0);
      if (!usedBySchool.has(sid)) usedBySchool.set(sid, new Set());
      usedBySchool.get(sid).add(String(r.teacher_code).trim());
    }

    const [teachersWithoutCode] = await pool.query(
      `SELECT id, school_id FROM users WHERE role = 'teacher' AND (teacher_code IS NULL OR teacher_code = '') AND deleted_at IS NULL ORDER BY id ASC`
    );
    for (const t of teachersWithoutCode) {
      const sid = Number(t.school_id || 0);
      if (!usedBySchool.has(sid)) usedBySchool.set(sid, new Set());
      const usedSet = usedBySchool.get(sid);
      let codeNum = 1001;
      while (usedSet.has(String(codeNum)) && codeNum <= 9999) {
        codeNum++;
      }
      if (codeNum > 9999) continue;
      const codeStr = String(codeNum);
      usedSet.add(codeStr);
      await pool.query(`UPDATE users SET teacher_code = ? WHERE id = ?`, [codeStr, t.id]);
    }

    // 8️⃣ Ensure students table has per-student phone / parentPhone column
    const [studentPhoneCol] = await pool.query(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'students'
         AND COLUMN_NAME = 'phone'`
    );
    if (studentPhoneCol.length === 0) {
      await pool.query(`ALTER TABLE students ADD COLUMN phone VARCHAR(30) DEFAULT NULL AFTER admission_no`);
      console.log('✅ Added column students.phone');
    }

    // 9️⃣ Ensure users table has phone column for teachers/staff
    const [userPhoneCol] = await pool.query(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'users'
         AND COLUMN_NAME = 'phone'`
    );
    if (userPhoneCol.length === 0) {
      await pool.query(`ALTER TABLE users ADD COLUMN phone VARCHAR(30) DEFAULT NULL AFTER email`);
      console.log('✅ Added column users.phone');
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