const pool = require('../config/db');

// GET /api/classes
const getClasses = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const role = req.user.role;
    const userId = req.user.id;

    let query = `
      SELECT c.id, c.school_id, c.class_name, c.teacher_id, COALESCE(c.capacity, 40) AS capacity,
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

    // Teachers see ALL classes where they are Form Master, listed in assigned_classes, OR linked via subjects table
    if (role === 'teacher') {
      const [[teacherRow]] = await pool.query(
        `SELECT assigned_classes FROM users WHERE id = ? AND school_id = ? AND deleted_at IS NULL LIMIT 1`,
        [userId, schoolId]
      );

      // Collect class IDs from subjects assigned to this teacher
      const subjectClassIds = new Set();
      try {
        const [subjRows] = await pool.query(
          `SELECT class_ids FROM subjects WHERE school_id = ? AND teacher_id = ? AND deleted_at IS NULL`,
          [schoolId, userId]
        );
        for (const sr of subjRows) {
          if (!sr.class_ids) continue;
          try {
            const parsed = JSON.parse(sr.class_ids);
            if (Array.isArray(parsed)) {
              parsed.forEach((cid) => subjectClassIds.add(Number(cid)));
            }
          } catch (e) { /* ignore */ }
        }
      } catch (e) { /* subjects table might not exist yet in edge case */ }

      const rawAssigned = String(teacherRow?.assigned_classes || '').trim();
      if ((rawAssigned && !rawAssigned.toLowerCase().includes('all classes')) || subjectClassIds.size > 0) {
        const tokens = rawAssigned && !rawAssigned.toLowerCase().includes('all classes')
          ? rawAssigned.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
          : [];

        const matched = classes.filter((c) => {
          if (Number(c.teacher_id) === Number(userId)) return true;
          if (subjectClassIds.has(Number(c.id))) return true;
          if (tokens.length === 0) return false;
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
    const { class_name, teacher_id, capacity } = req.body;

    if (!class_name) {
      return res.status(400).json({ success: false, message: 'Class name is required.' });
    }

    const parsedCap = Math.max(1, Math.min(500, Number(capacity) || 40));

    const [result] = await pool.query(
      `INSERT INTO classes (school_id, class_name, teacher_id, capacity)
       VALUES (?, ?, ?, ?)`,
      [schoolId, class_name.trim(), teacher_id || null, parsedCap]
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
    const { class_name, teacher_id, capacity } = req.body;

    if (!class_name) {
      return res.status(400).json({ success: false, message: 'Class name is required.' });
    }

    const parsedCap = Math.max(1, Math.min(500, Number(capacity) || 40));

    const [result] = await pool.query(
      `UPDATE classes
       SET class_name = ?, teacher_id = ?, capacity = ?
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [class_name.trim(), teacher_id || null, parsedCap, classId, schoolId]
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

// POST /api/classes/delete-grade (Super Admin - Soft-delete all sections of a grade)
const deleteGrade = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { classIds = [], gradeName = '' } = req.body;
    const numericIds = Array.isArray(classIds)
      ? classIds.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0)
      : [];

    if (numericIds.length === 0) {
      return res.json({
        success: true,
        deletedCount: 0,
        deletedIds: [],
        message: `No active sections to delete for ${gradeName || 'this grade'}.`
      });
    }

    const [result] = await pool.query(
      `UPDATE classes
       SET deleted_at = NOW()
       WHERE school_id = ? AND deleted_at IS NULL AND id IN (?)`,
      [schoolId, numericIds]
    );

    res.json({
      success: true,
      deletedCount: result.affectedRows,
      deletedIds: numericIds,
      message: `${gradeName || 'Grade'} (${result.affectedRows} section(s)) moved to Recycle Bin.`
    });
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

// POST /api/classes/configure-structure (Super Admin - Full Principal control over grades, sections & capacity)
const configureGradeStructure = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const {
      grades = [],
      sections_per_grade = 3,
      default_capacity = 40,
      update_existing_capacity = true,
      remove_empty_unlisted = false
    } = req.body;

    const cleanGrades = Array.isArray(grades)
      ? grades.map((g) => String(g || '').trim()).filter(Boolean)
      : [];

    if (cleanGrades.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one grade level is required.' });
    }

    const secCount = Math.max(1, Math.min(10, Number(sections_per_grade) || 3));
    const cap = Math.max(1, Math.min(500, Number(default_capacity) || 40));
    const alphabet = 'ABCDEFGHIJ'.split('');
    const sectionLetters = alphabet.slice(0, secCount);

    const targetNames = [];
    for (const g of cleanGrades) {
      for (const sec of sectionLetters) {
        targetNames.push(`${g}-${sec}`);
      }
    }
    const targetSet = new Set(targetNames.map((n) => n.toLowerCase()));

    await connection.beginTransaction();

    const [allClasses] = await connection.query(
      `SELECT c.id, c.class_name, c.deleted_at,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.deleted_at IS NULL) AS student_count
       FROM classes c
       WHERE c.school_id = ?`,
      [schoolId]
    );

    const byLower = new Map();
    allClasses.forEach((c) => {
      const key = String(c.class_name || '').trim().toLowerCase();
      if (!byLower.has(key) || c.deleted_at === null) {
        byLower.set(key, c);
      }
    });

    let created = 0;
    let restored = 0;
    let updated = 0;
    let removed = 0;
    let skippedNonEmpty = 0;

    const toInsert = [];
    for (const name of targetNames) {
      const existing = byLower.get(name.toLowerCase());
      if (!existing) {
        toInsert.push([schoolId, name, null, cap]);
        created++;
      } else if (existing.deleted_at !== null) {
        await connection.query(
          `UPDATE classes SET deleted_at = NULL, capacity = ? WHERE id = ?`,
          [cap, existing.id]
        );
        restored++;
      } else if (update_existing_capacity) {
        await connection.query(
          `UPDATE classes SET capacity = ? WHERE id = ?`,
          [cap, existing.id]
        );
        updated++;
      }
    }

    if (toInsert.length > 0) {
      await connection.query(
        `INSERT INTO classes (school_id, class_name, teacher_id, capacity) VALUES ?`,
        [toInsert]
      );
    }

    if (remove_empty_unlisted) {
      for (const c of allClasses) {
        if (c.deleted_at !== null) continue;
        const key = String(c.class_name || '').trim().toLowerCase();
        if (!targetSet.has(key)) {
          if (Number(c.student_count) === 0) {
            await connection.query(`UPDATE classes SET deleted_at = NOW() WHERE id = ?`, [c.id]);
            removed++;
          } else {
            skippedNonEmpty++;
          }
        }
      }
    }

    await connection.query(
      `UPDATE schools SET grade_structure_configured = 1 WHERE id = ?`,
      [schoolId]
    );

    await connection.commit();

    res.json({
      success: true,
      created,
      restored,
      updated,
      removed,
      skippedNonEmpty,
      message: `Qaab-dhismeedka fasallada waa la cusbooneysiiyay: ${created} cusub, ${restored} la soo celiyay, ${updated} xadkooda la beddelay${removed > 0 ? `, ${removed} madhan oo la kaydiyay (Trash)` : ''}${skippedNonEmpty > 0 ? `. (${skippedNonEmpty} fasal oo arday leh lama tirtirin)` : ''}.`
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
};

// POST /api/classes/ensure-missing (Super Admin - Auto-create missing classes during import)
const ensureMissingClasses = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { classNames = [], default_capacity = 40 } = req.body;
    const cleanNames = Array.isArray(classNames)
      ? Array.from(new Set(classNames.map((n) => String(n || '').trim()).filter(Boolean)))
      : [];

    const cap = Math.max(1, Math.min(500, Number(default_capacity) || 40));

    if (cleanNames.length > 0) {
      const [existing] = await pool.query(
        `SELECT class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL`,
        [schoolId]
      );
      const existingLower = new Set(existing.map((c) => String(c.class_name || '').trim().toLowerCase()));

      const toInsert = [];
      for (const name of cleanNames) {
        if (!existingLower.has(name.toLowerCase())) {
          toInsert.push([schoolId, name, null, cap]);
          existingLower.add(name.toLowerCase());
        }
      }

      if (toInsert.length > 0) {
        await pool.query(
          `INSERT INTO classes (school_id, class_name, teacher_id, capacity) VALUES ?`,
          [toInsert]
        );
      }
    }

    const [updatedClasses] = await pool.query(
      `SELECT c.id, c.school_id, c.class_name, c.teacher_id, COALESCE(c.capacity, 40) AS capacity,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.deleted_at IS NULL) AS student_count
       FROM classes c
       WHERE c.school_id = ? AND c.deleted_at IS NULL
       ORDER BY c.class_name ASC, c.id ASC`,
      [schoolId]
    );

    res.status(201).json({
      success: true,
      classes: updatedClasses,
      message: `Missing classes ensured (${updatedClasses.length} total active classes).`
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
  deleteGrade,
  seedStandardGrades,
  configureGradeStructure,
  ensureMissingClasses
};
