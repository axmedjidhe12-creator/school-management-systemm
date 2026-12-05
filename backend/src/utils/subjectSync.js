/**
 * Auto-creates & links Subjects (and any missing Classes) from Teacher data:
 * - Parses comma/slash-separated Subject(s)
 * - Parses comma-separated Classes Taught + range expressions ("Grade 1-A to Grade 5-A", "Grade 6-A to Grade 9-A")
 * - Deduplicates subject-teacher-class mappings cleanly
 */

const expandClassExpressions = (rawText = '') => {
  const raw = String(rawText || '').trim();
  if (!raw) return [];
  const tokens = raw
    .split(/[,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const expanded = [];
  for (const tok of tokens) {
    const rangeMatch = tok.match(
      /^(?:grade\s*)?(\d+)\s*(?:-\s*([a-z]))?\s*(?:to|–|—)\s*(?:grade\s*)?(\d+)\s*(?:-\s*([a-z]))?$/i
    );
    if (rangeMatch) {
      const startGrade = Number(rangeMatch[1]);
      const startSec = (rangeMatch[2] || '').toUpperCase();
      const endGrade = Number(rangeMatch[3]);
      const endSec = (rangeMatch[4] || startSec || 'A').toUpperCase();
      if (Number.isFinite(startGrade) && Number.isFinite(endGrade) && startGrade <= endGrade && endGrade - startGrade <= 20) {
        const sec = startSec || endSec || 'A';
        for (let g = startGrade; g <= endGrade; g++) {
          expanded.push(`Grade ${g}-${sec}`);
        }
        continue;
      }
    }

    // Normalize bare "10-A" -> "Grade 10-A"
    const bareMatch = tok.match(/^(\d+)\s*-\s*([a-z])$/i);
    if (bareMatch) {
      expanded.push(`Grade ${bareMatch[1]}-${bareMatch[2].toUpperCase()}`);
    } else {
      expanded.push(tok);
    }
  }

  return Array.from(new Set(expanded));
};

const parseSubjectNames = (rawSubject = '') => {
  return Array.from(
    new Set(
      String(rawSubject || '')
        .split(/[,/&]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
};

const parseClassIdsJson = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  } catch (e) { /* ignore */ }
  return [];
};

const syncSubjectsFromTeacher = async (
  connection,
  schoolId,
  teacherId,
  subjectText,
  assignedClassesText,
  formMasterClassId = null
) => {
  const subjectNames = parseSubjectNames(subjectText);
  if (!teacherId || subjectNames.length === 0) {
    return { syncedSubjects: 0, createdClasses: 0 };
  }

  const [existingClasses] = await connection.query(
    `SELECT id, class_name FROM classes WHERE school_id = ? AND deleted_at IS NULL`,
    [schoolId]
  );
  const byLowerName = new Map(
    existingClasses.map((c) => [String(c.class_name || '').trim().toLowerCase(), Number(c.id)])
  );

  const targetClassIds = new Set();
  if (formMasterClassId && Number(formMasterClassId) > 0) {
    targetClassIds.add(Number(formMasterClassId));
  }

  let createdClasses = 0;
  const rawAssigned = String(assignedClassesText || '').trim();
  if (rawAssigned.toLowerCase().includes('all classes')) {
    existingClasses.forEach((c) => targetClassIds.add(Number(c.id)));
  } else if (rawAssigned) {
    const expandedNames = expandClassExpressions(rawAssigned);
    for (const clsName of expandedNames) {
      const lower = clsName.trim().toLowerCase();
      let matchedId = byLowerName.get(lower);

      if (!matchedId) {
        const stripped = lower.replace(/^grade\s+/i, '');
        for (const [key, cid] of byLowerName.entries()) {
          if (key.replace(/^grade\s+/i, '') === stripped) {
            matchedId = cid;
            break;
          }
        }
      }

      if (!matchedId) {
        // Auto-create missing class referenced in Classes Taught
        const [insRes] = await connection.query(
          `INSERT INTO classes (school_id, class_name, teacher_id, capacity) VALUES (?, ?, NULL, 40)`,
          [schoolId, clsName.trim()]
        );
        matchedId = insRes.insertId;
        byLowerName.set(lower, matchedId);
        createdClasses++;
      }

      if (matchedId) {
        targetClassIds.add(Number(matchedId));
      }
    }
  }

  const classIdArray = Array.from(targetClassIds);
  let syncedSubjects = 0;

  for (const subjName of subjectNames) {
    const [existingSubj] = await connection.query(
      `SELECT id, class_ids FROM subjects
       WHERE school_id = ? AND teacher_id = ? AND LOWER(subject_name) = LOWER(?) AND deleted_at IS NULL
       LIMIT 1`,
      [schoolId, teacherId, subjName]
    );

    if (existingSubj.length > 0) {
      const prevIds = parseClassIdsJson(existingSubj[0].class_ids);
      const mergedIds = Array.from(new Set([...prevIds, ...classIdArray]));
      await connection.query(
        `UPDATE subjects SET class_ids = ? WHERE id = ?`,
        [JSON.stringify(mergedIds), existingSubj[0].id]
      );
    } else {
      await connection.query(
        `INSERT INTO subjects (school_id, subject_name, teacher_id, class_ids)
         VALUES (?, ?, ?, ?)`,
        [schoolId, subjName, teacherId, JSON.stringify(classIdArray)]
      );
    }
    syncedSubjects++;
  }

  return { syncedSubjects, createdClasses };
};

module.exports = {
  expandClassExpressions,
  parseSubjectNames,
  syncSubjectsFromTeacher
};
