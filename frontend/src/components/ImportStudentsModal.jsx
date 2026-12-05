import React, { useState, useRef } from 'react';
import * as XLSX from '../utils/xlsx.mjs';
import { Upload, Download, CheckCircle, AlertCircle, FileSpreadsheet, X, ClipboardList } from 'lucide-react';
import { apiRequest } from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHUNK_SIZE = 250;

const normalizeHeader = (key = '') =>
  String(key)
    .trim()
    .toLowerCase()
    .replace(/[\s\-]+/g, '_');

const normalizeRow = (rawRow) => {
  const mapped = {};
  Object.keys(rawRow || {}).forEach((k) => {
    mapped[normalizeHeader(k)] = rawRow[k];
  });

  const full_name = String(mapped.full_name || mapped.name || mapped.student_name || '').trim();
  const email = String(mapped.email || mapped.student_email || '').trim().toLowerCase();
  const admission_no = String(mapped.admission_no || mapped.admission_number || mapped.student_id || mapped.id || '').trim();
  const phone = String(mapped.phone || mapped.parent_phone || mapped.parentphone || mapped.phone_number || mapped.mobile || '').trim();
  const grade = String(mapped.grade || '').trim();
  const section = String(mapped.section || '').trim();
  const classText = String(mapped.class || mapped.class_name || mapped.enrolled_class || '').trim();
  const tuitionRaw = mapped.tuition_amount ?? mapped.tuition ?? mapped.fee ?? '';
  const password = String(mapped.password || 'Password123!').trim() || 'Password123!';

  return {
    full_name,
    email,
    admission_no,
    phone,
    grade,
    section,
    classText,
    tuitionRaw,
    password
  };
};

const matchClass = (classes, { grade, section, classText }) => {
  if (!Array.isArray(classes) || classes.length === 0) return null;

  const candidates = [];
  if (classText) {
    candidates.push(classText.toLowerCase());
  }
  if (grade && section) {
    const cleanGrade = /^\d+$/.test(grade) ? `Grade ${grade}` : grade;
    const cleanSection = section.replace(/^section\s+/i, '').trim();
    candidates.push(`${cleanGrade}-${cleanSection}`.toLowerCase());
    candidates.push(`${cleanGrade} ${cleanSection}`.toLowerCase());
  }

  for (const cand of candidates) {
    const exact = classes.find((c) => c.class_name.trim().toLowerCase() === cand);
    if (exact) return exact;

    const prefix = classes.find((c) => {
      const name = c.class_name.trim().toLowerCase();
      return name.startsWith(`${cand} `) || name.startsWith(`${cand}(`) || name === cand;
    });
    if (prefix) return prefix;

    const strippedCand = cand.replace(/^grade\s+/i, '');
    const numericMatch = classes.find((c) => {
      const strippedName = c.class_name.trim().toLowerCase().replace(/^grade\s+/i, '');
      return (
        strippedName === strippedCand ||
        strippedName.startsWith(`${strippedCand} `) ||
        strippedName.startsWith(`${strippedCand}(`)
      );
    });
    if (numericMatch) return numericMatch;
  }

  return null;
};

export const ImportStudentsModal = ({ isOpen, onClose, classes, existingStudents, onImportSuccess, onClassesCreated }) => {
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'paste'
  const [pasteText, setPasteText] = useState('');
  const [defaultClassId, setDefaultClassId] = useState('');
  const [fileName, setFileName] = useState('');
  const [rawInputRows, setRawInputRows] = useState([]);
  const [localClasses, setLocalClasses] = useState([]);
  const [parsedRows, setParsedRows] = useState([]);
  const [creatingClasses, setCreatingClasses] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [importResult, setImportResult] = useState(null);
  const [parseError, setParseError] = useState('');
  const abortControllerRef = useRef(null);
  const isCancelledRef = useRef(false);

  if (!isOpen) return null;

  const activeClasses = localClasses.length > 0 ? localClasses : (classes || []);

  const resetState = () => {
    setFileName('');
    setPasteText('');
    setRawInputRows([]);
    setLocalClasses([]);
    setParsedRows([]);
    setImportResult(null);
    setParseError('');
    setProgress({ current: 0, total: 0 });
  };

  const handleClose = () => {
    if (importing) {
      isCancelledRef.current = true;
      abortControllerRef.current?.abort();
      setImporting(false);
      return;
    }
    resetState();
    onClose();
  };

  const templateRows = [
    {
      full_name: 'Amina Hassan Ali',
      email: 'amina.hassan@student.edu',
      admission_no: 'STU-2026-101',
      phone: '+251911223344',
      grade: 'Grade 10',
      section: 'A',
      tuition_amount: 1500,
      password: 'Password123!'
    },
    {
      full_name: 'Omar Farah Warsame',
      email: '',
      admission_no: 'STU-2026-102',
      phone: '0922334455',
      grade: 'Grade 10',
      section: 'B',
      tuition_amount: 1500,
      password: 'Password123!'
    }
  ];

  const handleDownloadCSV = () => {
    const headers = ['full_name', 'email', 'admission_no', 'phone', 'grade', 'section', 'tuition_amount', 'password'];
    const csvLines = [
      headers.join(','),
      ...templateRows.map((r) => headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(','))
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'students_import_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadExcel = () => {
    const ws = XLSX.utils.json_to_sheet(templateRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'students_import_template.xlsx');
  };

  const processNormalizedRows = (rawObjects, classListOverride = null) => {
    setRawInputRows(rawObjects);
    const availableClasses = classListOverride || activeClasses;
    const byEmail = new Map();
    const byAdmission = new Map();
    const byNameClass = new Map();

    (existingStudents || []).forEach((s) => {
      if (s.email) byEmail.set(String(s.email).toLowerCase(), s);
      if (s.admission_no) byAdmission.set(String(s.admission_no).trim().toLowerCase(), s);
      if (s.full_name && s.class_id) {
        byNameClass.set(`${String(s.full_name).trim().toLowerCase()}__${s.class_id}`, s);
      }
    });

    const seenEmails = new Set();
    const seenAdmissions = new Set();
    const fallbackClass = defaultClassId ? availableClasses.find((c) => String(c.id) === String(defaultClassId)) : null;

    const validated = rawObjects.map((raw, idx) => {
      const rowNumber = idx + 2;
      const norm = normalizeRow(raw);
      const errors = [];

      const matchedClass = matchClass(availableClasses, norm) || fallbackClass;
      const requestedClassName = norm.classText
        ? norm.classText
        : norm.grade
          ? `${/^\d+$/.test(norm.grade) ? `Grade ${norm.grade}` : norm.grade}${norm.section ? `-${norm.section.replace(/^section\s+/i, '').trim()}` : ''}`
          : '';

      // Check existing student by Admission No, Email, or (Name + Class)
      const existingStu =
        (norm.admission_no && byAdmission.get(norm.admission_no.toLowerCase())) ||
        (norm.email && byEmail.get(norm.email)) ||
        (norm.full_name && matchedClass && byNameClass.get(`${norm.full_name.toLowerCase()}__${matchedClass.id}`)) ||
        null;

      if (existingStu) {
        const hasNewPhone = Boolean(norm.phone && norm.phone.trim());
        const samePhone = hasNewPhone && existingStu.phone && norm.phone.replace(/\D/g, '') === existingStu.phone.replace(/\D/g, '');
        return {
          rowNumber,
          full_name: norm.full_name || existingStu.full_name,
          email: norm.email || existingStu.email,
          admission_no: norm.admission_no || existingStu.admission_no,
          phone: norm.phone || existingStu.phone || '',
          classDisplay: matchedClass
            ? matchedClass.class_name
            : existingStu.class_name || norm.classText || '—',
          class_id: matchedClass ? matchedClass.id : existingStu.class_id,
          tuition_amount: Number(norm.tuitionRaw) || 1500,
          password: norm.password,
          errors: [],
          status: hasNewPhone && !samePhone ? 'update' : 'skipped'
        };
      }

      if (!norm.full_name) errors.push('Missing full_name');
      if (norm.email) {
        if (!EMAIL_REGEX.test(norm.email)) {
          errors.push('Invalid email');
        } else if (seenEmails.has(norm.email)) {
          errors.push('Duplicate email in file');
        }
      }

      if (!norm.admission_no) {
        errors.push('Missing admission_no');
      } else if (seenAdmissions.has(norm.admission_no.toLowerCase())) {
        errors.push('Duplicate Admission No in file');
      }

      if (!matchedClass) {
        errors.push(
          requestedClassName
            ? `Class "${requestedClassName}" not found`
            : 'Missing grade/section or class'
        );
      }

      let tuition_amount = 1500;
      if (norm.tuitionRaw !== '' && norm.tuitionRaw !== null && norm.tuitionRaw !== undefined) {
        const num = Number(norm.tuitionRaw);
        if (Number.isNaN(num) || num < 0) {
          errors.push('Invalid tuition_amount');
        } else {
          tuition_amount = num;
        }
      }

      if (norm.email) seenEmails.add(norm.email);
      if (norm.admission_no) seenAdmissions.add(norm.admission_no.toLowerCase());

      return {
        rowNumber,
        full_name: norm.full_name,
        email: norm.email,
        admission_no: norm.admission_no,
        phone: norm.phone,
        classDisplay: matchedClass
          ? matchedClass.class_name
          : requestedClassName || '—',
        requestedClassName,
        missingClass: !matchedClass && Boolean(requestedClassName),
        class_id: matchedClass ? matchedClass.id : null,
        tuition_amount,
        password: norm.password,
        errors,
        status: errors.length === 0 ? 'new' : 'error'
      };
    });

    setParsedRows(validated);
    return validated;
  };

  // Automatically create any missing Grade/Section classes inferred from imported rows
  const autoEnsureAndValidateRows = async (rawObjects) => {
    const initial = processNormalizedRows(rawObjects, activeClasses);
    const missingNames = Array.from(
      new Map(
        initial
          .filter((r) => r.missingClass && r.requestedClassName)
          .map((r) => [r.requestedClassName.trim().toLowerCase(), r.requestedClassName.trim()])
      ).values()
    );
    if (missingNames.length === 0) return initial;

    setCreatingClasses(true);
    try {
      const res = await apiRequest('/classes/ensure-missing', {
        method: 'POST',
        body: JSON.stringify({ classNames: missingNames, default_capacity: 40 })
      });
      if (res.success && Array.isArray(res.classes)) {
        setLocalClasses(res.classes);
        if (onClassesCreated) onClassesCreated(res.classes);
        return processNormalizedRows(rawObjects, res.classes);
      }
    } catch (err) {
      console.error('Auto-create missing classes failed:', err);
    } finally {
      setCreatingClasses(false);
    }
    return initial;
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError('');
    setImportResult(null);
    setProgress({ current: 0, total: 0 });

    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setFileName('');
      setParsedRows([]);
      setParseError(`Unsupported file "${file.name}". Please select a .xlsx, .xls, or .csv file.`);
      e.target.value = '';
      return;
    }

    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.SheetNames[0];
        if (!firstSheet) {
          setParseError('The uploaded file does not contain any sheets.');
          return;
        }
        const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
        if (rawRows.length === 0) {
          setParseError('The uploaded file is empty (no data rows found).');
          return;
        }
        autoEnsureAndValidateRows(rawRows);
      } catch (err) {
        console.error(err);
        setParseError('Could not read file. Please upload a valid .csv or .xlsx file.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleParsePasted = () => {
    setParseError('');
    setImportResult(null);
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setParseError('Paste at least one row (e.g. STU-0001, Amina Hassan, +251911223344, Grade 10-A).');
      return;
    }

    const rawObjects = lines.map((line) => {
      const parts = line.includes('\t')
        ? line.split('\t').map((p) => p.trim())
        : line.split(',').map((p) => p.trim());
      return {
        admission_no: parts[0] || '',
        full_name: parts[1] || '',
        phone: parts[2] || '',
        class: parts[3] || ''
      };
    });

    autoEnsureAndValidateRows(rawObjects);
  };

  const actionableRows = parsedRows.filter((r) => r.status === 'new' || r.status === 'update');
  const newRows = parsedRows.filter((r) => r.status === 'new');
  const updateRows = parsedRows.filter((r) => r.status === 'update');
  const skippedRows = parsedRows.filter((r) => r.status === 'skipped');
  const errorRows = parsedRows.filter((r) => r.status === 'error');
  const missingClassNames = Array.from(
    new Map(
      parsedRows
        .filter((r) => r.missingClass && r.requestedClassName)
        .map((r) => [r.requestedClassName.trim().toLowerCase(), r.requestedClassName.trim()])
    ).values()
  );

  const handleCreateMissingClassesAndImport = async (autoImportAfter = true) => {
    if (missingClassNames.length === 0) return;
    setCreatingClasses(true);
    setParseError('');
    try {
      const res = await apiRequest('/classes/ensure-missing', {
        method: 'POST',
        body: JSON.stringify({ classNames: missingClassNames, default_capacity: 40 })
      });
      const updatedClasses = res.classes || [];
      setLocalClasses(updatedClasses);
      const revalidated = processNormalizedRows(rawInputRows, updatedClasses);
      if (autoImportAfter) {
        const readyRows = revalidated.filter((r) => r.status === 'new' || r.status === 'update');
        if (readyRows.length > 0) {
          await handleImportValid(readyRows);
        }
      }
    } catch (err) {
      setParseError(err.message || 'Could not create missing classes.');
    } finally {
      setCreatingClasses(false);
    }
  };

  const handleImportValid = async (rowsOverride = null) => {
    const targetRows = Array.isArray(rowsOverride) ? rowsOverride : actionableRows;
    if (targetRows.length === 0) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    isCancelledRef.current = false;

    setImporting(true);
    setParseError('');
    setProgress({ current: 0, total: targetRows.length });

    let totalImported = 0;
    let totalUpdated = 0;
    let totalSkipped = skippedRows.length;
    let totalRolledOver = 0;
    const allFailed = [];

    try {
      for (let start = 0; start < targetRows.length; start += CHUNK_SIZE) {
        if (isCancelledRef.current || controller.signal.aborted) break;

        const slice = targetRows.slice(start, start + CHUNK_SIZE);
        const payload = slice.map((r) => ({
          rowNumber: r.rowNumber,
          full_name: r.full_name,
          email: r.email,
          admission_no: r.admission_no,
          phone: r.phone || '',
          class_id: r.class_id,
          tuition_amount: r.tuition_amount,
          password: r.password
        }));

        const res = await apiRequest('/users/students/bulk', {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({ students: payload })
        });

        totalImported += Number(res.importedCount || 0);
        totalUpdated += Number(res.updatedCount || 0);
        totalSkipped += Number(res.skippedCount || 0);
        totalRolledOver += Number(res.rolledOverCount || 0);
        if (Array.isArray(res.failed) && res.failed.length > 0) {
          allFailed.push(...res.failed);
        }

        setProgress({
          current: Math.min(start + slice.length, targetRows.length),
          total: targetRows.length
        });
      }

      const wasCancelled = isCancelledRef.current || controller.signal.aborted;
      const summaryRes = {
        success: true,
        message: wasCancelled
          ? `Import cancelled. ${totalImported} new student(s) & ${totalUpdated} update(s) saved before cancellation.`
          : `${totalImported} new student(s) imported.${totalUpdated > 0 ? ` ${totalUpdated} phone number(s) updated.` : ''}${totalSkipped > 0 ? ` ${totalSkipped} skipped.` : ''}${allFailed.length > 0 ? ` ${allFailed.length} error(s).` : ''}`,
        importedCount: totalImported,
        updatedCount: totalUpdated,
        skippedCount: totalSkipped,
        rolledOverCount: totalRolledOver,
        failedCount: allFailed.length,
        failed: allFailed
      };

      setImportResult(summaryRes);
      if ((totalImported > 0 || totalUpdated > 0 || !wasCancelled) && onImportSuccess) {
        await onImportSuccess(summaryRes);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || isCancelledRef.current) {
        const cancelMsg = `Import cancelled. ${totalImported + totalUpdated} of ${targetRows.length} student(s) saved before cancellation.`;
        setParseError(cancelMsg);
        if ((totalImported > 0 || totalUpdated > 0) && onImportSuccess) {
          await onImportSuccess({ message: cancelMsg });
        }
      } else {
        setParseError(
          `${err.message || 'Bulk import interrupted.'} (${totalImported + totalUpdated} of ${targetRows.length} saved so far — re-upload to resume.)`
        );
        if ((totalImported > 0 || totalUpdated > 0) && onImportSuccess) {
          await onImportSuccess({ message: `${totalImported + totalUpdated} student(s) saved before interruption.` });
        }
      }
    } finally {
      abortControllerRef.current = null;
      setImporting(false);
    }
  };

  const progressPct = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: '860px', width: '95%' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileSpreadsheet size={20} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Import Students &amp; Phone Numbers</h3>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleClose} disabled={importing}>
            <X size={15} />
          </button>
        </div>

        {/* Mode Switcher: File Upload vs Quick Paste */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${inputMode === 'file' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setInputMode('file')}
            disabled={importing}
          >
            <Upload size={14} /> Upload CSV / Excel
          </button>
          <button
            type="button"
            className={`btn btn-sm ${inputMode === 'paste' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setInputMode('paste')}
            disabled={importing}
          >
            <ClipboardList size={14} /> Quick Paste Rows
          </button>
        </div>

        {inputMode === 'file' ? (
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '12px 14px',
                background: '#f8fafc',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                marginBottom: '14px'
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>1. Download Sample Template</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Columns: <code>full_name</code>, <code>admission_no</code>, <code>phone</code>, <code>grade</code>, <code>section</code> (or <code>class</code>)
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleDownloadCSV}>
                  <Download size={14} /> CSV Template
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleDownloadExcel}>
                  <Download size={14} /> Excel (.xlsx) Template
                </button>
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label
                htmlFor="bulkStudentFileInput"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  padding: '18px',
                  border: '2px dashed var(--border)',
                  borderRadius: '8px',
                  cursor: importing ? 'not-allowed' : 'pointer',
                  background: '#ffffff',
                  color: 'var(--text-main)',
                  fontWeight: 500,
                  fontSize: '0.92rem'
                }}
              >
                <Upload size={18} color="var(--primary)" />
                <span>{fileName ? `Selected: ${fileName} (Click to change file)` : '2. Choose .csv or .xlsx file to upload & preview'}</span>
              </label>
              <input
                id="bulkStudentFileInput"
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                style={{ display: 'none' }}
                onChange={handleFileUpload}
                disabled={importing}
              />
            </div>
          </>
        ) : (
          <div style={{ marginBottom: '14px', padding: '12px 14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                Paste rows: <code>Admission No, Name, Phone Number, Optional Class</code>
              </div>
              <select
                className="form-select"
                style={{ maxWidth: '220px', height: '34px', fontSize: '0.82rem' }}
                value={defaultClassId}
                onChange={(e) => setDefaultClassId(e.target.value)}
              >
                <option value="">-- Default Class (Optional) --</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.class_name}</option>
                ))}
              </select>
            </div>
            <textarea
              className="form-input"
              rows={5}
              placeholder={"GW-2026-001, John Doe, +251911223344, Grade 10-A\nGW-2026-002, Jane Smith, 0922334455, Grade 10-A"}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleParsePasted} disabled={importing}>
                Preview Pasted Rows
              </button>
            </div>
          </div>
        )}

        {/* Live Chunked Progress Indicator */}
        {importing && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              marginBottom: '14px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', fontWeight: 600, color: '#1e40af', marginBottom: '6px' }}>
              <span>Processing {progress.current} of {progress.total}...</span>
              <span>{progressPct}%</span>
            </div>
            <div style={{ width: '100%', height: '8px', background: '#dbeafe', borderRadius: '999px', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: 'var(--primary)',
                  transition: 'width 0.25s ease'
                }}
              />
            </div>
          </div>
        )}

        {parseError && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: 'var(--danger)',
              fontSize: '0.88rem',
              marginBottom: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <AlertCircle size={16} />
            <span>{parseError}</span>
          </div>
        )}

        {importResult && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '8px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#065f46',
              fontSize: '0.9rem',
              marginBottom: '14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, marginBottom: '8px' }}>
              <CheckCircle size={17} />
              <span>{importResult.message}</span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.82rem' }}>
              <span className="badge" style={{ background: '#f1f5f9', color: 'var(--text-main)' }}>
                Total: {parsedRows.length}
              </span>
              <span className="badge badge-paid">
                Imported: {importResult.importedCount}
              </span>
              {importResult.updatedCount > 0 && (
                <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                  Updated Phone: {importResult.updatedCount}
                </span>
              )}
              <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                Skipped: {importResult.skippedCount}
              </span>
              <span className="badge badge-unpaid">
                Errors: {importResult.failedCount + errorRows.length}
              </span>
            </div>
            {importResult.rolledOverCount > 0 && (
              <div style={{ fontSize: '0.82rem', marginTop: '6px' }}>
                {importResult.rolledOverCount} student(s) were automatically placed into the next available section (40/section limit).
              </div>
            )}
            {importResult.failed && importResult.failed.length > 0 && (
              <div style={{ marginTop: '8px', color: 'var(--danger)', fontSize: '0.82rem' }}>
                {importResult.failed.map((f, idx) => (
                  <div key={idx}>Row {f.row} ({f.full_name || f.admission_no}): {f.error}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Preview Table */}
        {parsedRows.length > 0 && !importResult && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.86rem' }}>
                <span className="badge" style={{ background: '#f1f5f9', color: 'var(--text-main)' }}>
                  Total: {parsedRows.length}
                </span>
                <span className="badge badge-paid">
                  New: {newRows.length}
                </span>
                {updateRows.length > 0 && (
                  <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                    Update Phone: {updateRows.length}
                  </span>
                )}
                <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                  Skipped: {skippedRows.length}
                </span>
                <span className="badge badge-unpaid">
                  Errors: {errorRows.length}
                </span>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={resetState} disabled={importing}>
                Clear
              </button>
            </div>

            <div className="table-responsive" style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Full Name</th>
                    <th>Phone Number</th>
                    <th>Admission No</th>
                    <th>Class / Section</th>
                    <th>Tuition</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.slice(0, 200).map((row) => (
                    <tr
                      key={row.rowNumber}
                      style={{
                        background:
                          row.status === 'error'
                            ? '#fef2f2'
                            : row.status === 'skipped'
                              ? '#f8fafc'
                              : row.status === 'update'
                                ? '#fffbeb'
                                : 'transparent'
                      }}
                    >
                      <td>{row.rowNumber}</td>
                      <td><strong>{row.full_name || '—'}</strong></td>
                      <td style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>{row.phone || row.email || '—'}</td>
                      <td>{row.admission_no || '—'}</td>
                      <td>{row.classDisplay}</td>
                      <td>{row.tuition_amount} Birr</td>
                      <td>
                        {row.status === 'new' && <span className="badge badge-paid">New</span>}
                        {row.status === 'update' && (
                          <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                            Update Phone
                          </span>
                        )}
                        {row.status === 'skipped' && (
                          <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                            Already Exists / Skipped
                          </span>
                        )}
                        {row.status === 'error' && (
                          <span style={{ color: 'var(--danger)', fontSize: '0.8rem', fontWeight: 600 }}>
                            {row.errors.join(', ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedRows.length > 200 && (
                <div style={{ padding: '8px 12px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', background: '#f8fafc' }}>
                  Showing first 200 rows in preview ({parsedRows.length} total rows will be processed).
                </div>
              )}
            </div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
          <div>
            {!importResult && missingClassNames.length > 0 && (
              <button
                type="button"
                className="btn btn-outline"
                style={{ borderColor: '#f59e0b', color: '#92400e', background: '#fffbeb' }}
                onClick={() => handleCreateMissingClassesAndImport(true)}
                disabled={creatingClasses || importing}
              >
                {creatingClasses
                  ? 'Creating Missing Classes...'
                  : `Create ${missingClassNames.length} Missing Class${missingClassNames.length === 1 ? '' : 'es'} & Import`}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-outline" onClick={handleClose} disabled={creatingClasses}>
              {importing ? 'Cancel Import' : importResult ? 'Close' : 'Cancel'}
            </button>
            {!importResult && parsedRows.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleImportValid()}
                disabled={importing || creatingClasses || actionableRows.length === 0}
              >
                {importing
                  ? `Processing ${progress.current} of ${progress.total}...`
                  : `Save ${actionableRows.length} Student${actionableRows.length === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ImportStudentsModal;
