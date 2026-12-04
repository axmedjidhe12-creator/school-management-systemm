import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from '../utils/xlsx.mjs';
import { apiRequest } from '../services/api';
import { printTableReport } from '../utils/printTableReport';
import { FileSpreadsheet, Download, Printer, RefreshCw } from 'lucide-react';

const getLetterGrade = (score) => {
  const n = Number(score);
  if (Number.isNaN(n)) return '-';
  if (n >= 90) return 'A+';
  if (n >= 80) return 'A';
  if (n >= 70) return 'B';
  if (n >= 60) return 'C';
  if (n >= 50) return 'D';
  return 'F';
};

export const AdminTeacherGradesTab = ({ schoolInfo, classes = [], teachers = [], students = [] }) => {
  const [exams, setExams] = useState([]);
  const [rankings, setRankings] = useState({});
  const [loading, setLoading] = useState(true);
  const [termFilter, setTermFilter] = useState(schoolInfo?.active_term || 'Term 1 - 2026');
  const [classFilter, setClassFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('');

  const loadExams = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/exams');
      if (res.success) {
        setExams(res.exams || []);
        setRankings(res.rankings || {});
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getRankInfo = (row) => {
    const info = rankings[`${row?.term || ''}__${row?.student_id || ''}`];
    return {
      sectionRank: info?.section_rank ? `${info.section_rank} / ${info.section_total}` : 'Pending / —',
      gradeRank: info?.grade_rank ? `${info.grade_rank} / ${info.grade_total}` : 'Pending / —'
    };
  };

  useEffect(() => {
    loadExams();
  }, []);

  // Resolve teacher responsible for a class + subject
  const findTeacherFor = (className = '', subject = '') => {
    const subjLower = String(subject || '').trim().toLowerCase();
    const clsLower = String(className || '').trim().toLowerCase();
    const matched = teachers.find((t) => {
      const tSubj = String(t.subject || '').toLowerCase();
      const subjOk = !subjLower || !tSubj || tSubj.includes(subjLower) || subjLower.includes(tSubj);
      const tClasses = String(t.assigned_classes || '').toLowerCase();
      const isForm = String(t.form_master_class_name || '').toLowerCase() === clsLower;
      const clsOk =
        !tClasses ||
        tClasses.includes('all classes') ||
        isForm ||
        tClasses.split(',').some((tok) => {
          const clean = tok.trim();
          return clean && (clsLower === clean || clsLower.startsWith(`${clean} `) || clsLower.startsWith(`${clean}(`));
        });
      return subjOk && clsOk;
    });
    return matched ? matched.full_name : 'Assigned Teacher';
  };

  const uniqueSubjects = useMemo(() => {
    const set = new Set(exams.map((e) => e.subject).filter(Boolean));
    return Array.from(set).sort();
  }, [exams]);

  const classStudentCounts = useMemo(() => {
    const map = new Map();
    classes.forEach((c) => map.set(Number(c.id), Number(c.student_count || 0)));
    if (students.length > 0) {
      const counted = new Map();
      students.forEach((s) => {
        const cid = Number(s.class_id);
        counted.set(cid, (counted.get(cid) || 0) + 1);
      });
      counted.forEach((cnt, cid) => map.set(cid, cnt));
    }
    return map;
  }, [classes, students]);

  const filteredExams = useMemo(() => {
    return exams.filter((e) => {
      if (termFilter && e.term !== termFilter) return false;
      if (classFilter && String(e.class_id) !== String(classFilter)) return false;
      if (subjectFilter && String(e.subject).toLowerCase() !== subjectFilter.toLowerCase()) return false;
      if (teacherFilter) {
        const tName = findTeacherFor(e.class_name, e.subject);
        if (tName !== teacherFilter) return false;
      }
      return true;
    });
  }, [exams, termFilter, classFilter, subjectFilter, teacherFilter, teachers]);

  // Group into submission summaries per Class + Subject + Term
  const submissionGroups = useMemo(() => {
    const map = new Map();
    filteredExams.forEach((e) => {
      const key = `${e.class_id}__${e.subject}__${e.term}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          class_id: e.class_id,
          class_name: e.class_name,
          subject: e.subject,
          term: e.term,
          teacher_name: findTeacherFor(e.class_name, e.subject),
          records: []
        });
      }
      map.get(key).records.push(e);
    });
    return Array.from(map.values()).map((grp) => {
      const totalInClass = classStudentCounts.get(Number(grp.class_id)) || grp.records.length;
      const scores = grp.records.map((r) => Number(r.points)).filter((n) => !Number.isNaN(n));
      const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '0.0';
      return {
        ...grp,
        gradedCount: grp.records.length,
        totalStudents: totalInClass,
        average: avg
      };
    });
  }, [filteredExams, classStudentCounts, teachers]);

  const exportRowsToExcel = (rows, fileLabel, meta = {}) => {
    const aoa = [
      [`${schoolInfo?.school_name || 'SOMclass'} — Teacher Grades Export`],
      ['Term', meta.term || termFilter || 'All Terms', 'Export Date', new Date().toLocaleString()],
      ...(meta.className ? [['Class', meta.className, 'Subject', meta.subject || 'All', 'Teacher', meta.teacher || 'All']] : []),
      [],
      ['#', 'Student Name', 'Admission No', 'Phone Number', 'Class', 'Subject', 'Term', 'Exam 1 / 20', 'Exam 2 / 20', 'Book Eval / 10', 'Final / 50', 'Total / 100', 'Grade', 'Section Rank', 'Grade Rank', 'Remarks']
    ];

    rows.forEach((r, idx) => {
      const rk = getRankInfo(r);
      aoa.push([
        idx + 1,
        r.student_name || '',
        r.admission_no || '',
        r.student_phone || '',
        r.class_name || '',
        r.subject || '',
        r.term || '',
        r.exam1_marks ?? '',
        r.exam2_marks ?? '',
        r.book_evaluation ?? '',
        r.final_marks ?? '',
        r.points ?? '',
        getLetterGrade(r.points),
        rk.sectionRank,
        rk.gradeRank,
        r.remarks || ''
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 }, { wch: 24 }, { wch: 15 }, { wch: 16 }, { wch: 18 },
      { wch: 14 }, { wch: 14 }, { wch: 11 }, { wch: 11 }, { wch: 13 },
      { wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 14 }, { wch: 14 }, { wch: 26 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Teacher Grades');
    const safe = (v) => String(v || '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');
    XLSX.writeFile(wb, `SOMclass_TeacherGrades_${safe(fileLabel)}.xlsx`);
  };

  const exportFilteredCSV = () => {
    const headers = ['#', 'Student Name', 'Admission No', 'Phone Number', 'Class', 'Subject', 'Term', 'Exam 1/20', 'Exam 2/20', 'Book/10', 'Final/50', 'Total/100', 'Grade', 'Section Rank', 'Grade Rank', 'Remarks'];
    const lines = [
      headers.join(','),
      ...filteredExams.map((r, i) => {
        const rk = getRankInfo(r);
        return [
          i + 1, r.student_name, r.admission_no, r.student_phone || '', r.class_name,
          r.subject, r.term, r.exam1_marks ?? '', r.exam2_marks ?? '',
          r.book_evaluation ?? '', r.final_marks ?? '', r.points ?? '',
          getLetterGrade(r.points), rk.sectionRank, rk.gradeRank, r.remarks || ''
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',');
      })
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOMclass_TeacherGrades_${(termFilter || 'All').replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="content-card">
      <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 className="card-title">Teacher Grades &amp; Exports (Dhibcaha Macallimiinta)</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: '2px' }}>
            Inspect and export Term 1 &amp; Term 2 grades submitted by teachers across all classes.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadExams} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={exportFilteredCSV} disabled={filteredExams.length === 0}>
            <Download size={14} /> Export CSV
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ borderColor: '#86efac', color: '#15803d', background: '#f0fdf4' }}
            onClick={() => exportRowsToExcel(filteredExams, termFilter || 'All-Terms')}
            disabled={filteredExams.length === 0}
          >
            <FileSpreadsheet size={14} /> Export Excel (.xlsx)
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              printTableReport({
                title: `${schoolInfo?.school_name || 'SOMclass'} — Teacher Grades Report`,
                subtitle: `Term: ${termFilter || 'All Terms'} • Total Records: ${filteredExams.length}`,
                columns: ['#', 'Student', 'Admission No', 'Class', 'Subject', 'Term', 'E1/20', 'E2/20', 'Book/10', 'Final/50', 'Total/100', 'Grade', 'Section Rank', 'Grade Rank'],
                rows: filteredExams.map((r, i) => {
                  const rk = getRankInfo(r);
                  return [
                    i + 1, r.student_name, r.admission_no, r.class_name, r.subject, r.term,
                    r.exam1_marks ?? '-', r.exam2_marks ?? '-', r.book_evaluation ?? '-', r.final_marks ?? '-', r.points ?? '-', getLetterGrade(r.points),
                    rk.sectionRank, rk.gradeRank
                  ];
                })
              })
            }
            disabled={filteredExams.length === 0}
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '18px', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
        <div>
          <label className="form-label" style={{ fontSize: '0.76rem' }}>Term</label>
          <select className="form-select" value={termFilter} onChange={(e) => setTermFilter(e.target.value)}>
            <option value="">All Terms</option>
            <option value="Term 1 - 2026">Term 1 - 2026</option>
            <option value="Term 2 - 2026">Term 2 - 2026</option>
          </select>
        </div>
        <div>
          <label className="form-label" style={{ fontSize: '0.76rem' }}>Class</label>
          <select className="form-select" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.class_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" style={{ fontSize: '0.76rem' }}>Subject</label>
          <select className="form-select" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="">All Subjects</option>
            {uniqueSubjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" style={{ fontSize: '0.76rem' }}>Teacher</label>
          <select className="form-select" value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
            <option value="">All Teachers</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.full_name}>{t.full_name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Submission Summary per Class & Subject */}
      <h4 style={{ fontSize: '0.94rem', fontWeight: 700, marginBottom: '8px' }}>
        Class &amp; Subject Submission Summary ({submissionGroups.length})
      </h4>
      <div className="table-responsive" style={{ marginBottom: '22px' }}>
        <table>
          <thead>
            <tr>
              <th>Teacher</th>
              <th>Class</th>
              <th>Subject</th>
              <th>Term</th>
              <th>Graded</th>
              <th>Celceliska Fasalka</th>
              <th>Export</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted)' }}>Loading submitted grades...</td></tr>
            ) : submissionGroups.length === 0 ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted)' }}>No grades submitted for the selected filters yet.</td></tr>
            ) : (
              submissionGroups.map((grp) => (
                <tr key={grp.key}>
                  <td><strong>{grp.teacher_name}</strong></td>
                  <td>{grp.class_name}</td>
                  <td><span style={{ color: 'var(--primary)', fontWeight: 600 }}>{grp.subject}</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{grp.term}</td>
                  <td>
                    <span className={`badge ${grp.gradedCount >= grp.totalStudents && grp.totalStudents > 0 ? 'badge-paid' : 'badge-partial'}`}>
                      {grp.gradedCount}/{grp.totalStudents}
                    </span>
                  </td>
                  <td><strong>{grp.average}%</strong></td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        exportRowsToExcel(grp.records, `${grp.class_name}_${grp.subject}_${grp.term}`, {
                          className: grp.class_name,
                          subject: grp.subject,
                          teacher: grp.teacher_name,
                          term: grp.term
                        })
                      }
                    >
                      <Download size={13} /> Export (.xlsx)
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detailed Records */}
      <h4 style={{ fontSize: '0.94rem', fontWeight: 700, marginBottom: '8px' }}>
        Submitted Student Marks ({filteredExams.length})
      </h4>
      <div className="table-responsive">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Student</th>
              <th>Admission No</th>
              <th>Class</th>
              <th>Subject</th>
              <th>E1/20</th>
              <th>E2/20</th>
              <th>Book/10</th>
              <th>Final/50</th>
              <th>Total/100</th>
              <th>Grade</th>
              <th>Section Rank</th>
              <th>Grade Rank</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {filteredExams.length === 0 ? (
              <tr><td colSpan="14" style={{ textAlign: 'center', padding: '18px', color: 'var(--text-muted)' }}>No grade records found.</td></tr>
            ) : (
              filteredExams.slice(0, 250).map((r, idx) => {
                const rk = getRankInfo(r);
                return (
                <tr key={r.id}>
                  <td>{idx + 1}</td>
                  <td><strong style={{ whiteSpace: 'nowrap' }}>{r.student_name}</strong></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.admission_no}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.class_name}</td>
                  <td>{r.subject}</td>
                  <td>{r.exam1_marks ?? '-'}</td>
                  <td>{r.exam2_marks ?? '-'}</td>
                  <td>{r.book_evaluation ?? '-'}</td>
                  <td>{r.final_marks ?? '-'}</td>
                  <td><strong>{r.points}</strong></td>
                  <td><span className="badge badge-paid">{getLetterGrade(r.points)}</span></td>
                  <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{rk.sectionRank}</td>
                  <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{rk.gradeRank}</td>
                  <td style={{ maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.remarks || ''}>
                    {r.remarks || '—'}
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminTeacherGradesTab;
