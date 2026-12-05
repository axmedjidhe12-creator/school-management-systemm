const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { normalizePhone } = require('../utils/phoneService');
const { syncSubjectsFromTeacher } = require('../utils/subjectSync');

// GET /api/users/teachers
const getTeachers = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;

    const [teachers] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.avatar_url, u.subject, u.assigned_classes, u.teacher_code, u.created_at,
              MIN(c.id) AS form_master_class_id,
              GROUP_CONCAT(DISTINCT c.class_name ORDER BY c.class_name SEPARATOR ', ') AS form_master_class_name
       FROM users u
       LEFT JOIN classes c ON c.teacher_id = u.id AND c.deleted_at IS NULL
       WHERE u.school_id = ? AND u.role = 'teacher' AND u.deleted_at IS NULL
       GROUP BY u.id, u.full_name, u.email, u.phone, u.role, u.avatar_url, u.subject, u.assigned_classes, u.teacher_code, u.created_at
       ORDER BY u.full_name ASC`,
      [schoolId]
    );

    res.json({ success: true, teachers });
  } catch (error) {
    next(error);
  }
};

// GET /api/users/students
const getStudents = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const role = req.user.role;
    const userId = req.user.id;
    const { class_id } = req.query;

    let query = `
      SELECT st.id AS student_id, st.admission_no, st.phone, u.created_at,
             u.id AS user_id, u.full_name, u.email, u.avatar_url,
             c.id AS class_id, c.class_name, c.teacher_id AS class_teacher_id,
             f.amount_due, f.amount_paid, f.status AS fee_status
      FROM students st
      JOIN users u ON u.id = st.user_id AND u.deleted_at IS NULL
      JOIN classes c ON c.id = st.class_id AND c.deleted_at IS NULL
      LEFT JOIN fees f ON f.student_id = st.id AND f.deleted_at IS NULL
      WHERE st.school_id = ? AND st.deleted_at IS NULL
    `;
    const params = [schoolId];

    if (class_id) {
      query += ` AND st.class_id = ?`;
      params.push(class_id);
    }

    query += ` ORDER BY c.class_name ASC, u.full_name ASC`;

    let [students] = await pool.query(query, params);

    // Teachers can see students in ALL their Classes Taught (assigned_classes) + Form Master class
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
        students = students.filter((s) => {
          if (Number(s.class_teacher_id) === Number(userId)) return true;
          const cName = String(s.class_name || '').trim().toLowerCase();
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
      }
    }

    res.json({ success: true, students });
  } catch (error) {
    next(error);
  }
};

const generateUniqueTeacherCode = async (connection, schoolId) => {
  const [rows] = await connection.query(
    `SELECT teacher_code FROM users WHERE school_id = ? AND teacher_code IS NOT NULL AND teacher_code != ''`,
    [schoolId]
  );
  const used = new Set(rows.map((r) => String(r.teacher_code).trim()));
  for (let code = 1001; code <= 9999; code++) {
    const str = String(code);
    if (!used.has(str)) return str;
  }
  throw new Error('No available 4-digit teacher codes remaining for this school.');
};

/**
 * Shared single-teacher registration helper used by both createTeacher and bulkImportTeachers.
 */
const registerSingleTeacher = async (connection, schoolId, payload) => {
  const { full_name, email, phone, password, subject, assigned_classes, form_master_class_id, avatar_url, teacher_code } = payload;

  let finalTeacherCode = teacher_code ? String(teacher_code).trim() : '';
  if (finalTeacherCode) {
    if (!/^\d{4}$/.test(finalTeacherCode)) {
      const err = new Error('Teacher ID code must be a 4-digit number (e.g. 1001).');
      err.statusCode = 400;
      throw err;
    }
    const [dupCode] = await connection.query(
      `SELECT id FROM users WHERE school_id = ? AND teacher_code = ? AND deleted_at IS NULL LIMIT 1`,
      [schoolId, finalTeacherCode]
    );
    if (dupCode.length > 0) {
      const err = new Error(`Teacher ID code "${finalTeacherCode}" is already in use in this school.`);
      err.statusCode = 400;
      throw err;
    }
  } else {
    finalTeacherCode = await generateUniqueTeacherCode(connection, schoolId);
  }

  const formattedPhone = normalizePhone(phone || '') || null;
  const resolvedEmail = email && String(email).trim()
    ? String(email).trim().toLowerCase()
    : `teacher_${finalTeacherCode}_${schoolId}@school.local`;

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password || 'Password123!', salt);

  const [result] = await connection.query(
    `INSERT INTO users (school_id, full_name, email, phone, password_hash, role, subject, assigned_classes, teacher_code, avatar_url)
     VALUES (?, ?, ?, ?, ?, 'teacher', ?, ?, ?, ?)`,
    [
      schoolId,
      full_name.trim(),
      resolvedEmail,
      formattedPhone,
      passwordHash,
      subject ? String(subject).trim() : null,
      assigned_classes
        ? Array.isArray(assigned_classes)
          ? assigned_classes.join(', ')
          : String(assigned_classes).trim()
        : null,
      finalTeacherCode,
      avatar_url || null
    ]
  );

  const teacherId = result.insertId;

  if (form_master_class_id) {
    await connection.query(
      `UPDATE classes SET teacher_id = ? WHERE id = ? AND school_id = ?`,
      [teacherId, form_master_class_id, schoolId]
    );
  }

  await syncSubjectsFromTeacher(
    connection,
    schoolId,
    teacherId,
    subject,
    Array.isArray(assigned_classes) ? assigned_classes.join(', ') : assigned_classes,
    form_master_class_id || null
  );

  return { teacherId, teacherCode: finalTeacherCode };
};

// POST /api/users/teachers (Super Admin)
const createTeacher = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const { full_name, email, phone, password, subject, assigned_classes, form_master_class_id, avatar_url, teacher_code } = req.body;

    if (!full_name || (!phone && !email) || !password) {
      return res.status(400).json({ success: false, message: 'Full name, phone number (or email), and password are required.' });
    }

    await connection.beginTransaction();
    const { teacherId, teacherCode } = await registerSingleTeacher(connection, schoolId, {
      full_name,
      email,
      phone,
      password,
      subject,
      assigned_classes,
      form_master_class_id,
      avatar_url,
      teacher_code
    });
    await connection.commit();

    res.status(201).json({
      success: true,
      message: `Teacher account registered successfully (ID: ${teacherCode}).`,
      userId: teacherId,
      teacherCode
    });
  } catch (error) {
    await connection.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  } finally {
    connection.release();
  }
};

// POST /api/users/teachers/bulk (Super Admin - Bulk CSV/Excel Import with Upsert)
const bulkImportTeachers = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const { teachers } = req.body;

    if (!Array.isArray(teachers) || teachers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No teacher rows provided for import.'
      });
    }

    const imported = [];
    const updated = [];
    const failed = [];

    for (let i = 0; i < teachers.length; i++) {
      const row = teachers[i] || {};
      const rowNum = row.rowNumber || i + 1;
      const cleanName = String(row.full_name || '').trim();
      const cleanCode = row.teacher_code ? String(row.teacher_code).trim() : '';
      const cleanEmail = row.email ? String(row.email).trim().toLowerCase() : '';
      const formattedPhone = normalizePhone(row.phone || row.phone_number || '');

      if (!cleanName && !cleanCode) {
        failed.push({
          row: rowNum,
          full_name: cleanName,
          email: cleanEmail,
          phone: formattedPhone,
          error: 'Missing required fields (full_name or teacher_code).'
        });
        continue;
      }

      try {
        // 1. Match existing teacher by 4-digit teacher_code first, then fallback to Full Name, then Email
        let existingTeacher = null;

        if (cleanCode) {
          const [codeRows] = await connection.query(
            `SELECT id, full_name, email, phone, subject, assigned_classes, teacher_code
             FROM users
             WHERE school_id = ? AND role = 'teacher' AND teacher_code = ? AND deleted_at IS NULL
             LIMIT 1`,
            [schoolId, cleanCode]
          );
          if (codeRows.length > 0) existingTeacher = codeRows[0];
        }

        if (!existingTeacher && cleanName) {
          const [nameRows] = await connection.query(
            `SELECT id, full_name, email, phone, subject, assigned_classes, teacher_code
             FROM users
             WHERE school_id = ? AND role = 'teacher' AND LOWER(TRIM(full_name)) = LOWER(?) AND deleted_at IS NULL
             LIMIT 1`,
            [schoolId, cleanName]
          );
          if (nameRows.length > 0) existingTeacher = nameRows[0];
        }

        if (!existingTeacher && cleanEmail && !cleanEmail.endsWith('.local')) {
          const [emailRows] = await connection.query(
            `SELECT id, full_name, email, phone, subject, assigned_classes, teacher_code
             FROM users
             WHERE school_id = ? AND role = 'teacher' AND LOWER(email) = ? AND deleted_at IS NULL
             LIMIT 1`,
            [schoolId, cleanEmail]
          );
          if (emailRows.length > 0) existingTeacher = emailRows[0];
        }

        if (existingTeacher) {
          await connection.beginTransaction();
          const nextSubject = row.subject && String(row.subject).trim() ? String(row.subject).trim() : existingTeacher.subject;
          const nextClasses = row.assigned_classes
            ? (Array.isArray(row.assigned_classes) ? row.assigned_classes.join(', ') : String(row.assigned_classes).trim())
            : existingTeacher.assigned_classes;
          const nextPhone = formattedPhone || existingTeacher.phone;

          await connection.query(
            `UPDATE users
             SET full_name = COALESCE(NULLIF(?, ''), full_name),
                 phone = ?,
                 subject = ?,
                 assigned_classes = ?
             WHERE id = ? AND school_id = ?`,
            [cleanName, nextPhone, nextSubject, nextClasses, existingTeacher.id, schoolId]
          );

          if (row.form_master_class_id) {
            await connection.query(
              `UPDATE classes SET teacher_id = ? WHERE id = ? AND school_id = ?`,
              [existingTeacher.id, row.form_master_class_id, schoolId]
            );
          }

          await syncSubjectsFromTeacher(
            connection,
            schoolId,
            existingTeacher.id,
            nextSubject,
            nextClasses,
            row.form_master_class_id || null
          );

          await connection.commit();
          updated.push({
            row: rowNum,
            userId: existingTeacher.id,
            teacherCode: existingTeacher.teacher_code,
            full_name: cleanName || existingTeacher.full_name,
            phone: nextPhone || ''
          });
          continue;
        }

        // 2. Create New Teacher
        if (!cleanName || (!formattedPhone && !cleanEmail)) {
          failed.push({
            row: rowNum,
            full_name: cleanName,
            email: cleanEmail,
            phone: formattedPhone,
            error: 'Missing required fields for new teacher (full_name and phone/email).'
          });
          continue;
        }

        await connection.beginTransaction();
        const { teacherId, teacherCode } = await registerSingleTeacher(connection, schoolId, row);
        await connection.commit();

        imported.push({
          row: rowNum,
          userId: teacherId,
          teacherCode,
          full_name: cleanName,
          email: cleanEmail,
          phone: formattedPhone
        });
      } catch (err) {
        await connection.rollback();
        let reason = err.message || 'Failed to register teacher.';
        if (err.code === 'ER_DUP_ENTRY') {
          reason = `Duplicate entry for "${cleanName || cleanEmail}".`;
        }
        failed.push({
          row: rowNum,
          full_name: cleanName,
          email: cleanEmail,
          phone: formattedPhone,
          error: reason
        });
      }
    }

    res.status(imported.length > 0 || updated.length > 0 ? 201 : 400).json({
      success: imported.length > 0 || updated.length > 0,
      message: `Added: ${imported.length}, Updated: ${updated.length}.${failed.length > 0 ? ` ${failed.length} skipped.` : ''}`,
      importedCount: imported.length,
      updatedCount: updated.length,
      failedCount: failed.length,
      imported,
      updated,
      failed
    });
  } catch (error) {
    next(error);
  } finally {
    connection.release();
  }
};

// PUT /api/users/teachers/:id (Super Admin - Update Teacher Profile, Subject, Classes)
const updateTeacher = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const teacherId = req.params.id;
    const { full_name, email, phone, password, subject, assigned_classes, form_master_class_id, avatar_url, teacher_code } = req.body;

    if (!full_name || (!phone && !email)) {
      return res.status(400).json({ success: false, message: 'Full name and phone number (or email) are required.' });
    }

    const formattedPhone = normalizePhone(phone || '') || null;

    if (password && String(password).trim().length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }

    let cleanTeacherCode = null;
    if (teacher_code !== undefined && teacher_code !== null && String(teacher_code).trim() !== '') {
      cleanTeacherCode = String(teacher_code).trim();
      if (!/^\d{4}$/.test(cleanTeacherCode)) {
        return res.status(400).json({ success: false, message: 'Teacher ID code must be a 4-digit number (e.g. 1001).' });
      }
      const [dupCode] = await connection.query(
        `SELECT id FROM users WHERE school_id = ? AND teacher_code = ? AND id != ? AND deleted_at IS NULL LIMIT 1`,
        [schoolId, cleanTeacherCode, teacherId]
      );
      if (dupCode.length > 0) {
        return res.status(400).json({ success: false, message: `Teacher ID code "${cleanTeacherCode}" is already in use.` });
      }
    }

    let newPasswordHash = null;
    if (password && String(password).trim().length >= 6) {
      const salt = await bcrypt.genSalt(10);
      newPasswordHash = await bcrypt.hash(String(password).trim(), salt);
    }

    await connection.beginTransaction();

    await connection.query(
      `UPDATE users
       SET full_name = ?, email = COALESCE(NULLIF(?, ''), email), phone = ?, subject = ?, assigned_classes = ?, teacher_code = COALESCE(?, teacher_code), password_hash = COALESCE(?, password_hash), avatar_url = COALESCE(?, avatar_url)
       WHERE id = ? AND school_id = ? AND role = 'teacher' AND deleted_at IS NULL`,
      [
        full_name.trim(),
        email ? email.trim().toLowerCase() : '',
        formattedPhone,
        subject ? subject.trim() : null,
        assigned_classes ? (Array.isArray(assigned_classes) ? assigned_classes.join(', ') : assigned_classes.trim()) : null,
        cleanTeacherCode,
        newPasswordHash,
        avatar_url || null,
        teacherId,
        schoolId
      ]
    );

    // Unassign previous class where this teacher was form master
    await connection.query(
      `UPDATE classes SET teacher_id = NULL WHERE teacher_id = ? AND school_id = ?`,
      [teacherId, schoolId]
    );

    // Re-assign form master class if specified
    if (form_master_class_id) {
      await connection.query(
        `UPDATE classes SET teacher_id = ? WHERE id = ? AND school_id = ?`,
        [teacherId, form_master_class_id, schoolId]
      );
    }

    await syncSubjectsFromTeacher(
      connection,
      schoolId,
      teacherId,
      subject,
      Array.isArray(assigned_classes) ? assigned_classes.join(', ') : assigned_classes,
      form_master_class_id || null
    );

    await connection.commit();

    res.json({
      success: true,
      message: 'Teacher profile, subjects, and class assignments updated successfully.'
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
};

const MAX_STUDENTS_PER_SECTION = 40;

const extractGradePrefix = (className = '') => {
  const gradeMatch = className.trim().match(/^(Grade\s+\d+)\b/i);
  if (gradeMatch) return gradeMatch[1].toLowerCase();
  const lastDash = className.lastIndexOf('-');
  if (lastDash > 0) return className.slice(0, lastDash).trim().toLowerCase();
  return null;
};

/**
 * Ensures a section never exceeds its configured capacity (default 40).
 * If the requested section is full, automatically finds the next section
 * in the same grade with < capacity students.
 */
const resolveAvailableSection = async (connection, schoolId, requestedClassId, currentStudentClassId = null, allowOverCapacity = false) => {
  const [targetRows] = await connection.query(
    `SELECT id, class_name, COALESCE(capacity, 40) AS capacity FROM classes WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
    [requestedClassId, schoolId]
  );

  if (targetRows.length === 0) {
    const err = new Error('Selected class was not found.');
    err.statusCode = 404;
    throw err;
  }

  const targetClass = targetRows[0];
  const targetCapacity = Math.max(1, Number(targetClass.capacity) || MAX_STUDENTS_PER_SECTION);

  // If updating a student and keeping them in their current class, allow it
  if (currentStudentClassId && Number(currentStudentClassId) === Number(targetClass.id)) {
    return { classId: targetClass.id, className: targetClass.class_name, rolledOver: false, fromClassName: null, capacity: targetCapacity };
  }

  const [[countRow]] = await connection.query(
    `SELECT COUNT(*) AS cnt FROM students WHERE class_id = ? AND school_id = ? AND deleted_at IS NULL`,
    [targetClass.id, schoolId]
  );

  if (allowOverCapacity || Number(countRow.cnt) < targetCapacity) {
    return { classId: targetClass.id, className: targetClass.class_name, rolledOver: false, fromClassName: null, capacity: targetCapacity };
  }

  // Target section is full (>= targetCapacity); search next section in the same grade
  const gradePrefix = extractGradePrefix(targetClass.class_name);
  if (gradePrefix) {
    const [allClasses] = await connection.query(
      `SELECT c.id, c.class_name, COALESCE(c.capacity, 40) AS capacity,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.school_id = ? AND s.deleted_at IS NULL) AS student_count
       FROM classes c
       WHERE c.school_id = ? AND c.deleted_at IS NULL
       ORDER BY c.class_name ASC, c.id ASC`,
      [schoolId, schoolId]
    );

    const sameGrade = allClasses.filter((c) => extractGradePrefix(c.class_name) === gradePrefix);
    const currentIdx = sameGrade.findIndex((c) => Number(c.id) === Number(targetClass.id));
    const orderedCandidates =
      currentIdx >= 0
        ? [...sameGrade.slice(currentIdx + 1), ...sameGrade.slice(0, currentIdx)]
        : sameGrade;

    const nextOpen = orderedCandidates.find((c) => {
      const cap = Math.max(1, Number(c.capacity) || MAX_STUDENTS_PER_SECTION);
      return Number(c.id) !== Number(targetClass.id) && Number(c.student_count) < cap;
    });

    if (nextOpen) {
      return {
        classId: nextOpen.id,
        className: nextOpen.class_name,
        rolledOver: true,
        fromClassName: targetClass.class_name,
        capacity: Math.max(1, Number(nextOpen.capacity) || MAX_STUDENTS_PER_SECTION)
      };
    }
  }

  const fullErr = new Error(
    `Section "${targetClass.class_name}" wuu buuxsamay (${targetCapacity}/${targetCapacity} arday), mana jiro section kale oo bannaan. Fadlan abuur section cusub ama kordhi xadka (capacity).`
  );
  fullErr.statusCode = 400;
  throw fullErr;
};

/**
 * Shared single-student enrollment helper used by both createStudent and bulkImportStudents.
 * Enforces the 40-student cap per section and initializes the tuition fee record.
 */
const enrollSingleStudent = async (connection, schoolId, payload) => {
  const { full_name, email, password, class_id, admission_no, tuition_amount, avatar_url, phone, parentPhone, parent_phone, allow_over_capacity } = payload;
  const formattedPhone = normalizePhone(phone || parentPhone || parent_phone || '') || null;
  const cleanAdm = String(admission_no || '').trim();
  const resolvedEmail = email && String(email).trim()
    ? String(email).trim().toLowerCase()
    : `stu_${cleanAdm.toLowerCase().replace(/[^a-z0-9]/g, '')}_${schoolId}@student.local`;

  const resolved = await resolveAvailableSection(connection, schoolId, class_id, null, Boolean(allow_over_capacity));

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password || 'Password123!', salt);

  const [userResult] = await connection.query(
    `INSERT INTO users (school_id, full_name, email, phone, password_hash, role, avatar_url)
     VALUES (?, ?, ?, ?, ?, 'student', ?)`,
    [schoolId, full_name.trim(), resolvedEmail, formattedPhone, passwordHash, avatar_url || null]
  );
  const userId = userResult.insertId;

  const [studentResult] = await connection.query(
    `INSERT INTO students (school_id, user_id, class_id, admission_no, phone)
     VALUES (?, ?, ?, ?, ?)`,
    [schoolId, userId, resolved.classId, admission_no.trim(), formattedPhone]
  );
  const studentId = studentResult.insertId;

  const parsedTuition = tuition_amount !== undefined && tuition_amount !== '' && !Number.isNaN(Number(tuition_amount))
    ? Number(tuition_amount)
    : 1500.00;
  const dueDate = new Date();
  dueDate.setMonth(dueDate.getMonth() + 3);

  await connection.query(
    `INSERT INTO fees (school_id, student_id, amount_due, amount_paid, status, due_date)
     VALUES (?, ?, ?, 0.00, 'unpaid', ?)`,
    [schoolId, studentId, parsedTuition, dueDate.toISOString().split('T')[0]]
  );

  return { studentId, userId, resolved };
};

// POST /api/users/students (Super Admin)
const createStudent = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const { full_name, email, password, class_id, admission_no, tuition_amount, avatar_url, phone, parentPhone, parent_phone, allow_over_capacity } = req.body;

    if (!full_name || !class_id || !admission_no) {
      return res.status(400).json({
        success: false,
        message: 'Full name, class_id, and admission_no are required.'
      });
    }

    await connection.beginTransaction();
    const { studentId, userId, resolved } = await enrollSingleStudent(connection, schoolId, {
      full_name,
      email,
      password,
      class_id,
      admission_no,
      tuition_amount,
      avatar_url,
      phone: phone || parentPhone || parent_phone || '',
      allow_over_capacity
    });
    await connection.commit();

    res.status(201).json({
      success: true,
      message: resolved.rolledOver
        ? `${resolved.fromClassName} wuu buuxsamay (${resolved.capacity}/${resolved.capacity}). Ardayga waxaa si toos ah loo geliyay ${resolved.className}.`
        : 'Student account and profile created successfully.',
      studentId,
      userId,
      assignedClassId: resolved.classId,
      assignedClassName: resolved.className,
      rolledOver: resolved.rolledOver
    });
  } catch (error) {
    await connection.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  } finally {
    connection.release();
  }
};

// POST /api/users/students/bulk (Super Admin - Ultra-fast Batch CSV/Excel Import)
const bulkImportStudents = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const { students } = req.body;

    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No student rows provided for import.'
      });
    }

    // 1. Pre-fetch all active students & classes in 2 fast queries (eliminates N+1 queries)
    const [existingRows] = await connection.query(
      `SELECT st.id AS student_id, st.user_id, st.phone, st.admission_no, st.class_id,
              u.full_name, u.email
       FROM students st
       JOIN users u ON u.id = st.user_id AND u.deleted_at IS NULL
       WHERE st.school_id = ? AND st.deleted_at IS NULL`,
      [schoolId]
    );

    const byAdmission = new Map();
    const byEmail = new Map();
    const byNameClass = new Map();
    for (const s of existingRows) {
      if (s.admission_no) byAdmission.set(String(s.admission_no).trim().toLowerCase(), s);
      if (s.email) byEmail.set(String(s.email).trim().toLowerCase(), s);
      if (s.full_name && s.class_id) {
        byNameClass.set(`${String(s.full_name).trim().toLowerCase()}__${s.class_id}`, s);
      }
    }

    const [classRows] = await connection.query(
      `SELECT c.id, c.class_name, COALESCE(c.capacity, 40) AS capacity,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.school_id = ? AND s.deleted_at IS NULL) AS student_count
       FROM classes c
       WHERE c.school_id = ? AND c.deleted_at IS NULL
       ORDER BY c.class_name ASC, c.id ASC`,
      [schoolId, schoolId]
    );

    const classById = new Map();
    const classCounts = new Map();
    const classesByGradePrefix = new Map();
    for (const c of classRows) {
      const cid = Number(c.id);
      const cap = Math.max(1, Number(c.capacity) || MAX_STUDENTS_PER_SECTION);
      classById.set(cid, { id: cid, class_name: c.class_name, capacity: cap });
      classCounts.set(cid, Number(c.student_count || 0));
      const gp = extractGradePrefix(c.class_name);
      if (gp) {
        if (!classesByGradePrefix.has(gp)) classesByGradePrefix.set(gp, []);
        classesByGradePrefix.get(gp).push({ id: cid, class_name: c.class_name, capacity: cap });
      }
    }

    const resolveInMemory = (requestedClassId) => {
      const cid = Number(requestedClassId);
      const target = classById.get(cid);
      if (!target) {
        return { error: 'Selected class was not found.' };
      }
      const curCount = classCounts.get(cid) || 0;
      if (curCount < target.capacity) {
        classCounts.set(cid, curCount + 1);
        return { classId: cid, className: target.class_name, rolledOver: false, fromClassName: null };
      }
      const gp = extractGradePrefix(target.class_name);
      if (gp && classesByGradePrefix.has(gp)) {
        const sameGrade = classesByGradePrefix.get(gp);
        const currentIdx = sameGrade.findIndex((c) => c.id === cid);
        const ordered = currentIdx >= 0
          ? [...sameGrade.slice(currentIdx + 1), ...sameGrade.slice(0, currentIdx)]
          : sameGrade;
        const nextOpen = ordered.find((c) => c.id !== cid && (classCounts.get(c.id) || 0) < c.capacity);
        if (nextOpen) {
          classCounts.set(nextOpen.id, (classCounts.get(nextOpen.id) || 0) + 1);
          return { classId: nextOpen.id, className: nextOpen.class_name, rolledOver: true, fromClassName: target.class_name };
        }
      }
      return {
        error: `Section "${target.class_name}" wuu buuxsamay (${target.capacity}/${target.capacity} arday), mana jiro section kale oo bannaan.`
      };
    };

    const imported = [];
    const updated = [];
    const skipped = [];
    const failed = [];
    const toUpdatePhones = [];
    const toInsert = [];
    const passwordHashCache = new Map();

    const getPasswordHash = async (rawPwd) => {
      const pwd = rawPwd && String(rawPwd).trim() ? String(rawPwd).trim() : 'Password123!';
      if (passwordHashCache.has(pwd)) return passwordHashCache.get(pwd);
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash(pwd, salt);
      passwordHashCache.set(pwd, hash);
      return hash;
    };

    const dueDate = new Date();
    dueDate.setMonth(dueDate.getMonth() + 3);
    const dueDateStr = dueDate.toISOString().split('T')[0];

    for (let i = 0; i < students.length; i++) {
      const row = students[i] || {};
      const rowNum = row.rowNumber || i + 1;
      const cleanAdmission = String(row.admission_no || '').trim();
      const cleanName = String(row.full_name || '').trim();
      const formattedPhone = normalizePhone(row.phone || row.parentPhone || row.parent_phone || '');

      if (!cleanAdmission && !cleanName) {
        failed.push({
          row: rowNum,
          full_name: cleanName,
          email: row.email || '',
          admission_no: cleanAdmission,
          error: 'Missing required fields (admission_no or full_name).'
        });
        continue;
      }

      const cleanEmail = row.email && String(row.email).trim()
        ? String(row.email).trim().toLowerCase()
        : `stu_${cleanAdmission.toLowerCase().replace(/[^a-z0-9]/g, '')}_${schoolId}@student.local`;

      // Match existing student in memory
      const existingStu =
        (cleanAdmission && byAdmission.get(cleanAdmission.toLowerCase())) ||
        (row.email && String(row.email).trim() && byEmail.get(cleanEmail)) ||
        (cleanName && row.class_id && byNameClass.get(`${cleanName.toLowerCase()}__${row.class_id}`)) ||
        null;

      if (existingStu) {
        if (formattedPhone && formattedPhone !== (existingStu.phone || '')) {
          toUpdatePhones.push({
            student_id: existingStu.student_id,
            user_id: existingStu.user_id,
            phone: formattedPhone
          });
          updated.push({
            row: rowNum,
            studentId: existingStu.student_id,
            full_name: existingStu.full_name,
            admission_no: existingStu.admission_no,
            phone: formattedPhone
          });
        } else {
          skipped.push({
            row: rowNum,
            full_name: cleanName || existingStu.full_name,
            email: cleanEmail,
            admission_no: cleanAdmission || existingStu.admission_no,
            reason: 'Already Exists / Skipped'
          });
        }
        continue;
      }

      if (!cleanName || !cleanAdmission || !row.class_id) {
        failed.push({
          row: rowNum,
          full_name: cleanName,
          email: cleanEmail,
          admission_no: cleanAdmission,
          error: 'Missing required fields for new student (full_name, admission_no, or class_id).'
        });
        continue;
      }

      const resolved = resolveInMemory(row.class_id);
      if (resolved.error) {
        failed.push({
          row: rowNum,
          full_name: cleanName,
          email: cleanEmail,
          admission_no: cleanAdmission,
          error: resolved.error
        });
        continue;
      }

      const passwordHash = await getPasswordHash(row.password);
      const parsedTuition = row.tuition_amount !== undefined && row.tuition_amount !== '' && !Number.isNaN(Number(row.tuition_amount))
        ? Number(row.tuition_amount)
        : 1500.00;

      // Track in memory to prevent duplicate admission/email within the same batch
      const placeholder = { student_id: 0, user_id: 0, phone: formattedPhone || '', admission_no: cleanAdmission, full_name: cleanName };
      byAdmission.set(cleanAdmission.toLowerCase(), placeholder);
      byEmail.set(cleanEmail, placeholder);

      toInsert.push({
        rowNum,
        cleanName,
        cleanEmail,
        cleanAdmission,
        formattedPhone: formattedPhone || null,
        passwordHash,
        avatar_url: row.avatar_url || null,
        parsedTuition,
        resolved
      });
    }

    // 2. Execute all inserts & phone updates in ONE fast transaction
    if (toInsert.length > 0 || toUpdatePhones.length > 0) {
      await connection.beginTransaction();

      if (toUpdatePhones.length > 0) {
        for (const upd of toUpdatePhones) {
          await connection.query(
            `UPDATE students SET phone = ? WHERE id = ? AND school_id = ?`,
            [upd.phone, upd.student_id, schoolId]
          );
          await connection.query(
            `UPDATE users SET phone = ? WHERE id = ? AND school_id = ?`,
            [upd.phone, upd.user_id, schoolId]
          );
        }
      }

      if (toInsert.length > 0) {
        const userValues = toInsert.map((item) => [
          schoolId,
          item.cleanName,
          item.cleanEmail,
          item.formattedPhone,
          item.passwordHash,
          'student',
          item.avatar_url
        ]);
        const [userRes] = await connection.query(
          `INSERT INTO users (school_id, full_name, email, phone, password_hash, role, avatar_url) VALUES ?`,
          [userValues]
        );
        const firstUserId = userRes.insertId;

        const studentValues = toInsert.map((item, idx) => [
          schoolId,
          firstUserId + idx,
          item.resolved.classId,
          item.cleanAdmission,
          item.formattedPhone
        ]);
        const [stuRes] = await connection.query(
          `INSERT INTO students (school_id, user_id, class_id, admission_no, phone) VALUES ?`,
          [studentValues]
        );
        const firstStuId = stuRes.insertId;

        const feeValues = toInsert.map((item, idx) => [
          schoolId,
          firstStuId + idx,
          item.parsedTuition,
          0.00,
          'unpaid',
          dueDateStr
        ]);
        await connection.query(
          `INSERT INTO fees (school_id, student_id, amount_due, amount_paid, status, due_date) VALUES ?`,
          [feeValues]
        );

        toInsert.forEach((item, idx) => {
          imported.push({
            row: item.rowNum,
            studentId: firstStuId + idx,
            userId: firstUserId + idx,
            full_name: item.cleanName,
            email: item.cleanEmail,
            admission_no: item.cleanAdmission,
            phone: item.formattedPhone || '',
            assignedClassId: item.resolved.classId,
            assignedClassName: item.resolved.className,
            rolledOver: item.resolved.rolledOver,
            fromClassName: item.resolved.fromClassName
          });
        });
      }

      await connection.commit();
    }

    const rolledOverCount = imported.filter((item) => item.rolledOver).length;

    res.status(imported.length > 0 || updated.length > 0 || skipped.length > 0 ? 201 : 400).json({
      success: imported.length > 0 || updated.length > 0 || skipped.length > 0,
      message: `${imported.length} new student(s) imported.${updated.length > 0 ? ` ${updated.length} phone number(s) updated.` : ''}${skipped.length > 0 ? ` ${skipped.length} skipped.` : ''}${failed.length > 0 ? ` ${failed.length} error(s).` : ''}`,
      importedCount: imported.length,
      updatedCount: updated.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      rolledOverCount,
      imported,
      updated,
      skipped,
      failed
    });
  } catch (error) {
    try { await connection.rollback(); } catch (e) { /* ignore */ }
    next(error);
  } finally {
    connection.release();
  }
};

// DELETE /api/users/:id (Super Admin - Soft Delete)
const deleteUser = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const userId = req.params.id;

    if (Number(userId) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
    }

    await connection.beginTransaction();

    // Soft delete user
    const [userRes] = await connection.query(
      `UPDATE users SET deleted_at = NOW() WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [userId, schoolId]
    );

    if (userRes.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'User not found or already deleted.' });
    }

    // Soft delete student profile if exists
    await connection.query(
      `UPDATE students SET deleted_at = NOW() WHERE user_id = ? AND school_id = ? AND deleted_at IS NULL`,
      [userId, schoolId]
    );

    // Unassign classes if teacher
    await connection.query(
      `UPDATE classes SET teacher_id = NULL WHERE teacher_id = ? AND school_id = ?`,
      [userId, schoolId]
    );

    await connection.commit();
    res.json({ success: true, message: 'User record soft-deleted successfully.' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
};

// POST /api/users/teachers/bulk-delete (Super Admin - Fast single-query soft-delete for teachers)
const bulkDeleteTeachers = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const { teacherIds = [] } = req.body;
    const numericIds = Array.isArray(teacherIds)
      ? teacherIds.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0 && n !== Number(req.user.id))
      : [];

    if (numericIds.length === 0) {
      return res.json({ success: true, deletedCount: 0, message: 'No teachers selected to delete.' });
    }

    await connection.beginTransaction();

    const [delRes] = await connection.query(
      `UPDATE users
       SET deleted_at = NOW()
       WHERE school_id = ? AND role = 'teacher' AND deleted_at IS NULL AND id IN (?)`,
      [schoolId, numericIds]
    );

    await connection.query(
      `UPDATE classes
       SET teacher_id = NULL
       WHERE school_id = ? AND teacher_id IN (?)`,
      [schoolId, numericIds]
    );

    await connection.commit();
    res.json({
      success: true,
      deletedCount: delRes.affectedRows,
      message: `${delRes.affectedRows} teacher(s) moved to Recycle Bin.`
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
};

// GET /api/users/trash (Super Admin - View soft-deleted records)
const getTrashRecords = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;

    const [deletedUsers] = await pool.query(
      `SELECT id, full_name, email, role, avatar_url, deleted_at
       FROM users
       WHERE school_id = ? AND deleted_at IS NOT NULL
       ORDER BY deleted_at DESC`,
      [schoolId]
    );

    const [deletedClasses] = await pool.query(
      `SELECT id, class_name, deleted_at
       FROM classes
       WHERE school_id = ? AND deleted_at IS NOT NULL
       ORDER BY deleted_at DESC`,
      [schoolId]
    );

    res.json({
      success: true,
      trash: {
        users: deletedUsers,
        classes: deletedClasses
      }
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/restore (Super Admin - Fast, single-query soft-delete restore)
const restoreRecord = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { type, id } = req.body;

    if (!type || !id) {
      return res.status(400).json({ success: false, message: 'Record type and id are required.' });
    }

    if (type === 'user') {
      await Promise.all([
        pool.query(`UPDATE users SET deleted_at = NULL WHERE id = ? AND school_id = ?`, [id, schoolId]),
        pool.query(`UPDATE students SET deleted_at = NULL WHERE user_id = ? AND school_id = ?`, [id, schoolId])
      ]);
    } else if (type === 'class') {
      await pool.query(`UPDATE classes SET deleted_at = NULL WHERE id = ? AND school_id = ?`, [id, schoolId]);
    } else {
      return res.status(400).json({ success: false, message: 'Invalid record type.' });
    }

    res.json({ success: true, message: `${type} restored successfully.`, type, id });
  } catch (error) {
    next(error);
  }
};

// POST /api/users/restore-all (Super Admin - Bulk restore all soft-deleted users or classes)
const restoreAllRecords = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { type = 'users' } = req.body;

    if (type === 'users') {
      const [userRes] = await pool.query(
        `UPDATE users SET deleted_at = NULL WHERE school_id = ? AND deleted_at IS NOT NULL`,
        [schoolId]
      );
      await pool.query(
        `UPDATE students SET deleted_at = NULL WHERE school_id = ? AND deleted_at IS NOT NULL`,
        [schoolId]
      );
      return res.json({
        success: true,
        message: `${userRes.affectedRows} deleted user(s) restored in one batch.`,
        restoredCount: userRes.affectedRows
      });
    }

    if (type === 'classes') {
      const [clsRes] = await pool.query(
        `UPDATE classes SET deleted_at = NULL WHERE school_id = ? AND deleted_at IS NOT NULL`,
        [schoolId]
      );
      return res.json({
        success: true,
        message: `${clsRes.affectedRows} deleted class(es) restored in one batch.`,
        restoredCount: clsRes.affectedRows
      });
    }

    return res.status(400).json({ success: false, message: 'Invalid bulk restore type.' });
  } catch (error) {
    next(error);
  }
};

// PUT /api/users/students/:id (Super Admin - Update Student Details)
const updateStudent = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const studentId = req.params.id; // students.id
    const { full_name, email, class_id, admission_no, avatar_url, phone, parentPhone, parent_phone, allow_over_capacity } = req.body;
    const formattedPhone = normalizePhone(phone || parentPhone || parent_phone || '') || null;

    if (!full_name || !class_id || !admission_no) {
      return res.status(400).json({
        success: false,
        message: 'Full name, class_id, and admission_no are required.'
      });
    }

    await connection.beginTransaction();

    const [stuRows] = await connection.query(
      `SELECT user_id, class_id FROM students WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [studentId, schoolId]
    );

    if (stuRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    const userId = stuRows[0].user_id;
    const resolved = await resolveAvailableSection(connection, schoolId, class_id, stuRows[0].class_id, Boolean(allow_over_capacity));

    // Update users table
    await connection.query(
      `UPDATE users
       SET full_name = ?, email = COALESCE(NULLIF(?, ''), email), phone = ?, avatar_url = COALESCE(?, avatar_url)
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [full_name.trim(), email ? email.trim().toLowerCase() : '', formattedPhone, avatar_url || null, userId, schoolId]
    );

    // Update students table
    await connection.query(
      `UPDATE students
       SET class_id = ?, admission_no = ?, phone = ?
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [resolved.classId, admission_no.trim(), formattedPhone, studentId, schoolId]
    );

    await connection.commit();

    res.json({
      success: true,
      message: resolved.rolledOver
        ? `${resolved.fromClassName} wuu buuxsamay (${resolved.capacity}/${resolved.capacity}). Ardayga waxaa loo wareejiyay ${resolved.className}.`
        : 'Student profile updated successfully.',
      assignedClassId: resolved.classId,
      assignedClassName: resolved.className,
      rolledOver: resolved.rolledOver
    });
  } catch (error) {
    await connection.rollback();
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  } finally {
    connection.release();
  }
};

module.exports = {
  getTeachers,
  getStudents,
  createTeacher,
  bulkImportTeachers,
  updateTeacher,
  createStudent,
  bulkImportStudents,
  updateStudent,
  deleteUser,
  bulkDeleteTeachers,
  getTrashRecords,
  restoreRecord,
  restoreAllRecords
};
