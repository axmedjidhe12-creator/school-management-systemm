import React, { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { printTableReport } from '../utils/printTableReport';
import * as XLSX from '../utils/xlsx.mjs';
import WhatsAppDispatchModal from '../components/WhatsAppDispatchModal';
import StudentGradesModal from '../components/StudentGradesModal';
import {
  CheckSquare, Award, Users, Check, AlertCircle, Send, BookOpen,
  FileSpreadsheet, Table, Calculator, TrendingUp, Save, Search,
  CheckCircle2, RefreshCw, Sparkles, Filter, Info, ArrowDown, Lock, Printer, ChevronDown,
  Download, MessageCircle, X
} from 'lucide-react';

const EXAM_COMPONENTS = [
  { key: 'exam1_marks', label: 'Exam 1', max: 20 },
  { key: 'exam2_marks', label: 'Exam 2', max: 20 },
  { key: 'book_evaluation', label: 'Book Eval', max: 10 },
  { key: 'final_marks', label: 'Final', max: 50 }
];

const emptyScoreRow = () => ({
  exam1_marks: '',
  exam2_marks: '',
  book_evaluation: '',
  final_marks: '',
  remarks: ''
});

const computeRowTotal = (row) => {
  if (!row) return '';
  const hasAny = EXAM_COMPONENTS.some(
    ({ key }) => row[key] !== '' && row[key] !== null && row[key] !== undefined && !Number.isNaN(Number(row[key]))
  );
  if (!hasAny) return '';
  const sum = EXAM_COMPONENTS.reduce((acc, { key, max }) => {
    const val = row[key];
    if (val === '' || val === null || val === undefined || Number.isNaN(Number(val))) return acc;
    return acc + Math.min(max, Math.max(0, Number(val)));
  }, 0);
  return Math.min(100, Number(sum.toFixed(2)));
};

export const TeacherDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('exams'); // Default to exams so teachers see Excel grid immediately!
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [students, setStudents] = useState([]);
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [attendanceRecords, setAttendanceRecords] = useState({});
  const [actionMsg, setActionMsg] = useState('');

  // Exam state - synced to teacher's assigned subject(s) & class(es)
  const [exams, setExams] = useState([]);
  const [teacherSubjects, setTeacherSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [activeSchoolTerm, setActiveSchoolTerm] = useState('Term 1 - 2026');
  const [spreadsheetTerm, setSpreadsheetTerm] = useState('Term 1 - 2026');
  const [spreadsheetScores, setSpreadsheetScores] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [notifyBatch, setNotifyBatch] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [excelViewMode, setExcelViewMode] = useState('spreadsheet'); // 'spreadsheet' | 'history'
  const [showClassPicker, setShowClassPicker] = useState(false);
  const [waModal, setWaModal] = useState({ open: false, title: '', queue: [] });
  const [homeworkModal, setHomeworkModal] = useState({ open: false, title: '', details: '' });
  const [gradesModalStudent, setGradesModalStudent] = useState(null);

  const scoreInputRefs = useRef({});
  const classPickerRef = useRef(null);

  useEffect(() => {
    if (!showClassPicker) return;
    const handleOutside = (e) => {
      if (classPickerRef.current && !classPickerRef.current.contains(e.target)) {
        setShowClassPicker(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showClassPicker]);

  const loadInitial = async () => {
    try {
      const [classRes, schoolRes, subjRes] = await Promise.all([
        apiRequest('/classes'),
        apiRequest('/schools/current').catch(() => null),
        apiRequest('/subjects').catch(() => null)
      ]);

      const loadedSubjs = subjRes?.success && Array.isArray(subjRes.subjects) ? subjRes.subjects : [];
      setTeacherSubjects(loadedSubjs);
      const subjectClassIds = new Set(
        loadedSubjs.flatMap((s) => (Array.isArray(s.class_ids) ? s.class_ids.map(Number) : []))
      );

      if (schoolRes?.success && schoolRes.school?.active_term) {
        setActiveSchoolTerm(schoolRes.school.active_term);
        setSpreadsheetTerm(schoolRes.school.active_term);
      }

      if (classRes.success && classRes.classes.length > 0) {
        const rawAssigned = String(user?.assigned_classes || '').trim();
        let filteredClasses = classRes.classes;

        if ((rawAssigned && !rawAssigned.toLowerCase().includes('all classes')) || subjectClassIds.size > 0) {
          const tokens = rawAssigned && !rawAssigned.toLowerCase().includes('all classes')
            ? rawAssigned.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
            : [];

          const matched = classRes.classes.filter((c) => {
            const cName = c.class_name.trim().toLowerCase();
            const cStripped = cName.replace(/^grade\s+/i, '');
            const isFormMaster = Number(c.teacher_id) === Number(user?.id);
            const inCreatedSubject = subjectClassIds.has(Number(c.id));
            const matchesToken = tokens.some((tok) => {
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
            return isFormMaster || inCreatedSubject || matchesToken;
          });

          if (matched.length > 0) {
            filteredClasses = matched;
          }
        }

        // Deduplicate by id and natural-sort: Grade 1..12 then Section A, B, C
        const uniqueMap = new Map();
        filteredClasses.forEach((c) => uniqueMap.set(c.id, c));
        const sortedClasses = Array.from(uniqueMap.values()).sort((a, b) =>
          a.class_name.localeCompare(b.class_name, undefined, { numeric: true, sensitivity: 'base' })
        );

        setClasses(sortedClasses);
        setSelectedClass((prev) => {
          if (prev && sortedClasses.some((c) => String(c.id) === String(prev))) return prev;
          const formMaster = sortedClasses.find((c) => Number(c.teacher_id) === Number(user?.id));
          const preferred = formMaster || sortedClasses.find((c) => Number(c.student_count || 0) > 0) || sortedClasses[0];
          return preferred ? preferred.id : '';
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadInitial();
    }
  }, [user?.id, user?.assigned_classes]);

  // Derive available subjects for the selected class (from Create Subject assignments + user.subject fallback)
  const availableSubjectsForClass = React.useMemo(() => {
    const cid = Number(selectedClass);
    const forClass = teacherSubjects
      .filter((s) => Array.isArray(s.class_ids) && s.class_ids.includes(cid))
      .map((s) => s.subject_name)
      .filter(Boolean);
    const allTeacherSubj = teacherSubjects.map((s) => s.subject_name).filter(Boolean);
    const profileSubj = String(user?.subject || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const combined = forClass.length > 0 ? forClass : (allTeacherSubj.length > 0 ? allTeacherSubj : profileSubj);
    const unique = Array.from(new Set(combined));
    return unique.length > 0 ? unique : ['Mathematics'];
  }, [teacherSubjects, selectedClass, user?.subject]);

  const spreadsheetSubject = availableSubjectsForClass.includes(selectedSubject)
    ? selectedSubject
    : availableSubjectsForClass[0];

  const loadClassStudents = async () => {
    if (!selectedClass) return;
    try {
      const [stuRes, examRes] = await Promise.all([
        apiRequest(`/users/students?class_id=${selectedClass}`),
        apiRequest(`/exams?class_id=${selectedClass}`)
      ]);

      if (stuRes.success) {
        setStudents(stuRes.students);
        // Pre-fill attendance as present
        const initialAtt = {};
        stuRes.students.forEach((s) => {
          initialAtt[s.student_id] = 'present';
        });
        setAttendanceRecords(initialAtt);
      }
      if (examRes.success) setExams(examRes.exams);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadClassStudents();
  }, [selectedClass]);

  // Sync spreadsheetScores whenever students, exams, subject, or term change
  useEffect(() => {
    if (students.length === 0) {
      setSpreadsheetScores({});
      return;
    }
    const initialScores = {};
    students.forEach((s) => {
      const existingExam = exams.find(
        (ex) =>
          Number(ex.student_id) === Number(s.student_id) &&
          ex.subject?.toLowerCase() === spreadsheetSubject.trim().toLowerCase() &&
          ex.term === spreadsheetTerm
      );
      initialScores[s.student_id] = existingExam
        ? {
            exam1_marks: existingExam.exam1_marks !== null && existingExam.exam1_marks !== undefined ? String(existingExam.exam1_marks) : '',
            exam2_marks: existingExam.exam2_marks !== null && existingExam.exam2_marks !== undefined ? String(existingExam.exam2_marks) : '',
            book_evaluation: existingExam.book_evaluation !== null && existingExam.book_evaluation !== undefined ? String(existingExam.book_evaluation) : '',
            final_marks: existingExam.final_marks !== null && existingExam.final_marks !== undefined ? String(existingExam.final_marks) : '',
            remarks: existingExam.remarks || ''
          }
        : emptyScoreRow();
    });
    setSpreadsheetScores(initialScores);
  }, [students, exams, spreadsheetSubject, spreadsheetTerm]);

  const showNotification = (msg) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(''), 4000);
  };

  // Grade calculation helper
  const getGradeInfo = (score) => {
    if (score === '' || score === null || score === undefined || isNaN(score)) {
      return { grade: '-', label: 'Not Graded', color: '#94a3b8', bg: '#f1f5f9' };
    }
    const n = Number(score);
    if (n >= 90) return { grade: 'A+', label: 'Aad u Sareeya (Excellent)', color: '#16a34a', bg: '#dcfce7' };
    if (n >= 80) return { grade: 'A', label: 'Wanaagsan (Very Good)', color: '#2563eb', bg: '#dbeafe' };
    if (n >= 70) return { grade: 'B', label: 'Dhexdhexaad (Good)', color: '#0891b2', bg: '#cffafe' };
    if (n >= 60) return { grade: 'C', label: 'Gudbay (Pass)', color: '#d97706', bg: '#fef3c7' };
    if (n >= 50) return { grade: 'D', label: 'U Dhaw (Low Pass)', color: '#ea580c', bg: '#ffedd5' };
    return { grade: 'F', label: 'Dhacay (Needs Improvement)', color: '#dc2626', bg: '#fee2e2' };
  };

  // Update a single cell in the spreadsheet (with max mark clamping for exam components)
  const handleScoreChange = (studentId, field, val, max = null) => {
    let nextVal = val;
    if (max !== null && val !== '') {
      const num = Number(val);
      if (!Number.isNaN(num)) {
        if (num > max) nextVal = String(max);
        else if (num < 0) nextVal = '0';
      }
    }
    setSpreadsheetScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || emptyScoreRow()),
        [field]: nextVal
      }
    }));
  };

  // Reset all 4 mark fields for a single student row
  const handleResetStudentRow = (studentId) => {
    setSpreadsheetScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || emptyScoreRow()),
        exam1_marks: '',
        exam2_marks: '',
        book_evaluation: '',
        final_marks: ''
      }
    }));
  };

  // Quick fill remarks
  const handleQuickFillRemarks = (phrase) => {
    setSpreadsheetScores((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((id) => {
        if (computeRowTotal(updated[id]) !== '' && !updated[id].remarks) {
          updated[id] = { ...updated[id], remarks: phrase };
        }
      });
      return updated;
    });
  };

  // Clear all entered points
  const handleClearAllScores = () => {
    if (!window.confirm('Ma hubtaa inaad tirtirto dhammaan dhibcaha aad ku qortay shaxda?')) return;
    const cleared = {};
    students.forEach((s) => {
      cleared[s.student_id] = emptyScoreRow();
    });
    setSpreadsheetScores(cleared);
  };

  // Save Batch Spreadsheet (Excel Mode)
  const handleSaveBatchSpreadsheet = async (e) => {
    if (e) e.preventDefault();
    setSavingBatch(true);
    try {
      const scoresPayload = Object.entries(spreadsheetScores).map(([student_id, data]) => ({
        student_id: Number(student_id),
        exam1_marks: data.exam1_marks,
        exam2_marks: data.exam2_marks,
        book_evaluation: data.book_evaluation,
        final_marks: data.final_marks,
        points: computeRowTotal(data),
        remarks: data.remarks
      }));

      const res = await apiRequest('/exams/batch', {
        method: 'POST',
        body: JSON.stringify({
          subject: spreadsheetSubject,
          term: spreadsheetTerm,
          scores: scoresPayload,
          notify_students: notifyBatch
        })
      });

      showNotification(res.message || 'Dhammaan dhibcaha ardayda si guul leh ayaa loo kaydiyay!');
      if (Array.isArray(res.whatsappQueue) && res.whatsappQueue.length > 0) {
        setWaModal({
          open: true,
          title: 'Exam Results — Individual WhatsApp Dispatch',
          queue: res.whatsappQueue
        });
      }
      loadClassStudents();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingBatch(false);
    }
  };

  // Submit Attendance
  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    try {
      const records = Object.entries(attendanceRecords).map(([student_id, status]) => ({
        student_id: Number(student_id),
        status
      }));

      const res = await apiRequest('/attendance/batch', {
        method: 'POST',
        body: JSON.stringify({ date, records })
      });

      showNotification(res.message || 'Daily attendance recorded successfully.');
      if (Array.isArray(res.whatsappQueue) && res.whatsappQueue.length > 0) {
        setWaModal({
          open: true,
          title: 'Absence Alerts — Individual WhatsApp Dispatch',
          queue: res.whatsappQueue
        });
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Individualized Homework Alert per student
  const handleSendHomeworkAlerts = (e) => {
    e.preventDefault();
    if (!homeworkModal.title.trim()) return;
    const selectedClassName = classes.find((c) => String(c.id) === String(selectedClass))?.class_name || 'Class';
    const queue = students.map((s) => {
      const cleaned = String(s.phone || '').replace(/[\s\-().]/g, '').trim();
      const normalized = cleaned.startsWith('09') || cleaned.startsWith('07')
        ? `+251${cleaned.slice(1)}`
        : cleaned.startsWith('251')
          ? `+${cleaned}`
          : cleaned;
      const digits = normalized.replace(/\D/g, '');
      const msg = `Shaqo Guri (Homework - ${spreadsheetSubject} | ${selectedClassName}): Ardayga ${s.full_name} (${s.admission_no}), ${homeworkModal.title.trim()}${homeworkModal.details.trim() ? ' — ' + homeworkModal.details.trim() : ''}.`;
      return {
        student_id: s.student_id,
        student_name: s.full_name,
        admission_no: s.admission_no,
        phone: normalized,
        message: msg,
        wa_link: digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}` : null,
        status: digits.length >= 8 ? 'pending' : 'no_phone'
      };
    });
    setHomeworkModal({ open: false, title: '', details: '' });
    setWaModal({
      open: true,
      title: `Homework Alert (${selectedClassName}) — One-by-One WhatsApp`,
      queue
    });
  };

  // Full Export (.xlsx) of Grade Sheet with metadata, summary stats, and all student rows
  const handleExportFullExcel = () => {
    const selectedClassName = classes.find((c) => String(c.id) === String(selectedClass))?.class_name || 'Class';
    const exportTime = new Date().toLocaleString();

    const aoa = [
      ['SOMclass — Official Class Grade Sheet'],
      ['School / System', user?.school_name || 'SOMclass', 'Export Date / Time', exportTime],
      ['Teacher Name', user?.full_name || 'Teacher', 'Subject', spreadsheetSubject],
      ['Class / Section', selectedClassName, 'Term', spreadsheetTerm],
      [],
      ['Class Summary Stats'],
      ['Wadarta Ardayda', students.length, 'La Xareeyay', `${totalGraded} / ${students.length}`, 'Celceliska Fasalka', `${averageScore}%`, 'Dhibcaha Sare', highestScore, 'Boqolkiiba Gudbay', `${passRate}%`],
      [],
      ['#', 'Student Name', 'Admission No / ID', 'Phone / Parent Phone', 'Exam 1 / 20', 'Exam 2 / 20', 'Book Eval / 10', 'Final / 50', 'Total / 100', 'Grade', 'Remarks (Faallo)']
    ];

    students.forEach((s, idx) => {
      const d = spreadsheetScores[s.student_id] || emptyScoreRow();
      const tot = computeRowTotal(d);
      const g = getGradeInfo(tot);
      aoa.push([
        idx + 1,
        s.full_name || '',
        s.admission_no || '',
        s.phone || '',
        d.exam1_marks !== '' ? Number(d.exam1_marks) : '',
        d.exam2_marks !== '' ? Number(d.exam2_marks) : '',
        d.book_evaluation !== '' ? Number(d.book_evaluation) : '',
        d.final_marks !== '' ? Number(d.final_marks) : '',
        tot !== '' ? Number(tot) : '',
        g.grade,
        d.remarks || ''
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 24 },
      { wch: 16 },
      { wch: 16 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 11 },
      { wch: 12 },
      { wch: 9 },
      { wch: 28 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Grade Sheet');

    const safePart = (v) => String(v || '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');
    const fileName = `SOMclass_${safePart(selectedClassName)}_${safePart(spreadsheetSubject)}_${safePart(spreadsheetTerm)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  // Filter students based on search
  const filteredStudents = students.filter(
    (s) =>
      s.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.admission_no?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Statistics calculation for the spreadsheet
  const scoreValues = Object.values(spreadsheetScores)
    .map((s) => computeRowTotal(s))
    .filter((p) => p !== '' && p !== null && !Number.isNaN(p))
    .map(Number);

  const totalGraded = scoreValues.length;
  const averageScore = totalGraded > 0 ? (scoreValues.reduce((a, b) => a + b, 0) / totalGraded).toFixed(1) : '0.0';
  const highestScore = totalGraded > 0 ? Math.max(...scoreValues) : 0;
  const passingCount = scoreValues.filter((p) => p >= 50).length;
  const passRate = totalGraded > 0 ? ((passingCount / totalGraded) * 100).toFixed(0) : '0';

  return (
    <div className="main-content">
      {actionMsg && (
        <div style={{
          background: 'var(--success-bg)',
          color: 'var(--success)',
          padding: '12px 16px',
          borderRadius: '8px',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          border: '1px solid #a7f3d0'
        }}>
          <Check size={18} />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Class Selector Bar */}
      <div className="content-card" style={{ marginBottom: '16px', padding: '14px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <label style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>Select Class / Dooro Fasalka:</label>
            <select
              className="form-select"
              style={{ maxWidth: '280px', fontWeight: 600 }}
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.class_name} — {c.student_count ?? 0} arday
                </option>
              ))}
            </select>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              ({students.length} students enrolled)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {user?.subject && (
              <div style={{ fontSize: '0.88rem', background: '#eff6ff', padding: '6px 12px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                Maadadaada: <strong style={{ color: 'var(--primary)' }}>{user.subject}</strong>
              </div>
            )}
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setHomeworkModal({ open: true, title: '', details: '' })}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', borderColor: '#86efac', color: '#15803d', background: '#f0fdf4' }}
            >
              <MessageCircle size={14} /> Homework Alert
            </button>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="tabs-header">
        <button
          className={`tab-btn ${activeTab === 'exams' ? 'active' : ''}`}
          onClick={() => setActiveTab('exams')}
        >
          <FileSpreadsheet size={16} /> Excel Points Entry / Xareynta Dhibcaha (Sida Excel)
        </button>
        <button
          className={`tab-btn ${activeTab === 'attendance' ? 'active' : ''}`}
          onClick={() => setActiveTab('attendance')}
        >
          <CheckSquare size={16} /> Daily Attendance Roll Call
        </button>
        <button
          className={`tab-btn ${activeTab === 'roster' ? 'active' : ''}`}
          onClick={() => setActiveTab('roster')}
        >
          <Users size={16} /> Class Student Roster
        </button>
      </div>

      {/* TAB 1: EXAM PERFORMANCE - EXCEL SPREADSHEET MODE */}
      {activeTab === 'exams' && (
        <div>
          {/* Excel Controls Header Bar */}
          <div className="content-card" style={{ marginBottom: '20px', borderTop: '4px solid #10b981' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 240px' }}>
                <div style={{ width: '40px', height: '40px', flexShrink: 0, borderRadius: '8px', background: '#d1fae5', color: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FileSpreadsheet size={24} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', wordBreak: 'break-word' }}>
                    Shaxda Xareynta Dhibcaha (Grade Sheet)
                  </h3>
                  <p style={{ margin: '2px 0 0', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                    Guji <kbd style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '1px 5px', borderRadius: '4px', fontSize: '0.72rem' }}>Enter</kbd> ama <kbd style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '1px 5px', borderRadius: '4px', fontSize: '0.72rem' }}>↓</kbd> si aad ugu gudubto ardayga xiga.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', maxWidth: '100%' }}>
                <div ref={classPickerRef} style={{ position: 'relative', maxWidth: '100%' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => setShowClassPicker((prev) => !prev)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      maxWidth: '100%',
                      borderColor: '#93c5fd',
                      background: '#eff6ff',
                      color: '#1e40af',
                      fontWeight: 700
                    }}
                    title="Dooro fasalka aad dhibcaha u xareynayso"
                  >
                    <BookOpen size={14} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {classes.find((c) => String(c.id) === String(selectedClass))?.class_name || 'Dooro Fasalka'}
                    </span>
                    <ChevronDown size={14} />
                  </button>

                  {showClassPicker && classes.length > 0 && (
                    <div className="class-picker-popover">
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 8px 6px' }}>
                        Dooro Fasalka (Select Class)
                      </div>
                      {classes.map((c) => {
                        const isSelected = String(c.id) === String(selectedClass);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedClass(c.id);
                              setShowClassPicker(false);
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '8px',
                              padding: '8px 10px',
                              border: 'none',
                              borderRadius: '7px',
                              background: isSelected ? '#eff6ff' : 'transparent',
                              color: isSelected ? '#1d4ed8' : '#0f172a',
                              fontWeight: isSelected ? 700 : 500,
                              fontSize: '0.84rem',
                              cursor: 'pointer',
                              textAlign: 'left'
                            }}
                          >
                            <span>{c.class_name}</span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              {c.student_count ?? 0} arday
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => {
                    const selectedClassName = classes.find((c) => String(c.id) === String(selectedClass))?.class_name || 'Class';
                    printTableReport({
                      title: `${selectedClassName} — ${spreadsheetSubject} Grade Sheet`,
                      subtitle: `Teacher: ${user?.full_name || 'Teacher'} • Term: ${spreadsheetTerm}`,
                      columns: ['#', 'Student Name', 'Admission No', 'Exam 1 (20)', 'Exam 2 (20)', 'Book Eval (10)', 'Final (50)', 'Total / 100', 'Grade', 'Remarks'],
                      rows: filteredStudents.map((s, idx) => {
                        const d = spreadsheetScores[s.student_id] || emptyScoreRow();
                        const tot = computeRowTotal(d);
                        const g = getGradeInfo(tot);
                        return [
                          idx + 1,
                          s.full_name,
                          s.admission_no,
                          d.exam1_marks || '-',
                          d.exam2_marks || '-',
                          d.book_evaluation || '-',
                          d.final_marks || '-',
                          tot !== '' ? tot : '-',
                          g.grade,
                          d.remarks || ''
                        ];
                      })
                    });
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  <Printer size={14} /> Print Sheet
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={handleExportFullExcel}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0, borderColor: '#86efac', color: '#15803d', background: '#f0fdf4' }}
                >
                  <Download size={14} /> Full Export (.xlsx)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${excelViewMode === 'spreadsheet' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setExcelViewMode('spreadsheet')}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  <FileSpreadsheet size={14} /> Shaxda Excel
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${excelViewMode === 'history' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setExcelViewMode('history')}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  <Table size={14} /> Taariikhda Dhibcaha ({exams.length})
                </button>
              </div>
            </div>

            {/* Excel Configuration Controls */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', alignItems: 'end', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <Lock size={12} color="#047857" />
                  <span>Maaddadaada</span>
                </label>
                {availableSubjectsForClass.length > 1 ? (
                  <select
                    className="form-select"
                    style={{ fontWeight: 700, background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0', height: '36px', fontSize: '0.86rem' }}
                    value={spreadsheetSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                  >
                    {availableSubjectsForClass.map((subj) => (
                      <option key={subj} value={subj}>{subj}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="form-input"
                    style={{ fontWeight: 700, background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0', cursor: 'not-allowed', height: '36px', fontSize: '0.86rem' }}
                    value={spreadsheetSubject}
                    readOnly
                    title="Macallin kasta wuxuu xareyn karaa oo keliya dhibcaha maadadiisa"
                  />
                )}
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>
                  Term-ka / Imtixaanka
                </label>
                {activeSchoolTerm === 'Term 1 - 2026' ? (
                  <div
                    className="form-input"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      height: '36px',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      background: '#eff6ff',
                      color: '#1e40af',
                      borderColor: '#bfdbfe'
                    }}
                    title="Principal-ka ayaa fura Term 2 marka Term 1 dhammaado"
                  >
                    <span>Term 1 - 2026</span>
                    <span style={{ fontSize: '0.7rem', background: '#dbeafe', padding: '1px 6px', borderRadius: '999px' }}>Active</span>
                  </div>
                ) : (
                  <select
                    className="form-select"
                    style={{ fontWeight: 600, height: '36px', fontSize: '0.86rem' }}
                    value={spreadsheetTerm}
                    onChange={(e) => setSpreadsheetTerm(e.target.value)}
                  >
                    <option value="Term 2 - 2026">Term 2 - 2026 (Active)</option>
                    <option value="Term 1 - 2026">Term 1 - 2026 (Saved)</option>
                  </select>
                )}
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Raadi Arday</label>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '30px', height: '36px', fontSize: '0.86rem' }}
                    placeholder="Magac ama ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', height: '36px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleQuickFillRemarks('Dedaal badan, hawl wanaagsan')}
                  title="Ku buuxi dhammaan faallada togan"
                  style={{ flex: 1, height: '36px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                >
                  + Faallo Guud
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleClearAllScores}
                  style={{ color: 'var(--danger)', borderColor: '#fecaca', height: '36px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                >
                  Nadiifi
                </button>
              </div>
            </div>

            {/* Statistics Dashboard Ribbon (Auto Calculations) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px', marginTop: '12px' }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '10px 12px', minHeight: '62px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#166534', fontWeight: 600, whiteSpace: 'nowrap' }}>Wadarta Ardayda</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#15803d', lineHeight: 1.25 }}>{students.length}</div>
              </div>

              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '10px 12px', minHeight: '62px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#1e40af', fontWeight: 600, whiteSpace: 'nowrap' }}>La Xareeyay</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1d4ed8', lineHeight: 1.25 }}>
                  {totalGraded} <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#64748b' }}>/ {students.length}</span>
                </div>
              </div>

              <div style={{ background: '#fefce8', border: '1px solid #fef08a', borderRadius: '8px', padding: '10px 12px', minHeight: '62px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#854d0e', fontWeight: 600, whiteSpace: 'nowrap' }}>Celceliska Fasalka</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#a16207', lineHeight: 1.25 }}>{averageScore}%</div>
              </div>

              <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '8px', padding: '10px 12px', minHeight: '62px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#5b21b6', fontWeight: 600, whiteSpace: 'nowrap' }}>Dhibcaha Sare</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#6d28d9', lineHeight: 1.25 }}>{highestScore}</div>
              </div>

              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '10px 12px', minHeight: '62px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ fontSize: '0.72rem', color: '#065f46', fontWeight: 600, whiteSpace: 'nowrap' }}>Boqolkiiba Gudbay</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#047857', lineHeight: 1.25 }}>{passRate}%</div>
              </div>
            </div>
          </div>

          {/* VIEW 1: CLASS LIST GRADEBOOK SHEET */}
          {excelViewMode === 'spreadsheet' && (
            <div className="class-list-sheet">
              <div className="class-list-badge-wrap">
                <span className="class-list-badge">Class List</span>
              </div>

              <div className="class-list-meta">
                <div className="class-list-meta-item">
                  <span className="class-list-meta-label">Teacher:</span>
                  <span className="class-list-meta-line">{user?.full_name || 'Teacher'}</span>
                </div>
                <div className="class-list-meta-item">
                  <span className="class-list-meta-label">Class / Section:</span>
                  <span className="class-list-meta-line">
                    {classes.find((c) => String(c.id) === String(selectedClass))?.class_name || '—'}
                  </span>
                </div>
                <div className="class-list-meta-item">
                  <span className="class-list-meta-label">Subject:</span>
                  <span className="class-list-meta-line">{spreadsheetSubject}</span>
                </div>
              </div>

              <form onSubmit={handleSaveBatchSpreadsheet}>
                <div className="class-list-scroll">
                  <table className="class-list-table">
                    <thead>
                      <tr>
                        <th className="class-list-name-th" style={{ whiteSpace: 'nowrap' }}>Name</th>
                        {EXAM_COMPONENTS.map((comp) => (
                          <th key={comp.key} className="class-list-grid-th" style={{ width: '96px', whiteSpace: 'nowrap' }}>
                            {comp.label}/{comp.max}
                          </th>
                        ))}
                        <th className="class-list-grid-th" style={{ width: '84px', whiteSpace: 'nowrap' }}>Total/100</th>
                        <th className="class-list-grid-th" style={{ width: '68px', whiteSpace: 'nowrap' }}>Grade</th>
                        <th className="class-list-grid-th" style={{ minWidth: '160px', whiteSpace: 'nowrap' }}>Remarks</th>
                        <th className="class-list-grid-th" style={{ width: '58px', whiteSpace: 'nowrap' }}>Reset</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan="9" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)', background: '#ffffff' }}>
                            Ma jiro arday la helay. Fadlan dooro fasal kale ama hubi raadintaada.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((s, index) => {
                          const currentData = spreadsheetScores[s.student_id] || emptyScoreRow();
                          const totalScore = computeRowTotal(currentData);
                          const gradeInfo = getGradeInfo(totalScore);

                          return (
                            <tr key={s.student_id}>
                              {/* Numbered Student Name Cell */}
                              <td className="class-list-name-td">
                                <span className="class-list-row-num">{index + 1}.</span>
                                <div style={{ minWidth: 0 }}>
                                  <div className="class-list-student-name">{s.full_name}</div>
                                  <div className="class-list-student-adm">{s.admission_no}</div>
                                </div>
                              </td>

                              {/* 4 Exam Breakdown Inputs (20 + 20 + 10 + 50 = 100) */}
                              {EXAM_COMPONENTS.map((comp) => {
                                const cellVal = currentData[comp.key] ?? '';
                                return (
                                  <td
                                    key={comp.key}
                                    className="class-list-grid-td"
                                    style={{ background: cellVal !== '' ? '#dcfce7' : '#eef7ff' }}
                                  >
                                    <input
                                      ref={(el) => (scoreInputRefs.current[`${s.student_id}_${comp.key}`] = el)}
                                      type="number"
                                      min="0"
                                      max={comp.max}
                                      step="0.5"
                                      placeholder={`0 - ${comp.max}`}
                                      className="class-list-score-input"
                                      value={cellVal}
                                      onChange={(e) => handleScoreChange(s.student_id, comp.key, e.target.value, comp.max)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                          e.preventDefault();
                                          const nextStudent = filteredStudents[index + 1];
                                          const nextRef = nextStudent && scoreInputRefs.current[`${nextStudent.student_id}_${comp.key}`];
                                          if (nextRef) {
                                            nextRef.focus();
                                            nextRef.select();
                                          }
                                        } else if (e.key === 'ArrowUp') {
                                          e.preventDefault();
                                          const prevStudent = filteredStudents[index - 1];
                                          const prevRef = prevStudent && scoreInputRefs.current[`${prevStudent.student_id}_${comp.key}`];
                                          if (prevRef) {
                                            prevRef.focus();
                                            prevRef.select();
                                          }
                                        }
                                      }}
                                    />
                                  </td>
                                );
                              })}

                              {/* Auto-calculated Total / 100 */}
                              <td className="class-list-grid-td" style={{ textAlign: 'center', fontWeight: 800, fontSize: '0.95rem', color: gradeInfo.color, background: totalScore !== '' ? '#f8fafc' : '#eef7ff' }}>
                                {totalScore !== '' ? `${totalScore}` : '-'}
                              </td>

                              {/* Grade Cell */}
                              <td className="class-list-grid-td" style={{ textAlign: 'center' }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '2px 8px',
                                    borderRadius: '10px',
                                    fontWeight: 700,
                                    fontSize: '0.78rem',
                                    background: gradeInfo.bg,
                                    color: gradeInfo.color
                                  }}
                                  title={gradeInfo.label}
                                >
                                  {gradeInfo.grade}
                                </span>
                              </td>

                              {/* Remarks Cell */}
                              <td className="class-list-grid-td">
                                <input
                                  type="text"
                                  className="class-list-remark-input"
                                  placeholder="Faallo..."
                                  value={currentData.remarks}
                                  onChange={(e) => handleScoreChange(s.student_id, 'remarks', e.target.value)}
                                />
                              </td>

                              {/* Reset Cell */}
                              <td className="class-list-grid-td" style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => handleResetStudentRow(s.student_id)}
                                  className="btn btn-outline btn-sm"
                                  style={{ padding: '2px 7px', fontSize: '0.75rem', color: '#475569', background: '#ffffff' }}
                                  title="Nadiifi safkan"
                                >
                                  x
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Ultra-Compact Mobile Score Cards (< 640px) */}
                <div className="class-list-mobile-cards">
                  {filteredStudents.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)', background: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      Ma jiro arday la helay. Fadlan dooro fasal kale ama hubi raadintaada.
                    </div>
                  ) : (
                    filteredStudents.map((s, index) => {
                      const currentData = spreadsheetScores[s.student_id] || emptyScoreRow();
                      const totalScore = computeRowTotal(currentData);
                      const gradeInfo = getGradeInfo(totalScore);
                      return (
                        <div key={`m_${s.student_id}`} className="mobile-score-card">
                          <div className="mobile-score-card-top">
                            <div className="mobile-score-student">
                              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', flexShrink: 0 }}>{index + 1}.</span>
                              <span className="mobile-score-name" title={s.full_name}>{s.full_name}</span>
                              <span className="mobile-score-adm">{s.admission_no}</span>
                            </div>
                            <div className="mobile-score-summary">
                              <span style={{ fontSize: '0.84rem', fontWeight: 800, color: gradeInfo.color }}>
                                {totalScore !== '' ? `${totalScore}` : '-'}
                              </span>
                              <span
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: '8px',
                                  fontWeight: 700,
                                  fontSize: '0.7rem',
                                  background: gradeInfo.bg,
                                  color: gradeInfo.color
                                }}
                              >
                                {gradeInfo.grade}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleResetStudentRow(s.student_id)}
                                className="btn btn-outline btn-sm"
                                style={{ padding: '1px 6px', fontSize: '0.7rem', color: '#475569', background: '#ffffff', minWidth: 0 }}
                                title="Nadiifi safkan"
                              >
                                ×
                              </button>
                            </div>
                          </div>

                          <div className="mobile-score-grid">
                            {EXAM_COMPONENTS.map((comp) => {
                              const cellVal = currentData[comp.key] ?? '';
                              const shortLabel =
                                comp.key === 'exam1_marks' ? 'Ex1/20' :
                                comp.key === 'exam2_marks' ? 'Ex2/20' :
                                comp.key === 'book_evaluation' ? 'Bk/10' : 'Fin/50';
                              return (
                                <div key={comp.key} className="mobile-score-cell">
                                  <label>{shortLabel}</label>
                                  <input
                                    type="number"
                                    min="0"
                                    max={comp.max}
                                    step="0.5"
                                    placeholder={`0-${comp.max}`}
                                    style={{ background: cellVal !== '' ? '#dcfce7' : '#eef7ff' }}
                                    value={cellVal}
                                    onChange={(e) => handleScoreChange(s.student_id, comp.key, e.target.value, comp.max)}
                                  />
                                </div>
                              );
                            })}
                          </div>

                          <input
                            type="text"
                            className="class-list-remark-input"
                            style={{ marginTop: '6px', fontSize: '0.76rem', padding: '3px 4px' }}
                            placeholder="Faallo (Remarks)..."
                            value={currentData.remarks}
                            onChange={(e) => handleScoreChange(s.student_id, 'remarks', e.target.value)}
                          />
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Bottom Action Bar */}
                <div style={{ marginTop: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', background: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="checkbox"
                      id="notifyBatch"
                      checked={notifyBatch}
                      onChange={(e) => setNotifyBatch(e.target.checked)}
                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                    />
                    <label htmlFor="notifyBatch" style={{ fontSize: '0.86rem', color: '#0f172a', fontWeight: 600, cursor: 'pointer' }}>
                      Ogeysii ardayda email ahaan (Send automated email notifications to students)
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={savingBatch || totalGraded === 0}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 24px',
                      fontWeight: 700,
                      fontSize: '0.95rem',
                      background: '#10b981',
                      borderColor: '#059669'
                    }}
                  >
                    <Save size={18} />
                    <span>{savingBatch ? 'Xareynayaa Dhibcaha...' : `Kaydi Dhammaan Dhibcaha (${totalGraded} Arday)`}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* VIEW 2: HISTORICAL SAVED RECORDS TABLE */}
          {excelViewMode === 'history' && (
            <div className="content-card">
              <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <h3 className="card-title">Dhammaan Dhibcaha Horay Loo Xareeyay (Saved Exam Records)</h3>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() =>
                      printTableReport({
                        title: 'Saved Exam Records',
                        subtitle: `Teacher: ${user?.full_name || 'Teacher'} • Subject: ${spreadsheetSubject}`,
                        columns: ['#', 'Admission No', 'Student Name', 'Subject', 'Exam 1 (20)', 'Exam 2 (20)', 'Book (10)', 'Final (50)', 'Total / 100', 'Grade', 'Term', 'Remarks'],
                        rows: exams.map((ex, i) => [
                          i + 1,
                          ex.admission_no,
                          ex.student_name,
                          ex.subject,
                          ex.exam1_marks ?? '-',
                          ex.exam2_marks ?? '-',
                          ex.book_evaluation ?? '-',
                          ex.final_marks ?? '-',
                          ex.points,
                          getGradeInfo(ex.points).grade,
                          ex.term,
                          ex.remarks || ''
                        ])
                      })
                    }
                  >
                    <Printer size={14} /> Print
                  </button>
                  <span className="badge badge-paid">{exams.length} Records</span>
                </div>
              </div>
              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Admission No</th>
                      <th>Student Name</th>
                      <th>Subject</th>
                      <th>Exam 1 (20)</th>
                      <th>Exam 2 (20)</th>
                      <th>Book (10)</th>
                      <th>Final (50)</th>
                      <th>Total / 100</th>
                      <th>Grade</th>
                      <th>Term</th>
                      <th>Teacher Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exams.length === 0 ? (
                      <tr>
                        <td colSpan="11" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                          Weli wax dhibco ah looma xareyn fasalkan.
                        </td>
                      </tr>
                    ) : (
                      exams.map((ex) => {
                        const gradeInfo = getGradeInfo(ex.points);
                        return (
                          <tr key={ex.id}>
                            <td><code>{ex.admission_no}</code></td>
                            <td><strong>{ex.student_name}</strong></td>
                            <td>{ex.subject}</td>
                            <td>{ex.exam1_marks ?? '-'}</td>
                            <td>{ex.exam2_marks ?? '-'}</td>
                            <td>{ex.book_evaluation ?? '-'}</td>
                            <td>{ex.final_marks ?? '-'}</td>
                            <td>
                              <strong style={{ color: gradeInfo.color, fontSize: '1rem' }}>
                                {ex.points}
                              </strong> / 100
                            </td>
                            <td>
                              <span style={{ padding: '2px 8px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, background: gradeInfo.bg, color: gradeInfo.color }}>
                                {gradeInfo.grade}
                              </span>
                            </td>
                            <td>{ex.term}</td>
                            <td><em style={{ color: 'var(--secondary)' }}>"{ex.remarks || 'No remarks.'}"</em></td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATTENDANCE */}
      {activeTab === 'attendance' && (
        <div className="content-card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Record Daily Class Attendance</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Marking a student <strong>Absent</strong> immediately triggers an automated SendGrid absence email alert.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  const selectedClassName = classes.find((c) => String(c.id) === String(selectedClass))?.class_name || 'Class';
                  printTableReport({
                    title: `${selectedClassName} — Daily Attendance`,
                    subtitle: `Date: ${date} • Teacher: ${user?.full_name || 'Teacher'}`,
                    columns: ['#', 'Admission No', 'Student Name', 'Status'],
                    rows: students.map((s, i) => [
                      i + 1,
                      s.admission_no,
                      s.full_name,
                      (attendanceRecords[s.student_id] || 'present').toUpperCase()
                    ])
                  });
                }}
              >
                <Printer size={14} /> Print Attendance
              </button>
              <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Date:</label>
              <input
                type="date"
                className="form-input"
                style={{ width: 'auto' }}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <form onSubmit={handleSaveAttendance}>
            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Admission No</th>
                    <th>Student Name</th>
                    <th>Status Selection</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.student_id}>
                      <td><code>{s.admission_no}</code></td>
                      <td><strong>{s.full_name}</strong></td>
                      <td>
                        <div style={{ display: 'flex', gap: '12px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name={`att_${s.student_id}`}
                              value="present"
                              checked={attendanceRecords[s.student_id] === 'present'}
                              onChange={() => setAttendanceRecords({ ...attendanceRecords, [s.student_id]: 'present' })}
                            />
                            <span className="badge badge-present">Present</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name={`att_${s.student_id}`}
                              value="absent"
                              checked={attendanceRecords[s.student_id] === 'absent'}
                              onChange={() => setAttendanceRecords({ ...attendanceRecords, [s.student_id]: 'absent' })}
                            />
                            <span className="badge badge-absent">Absent</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name={`att_${s.student_id}`}
                              value="late"
                              checked={attendanceRecords[s.student_id] === 'late'}
                              onChange={() => setAttendanceRecords({ ...attendanceRecords, [s.student_id]: 'late' })}
                            />
                            <span className="badge badge-late">Late</span>
                          </label>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: '20px' }}>
              <button type="submit" className="btn btn-primary">
                <Check size={16} /> Save Daily Attendance & Send Alerts
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: ROSTER */}
      {activeTab === 'roster' && (
        <div className="content-card">
          <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <h3 className="card-title">Student Class List</h3>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                const selectedClassName = classes.find((c) => String(c.id) === String(selectedClass))?.class_name || 'Class';
                printTableReport({
                  title: `${selectedClassName} — Student Roster`,
                  subtitle: `Teacher: ${user?.full_name || 'Teacher'}`,
                  columns: ['#', 'Admission No', 'Student Name', 'Phone Number', 'Enrolled On'],
                  rows: students.map((s, i) => [
                    i + 1,
                    s.admission_no,
                    s.full_name,
                    s.phone || 'Not set',
                    new Date(s.created_at).toLocaleDateString()
                  ])
                });
              }}
            >
              <Printer size={14} /> Print Roster
            </button>
          </div>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Admission No</th>
                  <th>Student Name</th>
                  <th>Phone Number</th>
                  <th>Enrolled On</th>
                  <th>Grades</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.student_id}>
                    <td><code>{s.admission_no}</code></td>
                    <td><strong>{s.full_name}</strong></td>
                    <td>{s.phone || <em style={{ color: 'var(--text-muted)' }}>Not set</em>}</td>
                    <td>{new Date(s.created_at).toLocaleDateString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setGradesModalStudent(s)}
                      >
                        <Award size={13} /> Grades
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HOMEWORK ALERT MODAL */}
      {homeworkModal.open && (
        <div className="modal-overlay" onClick={() => setHomeworkModal({ open: false, title: '', details: '' })}>
          <div className="modal-box" style={{ maxWidth: '460px', width: '94%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageCircle size={18} color="#16a34a" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>Send Homework Alert (WhatsApp)</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setHomeworkModal({ open: false, title: '', details: '' })}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSendHomeworkAlerts}>
              <div className="form-group">
                <label className="form-label">Homework Title / Topic</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Chapter 4 Exercise 1-10 (Due Tomorrow)"
                  value={homeworkModal.title}
                  onChange={(e) => setHomeworkModal((p) => ({ ...p, title: e.target.value }))}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Extra Notes (Optional)</label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="Page numbers or instructions..."
                  value={homeworkModal.details}
                  onChange={(e) => setHomeworkModal((p) => ({ ...p, details: e.target.value }))}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setHomeworkModal({ open: false, title: '', details: '' })}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#16a34a', borderColor: '#15803d' }}>
                  Prepare Per-Student Queue ({students.length})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ONE-BY-ONE WHATSAPP DISPATCH QUEUE */}
      <WhatsAppDispatchModal
        isOpen={waModal.open}
        onClose={() => setWaModal({ open: false, title: '', queue: [] })}
        title={waModal.title}
        queue={waModal.queue}
      />
      {/* STUDENT GRADES & MARKS MODAL */}
      <StudentGradesModal
        isOpen={Boolean(gradesModalStudent)}
        onClose={() => setGradesModalStudent(null)}
        student={gradesModalStudent}
        defaultTerm={activeSchoolTerm || 'Term 1 - 2026'}
        defaultSubject={spreadsheetSubject}
        lockSubject={Boolean(user?.subject)}
        onSaved={loadClassStudents}
      />
    </div>
  );
};

export default TeacherDashboard;
