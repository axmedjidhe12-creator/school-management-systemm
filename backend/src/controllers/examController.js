const pool = require('../config/db');
const { sendExamResultEmail } = require('../utils/emailService');
const { dispatchPhoneNotifications } = require('../utils/phoneService');

const getLetterGrade = (pts) => {
  const n = Number(pts);
  if (Number.isNaN(n)) return '-';
  if (n >= 90) return 'A+';
  if (n >= 80) return 'A';
  if (n >= 70) return 'B';
  if (n >= 60) return 'C';
  if (n >= 50) return 'D';
  return 'F';
};

const hasNumericValue = (val) => val !== '' && val !== null && val !== undefined && !Number.isNaN(Number(val));
const clampMark = (val, max) => Math.min(max, Math.max(0, Number(val)));

/**
 * Normalizes breakdown marks (20 Exam1 + 20 Exam2 + 10 Book Eval + 50 Final = 100)
 * and falls back to legacy single `points` when no breakdown fields are supplied.
 */
const parseExamMarks = (item = {}) => {
  const exam1 = hasNumericValue(item.exam1_marks) ? clampMark(item.exam1_marks, 20) : null;
  const exam2 = hasNumericValue(item.exam2_marks) ? clampMark(item.exam2_marks, 20) : null;
  const bookEval = hasNumericValue(item.book_evaluation) ? clampMark(item.book_evaluation, 10) : null;
  const finalMarks = hasNumericValue(item.final_marks) ? clampMark(item.final_marks, 50) : null;

  const hasBreakdown = exam1 !== null || exam2 !== null || bookEval !== null || finalMarks !== null;
  let points = null;

  if (hasBreakdown) {
    const sum = (exam1 || 0) + (exam2 || 0) + (bookEval || 0) + (finalMarks || 0);
    points = Math.min(100, Number(sum.toFixed(2)));
  } else if (hasNumericValue(item.points)) {
    points = clampMark(item.points, 100);
  }

  return {
    exam1_marks: exam1,
    exam2_marks: exam2,
    book_evaluation: bookEval,
    final_marks: finalMarks,
    points
  };
};

// GET /api/exams
const getExams = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { student_id, class_id, term } = req.query;

    let query = `
      SELECT e.id, e.school_id, e.student_id, e.subject,
             e.exam1_marks, e.exam2_marks, e.book_evaluation, e.final_marks,
             e.points, e.term, e.remarks,
             u.full_name AS student_name, u.email AS student_email,
             st.admission_no, st.phone AS student_phone, c.id AS class_id, c.class_name
      FROM exams_performance e
      JOIN students st ON st.id = e.student_id AND st.deleted_at IS NULL
      JOIN users u ON u.id = st.user_id AND u.deleted_at IS NULL
      JOIN classes c ON c.id = st.class_id AND c.deleted_at IS NULL
      WHERE e.school_id = ? AND e.deleted_at IS NULL
    `;
    const params = [schoolId];

    // If Student role, force query to their own student profile
    if (req.user.role === 'student') {
      if (!req.user.student_id) {
        return res.status(404).json({ success: false, message: 'Student profile not linked to user.' });
      }
      query += ` AND e.student_id = ?`;
      params.push(req.user.student_id);
    } else {
      if (student_id) {
        query += ` AND e.student_id = ?`;
        params.push(student_id);
      }
      if (class_id) {
        query += ` AND st.class_id = ?`;
        params.push(class_id);
      }
    }

    // If Teacher role with assigned subject, restrict view strictly to their own subject
    if (req.user.role === 'teacher' && req.user.subject) {
      query += ` AND LOWER(e.subject) = LOWER(?)`;
      params.push(req.user.subject.trim());
    }

    if (term) {
      query += ` AND e.term = ?`;
      params.push(term);
    }

    query += ` ORDER BY e.id DESC`;

    const [exams] = await pool.query(query, params);
    res.json({ success: true, exams });
  } catch (error) {
    next(error);
  }
};

// POST /api/exams (Teachers & Super Admin)
const recordExam = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const { student_id, subject, term, remarks, notify_student } = req.body;
    const parsed = parseExamMarks(req.body);

    if (!student_id || !subject || parsed.points === null || !term) {
      return res.status(400).json({
        success: false,
        message: 'student_id, subject, marks/points, and term are required.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO exams_performance
         (school_id, student_id, subject, exam1_marks, exam2_marks, book_evaluation, final_marks, points, term, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        schoolId,
        student_id,
        subject.trim(),
        parsed.exam1_marks,
        parsed.exam2_marks,
        parsed.book_evaluation,
        parsed.final_marks,
        parsed.points,
        term.trim(),
        remarks ? remarks.trim() : null
      ]
    );

    // Automated SendGrid Email Notification
    if (notify_student) {
      const [students] = await pool.query(
        `SELECT u.full_name, u.email
         FROM students st
         JOIN users u ON u.id = st.user_id
         WHERE st.id = ? AND st.school_id = ?`,
        [student_id, schoolId]
      );

      if (students.length > 0) {
        await sendExamResultEmail({
          school_id: schoolId,
          to: students[0].email,
          studentName: students[0].full_name,
          subjectName: subject.trim(),
          points: parsed.points,
          exam1_marks: parsed.exam1_marks,
          exam2_marks: parsed.exam2_marks,
          book_evaluation: parsed.book_evaluation,
          final_marks: parsed.final_marks,
          term: term.trim(),
          remarks: remarks || ''
        });
      }
    }

    res.status(201).json({
      success: true,
      message: 'Exam score recorded successfully.',
      examId: result.insertId
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/exams/batch (Excel-style Batch Points Entry)
const recordBatchExams = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const schoolId = req.user.school_id;
    const { subject, term, scores, notify_students } = req.body;
    const effectiveSubject =
      req.user.role === 'teacher' && req.user.subject
        ? req.user.subject.trim()
        : (subject ? subject.trim() : '');

    if (!effectiveSubject || !term || !Array.isArray(scores)) {
      return res.status(400).json({
        success: false,
        message: 'subject, term, and scores array are required.'
      });
    }

    await connection.beginTransaction();

    let processedCount = 0;
    const notificationsToSend = [];

    for (const item of scores) {
      const parsed = parseExamMarks(item);
      if (parsed.points === null) {
        continue; // skip unentered rows
      }

      const remarksText = item.remarks ? item.remarks.trim() : null;
      const studentId = Number(item.student_id);

      // Check if existing record for this student, subject, and term
      const [existing] = await connection.query(
        `SELECT id FROM exams_performance 
         WHERE school_id = ? AND student_id = ? AND subject = ? AND term = ? AND deleted_at IS NULL`,
        [schoolId, studentId, effectiveSubject, term.trim()]
      );

      if (existing.length > 0) {
        await connection.query(
          `UPDATE exams_performance 
           SET exam1_marks = ?, exam2_marks = ?, book_evaluation = ?, final_marks = ?, points = ?, remarks = ? 
           WHERE id = ?`,
          [
            parsed.exam1_marks,
            parsed.exam2_marks,
            parsed.book_evaluation,
            parsed.final_marks,
            parsed.points,
            remarksText,
            existing[0].id
          ]
        );
      } else {
        await connection.query(
          `INSERT INTO exams_performance
             (school_id, student_id, subject, exam1_marks, exam2_marks, book_evaluation, final_marks, points, term, remarks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            schoolId,
            studentId,
            effectiveSubject,
            parsed.exam1_marks,
            parsed.exam2_marks,
            parsed.book_evaluation,
            parsed.final_marks,
            parsed.points,
            term.trim(),
            remarksText
          ]
        );
      }
      processedCount++;

      if (notify_students) {
        notificationsToSend.push({
          studentId,
          ...parsed,
          remarks: remarksText || ''
        });
      }
    }

    await connection.commit();

    // Build per-student WhatsApp/SMS queue + async email notification dispatch if requested
    let whatsappQueue = [];
    if (notificationsToSend.length > 0) {
      const studentIds = notificationsToSend.map((n) => n.studentId);
      const [stuRows] = await pool.query(
        `SELECT st.id AS student_id, st.admission_no, st.phone, u.full_name, u.email
         FROM students st
         JOIN users u ON u.id = st.user_id
         WHERE st.id IN (?) AND st.school_id = ?`,
        [studentIds, schoolId]
      );
      const stuMap = new Map(stuRows.map((r) => [Number(r.student_id), r]));

      const phoneItems = [];
      for (const item of notificationsToSend) {
        const stu = stuMap.get(Number(item.studentId));
        if (!stu) continue;
        const letterGrade = getLetterGrade(item.points);
        phoneItems.push({
          student_id: stu.student_id,
          student_name: stu.full_name,
          admission_no: stu.admission_no,
          phone: stu.phone,
          message: `Natiijada Imtixaanka (${term.trim()} - ${effectiveSubject}): ${stu.full_name} (${stu.admission_no}) | Exam 1: ${item.exam1_marks ?? '-'}/20, Exam 2: ${item.exam2_marks ?? '-'}/20, Book Eval: ${item.book_evaluation ?? '-'}/10, Final: ${item.final_marks ?? '-'}/50 | Total: ${item.points}/100 (Grade: ${letterGrade})`
        });
      }

      whatsappQueue = await dispatchPhoneNotifications(phoneItems);

      (async () => {
        try {
          for (const item of notificationsToSend) {
            const stu = stuMap.get(Number(item.studentId));
            if (stu && stu.email && !stu.email.endsWith('.local')) {
              await sendExamResultEmail({
                school_id: schoolId,
                to: stu.email,
                studentName: stu.full_name,
                subjectName: effectiveSubject,
                points: item.points,
                exam1_marks: item.exam1_marks,
                exam2_marks: item.exam2_marks,
                book_evaluation: item.book_evaluation,
                final_marks: item.final_marks,
                term: term.trim(),
                remarks: item.remarks
              });
            }
          }
        } catch (mailErr) {
          console.error('Batch email dispatch error:', mailErr);
        }
      })();
    }

    res.status(200).json({
      success: true,
      message: `Successfully saved ${processedCount} student grades.`,
      count: processedCount,
      whatsappQueue
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
};

// PUT /api/exams/:id (Teachers & Super Admin)
const updateExam = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const examId = req.params.id;
    const { subject, term, remarks } = req.body;
    const parsed = parseExamMarks(req.body);

    const [result] = await pool.query(
      `UPDATE exams_performance
       SET subject = ?, exam1_marks = ?, exam2_marks = ?, book_evaluation = ?, final_marks = ?, points = ?, term = ?, remarks = ?
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [
        subject.trim(),
        parsed.exam1_marks,
        parsed.exam2_marks,
        parsed.book_evaluation,
        parsed.final_marks,
        parsed.points ?? 0,
        term.trim(),
        remarks ? remarks.trim() : null,
        examId,
        schoolId
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Exam record not found.' });
    }

    res.json({ success: true, message: 'Exam score updated successfully.' });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/exams/:id (Teachers & Super Admin - Soft Delete)
const deleteExam = async (req, res, next) => {
  try {
    const schoolId = req.user.school_id;
    const examId = req.params.id;

    const [result] = await pool.query(
      `UPDATE exams_performance
       SET deleted_at = NOW()
       WHERE id = ? AND school_id = ? AND deleted_at IS NULL`,
      [examId, schoolId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Exam record not found.' });
    }

    res.json({ success: true, message: 'Exam record soft-deleted successfully.' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getExams,
  recordExam,
  recordBatchExams,
  updateExam,
  deleteExam
};
