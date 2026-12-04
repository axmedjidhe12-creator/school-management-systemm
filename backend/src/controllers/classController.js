const pool = require('../config/db');

// GET /api/classes
const getClasses = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const role = req.user.role;
    const userId = req.user.id;

    let query = `
      SELECT c.id, c.school_id, c.class_name, c.teacher_id,
             u.full_name AS teacher_name, u.email AS teacher_email,
             (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.deleted_at IS NULL) AS student_count
      FROM classes c
      LEFT JOIN users u ON u.id = c.teacher_id AND u.deleted_at IS NULL
      WHERE c.school_id = ? AND c.deleted_at IS NULL
    `;
    const params = [schoolId];

    query += ` ORDER BY
      CASE
        WHEN c.class_name REGEXP '^Grade [0-9]+'
        THEN CAST(SUBSTRING_INDEX(SUBSTRING_INDEX(c.class_name, 'Grade ', -1), '-', 1) AS UNSIGNED)
        ELSE 999
      END ASC,
      c.class_name ASC`;

    let [classes] = await pool.query(query, params);

    // Teachers see ALL classes where they are Form Master OR listed in their assigned_classes (Classes Taught)
    if (role === 'teacher') {
      const [[teacherRow]] = await pool.query(
        `SELECT assigned_classes FROM users WHERE id = ? AND school_id = ? AND deleted_at IS NULL LIMIT 1`,
        [userId, schoolId]
      );
      const rawAssigned = String(teacherRow?.assigned_classes || '').trim();
      if (rawAssigned && !rawAssigned.toLowerCase().includes('all classes')) {
        const tokens = rawAssigned
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);

        const matched = classes.filter((c) => {
          if (Number(c.teacher_id) === Number(userId)) return true;
          const cName = String(c.class_name || '').trim().toLowerCase();
          const cStripped = cName.replace(/^grade\s+/i, '');
          return tokens.some((tok) => {
            const tStripped = tok.replace(/^grade\s+/i, '');
            return (
              cName === tok ||
              cName.startsWith(`${tok} `) ||
              cName.startsWith(`${tok}(`) ||
              cStripped === tStripped ||
              cStripped.startsWith(`${tStripped} `) ||
              cStripped.startsWith(`${tStripped}(`)
            );
          });
        });

        if (matched.length > 0) {
          classes = matched;
        }
      }
    }

    res.json({ success: true, classes });
  } catch (error) {
    next(error);
  }
};

// POST /api/classes (Super Admin)
const createClass = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { class_name, teacher_id } = req.body;

    if (!class_name) {
      return res.status(400).json({ success: false, message: 'Class name is required.' });
    }

    const [result] = await pool.query(
      `INSERT INTO classes (school_id, class_name, teacher_id)
       VALUES (?, ?, ?)`,
      [schoolId, class_name.trim(), teacher_id || null]
    );

    res.status(201).json({
      success: true,
      message: 'Class created successfully.',
      classId: result.insertId
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/classes/:id (Super Admin)
const updateClass = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const classId = req.params.id;
    const { class_name, teacher_id } = req.body;

    if (!class_name) {
      return res.status(400).json({ success: false, message: 'Class name is required.' });
    }

    const [result] = await pool.query(
      `UPDATE classes
       SET class_name = ?, teacher_id = ?
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [class_name.trim(), teacher_id || null, classId, schoolId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Class not found or already deleted.' });
    }

    res.json({ success: true, message: 'Class updated successfully.' });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/classes/:id (Super Admin - Soft Delete)
const deleteClass = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const classId = req.params.id;

    const [result] = await pool.query(
      `UPDATE classes
       SET deleted_at = NOW()
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [classId, schoolId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Class not found.' });
    }

    res.json({ success: true, message: 'Class soft-deleted successfully.' });
  } catch (error) {
    next(error);
  }
};

// POST /api/classes/seed-grades (Super Admin - Ensure Grade 1..12 with Sections A, B, C)
const seedStandardGrades = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const [existing] = await pool.query(
      `SELECT class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL`,
      [schoolId]
    );
    const existingNames = new Set(existing.map((c) => c.class_name.trim().toLowerCase()));

    const sections = ['A', 'B', 'C'];
    const toInsert = [];
    for (let grade = 1; grade <= 12; grade++) {
      for (const sec of sections) {
        const name = `Grade ${grade}-${sec}`;
        if (!existingNames.has(name.toLowerCase())) {
          toInsert.push([schoolId, name, null]);
        }
      }
    }

    if (toInsert.length > 0) {
      await pool.query(
        `INSERT INTO classes (school_id, class_name, teacher_id) VALUES ?`,
        [toInsert]
      );
    }

    res.status(201).json({
      success: true,
      added: toInsert.length,
      message: toInsert.length > 0
        ? `Added ${toInsert.length} grade sections (Grades 1–12, Sections A/B/C).`
        : 'All 12 grades (Sections A, B, C) already exist.'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getClasses,
  createClass,
  updateClass,
  deleteClass,
  seedStandardGrades
};
