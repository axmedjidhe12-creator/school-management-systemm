import React, { useState, useRef } from 'react';
import * as XLSX from '../utils/xlsx.mjs';
import { Upload, Download, CheckCircle, AlertCircle, FileSpreadsheet, X } from 'lucide-react';
import { apiRequest } from '../services/api';
import ClassesTaughtCell from './ClassesTaughtCell';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeHeader = (key = '') =>
  String(key)
    .trim()
    .toLowerCase()
    .replace(/[()]/g, '')
    .replace(/[\s\-]+/g, '_');

const normalizeRow = (rawRow) => {
  const mapped = {};
  Object.keys(rawRow || {}).forEach((k) => {
    mapped[normalizeHeader(k)] = rawRow[k];
  });

  const full_name = String(mapped.full_name || mapped.name || mapped.teacher || mapped.teacher_name || '').trim();
  const phone = String(mapped.phone_number || mapped.phone || mapped.mobile || mapped.tel || '').trim();
  const email = String(mapped.email || mapped.teacher_email || '').trim().toLowerCase();
  const teacher_code = String(mapped.teacher_code || mapped.teacher_id || mapped.id_code || mapped.code || '').trim();
  const subject = String(mapped.subject || mapped.subjects || mapped.subjects_taught || mapped.subject_taught || '').trim();
  const assigned_classes = String(mapped.classes_taught || mapped.assigned_classes || mapped.classes || '').trim();
  const formMasterText = String(mapped.form_master || mapped.form_master_class || '').trim();
  const password = String(mapped.password || 'Password123!').trim() || 'Password123!';

  return {
    full_name,
    phone,
    email,
    teacher_code,
    subject,
    assigned_classes,
    formMasterText,
    password
  };
};

const matchClassByName = (classes, classText) => {
  if (!classText || classText.toLowerCase() === 'none' || !Array.isArray(classes)) return null;
  const cand = classText.trim().toLowerCase();

  const exact = classes.find((c) => c.class_name.trim().toLowerCase() === cand);
  if (exact) return exact;

  const prefix = classes.find((c) => {
    const name = c.class_name.trim().toLowerCase();
    return name.startsWith(`${cand} `) || name.startsWith(`${cand}(`) || name === cand;
  });
  if (prefix) return prefix;

  const strippedCand = cand.replace(/^grade\s+/i, '');
  return (
    classes.find((c) => {
      const strippedName = c.class_name.trim().toLowerCase().replace(/^grade\s+/i, '');
      return (
        strippedName === strippedCand ||
        strippedName.startsWith(`${strippedCand} `) ||
        strippedName.startsWith(`${strippedCand}(`)
      );
    }) || null
  );
};

export const ImportTeachersModal = ({ isOpen, onClose, classes, existingTeachers, onImportSuccess }) => {
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [parseError, setParseError] = useState('');
  const abortControllerRef = useRef(null);
  const isCancelledRef = useRef(false);

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setParsedRows([]);
    setImportResult(null);
    setParseError('');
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
      full_name: 'Abaan Ahmed',
      phone_number: '+251911223344',
      teacher_code: '1001',
      subject: 'Biology',
      classes_taught: 'Grade 10-A, Grade 11-A',
      form_master: 'Grade 10-A',
      password: 'Password123!'
    },
    {
      full_name: 'Hodan Warsame',
      phone_number: '0922334455',
      teacher_code: '',
      subject: 'Mathematics, Physics',
      classes_taught: 'All Classes',
      form_master: '',
      password: 'Password123!'
    }
  ];

  const handleDownloadCSV = () => {
    const headers = ['full_name', 'phone_number', 'teacher_code', 'subject', 'classes_taught', 'form_master', 'password'];
    const csvLines = [
      headers.join(','),
      ...templateRows.map((r) => headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(','))
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'teachers_import_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadExcel = () => {
    const ws = XLSX.utils.json_to_sheet(templateRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Teachers');
    XLSX.writeFile(wb, 'teachers_import_template.xlsx');
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError('');
    setImportResult(null);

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

        const byCode = new Map();
        const byName = new Map();
        const byEmail = new Map();

        (existingTeachers || []).forEach((t) => {
          if (t.teacher_code) byCode.set(String(t.teacher_code).trim(), t);
          if (t.full_name) byName.set(String(t.full_name).trim().toLowerCase(), t);
          if (t.email && !String(t.email).endsWith('.local')) byEmail.set(String(t.email).trim().toLowerCase(), t);
        });

        const validated = rawRows.map((raw, idx) => {
          const rowNumber = idx + 2;
          const norm = normalizeRow(raw);
          const errors = [];

          // Match existing teacher by 4-digit Teacher ID first, then fallback to Full Name, then Email
          const existingTeacher =
            (norm.teacher_code && byCode.get(norm.teacher_code)) ||
            (norm.full_name && byName.get(norm.full_name.toLowerCase())) ||
            (norm.email && byEmail.get(norm.email)) ||
            null;

          if (!norm.full_name && !existingTeacher) errors.push('Missing full_name');
          if (!existingTeacher && !norm.phone && !norm.email) {
            errors.push('Missing phone_number');
          }
          if (norm.email && !EMAIL_REGEX.test(norm.email)) {
            errors.push('Invalid email');
          }

          let formMasterClass = null;
          if (norm.formMasterText && norm.formMasterText.toLowerCase() !== 'none') {
            formMasterClass = matchClassByName(classes, norm.formMasterText);
            if (!formMasterClass) {
              errors.push(`Form Master class "${norm.formMasterText}" not found`);
            }
          }

          if (norm.teacher_code && !/^\d{4}$/.test(norm.teacher_code)) {
            errors.push('Teacher code must be 4 digits');
          }

          const status = errors.length > 0 ? 'error' : existingTeacher ? 'update' : 'new';

          return {
            rowNumber,
            full_name: norm.full_name || existingTeacher?.full_name || '',
            phone: norm.phone || existingTeacher?.phone || '',
            email: norm.email || existingTeacher?.email || '',
            teacher_code: norm.teacher_code || existingTeacher?.teacher_code || '',
            subject: norm.subject || existingTeacher?.subject || '',
            assigned_classes: norm.assigned_classes || existingTeacher?.assigned_classes || '',
            formMasterDisplay: formMasterClass
              ? formMasterClass.class_name
              : norm.formMasterText && norm.formMasterText.toLowerCase() !== 'none'
                ? norm.formMasterText
                : existingTeacher?.form_master_class_name || 'None',
            form_master_class_id: formMasterClass ? formMasterClass.id : '',
            password: norm.password,
            errors,
            status
          };
        });

        setParsedRows(validated);
      } catch (err) {
        console.error(err);
        setParseError('Could not read file. Please upload a valid .csv or .xlsx file.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const actionableRows = parsedRows.filter((r) => r.status === 'new' || r.status === 'update');
  const newRows = parsedRows.filter((r) => r.status === 'new');
  const updateRows = parsedRows.filter((r) => r.status === 'update');
  const errorRows = parsedRows.filter((r) => r.status === 'error');

  const handleImportValid = async () => {
    if (actionableRows.length === 0) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    isCancelledRef.current = false;

    setImporting(true);
    setParseError('');
    try {
      const payload = actionableRows.map((r) => ({
        rowNumber: r.rowNumber,
        full_name: r.full_name,
        phone: r.phone || '',
        email: r.email || '',
        teacher_code: r.teacher_code || undefined,
        subject: r.subject,
        assigned_classes: r.assigned_classes,
        form_master_class_id: r.form_master_class_id || null,
        password: r.password
      }));

      const res = await apiRequest('/users/teachers/bulk', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({ teachers: payload })
      });

      setImportResult(res);
      if (onImportSuccess) {
        await onImportSuccess(res);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || isCancelledRef.current) {
        setParseError('Teacher import cancelled.');
      } else {
        setParseError(err.message || 'Bulk import failed.');
      }
    } finally {
      abortControllerRef.current = null;
      setImporting(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: '840px', width: '95%' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileSpreadsheet size={20} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Import Teachers (CSV / Excel)</h3>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleClose}>
            <X size={15} />
          </button>
        </div>

        {/* Step 1: Template Download & File Upload */}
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
            marginBottom: '16px'
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>1. Download Sample Template</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Columns: <code>full_name</code>, <code>phone_number</code>, <code>teacher_code</code>, <code>subject</code>, <code>classes_taught</code>, <code>form_master</code>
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

        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="bulkTeacherFileInput"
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
            id="bulkTeacherFileInput"
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
            style={{ display: 'none' }}
            onChange={handleFileUpload}
            disabled={importing}
          />
        </div>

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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, marginBottom: '6px' }}>
              <CheckCircle size={17} />
              <span>{importResult.message}</span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.82rem' }}>
              <span className="badge badge-paid">Added: {importResult.importedCount || 0}</span>
              <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                Updated: {importResult.updatedCount || 0}
              </span>
              {importResult.failedCount > 0 && (
                <span className="badge badge-unpaid">Errors: {importResult.failedCount}</span>
              )}
            </div>
            {importResult.failed && importResult.failed.length > 0 && (
              <div style={{ marginTop: '8px', color: 'var(--danger)', fontSize: '0.82rem' }}>
                {importResult.failed.map((f, idx) => (
                  <div key={idx}>Row {f.row} ({f.full_name || f.phone}): {f.error}</div>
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
                  Create New: {newRows.length}
                </span>
                <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                  Update Existing: {updateRows.length}
                </span>
                {errorRows.length > 0 && (
                  <span className="badge badge-unpaid">
                    Errors: {errorRows.length}
                  </span>
                )}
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
                    <th>Teacher</th>
                    <th>Phone Number</th>
                    <th>Subject(s)</th>
                    <th>Classes Taught</th>
                    <th>Form Master</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      style={{
                        background:
                          row.status === 'error'
                            ? '#fef2f2'
                            : row.status === 'update'
                              ? '#fffbeb'
                              : 'transparent'
                      }}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>{row.rowNumber}</td>
                      <td style={{ whiteSpace: 'nowrap', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.full_name || ''}>
                        <strong>{row.full_name || '—'}</strong>
                        {row.teacher_code && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>ID: {row.teacher_code}</div>
                        )}
                      </td>
                      <td style={{ fontSize: '0.82rem', whiteSpace: 'nowrap', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.phone || row.email || ''}>
                        {row.phone || row.email || '—'}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.subject || ''}>
                        {row.subject || '—'}
                      </td>
                      <td style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        <ClassesTaughtCell classesStr={row.assigned_classes} />
                      </td>
                      <td style={{ whiteSpace: 'nowrap', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.formMasterDisplay}>
                        {row.formMasterDisplay}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {row.status === 'new' && <span className="badge badge-paid">Create New</span>}
                        {row.status === 'update' && (
                          <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>
                            Update Existing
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
            </div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
          <button type="button" className="btn btn-outline" onClick={handleClose}>
            {importing ? 'Cancel Import' : importResult ? 'Close' : 'Cancel'}
          </button>
          {!importResult && parsedRows.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleImportValid}
              disabled={importing || actionableRows.length === 0}
            >
              {importing
                ? 'Importing...'
                : `Save ${actionableRows.length} Teacher${actionableRows.length === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportTeachersModal;
