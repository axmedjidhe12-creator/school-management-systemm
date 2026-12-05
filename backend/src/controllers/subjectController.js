const pool = require('../config/db');

const parseClassIds = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0)));
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(new Set(parsed.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0)));
    }
  } catch (e) {
    // ignore malformed JSON
  }
  return [];
};

// Sync teacher's subject & assigned_classes in users table when a subject is created/updated
const syncTeacherAssignments = async (schoolId, teacherId, subjectName, classIds) => {
  if (!teacherId) return;
  try {
    const [[teacher]] = await pool.query(
      `SELECT id, subject, assigned_classes FROM users WHERE id = ? AND school_id = ? AND role = 'teacher' AND deleted_at IS NULL LIMIT 1`,
      [teacherId, schoolId]
    );
    if (!teacher) return;

    // Merge subject name
    const existingSubjects = String(teacher.subject || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjectName && !existingSubjects.some((s) => s.toLowerCase() === subjectName.toLowerCase())) {
      existingSubjects.push(subjectName.trim());
    }
    const mergedSubject = existingSubjects.join(', ');

    // Merge assigned_classes names
    let mergedClasses = String(teacher.assigned_classes || '').trim();
    if (Array.isArray(classIds) && classIds.length > 0 && !mergedClasses.toLowerCase().includes('all classes')) {
      const [clsRows] = await pool.query(
        `SELECT class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL AND id IN (?)`,
        [schoolId, classIds]
      );
      const existingCls = mergedClasses
        ? mergedClasses.split(',').map((c) => c.trim()).filter(Boolean)
        : [];
      for (const row of clsRows) {
        if (!existingCls.some((c) => c.toLowerCase() === row.class_name.trim().toLowerCase())) {
          existingCls.push(row.class_name.trim());
        }
      }
      mergedClasses = existingCls.join(', ');
    }

    await pool.query(
      `UPDATE users SET subject = ?, assigned_classes = ? WHERE id = ? AND school_id = ?`,
      [mergedSubject || null, mergedClasses || null, teacherId, schoolId]
    );
  } catch (err) {
    console.error('syncTeacherAssignments warning:', err.message);
  }
};

// GET /api/subjects
const getSubjects = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const role = req.user.role;
    const userId = req.user.id;

    let query = `
      SELECT s.id, s.school_id, s.subject_name, s.subject_code, s.teacher_id, s.class_ids, s.created_at,
             u.full_name AS teacher_name, u.teacher_code, u.phone AS teacher_phone
      FROM subjects s
      LEFT JOIN users u ON u.id = s.teacher_id AND u.deleted_at IS NULL
      WHERE s.school_id = ? AND s.deleted_at IS NULL
    `;
    const params = [schoolId];

    if (role === 'teacher') {
      query += ` AND s.teacher_id = ?`;
      params.push(userId);
    }

    query += ` ORDER BY s.subject_name ASC, s.id DESC`;

    const [rows] = await pool.query(query, params);
    const [classRows] = await pool.query(
      `SELECT id, class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL`,
      [schoolId]
    );
    const classMap = new Map(classRows.map((c) => [Number(c.id), c.class_name]));

    const rawSubjects = rows.map((r) => {
      const ids = parseClassIds(r.class_ids);
      return {
        ...r,
        class_ids: ids,
        class_names: ids.map((cid) => classMap.get(cid)).filter(Boolean)
      };
    });

    if (role === 'teacher') {
      return res.json({ success: true, subjects: rawSubjects });
    }

    // Aggregate into unique (non-repeating) subjects per school showing all assigned teachers & class count
    const uniqueMap = new Map();
    for (const item of rawSubjects) {
      const key = String(item.subject_name || '').trim().toLowerCase();
      if (!key) continue;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: item.id,
          school_id: item.school_id,
          subject_name: item.subject_name.trim(),
          subject_code: item.subject_code || null,
          teacher_id: item.teacher_id || null,
          teachers: [],
          classIdSet: new Set(),
          raw_ids: []
        });
      }
      const entry = uniqueMap.get(key);
      entry.raw_ids.push(item.id);
      if (!entry.subject_code && item.subject_code) entry.subject_code = item.subject_code;
      if (item.teacher_id && item.teacher_name) {
        if (!entry.teachers.some((t) => Number(t.id) === Number(item.teacher_id))) {
          entry.teachers.push({
            id: Number(item.teacher_id),
            full_name: item.teacher_name,
            teacher_code: item.teacher_code || null
          });
        }
      }
      item.class_ids.forEach((cid) => entry.classIdSet.add(Number(cid)));
    }

    const subjects = Array.from(uniqueMap.values()).map((entry) => {
      const class_ids = Array.from(entry.classIdSet);
      const class_names = class_ids
        .map((cid) => classMap.get(cid))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
      return {
        id: entry.id,
        school_id: entry.school_id,
        subject_name: entry.subject_name,
        subject_code: entry.subject_code,
        teacher_id: entry.teacher_id,
        teachers: entry.teachers,
        teacher_name: entry.teachers.map((t) => t.full_name).join(', '),
        class_ids,
        class_names,
        class_count: class_names.length,
        raw_ids: entry.raw_ids
      };
    });

    res.json({ success: true, subjects });
  } catch (error) {
    next(error);
  }
};

// POST /api/subjects (Super Admin)
const createSubject = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { subject_name, subject_code, teacher_id, class_ids } = req.body;

    if (!subject_name || !String(subject_name).trim()) {
      return res.status(400).json({ success: false, message: 'Subject name is required.' });
    }

    const cleanName = String(subject_name).trim();
    const cleanCode = subject_code ? String(subject_code).trim() : null;
    const cleanTeacherId = teacher_id ? Number(teacher_id) : null;
    const cleanClassIds = parseClassIds(class_ids);

    const [result] = await pool.query(
      `INSERT INTO subjects (school_id, subject_name, subject_code, teacher_id, class_ids)
       VALUES (?, ?, ?, ?, ?)`,
      [schoolId, cleanName, cleanCode, cleanTeacherId, JSON.stringify(cleanClassIds)]
    );

    await syncTeacherAssignments(schoolId, cleanTeacherId, cleanName, cleanClassIds);

    const [classRows] = cleanClassIds.length > 0
      ? await pool.query(`SELECT id, class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL AND id IN (?)`, [schoolId, cleanClassIds])
      : [[]];
    const [[teacherRow]] = cleanTeacherId
      ? await pool.query(`SELECT full_name, teacher_code FROM users WHERE id = ? AND school_id = ? LIMIT 1`, [cleanTeacherId, schoolId])
      : [[null]];

    res.status(201).json({
      success: true,
      message: `Subject "${cleanName}" created successfully.`,
      subject: {
        id: result.insertId,
        school_id: schoolId,
        subject_name: cleanName,
        subject_code: cleanCode,
        teacher_id: cleanTeacherId,
        teacher_name: teacherRow?.full_name || null,
        teacher_code: teacherRow?.teacher_code || null,
        class_ids: cleanClassIds,
        class_names: classRows.map((c) => c.class_name)
      }
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/subjects/:id (Super Admin)
const updateSubject = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const subjectId = req.params.id;
    const { subject_name, subject_code, teacher_id, class_ids } = req.body;

    if (!subject_name || !String(subject_name).trim()) {
      return res.status(400).json({ success: false, message: 'Subject name is required.' });
    }

    const cleanName = String(subject_name).trim();
    const cleanCode = subject_code ? String(subject_code).trim() : null;
    const cleanTeacherId = teacher_id ? Number(teacher_id) : null;
    const cleanClassIds = parseClassIds(class_ids);

    const [result] = await pool.query(
      `UPDATE subjects
       SET subject_name = ?, subject_code = ?, teacher_id = ?, class_ids = ?
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [cleanName, cleanCode, cleanTeacherId, JSON.stringify(cleanClassIds), subjectId, schoolId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    await syncTeacherAssignments(schoolId, cleanTeacherId, cleanName, cleanClassIds);

    const [classRows] = cleanClassIds.length > 0
      ? await pool.query(`SELECT id, class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL AND id IN (?)`, [schoolId, cleanClassIds])
      : [[]];
    const [[teacherRow]] = cleanTeacherId
      ? await pool.query(`SELECT full_name, teacher_code FROM users WHERE id = ? AND school_id = ? LIMIT 1`, [cleanTeacherId, schoolId])
      : [[null]];

    res.json({
      success: true,
      message: `Subject "${cleanName}" updated successfully.`,
      subject: {
        id: Number(subjectId),
        school_id: schoolId,
        subject_name: cleanName,
        subject_code: cleanCode,
        teacher_id: cleanTeacherId,
        teacher_name: teacherRow?.full_name || null,
        teacher_code: teacherRow?.teacher_code || null,
        class_ids: cleanClassIds,
        class_names: classRows.map((c) => c.class_name)
      }
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/subjects/:id (Super Admin - Soft delete)
const deleteSubject = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const subjectId = req.params.id;

    const [[target]] = await pool.query(
      `SELECT subject_name FROM subjects WHERE id = ? AND school_id = ? AND deleted_at IS NULL LIMIT 1`,
      [subjectId, schoolId]
    );
    if (!target) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    await pool.query(
      `UPDATE subjects SET deleted_at = NOW() WHERE school_id = ? AND LOWER(TRIM(subject_name)) = LOWER(TRIM(?)) AND deleted_at IS NULL`,
      [schoolId, target.subject_name]
    );

    res.json({ success: true, message: 'Subject removed successfully.' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSubjects,
  createSubject,
  updateSubject,
  deleteSubject
};
