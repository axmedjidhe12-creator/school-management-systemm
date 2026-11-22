import React, { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  CheckSquare, Award, Users, Check, AlertCircle, Send, BookOpen,
  FileSpreadsheet, Table, Calculator, TrendingUp, Save, Search,
  CheckCircle2, RefreshCw, Sparkles, Filter, Info, ArrowDown
} from 'lucide-react';

export const TeacherDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('exams'); // Default to exams so teachers see Excel grid immediately!
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [students, setStudents] = useState([]);
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [attendanceRecords, setAttendanceRecords] = useState({});
  const [actionMsg, setActionMsg] = useState('');

  // Exam state
  const [exams, setExams] = useState([]);
  const [spreadsheetSubject, setSpreadsheetSubject] = useState(user?.subject || 'Mathematics');
  const [spreadsheetTerm, setSpreadsheetTerm] = useState('Term 1 - 2026');
  const [spreadsheetScores, setSpreadsheetScores] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [notifyBatch, setNotifyBatch] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [excelViewMode, setExcelViewMode] = useState('spreadsheet'); // 'spreadsheet' | 'history'

  const scoreInputRefs = useRef({});

  const loadInitial = async () => {
    try {
      const classRes = await apiRequest('/classes');
      if (classRes.success && classRes.classes.length > 0) {
        setClasses(classRes.classes);
        setSelectedClass(classRes.classes[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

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
    if (students.length === 0) return;
    const initialScores = {};
    students.forEach((s) => {
      const existingExam = exams.find(
        (ex) =>
          Number(ex.student_id) === Number(s.student_id) &&
          ex.subject?.toLowerCase() === spreadsheetSubject.trim().toLowerCase() &&
          ex.term === spreadsheetTerm
      );
      initialScores[s.student_id] = {
        points: existingExam ? String(existingExam.points) : '',
        remarks: existingExam ? (existingExam.remarks || '') : ''
      };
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

  // Update a single cell in the spreadsheet
  const handleScoreChange = (studentId, field, val) => {
    setSpreadsheetScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { points: '', remarks: '' }),
        [field]: val
      }
    }));
  };

  // Quick fill remarks
  const handleQuickFillRemarks = (phrase) => {
    setSpreadsheetScores((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((id) => {
        if (updated[id].points !== '' && !updated[id].remarks) {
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
      cleared[s.student_id] = { points: '', remarks: '' };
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
        points: data.points,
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
    } catch (err) {
      alert(err.message);
    }
  };

  // Filter students based on search
  const filteredStudents = students.filter(
    (s) =>
      s.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.admission_no?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Statistics calculation for the spreadsheet
  const scoreValues = Object.values(spreadsheetScores)
    .map((s) => s.points)
    .filter((p) => p !== '' && p !== null && !isNaN(p))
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
                <option key={c.id} value={c.id}>{c.class_name}</option>
              ))}
            </select>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              ({students.length} students enrolled)
            </span>
          </div>

          {user?.subject && (
            <div style={{ fontSize: '0.88rem', background: '#eff6ff', padding: '6px 12px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
              Maadadaada: <strong style={{ color: 'var(--primary)' }}>{user.subject}</strong>
            </div>
          )}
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#d1fae5', color: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FileSpreadsheet size={24} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                    Shaxda Xareynta Dhibcaha (Excel Grade Sheet)
                  </h3>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                    Ku xaree dhibcaha ardayda si toos ah oo degdeg ah sida Microsoft Excel. Guji <kbd style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '1px 5px', borderRadius: '4px', fontSize: '0.75rem' }}>Enter</kbd> ama <kbd style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '1px 5px', borderRadius: '4px', fontSize: '0.75rem' }}>↓</kbd> si aad ugu gudubto ardayga xiga!
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${excelViewMode === 'spreadsheet' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setExcelViewMode('spreadsheet')}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <FileSpreadsheet size={14} /> Shaxda Excel
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${excelViewMode === 'history' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setExcelViewMode('history')}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Table size={14} /> Taariikhda Dhibcaha ({exams.length})
                </button>
              </div>
            </div>

            {/* Excel Configuration Controls */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Maadada (Subject):</label>
                <input
                  type="text"
                  className="form-input"
                  style={{ fontWeight: 600 }}
                  value={spreadsheetSubject}
                  onChange={(e) => setSpreadsheetSubject(e.target.value)}
                  placeholder="e.g. Mathematics, English, Biology"
                  required
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Term-ka / Imtixaanka:</label>
                <select
                  className="form-select"
                  style={{ fontWeight: 600 }}
                  value={spreadsheetTerm}
                  onChange={(e) => setSpreadsheetTerm(e.target.value)}
                >
                  <option value="Term 1 - 2026">Term 1 - 2026</option>
                  <option value="Term 2 - 2026">Term 2 - 2026</option>
                  <option value="Midterm Exam 2026">Midterm Exam 2026</option>
                  <option value="Final Exam 2026">Final Exam 2026</option>
                  <option value="Monthly Assessment">Monthly Assessment</option>
                </select>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Raadi Arday (Search):</label>
                <div style={{ position: 'relative' }}>
                  <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '32px' }}
                    placeholder="Magaca ama Admission No..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleQuickFillRemarks('Dedaal badan, hawl wanaagsan')}
                  title="Ku buuxi dhammaan faallada togan"
                  style={{ flex: 1, fontSize: '0.78rem' }}
                >
                  + Faallo Guud
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleClearAllScores}
                  style={{ color: 'var(--danger)', borderColor: '#fecaca', fontSize: '0.78rem' }}
                >
                  Nadiifi
                </button>
              </div>
            </div>

            {/* Statistics Dashboard Ribbon (Auto Calculations) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginTop: '14px' }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '10px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#166534', fontWeight: 600 }}>Wadarta Ardayda</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#15803d' }}>{students.length}</div>
              </div>

              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '10px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#1e40af', fontWeight: 600 }}>La Xareeyay</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1d4ed8' }}>
                  {totalGraded} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: '#64748b' }}>/ {students.length}</span>
                </div>
              </div>

              <div style={{ background: '#fefce8', border: '1px solid #fef08a', borderRadius: '8px', padding: '10px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#854d0e', fontWeight: 600 }}>Celceliska Fasalka</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#a16207' }}>{averageScore}%</div>
              </div>

              <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: '8px', padding: '10px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#5b21b6', fontWeight: 600 }}>Dhibcaha Sare</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#6d28d9' }}>{highestScore}</div>
              </div>

              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '10px 14px' }}>
                <div style={{ fontSize: '0.72rem', color: '#065f46', fontWeight: 600 }}>Boqolkiiba Gudbay</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#047857' }}>{passRate}%</div>
              </div>
            </div>
          </div>

          {/* VIEW 1: EXCEL SPREADSHEET TABLE */}
          {excelViewMode === 'spreadsheet' && (
            <div className="content-card">
              <form onSubmit={handleSaveBatchSpreadsheet}>
                <div className="table-responsive" style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden' }}>
                  <table style={{ margin: 0, borderCollapse: 'collapse', width: '100%' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                        <th style={{ width: '48px', textAlign: 'center', color: '#475569', fontWeight: 700, padding: '10px 6px', background: '#e2e8f0', borderRight: '1px solid #cbd5e1' }}>
                          #
                        </th>
                        <th style={{ width: '120px', padding: '10px 12px', borderRight: '1px solid #cbd5e1' }}>Admission No</th>
                        <th style={{ minWidth: '180px', padding: '10px 12px', borderRight: '1px solid #cbd5e1' }}>Student Full Name</th>
                        <th style={{ width: '160px', padding: '10px 12px', borderRight: '1px solid #cbd5e1', background: '#ecfdf5', color: '#065f46' }}>
                          Score (0 - 100) ⚡
                        </th>
                        <th style={{ width: '130px', padding: '10px 12px', borderRight: '1px solid #cbd5e1', textAlign: 'center' }}>Grade</th>
                        <th style={{ minWidth: '220px', padding: '10px 12px', borderRight: '1px solid #cbd5e1' }}>Teacher Remarks (Faallo)</th>
                        <th style={{ width: '70px', padding: '10px 8px', textAlign: 'center' }}>Reset</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                            Ma jiro arday la helay. Fadlan dooro fasal kale ama hubi raadintaada.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((s, index) => {
                          const currentData = spreadsheetScores[s.student_id] || { points: '', remarks: '' };
                          const gradeInfo = getGradeInfo(currentData.points);

                          return (
                            <tr
                              key={s.student_id}
                              style={{
                                background: index % 2 === 0 ? '#ffffff' : '#f8fafc',
                                borderBottom: '1px solid #e2e8f0'
                              }}
                            >
                              {/* Row Number */}
                              <td style={{ textAlign: 'center', background: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #cbd5e1', fontSize: '0.82rem' }}>
                                {index + 1}
                              </td>

                              {/* Admission Number */}
                              <td style={{ borderRight: '1px solid #e2e8f0', fontSize: '0.85rem' }}>
                                <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                                  {s.admission_no}
                                </code>
                              </td>

                              {/* Student Full Name */}
                              <td style={{ borderRight: '1px solid #e2e8f0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#dbeafe', color: '#1e40af', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700 }}>
                                    {s.full_name?.charAt(0) || 'S'}
                                  </div>
                                  <div>
                                    <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{s.full_name}</strong>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{s.email}</div>
                                  </div>
                                </div>
                              </td>

                              {/* Score Input (Excel Cell) */}
                              <td style={{ borderRight: '1px solid #e2e8f0', background: currentData.points !== '' ? '#f0fdf4' : 'inherit' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <input
                                    ref={(el) => (scoreInputRefs.current[s.student_id] = el)}
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.5"
                                    placeholder="0 - 100"
                                    className="form-input"
                                    value={currentData.points}
                                    onChange={(e) => handleScoreChange(s.student_id, 'points', e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        const nextStudent = filteredStudents[index + 1];
                                        if (nextStudent && scoreInputRefs.current[nextStudent.student_id]) {
                                          scoreInputRefs.current[nextStudent.student_id].focus();
                                          scoreInputRefs.current[nextStudent.student_id].select();
                                        }
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        const prevStudent = filteredStudents[index - 1];
                                        if (prevStudent && scoreInputRefs.current[prevStudent.student_id]) {
                                          scoreInputRefs.current[prevStudent.student_id].focus();
                                          scoreInputRefs.current[prevStudent.student_id].select();
                                        }
                                      }
                                    }}
                                    style={{
                                      fontFamily: 'monospace',
                                      fontSize: '1rem',
                                      fontWeight: 700,
                                      padding: '6px 10px',
                                      textAlign: 'right',
                                      color: currentData.points !== '' ? '#047857' : '#0f172a',
                                      borderColor: currentData.points !== '' ? '#10b981' : '#cbd5e1'
                                    }}
                                  />
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>/100</span>
                                </div>
                              </td>

                              {/* Calculated Grade Badge */}
                              <td style={{ textAlign: 'center', borderRight: '1px solid #e2e8f0' }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '3px 10px',
                                    borderRadius: '12px',
                                    fontWeight: 700,
                                    fontSize: '0.8rem',
                                    background: gradeInfo.bg,
                                    color: gradeInfo.color,
                                    border: `1px solid ${gradeInfo.color}30`
                                  }}
                                  title={gradeInfo.label}
                                >
                                  {gradeInfo.grade}
                                </span>
                              </td>

                              {/* Remarks Cell */}
                              <td style={{ borderRight: '1px solid #e2e8f0' }}>
                                <input
                                  type="text"
                                  className="form-input"
                                  placeholder="Faallada ardaygan..."
                                  value={currentData.remarks}
                                  onChange={(e) => handleScoreChange(s.student_id, 'remarks', e.target.value)}
                                  style={{ fontSize: '0.82rem', padding: '6px 10px' }}
                                />
                              </td>

                              {/* Reset Button */}
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => handleScoreChange(s.student_id, 'points', '')}
                                  className="btn btn-outline btn-sm"
                                  style={{ padding: '2px 6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}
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
              <div className="card-header">
                <h3 className="card-title">Dhammaan Dhibcaha Horay Loo Xareeyay (Saved Exam Records)</h3>
                <span className="badge badge-paid">{exams.length} Records</span>
              </div>
              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Admission No</th>
                      <th>Student Name</th>
                      <th>Subject</th>
                      <th>Score / Points</th>
                      <th>Grade</th>
                      <th>Term</th>
                      <th>Teacher Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exams.length === 0 ? (
                      <tr>
                        <td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
          <div className="card-header">
            <h3 className="card-title">Student Class List</h3>
          </div>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Admission No</th>
                  <th>Student Name</th>
                  <th>Email</th>
                  <th>Enrolled On</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.student_id}>
                    <td><code>{s.admission_no}</code></td>
                    <td><strong>{s.full_name}</strong></td>
                    <td>{s.email}</td>
                    <td>{new Date(s.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherDashboard;
