import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { printTableReport } from '../utils/printTableReport';
import { Award, CalendarCheck, Banknote, AlertTriangle, Printer, RefreshCw } from 'lucide-react';

const getLetterGrade = (score) => {
  const n = Number(score);
  if (!Number.isFinite(n)) return '-';
  if (n >= 90) return 'A+';
  if (n >= 80) return 'A';
  if (n >= 70) return 'B';
  if (n >= 60) return 'C';
  if (n >= 50) return 'D';
  return 'F';
};

export const StudentPortal = () => {
  const { user } = useAuth();
  const [exams, setExams] = useState([]);
  const [rankings, setRankings] = useState({});
  const [selectedTerm, setSelectedTerm] = useState('');
  const [attendance, setAttendance] = useState([]);
  const [fees, setFees] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadStudentData = useCallback(async () => {
    setLoading(true);
    try {
      const [examRes, attRes, feeRes] = await Promise.all([
        apiRequest('/exams'),
        apiRequest('/attendance'),
        apiRequest('/fees')
      ]);

      if (examRes.success) {
        const loadedExams = examRes.exams || [];
        setExams(loadedExams);
        setRankings(examRes.rankings || {});
        setSelectedTerm((prev) => prev || (loadedExams.length > 0 ? loadedExams[0].term : 'Term 1 - 2026'));
      }
      if (attRes.success) setAttendance(attRes.attendance || []);
      if (feeRes.success) setFees(feeRes.fees || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudentData();
  }, [loadStudentData]);

  const availableTerms = Array.from(new Set(exams.map((e) => e.term).filter(Boolean)));
  const activeTerm = selectedTerm || availableTerms[0] || 'Term 1 - 2026';
  const termExams = availableTerms.length > 0 ? exams.filter((e) => e.term === activeTerm) : exams;
  const studentRankInfo = rankings[`${activeTerm}__${user.student_id}`] || null;

  const feeRecord = fees.length > 0 ? fees[0] : null;

  // Calculate Academic Average safely (0-error safeguard)
  const validScores = termExams.map((e) => Number(e.points)).filter((n) => Number.isFinite(n));
  const totalPoints = validScores.reduce((acc, curr) => acc + curr, 0);
  const averagePoints = validScores.length > 0
    ? (totalPoints / validScores.length).toFixed(1)
    : 'N/A';

  // Attendance stats
  const presentCount = attendance.filter((a) => a.status === 'present').length;
  const absentCount = attendance.filter((a) => a.status === 'absent').length;
  const lateCount = attendance.filter((a) => a.status === 'late').length;

  return (
    <div className="main-content">
      {/* Student Welcome Header */}
      <div className="content-card" style={{ background: 'linear-gradient(135deg, #1e3a8a, #2563eb)', color: 'white', border: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.8 }}>
              Student Academic Portal
            </span>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 700, margin: '4px 0' }}>{user.full_name}</h2>
            <p style={{ opacity: 0.9, fontSize: '0.9rem' }}>
              Admission No: <strong>{user.admission_no}</strong> • Class: <strong>{user.class_name || 'Enrolled'}</strong>
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.18)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.35)' }}
              onClick={loadStudentData}
              disabled={loading}
            >
              <RefreshCw size={14} /> {loading ? 'Refreshing...' : 'Refresh'}
            </button>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '0.8rem', opacity: 0.8 }}>Cumulative Average</span>
              <div style={{ fontSize: '2rem', fontWeight: 800 }}>{averagePoints} {averagePoints !== 'N/A' && '/ 100'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Stats Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#dbeafe', color: '#1e40af' }}>
            <Award size={24} />
          </div>
          <div>
            <div className="stat-title">Kaalinta Section-ka ({user.class_name || 'Section'})</div>
            <div className="stat-value">
              {studentRankInfo?.section_rank
                ? `${studentRankInfo.section_rank} / ${studentRankInfo.section_total}`
                : 'Pending / —'}
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#ede9fe', color: '#6d28d9' }}>
            <Award size={24} />
          </div>
          <div>
            <div className="stat-title">Kaalinta Grade-ka ({studentRankInfo?.grade_level || 'Grade'})</div>
            <div className="stat-value">
              {studentRankInfo?.grade_rank
                ? `${studentRankInfo.grade_rank} / ${studentRankInfo.grade_total}`
                : 'Pending / —'}
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
            <CalendarCheck size={24} />
          </div>
          <div>
            <div className="stat-title">Days Present</div>
            <div className="stat-value">{presentCount}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
            <AlertTriangle size={24} />
          </div>
          <div>
            <div className="stat-title">Days Absent</div>
            <div className="stat-value">{absentCount}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{
            background: feeRecord?.status === 'paid' ? '#ecfdf5' : '#fff7ed',
            color: feeRecord?.status === 'paid' ? '#059669' : '#ea580c'
          }}>
            <Banknote size={24} />
          </div>
          <div>
            <div className="stat-title">Fee Balance &amp; Status</div>
            <div className="stat-value" style={{ color: feeRecord?.balance > 0 ? '#dc2626' : '#059669' }}>
              {feeRecord ? Number(feeRecord.balance).toFixed(2) : '0.00'} Birr
            </div>
            {feeRecord && (
              <span className={`badge badge-${feeRecord.status}`} style={{ marginTop: '4px', display: 'inline-block' }}>
                {String(feeRecord.status || 'unpaid').toUpperCase()}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Section 1: Academic Performance & Exam Points */}
      <div className="content-card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 className="card-title">Exam Points & Performance Evaluations</h3>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Total ({activeTerm}): <strong>{totalPoints.toFixed(1)}</strong> • Average: <strong>{averagePoints}</strong>
              {' '}• Section Rank: <strong>{studentRankInfo?.section_rank ? `${studentRankInfo.section_rank} / ${studentRankInfo.section_total}` : 'Pending / —'}</strong>
              {' '}• Grade Rank: <strong>{studentRankInfo?.grade_rank ? `${studentRankInfo.grade_rank} / ${studentRankInfo.grade_total}` : 'Pending / —'}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {availableTerms.length > 0 && (
              <select
                className="form-control"
                style={{ width: 'auto', minWidth: '150px', padding: '6px 10px', fontSize: '0.85rem' }}
                value={activeTerm}
                onChange={(e) => setSelectedTerm(e.target.value)}
              >
                {availableTerms.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() =>
                printTableReport({
                  title: `${user.full_name} — Academic Exam Report (${activeTerm})`,
                  subtitle: `Admission No: ${user.admission_no || '-'} • Class: ${user.class_name || '-'} • Section Rank: ${studentRankInfo?.section_rank ? `${studentRankInfo.section_rank}/${studentRankInfo.section_total}` : 'Pending'} • Grade Rank: ${studentRankInfo?.grade_rank ? `${studentRankInfo.grade_rank}/${studentRankInfo.grade_total}` : 'Pending'}`,
                  columns: ['#', 'Subject', 'Term', 'Exam 1 (20)', 'Exam 2 (20)', 'Book Eval (10)', 'Final (50)', 'Total / 100', 'Grade', 'Remarks'],
                  rows: termExams.map((ex, i) => [
                    i + 1,
                    ex.subject,
                    ex.term,
                    ex.exam1_marks ?? '-',
                    ex.exam2_marks ?? '-',
                    ex.book_evaluation ?? '-',
                    ex.final_marks ?? '-',
                    ex.points,
                    getLetterGrade(ex.points),
                    ex.remarks || ''
                  ])
                })
              }
            >
              <Printer size={14} /> Print Results
            </button>
            <span className="badge badge-paid">Official Records</span>
          </div>
        </div>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Academic Term</th>
                <th>Exam 1 (20)</th>
                <th>Exam 2 (20)</th>
                <th>Book Eval (10)</th>
                <th>Final (50)</th>
                <th>Total / 100</th>
                <th>Grade</th>
                <th>Teacher Performance Remarks</th>
              </tr>
            </thead>
            <tbody>
              {termExams.length === 0 ? (
                <tr><td colSpan="9" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No exam marks recorded yet.</td></tr>
              ) : (
                termExams.map((ex) => (
                  <tr key={ex.id}>
                    <td><strong>{ex.subject}</strong></td>
                    <td>{ex.term}</td>
                    <td>{ex.exam1_marks ?? '-'}</td>
                    <td>{ex.exam2_marks ?? '-'}</td>
                    <td>{ex.book_evaluation ?? '-'}</td>
                    <td>{ex.final_marks ?? '-'}</td>
                    <td>
                      <span style={{
                        fontSize: '1.05rem',
                        fontWeight: 700,
                        color: ex.points >= 80 ? 'var(--success)' : (ex.points >= 60 ? 'var(--warning)' : 'var(--danger)')
                      }}>
                        {ex.points}
                      </span> / 100
                    </td>
                    <td>
                      <span className="badge badge-paid">{getLetterGrade(ex.points)}</span>
                    </td>
                    <td>
                      <em style={{ color: 'var(--secondary)' }}>
                        "{ex.remarks || 'Satisfactory academic effort.'}"
                      </em>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Attendance History */}
      <div className="content-card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <h3 className="card-title">Daily Attendance History</h3>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() =>
                printTableReport({
                  title: `${user.full_name} — Attendance History`,
                  subtitle: `Admission No: ${user.admission_no || '-'} • Present: ${presentCount}, Absent: ${absentCount}, Late: ${lateCount}`,
                  columns: ['#', 'Date', 'Status', 'Notice Status'],
                  rows: attendance.map((a, i) => [
                    i + 1,
                    new Date(a.date).toLocaleDateString(),
                    (a.status || '').toUpperCase(),
                    a.status === 'absent' ? 'Automated Absence Email Dispatched' : 'Recorded'
                  ])
                })
              }
            >
              <Printer size={14} /> Print Attendance
            </button>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Present: {presentCount} • Absent: {absentCount} • Late: {lateCount}
            </span>
          </div>
        </div>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Status</th>
                <th>Notice Status</th>
              </tr>
            </thead>
            <tbody>
              {attendance.length === 0 ? (
                <tr><td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No attendance records found.</td></tr>
              ) : (
                attendance.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{new Date(a.date).toLocaleDateString()}</strong></td>
                    <td>
                      <span className={`badge badge-${a.status}`}>
                        {a.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {a.status === 'absent' ? 'Automated Absence Email Dispatched' : 'Recorded'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 3: Tuition Fee Statement */}
      {feeRecord && (
        <div className="content-card">
          <div className="card-header">
            <h3 className="card-title">Tuition Fee Balance & Inspection</h3>
            <span className={`badge badge-${feeRecord.status}`}>
              {feeRecord.status.toUpperCase()}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', background: '#f8fafc', padding: '16px', borderRadius: '8px' }}>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Total Amount Due:</span>
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{Number(feeRecord.amount_due).toFixed(2)} Birr</div>
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Amount Paid:</span>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--success)' }}>
                {Number(feeRecord.amount_paid).toFixed(2)} Birr
              </div>
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Remaining Balance:</span>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: feeRecord.balance > 0 ? 'var(--danger)' : 'var(--success)' }}>
                {Number(feeRecord.balance).toFixed(2)} Birr
              </div>
            </div>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Payment Due Date:</span>
              <div style={{ fontSize: '1rem', fontWeight: 600 }}>{new Date(feeRecord.due_date).toLocaleDateString()}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentPortal;
