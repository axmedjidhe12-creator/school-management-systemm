import React, { useState, useEffect } from 'react';
import { Award, Save, X, CheckCircle, Edit2 } from 'lucide-react';
import { apiRequest } from '../services/api';

const getGradeInfo = (score) => {
  if (score === '' || score === null || score === undefined || Number.isNaN(Number(score))) {
    return { grade: '-', color: '#94a3b8', bg: '#f1f5f9' };
  }
  const n = Number(score);
  if (n >= 90) return { grade: 'A+', color: '#16a34a', bg: '#dcfce7' };
  if (n >= 80) return { grade: 'A', color: '#2563eb', bg: '#dbeafe' };
  if (n >= 70) return { grade: 'B', color: '#0891b2', bg: '#cffafe' };
  if (n >= 60) return { grade: 'C', color: '#d97706', bg: '#fef3c7' };
  if (n >= 50) return { grade: 'D', color: '#ea580c', bg: '#ffedd5' };
  return { grade: 'F', color: '#dc2626', bg: '#fee2e2' };
};

const clamp = (val, max) => {
  if (val === '') return '';
  const n = Number(val);
  if (Number.isNaN(n)) return '';
  return String(Math.min(max, Math.max(0, n)));
};

export const StudentGradesModal = ({
  isOpen,
  onClose,
  student,
  defaultTerm = 'Term 1 - 2026',
  defaultSubject = '',
  lockSubject = false,
  onSaved
}) => {
  const [term, setTerm] = useState(defaultTerm);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [form, setForm] = useState({
    subject: defaultSubject || 'Mathematics',
    exam1_marks: '',
    exam2_marks: '',
    book_evaluation: '',
    final_marks: '',
    remarks: ''
  });

  useEffect(() => {
    if (!isOpen || !student?.student_id) return;
    setTerm(defaultTerm || 'Term 1 - 2026');
    setStatusMsg('');
    setForm({
      subject: defaultSubject || 'Mathematics',
      exam1_marks: '',
      exam2_marks: '',
      book_evaluation: '',
      final_marks: '',
      remarks: ''
    });

    const fetchStudentExams = async () => {
      setLoading(true);
      try {
        const res = await apiRequest(`/exams?student_id=${student.student_id}`);
        if (res.success) {
          setExams(res.exams || []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchStudentExams();
  }, [isOpen, student?.student_id, defaultTerm, defaultSubject]);

  if (!isOpen || !student) return null;

  const termExams = exams.filter((ex) => ex.term === term);

  const computeTotal = () => {
    const parts = [form.exam1_marks, form.exam2_marks, form.book_evaluation, form.final_marks];
    const hasAny = parts.some((v) => v !== '' && v !== null && v !== undefined);
    if (!hasAny) return '';
    const sum = parts.reduce((acc, v) => acc + (v !== '' && !Number.isNaN(Number(v)) ? Number(v) : 0), 0);
    return Math.min(100, Number(sum.toFixed(2)));
  };

  const liveTotal = computeTotal();
  const liveGrade = getGradeInfo(liveTotal);

  const handleLoadRowIntoForm = (ex) => {
    setForm({
      subject: ex.subject || defaultSubject || 'Mathematics',
      exam1_marks: ex.exam1_marks !== null && ex.exam1_marks !== undefined ? String(ex.exam1_marks) : '',
      exam2_marks: ex.exam2_marks !== null && ex.exam2_marks !== undefined ? String(ex.exam2_marks) : '',
      book_evaluation: ex.book_evaluation !== null && ex.book_evaluation !== undefined ? String(ex.book_evaluation) : '',
      final_marks: ex.final_marks !== null && ex.final_marks !== undefined ? String(ex.final_marks) : '',
      remarks: ex.remarks || ''
    });
  };

  const handleSaveMarks = async (e) => {
    e.preventDefault();
    if (!form.subject.trim() || liveTotal === '') return;
    setSaving(true);
    setStatusMsg('');
    try {
      const res = await apiRequest('/exams/batch', {
        method: 'POST',
        body: JSON.stringify({
          subject: form.subject.trim(),
          term,
          scores: [
            {
              student_id: student.student_id,
              exam1_marks: form.exam1_marks,
              exam2_marks: form.exam2_marks,
              book_evaluation: form.book_evaluation,
              final_marks: form.final_marks,
              points: liveTotal,
              remarks: form.remarks
            }
          ],
          notify_students: false
        })
      });
      setStatusMsg(res.message || 'Grades saved successfully.');
      const refreshed = await apiRequest(`/exams?student_id=${student.student_id}`);
      if (refreshed.success) setExams(refreshed.exams || []);
      if (onSaved) onSaved();
    } catch (err) {
      alert(err.message || 'Failed to save grades.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: '820px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Award size={20} color="var(--primary)" />
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
                {student.full_name} — Grades &amp; Marks
              </h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                ID: <strong>{student.admission_no}</strong>
                {student.class_name ? ` • ${student.class_name}` : ''}
                {student.phone ? ` • ${student.phone}` : ''}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            {['Term 1 - 2026', 'Term 2 - 2026'].map((t) => (
              <button
                key={t}
                type="button"
                className={`btn btn-sm ${term === t ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setTerm(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {termExams.length} subject(s) recorded
          </span>
        </div>

        {statusMsg && (
          <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '0.84rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle size={15} />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="table-responsive" style={{ maxHeight: '240px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px', marginBottom: '16px' }}>
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Exam 1/20</th>
                <th>Exam 2/20</th>
                <th>Book/10</th>
                <th>Final/50</th>
                <th>Total/100</th>
                <th>Grade</th>
                <th>Remarks</th>
                <th>Edit</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="9" style={{ textAlign: 'center', padding: '16px', color: 'var(--text-muted)' }}>Loading grades...</td></tr>
              ) : termExams.length === 0 ? (
                <tr><td colSpan="9" style={{ textAlign: 'center', padding: '16px', color: 'var(--text-muted)' }}>No marks recorded for {term} yet. Use the form below to enter marks.</td></tr>
              ) : (
                termExams.map((ex) => {
                  const g = getGradeInfo(ex.points);
                  return (
                    <tr key={ex.id}>
                      <td><strong>{ex.subject}</strong></td>
                      <td>{ex.exam1_marks ?? '-'}</td>
                      <td>{ex.exam2_marks ?? '-'}</td>
                      <td>{ex.book_evaluation ?? '-'}</td>
                      <td>{ex.final_marks ?? '-'}</td>
                      <td><strong style={{ color: g.color }}>{ex.points}</strong></td>
                      <td>
                        <span className="badge" style={{ background: g.bg, color: g.color }}>{g.grade}</span>
                      </td>
                      <td style={{ fontSize: '0.8rem', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={ex.remarks || ''}>
                        {ex.remarks || '—'}
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleLoadRowIntoForm(ex)}>
                          <Edit2 size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Enter / Update Subject Marks */}
        <form onSubmit={handleSaveMarks} style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
          <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: '10px' }}>
            Enter / Update Marks ({term})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px', alignItems: 'end' }}>
            <div>
              <label className="form-label" style={{ fontSize: '0.75rem' }}>Subject</label>
              <input
                type="text"
                className="form-input"
                style={{ height: '34px', fontSize: '0.84rem' }}
                value={form.subject}
                readOnly={lockSubject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.75rem' }}>Exam 1 (/20)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="20"
                className="form-input"
                style={{ height: '34px', fontSize: '0.84rem' }}
                value={form.exam1_marks}
                onChange={(e) => setForm({ ...form, exam1_marks: clamp(e.target.value, 20) })}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.75rem' }}>Exam 2 (/20)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="20"
                className="form-input"
                style={{ height: '34px', fontSize: '0.84rem' }}
                value={form.exam2_marks}
                onChange={(e) => setForm({ ...form, exam2_marks: clamp(e.target.value, 20) })}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.75rem' }}>Book (/10)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="10"
                className="form-input"
                style={{ height: '34px', fontSize: '0.84rem' }}
                value={form.book_evaluation}
                onChange={(e) => setForm({ ...form, book_evaluation: clamp(e.target.value, 10) })}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.75rem' }}>Final (/50)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                className="form-input"
                style={{ height: '34px', fontSize: '0.84rem' }}
                value={form.final_marks}
                onChange={(e) => setForm({ ...form, final_marks: clamp(e.target.value, 50) })}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '0.75rem' }}>Total / Grade</label>
              <div style={{ height: '34px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.88rem', color: liveGrade.color }}>
                <span>{liveTotal !== '' ? `${liveTotal}/100` : '—'}</span>
                {liveTotal !== '' && (
                  <span className="badge" style={{ background: liveGrade.bg, color: liveGrade.color }}>{liveGrade.grade}</span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="form-input"
              placeholder="Remarks (Faallo)..."
              style={{ flex: 1, minWidth: '180px', height: '34px', fontSize: '0.84rem' }}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving || liveTotal === ''}>
              <Save size={14} /> {saving ? 'Saving...' : 'Save Marks'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default StudentGradesModal;
