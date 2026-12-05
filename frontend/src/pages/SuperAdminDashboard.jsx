import React, { useState, useEffect } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { printEmailLogsReport } from '../utils/printEmailLogs';
import { printTableReport } from '../utils/printTableReport';
import ImportStudentsModal from '../components/ImportStudentsModal';
import ImportTeachersModal from '../components/ImportTeachersModal';
import ClassesTaughtCell from '../components/ClassesTaughtCell';
import WhatsAppDispatchModal from '../components/WhatsAppDispatchModal';
import StudentGradesModal from '../components/StudentGradesModal';
import AdminTeacherGradesTab from '../components/AdminTeacherGradesTab';
import {
  Users, BookOpen, GraduationCap, Banknote, Mail, Trash2, RotateCcw,
  Plus, CheckCircle, Send, Check, Edit2, Upload, Camera, ArrowLeft, ChevronRight, Printer, Search, Award, FileSpreadsheet
} from 'lucide-react';

export const SuperAdminDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('');
  const [fees, setFees] = useState([]);
  const [feeFilter, setFeeFilter] = useState('');
  const [feeSearch, setFeeSearch] = useState('');
  const [emailLogs, setEmailLogs] = useState([]);
  const [trash, setTrash] = useState({ users: [], classes: [] });
  const [schoolInfo, setSchoolInfo] = useState({
    school_name: '',
    address: '',
    phone: '',
    school_email: '',
    messaging_number: '',
    logo_url: '',
    theme_color: '#2563eb',
    motto: 'Excellence in Education',
    active_term: 'Term 1 - 2026'
  });

  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');

  // Class Modal (Create / Edit)
  const [selectedGradeView, setSelectedGradeView] = useState(null);
  const [selectedSectionView, setSelectedSectionView] = useState(null);
  const [sectionStudentSearch, setSectionStudentSearch] = useState('');
  const [showClassModal, setShowClassModal] = useState(false);
  const [editingClassId, setEditingClassId] = useState(null);
  const [newClassName, setNewClassName] = useState('');
  const [newClassTeacher, setNewClassTeacher] = useState('');
  const [newClassCapacity, setNewClassCapacity] = useState(40);

  // Principal Grade / Section / Capacity Configurator Modal
  const [showGradeConfigModal, setShowGradeConfigModal] = useState(false);
  const [gradeConfigForm, setGradeConfigForm] = useState({
    preset: '1-12',
    fromGrade: 1,
    toGrade: 12,
    includeKg: false,
    customGrades: '',
    sectionsPerGrade: 3,
    defaultCapacity: 40,
    updateExistingCapacity: true,
    removeEmptyUnlisted: false
  });
  const [savingGradeConfig, setSavingGradeConfig] = useState(false);

  // Confirm Delete Modal (Grade or Section -> Soft Delete / Recycle Bin)
  const [deleteConfirmModal, setDeleteConfirmModal] = useState(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  // Teacher Modal (Create / Edit)
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [showImportTeachersModal, setShowImportTeachersModal] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState(null);
  const [teacherForm, setTeacherForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: 'Password123!',
    subject: '',
    assigned_classes: '',
    form_master_class_id: '',
    teacher_code: '',
    avatar_url: ''
  });

  // Student Modal (Create / Edit)
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [showImportStudentsModal, setShowImportStudentsModal] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [studentForm, setStudentForm] = useState({
    full_name: '',
    email: '',
    password: 'Password123!',
    class_id: '',
    admission_no: '',
    phone: '',
    tuition_amount: 1500,
    avatar_url: ''
  });

  const [paymentModal, setPaymentModal] = useState({ show: false, fee: null, amount: '', notify: true });
  const [waModal, setWaModal] = useState({ open: false, title: '', queue: [] });
  const [gradesModalStudent, setGradesModalStudent] = useState(null);
  const [restoringKey, setRestoringKey] = useState(null);
  const [customEmail, setCustomEmail] = useState({ recipient_email: '', subject: '', message: '' });
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [subjectForm, setSubjectForm] = useState({
    subject_name: '',
    subject_code: '',
    teacher_id: '',
    class_ids: []
  });
  const [savingSubject, setSavingSubject] = useState(false);


  // Dynamic Theme Color Application
  useEffect(() => {
    if (schoolInfo.theme_color) {
      document.documentElement.style.setProperty('--primary', schoolInfo.theme_color);
      document.documentElement.style.setProperty('--primary-light', schoolInfo.theme_color + '15');
    }
  }, [schoolInfo.theme_color]);

  const loadedTabsRef = React.useRef({});

  const loadCoreData = async () => {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        apiRequest('/reports/dashboard-stats'),
        apiRequest('/classes'),
        apiRequest('/schools/current'),
        apiRequest('/subjects')
      ]);

      const [statsRes, classesRes, schoolRes, subjectsRes] = results;

      if (statsRes.status === 'fulfilled' && statsRes.value.success) setStats(statsRes.value.stats);
      if (classesRes.status === 'fulfilled' && classesRes.value.success) setClasses(classesRes.value.classes);
      if (subjectsRes?.status === 'fulfilled' && subjectsRes.value.success) setSubjects(subjectsRes.value.subjects || []);
      if (schoolRes.status === 'fulfilled' && schoolRes.value.success) {
        setSchoolInfo({
          ...schoolRes.value.school,
          school_email: schoolRes.value.school.school_email || '',
          messaging_number: schoolRes.value.school.messaging_number || '',
          theme_color: schoolRes.value.school.theme_color || '#2563eb',
          motto: schoolRes.value.school.motto || 'Excellence in Education',
          active_term: schoolRes.value.school.active_term || 'Term 1 - 2026'
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const ensureTabLoaded = async (tab, force = false) => {
    if (!force && loadedTabsRef.current[tab]) return;
    try {
      if (tab === 'teachers' || tab === 'teacher_grades' || tab === 'classes' || tab === 'subjects') {
        if (force || !loadedTabsRef.current.teachers) {
          const res = await apiRequest('/users/teachers');
          if (res.success) {
            setTeachers(res.teachers || []);
            loadedTabsRef.current.teachers = true;
          }
        }
      }
      if (tab === 'students' || tab === 'teacher_grades') {
        if (force || !loadedTabsRef.current.students) {
          const res = await apiRequest('/users/students');
          if (res.success) {
            setStudents(res.students || []);
            loadedTabsRef.current.students = true;
          }
        }
      }
      if (tab === 'fees') {
        const res = await apiRequest('/fees' + (feeFilter ? `?status=${feeFilter}` : ''));
        if (res.success) {
          setFees(res.fees || []);
          loadedTabsRef.current.fees = true;
        }
      }
      if (tab === 'emails') {
        const res = await apiRequest('/reports/email-logs');
        if (res.success) {
          setEmailLogs(res.logs || []);
          loadedTabsRef.current.emails = true;
        }
      }
      if (tab === 'trash') {
        const res = await apiRequest('/users/trash');
        if (res.success) {
          setTrash(res.trash || { users: [], classes: [] });
          loadedTabsRef.current.trash = true;
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadData = async () => {
    loadedTabsRef.current = {};
    await loadCoreData();
    await ensureTabLoaded(activeTab, true);
  };

  useEffect(() => {
    loadCoreData();
  }, []);

  useEffect(() => {
    ensureTabLoaded(activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (selectedSectionView) {
      ensureTabLoaded('students');
    }
  }, [selectedSectionView]);

  useEffect(() => {
    if (activeTab === 'fees') {
      ensureTabLoaded('fees', true);
    }
  }, [feeFilter]);

  const showNotification = (msg) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(''), 4000);
  };

  // Helper for file to Base64 (Optional sawir/profile image)
  const handleImageUpload = (e, callback) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Image file must be under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      callback(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase();
  };

  // 1. CLASS HANDLERS (Create & Edit)
  const handleOpenCreateClassModal = () => {
    setEditingClassId(null);
    setNewClassName('');
    setNewClassTeacher('');
    setNewClassCapacity(40);
    setShowClassModal(true);
  };

  const handleOpenEditClassModal = (c) => {
    setEditingClassId(c.id);
    setNewClassName(c.class_name);
    setNewClassTeacher(c.teacher_id || '');
    setNewClassCapacity(Number(c.capacity) || 40);
    setShowClassModal(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    try {
      const cap = Math.max(1, Math.min(500, Number(newClassCapacity) || 40));
      if (editingClassId) {
        await apiRequest(`/classes/${editingClassId}`, {
          method: 'PUT',
          body: JSON.stringify({ class_name: newClassName, teacher_id: newClassTeacher || null, capacity: cap })
        });
        showNotification('Class updated successfully.');
      } else {
        await apiRequest('/classes', {
          method: 'POST',
          body: JSON.stringify({ class_name: newClassName, teacher_id: newClassTeacher || null, capacity: cap })
        });
        showNotification('Class created successfully.');
      }
      setShowClassModal(false);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveGradeStructure = async (e) => {
    e.preventDefault();
    setSavingGradeConfig(true);
    try {
      const grades = [];
      if (gradeConfigForm.includeKg) {
        grades.push('KG-1', 'KG-2');
      }
      if (gradeConfigForm.preset === 'custom' && gradeConfigForm.customGrades.trim()) {
        gradeConfigForm.customGrades
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
          .forEach((g) => grades.push(g));
      } else {
        const start = Math.max(1, Math.min(12, Number(gradeConfigForm.fromGrade) || 1));
        const end = Math.max(start, Math.min(12, Number(gradeConfigForm.toGrade) || 12));
        for (let i = start; i <= end; i++) {
          grades.push(`Grade ${i}`);
        }
      }

      const res = await apiRequest('/classes/configure-structure', {
        method: 'POST',
        body: JSON.stringify({
          grades,
          sections_per_grade: Number(gradeConfigForm.sectionsPerGrade) || 3,
          default_capacity: Number(gradeConfigForm.defaultCapacity) || 40,
          update_existing_capacity: Boolean(gradeConfigForm.updateExistingCapacity),
          remove_empty_unlisted: Boolean(gradeConfigForm.removeEmptyUnlisted)
        })
      });
      showNotification(res.message || 'Grade structure updated!');
      setShowGradeConfigModal(false);
      loadData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingGradeConfig(false);
    }
  };

  const handleToggleWhatsApp = async () => {
    try {
      const currentlyPaused = schoolInfo.whatsapp_paused !== false && schoolInfo.whatsapp_paused !== 0;
      const res = await apiRequest('/schools/whatsapp-status', {
        method: 'PATCH',
        body: JSON.stringify({ whatsapp_paused: !currentlyPaused })
      });
      setSchoolInfo((prev) => ({ ...prev, whatsapp_paused: res.whatsapp_paused ? 1 : 0 }));
      showNotification(res.message || 'WhatsApp status updated.');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteClass = (id, name, studentCount = 0) => {
    setDeleteConfirmModal({
      type: 'section',
      id,
      name,
      sectionsCount: 1,
      studentCount: Number(studentCount || 0)
    });
  };

  const handleDeleteGrade = (gradeGroup) => {
    const sections = Array.isArray(gradeGroup?.sections) ? gradeGroup.sections : [];
    setDeleteConfirmModal({
      type: 'grade',
      name: gradeGroup?.gradeName || 'Grade',
      sections,
      sectionsCount: sections.length,
      studentCount: Number(gradeGroup?.totalStudents || 0)
    });
  };

  const executeDeleteTarget = async () => {
    if (!deleteConfirmModal) return;
    setDeletingTarget(true);
    try {
      if (deleteConfirmModal.type === 'section') {
        const targetId = Number(deleteConfirmModal.id);
        await apiRequest(`/classes/${targetId}`, { method: 'DELETE' });
        const removedCls = classes.find((c) => Number(c.id) === targetId);
        setClasses((prev) => prev.filter((c) => Number(c.id) !== targetId));
        if (removedCls) {
          setTrash((prev) => ({
            ...prev,
            classes: [{ ...removedCls, deleted_at: new Date().toISOString() }, ...(prev.classes || [])]
          }));
        }
        setStats((prev) => prev ? { ...prev, total_classes: Math.max(0, Number(prev.total_classes || 0) - 1) } : prev);
        if (selectedSectionView && Number(selectedSectionView.id) === targetId) {
          setSelectedSectionView(null);
        }
        showNotification(`Section "${deleteConfirmModal.name}" moved to Recycle Bin.`);
      } else if (deleteConfirmModal.type === 'grade') {
        const sections = deleteConfirmModal.sections || [];
        const classIds = sections.map((s) => Number(s.id)).filter((n) => Number.isFinite(n) && n > 0);
        if (classIds.length > 0) {
          await apiRequest('/classes/delete-grade', {
            method: 'POST',
            body: JSON.stringify({ classIds, gradeName: deleteConfirmModal.name })
          });
          const idSet = new Set(classIds);
          const removedList = classes.filter((c) => idSet.has(Number(c.id)));
          setClasses((prev) => prev.filter((c) => !idSet.has(Number(c.id))));
          if (removedList.length > 0) {
            const nowIso = new Date().toISOString();
            setTrash((prev) => ({
              ...prev,
              classes: [...removedList.map((c) => ({ ...c, deleted_at: nowIso })), ...(prev.classes || [])]
            }));
          }
          setStats((prev) => prev ? { ...prev, total_classes: Math.max(0, Number(prev.total_classes || 0) - removedList.length) } : prev);
        }
        if (selectedGradeView === deleteConfirmModal.name) {
          setSelectedGradeView(null);
          setSelectedSectionView(null);
        }
        showNotification(`Grade "${deleteConfirmModal.name}" (${classIds.length} section(s)) moved to Recycle Bin.`);
      } else if (deleteConfirmModal.type === 'bulk_teachers') {
        const targetTeachers = deleteConfirmModal.teachers || [];
        const teacherIds = targetTeachers.map((t) => Number(t.id)).filter((n) => Number.isFinite(n) && n > 0);
        if (teacherIds.length > 0) {
          const prevTeachers = teachers;
          const prevTrash = trash;
          const prevStats = stats;
          const prevClasses = classes;
          const idSet = new Set(teacherIds);
          const nowIso = new Date().toISOString();

          // Optimistic instant update (no heavy loadData refetch)
          setTeachers((prev) => prev.filter((t) => !idSet.has(Number(t.id))));
          setTrash((prev) => ({
            ...prev,
            users: [
              ...targetTeachers.map((t) => ({ ...t, role: 'teacher', deleted_at: nowIso })),
              ...(prev.users || [])
            ]
          }));
          setStats((prev) => prev ? { ...prev, total_teachers: Math.max(0, Number(prev.total_teachers || 0) - teacherIds.length) } : prev);
          setClasses((prev) => prev.map((c) => (idSet.has(Number(c.teacher_id)) ? { ...c, teacher_id: null, teacher_name: null } : c)));

          try {
            const res = await apiRequest('/users/teachers/bulk-delete', {
              method: 'POST',
              body: JSON.stringify({ teacherIds })
            });
            showNotification(res.message || `${teacherIds.length} teacher(s) moved to Recycle Bin.`);
          } catch (apiErr) {
            setTeachers(prevTeachers);
            setTrash(prevTrash);
            setStats(prevStats);
            setClasses(prevClasses);
            throw apiErr;
          }
        }
      }
      setDeleteConfirmModal(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingTarget(false);
    }
  };

  // 2. TEACHER HANDLERS (Create & Edit)
  const handleOpenNewTeacherModal = () => {
    setEditingTeacherId(null);
    setTeacherForm({
      full_name: '',
      email: '',
      phone: '',
      password: 'Password123!',
      subject: '',
      assigned_classes: '',
      form_master_class_id: '',
      teacher_code: '',
      avatar_url: ''
    });
    setShowTeacherModal(true);
  };

  const handleOpenEditTeacherModal = (t) => {
    setEditingTeacherId(t.id);
    setTeacherForm({
      full_name: t.full_name || '',
      email: t.email || '',
      phone: t.phone || '',
      password: '',
      subject: t.subject || '',
      assigned_classes: t.assigned_classes || '',
      form_master_class_id: t.form_master_class_id || '',
      teacher_code: t.teacher_code || '',
      avatar_url: t.avatar_url || ''
    });
    setShowTeacherModal(true);
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    try {
      if (editingTeacherId) {
        await apiRequest(`/users/teachers/${editingTeacherId}`, {
          method: 'PUT',
          body: JSON.stringify(teacherForm)
        });
        showNotification('Teacher subject and class assignments updated successfully.');
      } else {
        await apiRequest('/users/teachers', {
          method: 'POST',
          body: JSON.stringify(teacherForm)
        });
        showNotification('Teacher registered successfully.');
      }
      setShowTeacherModal(false);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  // 3. STUDENT HANDLERS (Create & Edit)
  const handleOpenNewStudentModal = () => {
    setEditingStudentId(null);
    const firstAvailable = classes.find((c) => Number(c.student_count || 0) < 40) || classes[0];
    setStudentForm({
      full_name: '',
      email: '',
      password: 'Password123!',
      class_id: firstAvailable ? firstAvailable.id : '',
      admission_no: '',
      phone: '',
      tuition_amount: 1500,
      avatar_url: ''
    });
    setShowStudentModal(true);
  };

  const handleOpenEditStudentModal = (s) => {
    setEditingStudentId(s.student_id);
    setStudentForm({
      full_name: s.full_name || '',
      email: s.email || '',
      password: '',
      class_id: s.class_id || '',
      admission_no: s.admission_no || '',
      phone: s.phone || '',
      tuition_amount: 1500,
      avatar_url: s.avatar_url || ''
    });
    setShowStudentModal(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    try {
      if (editingStudentId) {
        const res = await apiRequest(`/users/students/${editingStudentId}`, {
          method: 'PUT',
          body: JSON.stringify(studentForm)
        });
        showNotification(res.message || 'Student profile updated successfully.');
      } else {
        const res = await apiRequest('/users/students', {
          method: 'POST',
          body: JSON.stringify(studentForm)
        });
        showNotification(res.rolledOver ? res.message : 'Student registered with initial fee record.');
      }
      setShowStudentModal(false);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSeedStandardGrades = async () => {
    try {
      const res = await apiRequest('/classes/seed-grades', { method: 'POST' });
      showNotification(res.message || '12 Grades (Sections A, B, C) ready.');
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  // Group classes into Grade 1..12 (sections are only previewed after entering a grade)
  const extractGradeKey = (className = '') => {
    const match = className.trim().match(/^Grade\s+(\d+)/i);
    if (match) {
      const num = Number(match[1]);
      if (num >= 1 && num <= 12) return `Grade ${num}`;
    }
    return 'Other Classes';
  };

  const gradeGroups = React.useMemo(() => {
    const map = new Map();
    classes.forEach((c) => {
      const key = extractGradeKey(c.class_name);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(c);
    });
    const gradeRank = (name) => {
      const lower = String(name || '').toLowerCase();
      if (lower.startsWith('kg')) {
        const m = lower.match(/\d+/);
        return m ? Number(m[0]) : 0;
      }
      const gm = lower.match(/^grade\s+(\d+)/);
      if (gm) return 100 + Number(gm[1]);
      return 9999;
    };
    return Array.from(map.entries())
      .sort(([a], [b]) => {
        const ra = gradeRank(a);
        const rb = gradeRank(b);
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b);
      })
      .map(([gradeName, sections]) => ({
        gradeName,
        sections,
        totalStudents: sections.reduce((sum, s) => sum + Number(s.student_count || 0), 0)
      }));
  }, [classes]);

  const activeGradeSections = React.useMemo(() => {
    if (!selectedGradeView) return [];
    const found = gradeGroups.find((g) => g.gradeName === selectedGradeView);
    return found ? found.sections : [];
  }, [gradeGroups, selectedGradeView]);

  // 4. USER DELETE & RESTORE (Optimistic instant removal with rollback)
  const handleDeleteUser = async (id, name) => {
    if (!window.confirm(`Are you sure you want to soft-delete "${name}"? You can restore it anytime from Recycle Bin.`)) return;

    const targetId = Number(id);
    const removedTeacher = teachers.find((t) => Number(t.id) === targetId);
    const removedStudent = students.find((s) => Number(s.user_id) === targetId);
    const prevTeachers = teachers;
    const prevStudents = students;
    const prevTrash = trash;
    const prevStats = stats;
    const prevClasses = classes;
    const nowIso = new Date().toISOString();

    if (removedTeacher) {
      setTeachers((prev) => prev.filter((t) => Number(t.id) !== targetId));
      setTrash((prev) => ({
        ...prev,
        users: [{ ...removedTeacher, role: 'teacher', deleted_at: nowIso }, ...(prev.users || [])]
      }));
      setStats((prev) => prev ? { ...prev, total_teachers: Math.max(0, Number(prev.total_teachers || 0) - 1) } : prev);
      setClasses((prev) => prev.map((c) => (Number(c.teacher_id) === targetId ? { ...c, teacher_id: null, teacher_name: null } : c)));
    } else if (removedStudent) {
      setStudents((prev) => prev.filter((s) => Number(s.user_id) !== targetId));
      setTrash((prev) => ({
        ...prev,
        users: [{ ...removedStudent, id: removedStudent.user_id, role: 'student', deleted_at: nowIso }, ...(prev.users || [])]
      }));
      setStats((prev) => prev ? { ...prev, total_students: Math.max(0, Number(prev.total_students || 0) - 1) } : prev);
    }

    try {
      await apiRequest(`/users/${id}`, { method: 'DELETE' });
      showNotification(`"${name}" moved to Recycle Bin.`);
    } catch (err) {
      setTeachers(prevTeachers);
      setStudents(prevStudents);
      setTrash(prevTrash);
      setStats(prevStats);
      setClasses(prevClasses);
      alert(err.message || 'Delete failed.');
    }
  };

  const handleRestore = async (type, id) => {
    const key = `${type}_${id}`;
    setRestoringKey(key);
    try {
      await apiRequest('/users/restore', {
        method: 'POST',
        body: JSON.stringify({ type, id })
      });

      if (type === 'user') {
        const restored = trash.users.find((u) => Number(u.id) === Number(id));
        setTrash((prev) => ({
          ...prev,
          users: prev.users.filter((u) => Number(u.id) !== Number(id))
        }));
        if (restored?.role === 'teacher') {
          setStats((prev) => prev ? { ...prev, total_teachers: Number(prev.total_teachers || 0) + 1 } : prev);
        } else if (restored?.role === 'student') {
          setStats((prev) => prev ? { ...prev, total_students: Number(prev.total_students || 0) + 1 } : prev);
        }
      } else if (type === 'class') {
        setTrash((prev) => ({
          ...prev,
          classes: prev.classes.filter((c) => Number(c.id) !== Number(id))
        }));
        setStats((prev) => prev ? { ...prev, total_classes: Number(prev.total_classes || 0) + 1 } : prev);
      }

      showNotification(`Record restored instantly.`);
    } catch (err) {
      alert(err.message);
    } finally {
      setRestoringKey(null);
    }
  };

  const handleRestoreAllUsers = async () => {
    if (trash.users.length === 0) return;
    setRestoringKey('all_users');
    try {
      const res = await apiRequest('/users/restore-all', {
        method: 'POST',
        body: JSON.stringify({ type: 'users' })
      });
      const restoredTeachers = trash.users.filter((u) => u.role === 'teacher').length;
      const restoredStudents = trash.users.filter((u) => u.role === 'student').length;
      setTrash((prev) => ({ ...prev, users: [] }));
      setStats((prev) =>
        prev
          ? {
              ...prev,
              total_teachers: Number(prev.total_teachers || 0) + restoredTeachers,
              total_students: Number(prev.total_students || 0) + restoredStudents
            }
          : prev
      );
      showNotification(res.message || 'All deleted users restored.');
    } catch (err) {
      alert(err.message);
    } finally {
      setRestoringKey(null);
    }
  };



  // 7. RECORD FEE PAYMENT
  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      const targetFeeId = paymentModal.fee.id;
      const res = await apiRequest(`/fees/${targetFeeId}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          payment_amount: paymentModal.amount,
          notify_student: paymentModal.notify
        })
      });
      setPaymentModal({ show: false, fee: null, amount: '', notify: false });
      if (res.fee) {
        setFees((prev) =>
          prev.map((f) =>
            Number(f.id) === Number(targetFeeId)
              ? {
                  ...f,
                  amount_paid: res.fee.amount_paid,
                  balance: res.fee.balance,
                  status: res.fee.status
                }
              : f
          )
        );
      }
      showNotification(res.message || 'Tuition payment recorded successfully.');
      if (!res.whatsappPaused && Array.isArray(res.whatsappQueue) && res.whatsappQueue.length > 0) {
        setWaModal({
          open: true,
          title: 'Fee Receipt — WhatsApp Dispatch',
          queue: res.whatsappQueue
        });
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // 8. SEND CUSTOM EMAIL
  const handleSendCustomEmail = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/reports/send-custom-email', {
        method: 'POST',
        body: JSON.stringify(customEmail)
      });
      setCustomEmail({ recipient_email: '', subject: '', message: '' });
      showNotification(res.message || 'Email dispatched and logged.');
      loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  // 9. SUBJECT HANDLERS (Create / Edit / Delete linked to Teacher & Classes)
  const handleOpenCreateSubjectModal = () => {
    setEditingSubjectId(null);
    setSubjectForm({ subject_name: '', subject_code: '', teacher_id: '', class_ids: [] });
    setShowSubjectModal(true);
  };

  const handleOpenEditSubjectModal = (subj) => {
    setEditingSubjectId(subj.id);
    setSubjectForm({
      subject_name: subj.subject_name || '',
      subject_code: subj.subject_code || '',
      teacher_id: subj.teacher_id || '',
      class_ids: Array.isArray(subj.class_ids) ? subj.class_ids.map(Number) : []
    });
    setShowSubjectModal(true);
  };

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    setSavingSubject(true);
    try {
      const payload = {
        subject_name: subjectForm.subject_name.trim(),
        subject_code: subjectForm.subject_code.trim() || null,
        teacher_id: subjectForm.teacher_id ? Number(subjectForm.teacher_id) : null,
        class_ids: subjectForm.class_ids
      };
      if (editingSubjectId) {
        const res = await apiRequest(`/subjects/${editingSubjectId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        if (res.subject) {
          setSubjects((prev) => prev.map((s) => (Number(s.id) === Number(editingSubjectId) ? res.subject : s)));
        }
        showNotification(res.message || 'Subject updated.');
      } else {
        const res = await apiRequest('/subjects', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (res.subject) {
          setSubjects((prev) => [res.subject, ...prev]);
        }
        showNotification(res.message || 'Subject created.');
      }
      setShowSubjectModal(false);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingSubject(false);
    }
  };

  const handleDeleteSubject = async (subj) => {
    if (!window.confirm(`Delete subject "${subj.subject_name}"?`)) return;
    const prevSubjects = subjects;
    setSubjects((prev) => prev.filter((s) => Number(s.id) !== Number(subj.id)));
    try {
      await apiRequest(`/subjects/${subj.id}`, { method: 'DELETE' });
      showNotification(`Subject "${subj.subject_name}" removed.`);
    } catch (err) {
      setSubjects(prevSubjects);
      alert(err.message);
    }
  };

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

      {/* Tabs Bar */}
      {/* Tabs Navigation */}
      <div className="tabs-header">
        <button
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <BookOpen size={16} /> Overview & Stats
        </button>
        <button
          className={`tab-btn ${activeTab === 'classes' ? 'active' : ''}`}
          onClick={() => setActiveTab('classes')}
        >
          <GraduationCap size={16} /> Classes ({classes.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'subjects' ? 'active' : ''}`}
          onClick={() => setActiveTab('subjects')}
        >
          <BookOpen size={16} /> Subjects ({subjects.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'teachers' ? 'active' : ''}`}
          onClick={() => setActiveTab('teachers')}
        >
          <Users size={16} /> Teachers ({teachers.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'students' ? 'active' : ''}`}
          onClick={() => setActiveTab('students')}
        >
          <GraduationCap size={16} /> Students ({students.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'fees' ? 'active' : ''}`}
          onClick={() => setActiveTab('fees')}
        >
          <Banknote size={16} /> Fee Inspection
        </button>
        <button
          className={`tab-btn ${activeTab === 'teacher_grades' ? 'active' : ''}`}
          onClick={() => setActiveTab('teacher_grades')}
        >
          <FileSpreadsheet size={16} /> Teacher Grades
        </button>
        <button
          className={`tab-btn ${activeTab === 'emails' ? 'active' : ''}`}
          onClick={() => setActiveTab('emails')}
        >
          <Mail size={16} /> Email Alerts & Audit
        </button>
        <button
          className={`tab-btn ${activeTab === 'trash' ? 'active' : ''}`}
          onClick={() => setActiveTab('trash')}
        >
          <Trash2 size={16} /> Trash ({trash.users.length + trash.classes.length})
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && stats && (
        <div>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#e0e7ff', color: '#3730a3' }}>
                <GraduationCap size={24} />
              </div>
              <div>
                <div className="stat-title">Total Students</div>
                <div className="stat-value">{stats.total_students}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#fef3c7', color: '#92400e' }}>
                <Users size={24} />
              </div>
              <div>
                <div className="stat-title">Faculty / Teachers</div>
                <div className="stat-value">{stats.total_teachers}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#dbeafe', color: '#1e40af' }}>
                <BookOpen size={24} />
              </div>
              <div>
                <div className="stat-title">Academic Classes</div>
                <div className="stat-value">{stats.total_classes}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#d1fae5', color: '#065f46' }}>
                <Banknote size={24} />
              </div>
              <div>
                <div className="stat-title">Fees Collected</div>
                <div className="stat-value">{Number(stats.financials.total_collected).toLocaleString()} Birr</div>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            <div className="content-card">
              <div className="card-header">
                <h3 className="card-title">Fee Inspection Summary</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total Billed:</span>
                  <strong>{Number(stats.financials.total_billed).toLocaleString()} Birr</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Collected:</span>
                  <strong style={{ color: 'var(--success)' }}>{Number(stats.financials.total_collected).toLocaleString()} Birr</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Outstanding Balance:</span>
                  <strong style={{ color: 'var(--danger)' }}>{Number(stats.financials.total_outstanding).toLocaleString()} Birr</strong>
                </div>
              </div>
            </div>

            <div className="content-card">
              <div className="card-header">
                <h3 className="card-title">Today's Attendance Status</h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{stats.date}</span>
              </div>
              <div style={{ display: 'flex', gap: '16px', justifyContent: 'space-around', textAlign: 'center' }}>
                <div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--success)' }}>
                    {stats.today_attendance.present_count}
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Present</span>
                </div>
                <div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--danger)' }}>
                    {stats.today_attendance.absent_count}
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Absent</span>
                </div>
                <div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--warning)' }}>
                    {stats.today_attendance.late_count}
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Late</span>
                </div>
              </div>
            </div>
          </div>

          <div className="content-card" style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 className="card-title" style={{ margin: 0 }}>Active Grading Term (Term-ka Dhibcaha Macallimiinta)</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: '2px' }}>
                Marka Term 1 dhammaado, u beddel Term 2 si macallimiintu u bilaabaan xareynta Term 2 iyadoo xogta Term 1 keydsan tahay.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              {['Term 1 - 2026', 'Term 2 - 2026'].map((termOpt) => {
                const isActive = (schoolInfo.active_term || 'Term 1 - 2026') === termOpt;
                return (
                  <button
                    key={termOpt}
                    type="button"
                    className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-outline'}`}
                    onClick={async () => {
                      if (isActive) return;
                      try {
                        await apiRequest('/schools/current', {
                          method: 'PUT',
                          body: JSON.stringify({ ...schoolInfo, active_term: termOpt })
                        });
                        setSchoolInfo((prev) => ({ ...prev, active_term: termOpt }));
                        showNotification(`Active grading term switched to ${termOpt}.`);
                      } catch (err) {
                        alert(err.message);
                      }
                    }}
                  >
                    {isActive ? `✓ ${termOpt} (Active)` : `Switch to ${termOpt}`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}



      {/* TAB: SUBJECTS (Create Subject -> Linked to Teacher & Class(es)) */}
      {activeTab === 'subjects' && (
        <div className="content-card" style={{ borderTop: '4px solid var(--primary)' }}>
          <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 className="card-title">Subjects &amp; Teacher-Class Assignments</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: '2px' }}>
                Create subjects and link each subject to its teacher and class(es)/section(s).
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleOpenCreateSubjectModal}>
              <Plus size={16} /> Create Subject
            </button>
          </div>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Subject Name</th>
                  <th>Code</th>
                  <th>Assigned Teacher</th>
                  <th>Assigned Class(es) / Section(s)</th>
                  <th style={{ width: '150px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {subjects.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                      No subjects created yet. Click "+ Create Subject" to assign a subject to a teacher and class(es).
                    </td>
                  </tr>
                ) : (
                  subjects.map((subj) => (
                    <tr key={subj.id}>
                      <td><strong>{subj.subject_name}</strong></td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{subj.subject_code || '—'}</td>
                      <td>
                        {Array.isArray(subj.teachers) && subj.teachers.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {subj.teachers.map((t) => (
                              <span key={t.id} style={{ background: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', borderRadius: '6px', padding: '2px 7px', fontSize: '0.76rem', fontWeight: 600 }}>
                                {t.full_name}{t.teacher_code ? ` (${t.teacher_code})` : ''}
                              </span>
                            ))}
                          </div>
                        ) : subj.teacher_name ? (
                          <span>
                            <strong>{subj.teacher_name}</strong>
                            {subj.teacher_code && (
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginLeft: '6px' }}>
                                (ID: {subj.teacher_code})
                              </span>
                            )}
                          </span>
                        ) : (
                          <em style={{ color: 'var(--text-muted)' }}>Unassigned</em>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
                          <span className="badge" style={{ background: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', fontSize: '0.74rem', fontWeight: 700 }}>
                            {subj.class_count ?? (subj.class_names?.length || 0)} {(subj.class_count ?? (subj.class_names?.length || 0)) === 1 ? 'class' : 'classes'}
                          </span>
                          {Array.isArray(subj.class_names) && subj.class_names.slice(0, 6).map((cn) => (
                            <span key={cn} className="badge badge-paid" style={{ fontSize: '0.72rem' }}>
                              {cn}
                            </span>
                          ))}
                          {Array.isArray(subj.class_names) && subj.class_names.length > 6 && (
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                              +{subj.class_names.length - 6} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleOpenEditSubjectModal(subj)}
                          >
                            <Edit2 size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                            onClick={() => handleDeleteSubject(subj)}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CLASSES (12 Grades -> Enter Grade to view Sections A, B, C) */}
      {activeTab === 'classes' && (
        <div className="content-card">
          {selectedGradeView === null ? (
            <>
              <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 className="card-title">Grades 1 – 12 (Class Roster)</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: '2px' }}>
                    Click a grade to enter and view/manage its 3 sections (A, B, C).
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() =>
                      printTableReport({
                        title: `${schoolInfo.school_name || 'School'} — Grades 1–12 Summary`,
                        columns: ['#', 'Grade', 'Sections', 'Total Enrolled Students'],
                        rows: gradeGroups.map((g, i) => [
                          i + 1,
                          g.gradeName,
                          g.sections.length,
                          g.totalStudents
                        ])
                      })
                    }
                  >
                    <Printer size={15} /> Print
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={() => setShowGradeConfigModal(true)}>
                    Configure Grades &amp; Capacity
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={handleSeedStandardGrades}>
                    <Plus size={15} /> Ensure 12 Grades (A/B/C)
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={() => setShowImportStudentsModal(true)}>
                    <Plus size={15} /> Import Students
                  </button>
                  <button className="btn btn-outline btn-sm" onClick={handleOpenCreateSubjectModal}>
                    <Plus size={15} /> Create Subject
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={handleOpenCreateClassModal}>
                    <Plus size={16} /> New Class
                  </button>
                </div>
              </div>

              <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table>
                  <thead>
                    <tr>
                      <th style={{ whiteSpace: 'nowrap' }}>Grade</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Sections</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Total Enrolled Students</th>
                      <th style={{ whiteSpace: 'nowrap' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gradeGroups.map((g) => (
                      <tr
                        key={g.gradeName}
                        onClick={() => setSelectedGradeView(g.gradeName)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td style={{ whiteSpace: 'nowrap' }}><strong>{g.gradeName}</strong></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                            {g.sections.length} {g.sections.length === 1 ? 'Section' : 'Sections'}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}><span className="badge badge-paid" style={{ whiteSpace: 'nowrap' }}>{g.totalStudents} Students</span></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedGradeView(g.gradeName);
                              }}
                            >
                              Enter Grade <ChevronRight size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: 'var(--danger)', borderColor: '#fecaca', whiteSpace: 'nowrap', flexShrink: 0 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteGrade(g);
                              }}
                            >
                              <Trash2 size={13} /> Delete Grade
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : selectedSectionView ? (() => {
            const sq = sectionStudentSearch.trim().toLowerCase();
            const sectionStudents = students.filter(
              (s) =>
                Number(s.class_id) === Number(selectedSectionView.id) &&
                (!sq ||
                  s.full_name?.toLowerCase().includes(sq) ||
                  s.admission_no?.toLowerCase().includes(sq) ||
                  s.email?.toLowerCase().includes(sq))
            );
            const totalInSection = students.filter(
              (s) => Number(s.class_id) === Number(selectedSectionView.id)
            ).length;

            return (
              <>
                <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setSelectedSectionView(null);
                        setSectionStudentSearch('');
                      }}
                    >
                      <ArrowLeft size={15} /> Back to {selectedGradeView}
                    </button>
                    <div>
                      <h3 className="card-title" style={{ margin: 0 }}>
                        {selectedSectionView.class_name} — Students ({totalInSection}/40)
                      </h3>
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '2px' }}>
                        Form Master: {selectedSectionView.teacher_name || 'Unassigned'}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ position: 'relative' }}>
                      <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Raadi magaca ardayga / ID..."
                        value={sectionStudentSearch}
                        onChange={(e) => setSectionStudentSearch(e.target.value)}
                        style={{ paddingLeft: '30px', width: '210px', height: '34px', fontSize: '0.84rem' }}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() =>
                        printTableReport({
                          title: `${schoolInfo.school_name || 'School'} — ${selectedSectionView.class_name} Students`,
                          subtitle: `Form Master: ${selectedSectionView.teacher_name || 'Unassigned'} • Total: ${sectionStudents.length}`,
                          columns: ['#', 'Student Name', 'Admission No', 'Email', 'Fee Status'],
                          rows: sectionStudents.map((s, i) => [
                            i + 1,
                            s.full_name,
                            s.admission_no,
                            s.email,
                            (s.fee_status || 'unpaid').toUpperCase()
                          ])
                        })
                      }
                    >
                      <Printer size={15} /> Print
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setEditingStudentId(null);
                        setStudentForm({
                          full_name: '',
                          email: '',
                          password: 'Password123!',
                          class_id: selectedSectionView.id,
                          admission_no: '',
                          tuition_amount: 1500,
                          avatar_url: ''
                        });
                        setShowStudentModal(true);
                      }}
                    >
                      <Plus size={16} /> Register Student
                    </button>
                  </div>
                </div>

                <div className="table-responsive">
                  <table>
                    <thead>
                      <tr>
                        <th style={{ width: '50px' }}>#</th>
                        <th>Student Name</th>
                        <th style={{ whiteSpace: 'nowrap' }}>Admission No</th>
                        <th>Phone Number</th>
                        <th>Fee Status</th>
                        <th style={{ width: '150px' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectionStudents.length === 0 ? (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                            No students enrolled in {selectedSectionView.class_name}.
                          </td>
                        </tr>
                      ) : (
                        sectionStudents.map((s, idx) => (
                          <tr key={s.student_id}>
                            <td style={{ color: 'var(--text-muted)' }}>{idx + 1}</td>
                            <td><strong style={{ whiteSpace: 'nowrap' }}>{s.full_name}</strong></td>
                            <td style={{ whiteSpace: 'nowrap' }}><strong>{s.admission_no}</strong></td>
                            <td style={{ fontSize: '0.86rem', whiteSpace: 'nowrap' }}>
                              {s.phone || <em style={{ color: 'var(--text-muted)' }}>Not set</em>}
                            </td>
                            <td>
                              <span className={`badge badge-${s.fee_status || 'unpaid'}`}>
                                {(s.fee_status || 'unpaid').toUpperCase()}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '6px', whiteSpace: 'nowrap' }}>
                                <button
                                  className="btn btn-outline btn-sm"
                                  onClick={() => setGradesModalStudent(s)}
                                >
                                  <Award size={13} /> Grades
                                </button>
                                <button
                                  className="btn btn-outline btn-sm"
                                  onClick={() => handleOpenEditStudentModal(s)}
                                >
                                  <Edit2 size={13} /> Edit
                                </button>
                                <button
                                  className="btn btn-outline btn-sm"
                                  style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                                  onClick={() => handleDeleteUser(s.user_id, s.full_name)}
                                >
                                  <Trash2 size={13} /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })() : (
            <>
              <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setSelectedGradeView(null);
                      setSelectedSectionView(null);
                    }}
                  >
                    <ArrowLeft size={15} /> Back to Grades
                  </button>
                  <h3 className="card-title" style={{ margin: 0 }}>
                    {selectedGradeView} — Sections
                  </h3>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() =>
                      printTableReport({
                        title: `${schoolInfo.school_name || 'School'} — ${selectedGradeView} Sections`,
                        columns: ['#', 'Section / Class Name', 'Assigned Form Master', 'Enrolled Students'],
                        rows: activeGradeSections.map((c, i) => [
                          i + 1,
                          c.class_name,
                          c.teacher_name || 'Unassigned',
                          c.student_count
                        ])
                      })
                    }
                  >
                    <Printer size={15} /> Print
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                    onClick={() =>
                      handleDeleteGrade({
                        gradeName: selectedGradeView,
                        sections: activeGradeSections,
                        totalStudents: activeGradeSections.reduce((sum, s) => sum + Number(s.student_count || 0), 0)
                      })
                    }
                  >
                    <Trash2 size={14} /> Delete Grade
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingClassId(null);
                      setNewClassName(selectedGradeView !== 'Other Classes' ? `${selectedGradeView}-` : '');
                      setNewClassTeacher('');
                      setNewClassCapacity(40);
                      setShowClassModal(true);
                    }}
                  >
                    <Plus size={16} /> New Section
                  </button>
                </div>
              </div>

              <div className="table-responsive">
                <table>
                  <thead>
                    <tr>
                      <th>Section / Class Name</th>
                      <th>Assigned Form Master</th>
                      <th>Enrolled Students</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeGradeSections.length === 0 ? (
                      <tr>
                        <td colSpan="4" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                          No sections found for {selectedGradeView}. Click "New Section" or "Ensure 12 Grades (A/B/C)" to create them.
                        </td>
                      </tr>
                    ) : (
                      activeGradeSections.map((c) => (
                        <tr
                          key={c.id}
                          onClick={() => {
                            setSelectedSectionView(c);
                            setSectionStudentSearch('');
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <td style={{ whiteSpace: 'nowrap' }}><strong>{c.class_name}</strong></td>
                          <td style={{ whiteSpace: 'nowrap' }}>{c.teacher_name || <em style={{ color: 'var(--text-muted)' }}>Unassigned</em>}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {(() => {
                              const cap = Number(c.capacity) || 40;
                              const cnt = Number(c.student_count || 0);
                              const isFull = cnt >= cap;
                              return (
                                <span
                                  className={`badge ${isFull ? 'badge-unpaid' : 'badge-paid'}`}
                                  style={{ whiteSpace: 'nowrap' }}
                                >
                                  {cnt} / {cap} {isFull ? '• FULL' : 'Students'}
                                </span>
                              );
                            })()}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap' }}>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSectionView(c);
                                  setSectionStudentSearch('');
                                }}
                              >
                                View Students <ChevronRight size={14} />
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditClassModal(c);
                                }}
                              >
                                <Edit2 size={13} /> Edit
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ color: 'var(--danger)', borderColor: '#fecaca', whiteSpace: 'nowrap', flexShrink: 0 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteClass(c.id, c.class_name, c.student_count);
                                }}
                              >
                                <Trash2 size={13} /> Delete Section
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4A: TEACHERS (Dedicated, Clean Directory) */}
      {activeTab === 'teachers' && (() => {
        const q = teacherSearch.trim().toLowerCase();
        const filteredTeachers = teachers.filter((t) =>
          !q ||
          t.full_name?.toLowerCase().includes(q) ||
          t.email?.toLowerCase().includes(q) ||
          t.subject?.toLowerCase().includes(q) ||
          t.assigned_classes?.toLowerCase().includes(q)
        );

        return (
          <div className="content-card" style={{ borderTop: '4px solid var(--primary)' }}>
            <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 className="card-title">Faculty Teachers Directory</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Manage subjects taught, assigned classes, form master roles, and profile photos.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '30px', width: '210px', fontSize: '0.84rem' }}
                    placeholder="Search teacher or subject..."
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    printTableReport({
                      title: `${schoolInfo.school_name || 'School'} — Faculty Teachers List`,
                      columns: ['#', 'Teacher Name', 'Email', 'Subject(s) Taught', 'Classes Taught', 'Form Master Class'],
                      rows: filteredTeachers.map((t, i) => [
                        i + 1,
                        t.full_name,
                        t.email,
                        t.subject || 'N/A',
                        t.assigned_classes || 'All classes',
                        t.form_master_class_name || 'None'
                      ])
                    })
                  }
                >
                  <Printer size={15} /> Print Teachers
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowImportTeachersModal(true)}
                >
                  <Plus size={15} /> Import Teachers
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                  disabled={filteredTeachers.length === 0}
                  onClick={() =>
                    setDeleteConfirmModal({
                      type: 'bulk_teachers',
                      name: teacherSearch.trim()
                        ? `${filteredTeachers.length} filtered teacher(s)`
                        : `All ${filteredTeachers.length} teacher(s)`,
                      teachers: filteredTeachers,
                      sectionsCount: filteredTeachers.length,
                      studentCount: 0
                    })
                  }
                >
                  <Trash2 size={14} /> Delete All{teacherSearch.trim() ? ` (${filteredTeachers.length})` : ''}
                </button>
                <button className="btn btn-primary btn-sm" onClick={handleOpenNewTeacherModal}>
                  <Plus size={16} /> Add Teacher
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Teacher</th>
                    <th>Phone Number</th>
                    <th>Subject(s)</th>
                    <th>Classes Taught</th>
                    <th>Form Master</th>
                    <th style={{ width: '150px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeachers.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        No teachers found.
                      </td>
                    </tr>
                  ) : (
                    filteredTeachers.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <div className="avatar-cell">
                            {t.avatar_url ? (
                              <img src={t.avatar_url} alt={t.full_name} className="avatar-img" />
                            ) : (
                              <div className="avatar-placeholder">{getInitials(t.full_name)}</div>
                            )}
                            <div>
                              <strong style={{ whiteSpace: 'nowrap' }}>{t.full_name}</strong>
                              {t.teacher_code && (
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                  ID: {t.teacher_code}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td
                          title={t.phone || t.email}
                          style={{ fontSize: '0.86rem', maxWidth: '180px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {t.phone || <em style={{ color: 'var(--text-muted)' }}>Not set</em>}
                        </td>
                        <td
                          title={t.subject || ''}
                          style={{ maxWidth: '150px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {t.subject ? (
                            <span style={{ fontWeight: 600, color: 'var(--primary)' }}>{t.subject}</span>
                          ) : (
                            <em style={{ color: 'var(--text-muted)' }}>Not assigned</em>
                          )}
                        </td>
                        <td style={{ fontSize: '0.86rem', whiteSpace: 'nowrap' }}>
                          <ClassesTaughtCell classesStr={t.assigned_classes} />
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {t.form_master_class_name ? (
                            <span
                              title={t.form_master_class_name}
                              className="badge badge-formmaster"
                              style={{ whiteSpace: 'nowrap', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', display: 'inline-block', verticalAlign: 'middle' }}
                            >
                              {t.form_master_class_name}
                            </span>
                          ) : (
                            <em style={{ color: 'var(--text-muted)' }}>None</em>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', whiteSpace: 'nowrap' }}>
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => handleOpenEditTeacherModal(t)}
                            >
                              <Edit2 size={13} /> Edit
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                              onClick={() => handleDeleteUser(t.id, t.full_name)}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB 4B: STUDENTS (Dedicated, Clean Directory) */}
      {activeTab === 'students' && (() => {
        const q = studentSearch.trim().toLowerCase();
        const filteredStudents = students.filter((s) => {
          const matchesSearch =
            !q ||
            s.full_name?.toLowerCase().includes(q) ||
            s.admission_no?.toLowerCase().includes(q) ||
            s.email?.toLowerCase().includes(q);
          const matchesClass = !studentClassFilter || String(s.class_id) === String(studentClassFilter);
          return matchesSearch && matchesClass;
        });

        return (
          <div className="content-card" style={{ borderTop: '4px solid #10b981' }}>
            <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 className="card-title">Student Directory</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  View, filter by class, register, edit, or print student records.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '30px', width: '200px', fontSize: '0.84rem' }}
                    placeholder="Search name or ID..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                </div>
                <select
                  className="form-select"
                  style={{ width: 'auto', fontSize: '0.84rem' }}
                  value={studentClassFilter}
                  onChange={(e) => setStudentClassFilter(e.target.value)}
                >
                  <option value="">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.class_name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() =>
                    printTableReport({
                      title: `${schoolInfo.school_name || 'School'} — Student Directory`,
                      columns: ['#', 'Student Name', 'Admission No', 'Enrolled Class', 'Phone Number', 'Fee Status'],
                      rows: filteredStudents.map((s, i) => [
                        i + 1,
                        s.full_name,
                        s.admission_no,
                        s.class_name,
                        s.phone || 'Not set',
                        (s.fee_status || 'unpaid').toUpperCase()
                      ])
                    })
                  }
                >
                  <Printer size={15} /> Print Students
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowImportStudentsModal(true)}
                >
                  <Upload size={15} /> Import Students
                </button>
                <button className="btn btn-primary btn-sm" onClick={handleOpenNewStudentModal}>
                  <Plus size={16} /> Register Student
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Admission No</th>
                    <th>Enrolled Class</th>
                    <th>Phone Number</th>
                    <th>Fee Status</th>
                    <th style={{ width: '150px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                        No students found.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => (
                      <tr key={s.student_id}>
                        <td>
                          <strong style={{ whiteSpace: 'nowrap' }}>{s.full_name}</strong>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}><strong>{s.admission_no}</strong></td>
                        <td>{s.class_name}</td>
                        <td style={{ fontSize: '0.86rem', whiteSpace: 'nowrap' }}>
                          {s.phone || <em style={{ color: 'var(--text-muted)' }}>Not set</em>}
                        </td>
                        <td>
                          <span className={`badge badge-${s.fee_status || 'unpaid'}`}>
                            {(s.fee_status || 'unpaid').toUpperCase()}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', whiteSpace: 'nowrap' }}>
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => setGradesModalStudent(s)}
                            >
                              <Award size={13} /> Grades
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => handleOpenEditStudentModal(s)}
                            >
                              <Edit2 size={13} /> Edit
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                              onClick={() => handleDeleteUser(s.user_id, s.full_name)}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB 5: FEE INSPECTION */}
      {activeTab === 'fees' && (() => {
        const fq = feeSearch.trim().toLowerCase();
        const filteredFees = fees.filter((f) =>
          !fq ||
          f.student_name?.toLowerCase().includes(fq) ||
          f.admission_no?.toLowerCase().includes(fq) ||
          f.class_name?.toLowerCase().includes(fq)
        );

        return (
        <div className="content-card">
          <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 className="card-title">School Fee Inspection</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Track tuition balances, paid statuses, and dispatch receipts</p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '30px', width: '210px', fontSize: '0.84rem' }}
                  placeholder="Raadi magaca ardayga / ID..."
                  value={feeSearch}
                  onChange={(e) => setFeeSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  printTableReport({
                    title: `${schoolInfo.school_name || 'School'} — Tuition Fee Report`,
                    subtitle: feeFilter ? `Filter: ${feeFilter.toUpperCase()}` : 'All Fee Statuses',
                    columns: ['#', 'Student', 'Admission No', 'Class', 'Amount Due', 'Amount Paid', 'Remaining', 'Status', 'Due Date'],
                    rows: filteredFees.map((f, i) => [
                      i + 1,
                      f.student_name,
                      f.admission_no,
                      f.class_name,
                      `${Number(f.amount_due).toFixed(2)} Birr`,
                      `${Number(f.amount_paid).toFixed(2)} Birr`,
                      `${Number(f.balance).toFixed(2)} Birr`,
                      (f.status || '').toUpperCase(),
                      new Date(f.due_date).toLocaleDateString()
                    ])
                  })
                }
              >
                <Printer size={15} /> Print Fees
              </button>
              <select
                className="form-select"
                style={{ width: 'auto' }}
                value={feeFilter}
                onChange={(e) => setFeeFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="paid">Fully Paid</option>
                <option value="partial">Partially Paid</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
          </div>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Amount Due</th>
                  <th>Amount Paid</th>
                  <th>Remaining</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredFees.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                      Ardaygan lama helin.
                    </td>
                  </tr>
                ) : (
                  filteredFees.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <strong>{f.student_name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{f.admission_no}</div>
                    </td>
                    <td>{f.class_name}</td>
                    <td>{Number(f.amount_due).toFixed(2)} Birr</td>
                    <td style={{ color: 'var(--success)', fontWeight: 600 }}>{Number(f.amount_paid).toFixed(2)} Birr</td>
                    <td style={{ color: f.balance > 0 ? 'var(--danger)' : 'var(--text-muted)', fontWeight: 700 }}>
                      {Number(f.balance).toFixed(2)} Birr
                    </td>
                    <td>
                      <span className={`badge badge-${f.status}`}>
                        {f.status.toUpperCase()}
                      </span>
                    </td>
                    <td>{new Date(f.due_date).toLocaleDateString()}</td>
                    <td>
                      {f.status !== 'paid' ? (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => setPaymentModal({ show: true, fee: f, amount: f.balance, notify: true })}
                        >
                          <Banknote size={14} /> Pay Fee
                        </button>
                      ) : (
                        <span style={{ color: 'var(--success)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle size={14} /> Settled
                        </span>
                      )}
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}

      {/* TAB 6: EMAIL LOGS & ANNOUNCEMENTS */}
      {activeTab === 'emails' && (
        <div>
          <div className="content-card" style={{ borderTop: '4px solid var(--primary)' }}>
            <div className="card-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 className="card-title">School Email &amp; Number Messages (Gaar u ah Dugsigan)</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Deji Email-ka iyo Lambarka Farriimaha (SMS / WhatsApp) ee dugsigan u gaarka ah, si uu uga madax-bannaanaado email-ka Web Admin-ka.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {schoolInfo.whatsapp_paused !== false && schoolInfo.whatsapp_paused !== 0 ? (
                  <span className="badge" style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' }}>
                    WhatsApp: Paused / Scheduled Later
                  </span>
                ) : (
                  <span className="badge badge-paid">WhatsApp: Active</span>
                )}
                <button type="button" className="btn btn-outline btn-sm" onClick={handleToggleWhatsApp}>
                  {schoolInfo.whatsapp_paused !== false && schoolInfo.whatsapp_paused !== 0
                    ? 'Resume WhatsApp'
                    : 'Pause WhatsApp'}
                </button>
              </div>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await apiRequest('/schools/current', {
                    method: 'PUT',
                    body: JSON.stringify(schoolInfo)
                  });
                  showNotification(res.message || 'School email & messaging number saved!');
                  loadData();
                } catch (err) {
                  alert(err.message);
                }
              }}
            >
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">School Official Email (Email-ka Dugsiga)</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="info@schoolname.edu"
                    value={schoolInfo.school_email || ''}
                    onChange={(e) => setSchoolInfo({ ...schoolInfo, school_email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Number Messages (Lambarka Farriimaha / SMS / WhatsApp)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="+252 61 XXXXXXX"
                    value={schoolInfo.messaging_number || ''}
                    onChange={(e) => setSchoolInfo({ ...schoolInfo, messaging_number: e.target.value })}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <Check size={14} /> Save School Email &amp; Number
              </button>
            </form>
          </div>

          <div className="content-card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Dispatch School Announcement</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Send official announcements from <strong>{schoolInfo.school_name || 'School'}</strong>
                  {schoolInfo.school_email ? ` (Reply-To: ${schoolInfo.school_email})` : ''}.
                </p>
              </div>
            </div>
            <form onSubmit={handleSendCustomEmail}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Recipient Email</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="student@school.edu"
                    value={customEmail.recipient_email}
                    onChange={(e) => setCustomEmail({ ...customEmail, recipient_email: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Subject</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Important Notice: Term Exams"
                    value={customEmail.subject}
                    onChange={(e) => setCustomEmail({ ...customEmail, subject: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Announcement Message</label>
                <textarea
                  className="form-textarea"
                  rows="3"
                  placeholder="Type your message here..."
                  value={customEmail.message}
                  onChange={(e) => setCustomEmail({ ...customEmail, message: e.target.value })}
                  required
                ></textarea>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <Send size={14} /> Send Announcement
              </button>
            </form>
          </div>

          <div className="content-card">
            <div className="card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <h3 className="card-title">Outbound Email Audit Trail</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => printEmailLogsReport(emailLogs, `${schoolInfo.school_name || 'School'} — Email Audit Trail`)}
                  disabled={emailLogs.length === 0}
                >
                  <Printer size={14} /> Print
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ color: '#b45309', borderColor: '#fde68a' }}
                  onClick={async () => {
                    if (!window.confirm('Ma hubtaa inaad tirtirto dhammaan emails-ka FAILED ah?')) return;
                    try {
                      const res = await apiRequest('/reports/email-logs?status=failed', { method: 'DELETE' });
                      showNotification(res.message || 'Failed email logs cleared.');
                      loadData();
                    } catch (err) {
                      alert(err.message);
                    }
                  }}
                  disabled={emailLogs.length === 0}
                >
                  <Trash2 size={14} /> Clear Failed
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                  onClick={async () => {
                    if (!window.confirm('Ma hubtaa inaad tirtirto dhammaan email logs-ka?')) return;
                    try {
                      const res = await apiRequest('/reports/email-logs', { method: 'DELETE' });
                      showNotification(res.message || 'All email logs cleared.');
                      loadData();
                    } catch (err) {
                      alert(err.message);
                    }
                  }}
                  disabled={emailLogs.length === 0}
                >
                  <Trash2 size={14} /> Delete All
                </button>
              </div>
            </div>
            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Recipient</th>
                    <th>Event Type</th>
                    <th>Subject</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {emailLogs.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                        No email logs found.
                      </td>
                    </tr>
                  ) : (
                    emailLogs.map((log) => (
                      <tr key={log.id}>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {new Date(log.sent_at).toLocaleString()}
                        </td>
                        <td><strong>{log.recipient_email}</strong></td>
                        <td>
                          <span className="role-pill role-teacher">{log.event_type}</span>
                        </td>
                        <td>{log.subject}</td>
                        <td>
                          <span className={`badge ${log.status === 'sent' ? 'badge-paid' : 'badge-unpaid'}`}>
                            {log.status.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ color: 'var(--danger)', borderColor: '#fecaca', padding: '4px 8px' }}
                            title="Delete email log"
                            onClick={async () => {
                              try {
                                await apiRequest(`/reports/email-logs/${log.id}`, { method: 'DELETE' });
                                setEmailLogs((prev) => prev.filter((item) => item.id !== log.id));
                                showNotification('Email log deleted.');
                              } catch (err) {
                                alert(err.message);
                              }
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}



      {/* TAB 6B: TEACHER GRADES & EXPORTS */}
      {activeTab === 'teacher_grades' && (
        <AdminTeacherGradesTab
          schoolInfo={schoolInfo}
          classes={classes}
          teachers={teachers}
          students={students}
        />
      )}

      {/* TAB 9: TRASH / RECOVER */}
      {activeTab === 'trash' && (
        <div className="content-card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recycle Bin (Soft Deletes)</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Restore deleted staff, classes, or students at any time.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0 8px 0', gap: '10px', flexWrap: 'wrap' }}>
            <h4 style={{ margin: 0, fontSize: '0.95rem' }}>Deleted Users ({trash.users.length})</h4>
            {trash.users.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={restoringKey === 'all_users'}
                onClick={handleRestoreAllUsers}
              >
                <RotateCcw size={13} /> {restoringKey === 'all_users' ? 'Restoring All...' : `Restore All (${trash.users.length})`}
              </button>
            )}
          </div>
          <div className="table-responsive" style={{ marginBottom: '24px' }}>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone / Email</th>
                  <th>Role</th>
                  <th>Deleted At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {trash.users.length === 0 ? (
                  <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No deleted users in trash.</td></tr>
                ) : (
                  trash.users.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.full_name}</strong></td>
                      <td>{u.phone || u.email}</td>
                      <td><span className={`role-pill role-${u.role}`}>{u.role}</span></td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{new Date(u.deleted_at).toLocaleString()}</td>
                      <td>
                        <button
                          className="btn btn-outline btn-sm"
                          disabled={restoringKey === `user_${u.id}` || restoringKey === 'all_users'}
                          onClick={() => handleRestore('user', u.id)}
                        >
                          <RotateCcw size={13} /> {restoringKey === `user_${u.id}` ? 'Restoring...' : 'Restore'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h4 style={{ margin: '16px 0 8px 0', fontSize: '0.95rem' }}>Deleted Classes ({trash.classes.length})</h4>
          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Class Name</th>
                  <th>Deleted At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {trash.classes.length === 0 ? (
                  <tr><td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No deleted classes in trash.</td></tr>
                ) : (
                  trash.classes.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.class_name}</strong></td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{new Date(c.deleted_at).toLocaleString()}</td>
                      <td>
                        <button className="btn btn-outline btn-sm" onClick={() => handleRestore('class', c.id)}>
                          <RotateCcw size={13} /> Restore
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT CLASS */}
      {showClassModal && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {editingClassId ? 'Edit Academic Class' : 'Add New Academic Class'}
              </h3>
              <button className="btn btn-outline btn-sm" onClick={() => setShowClassModal(false)}>X</button>
            </div>
            <form onSubmit={handleSaveClass}>
              <div className="form-group">
                <label className="form-label">Class Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Grade 12-A"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Assign Form Master (Optional)</label>
                <select
                  className="form-select"
                  value={newClassTeacher}
                  onChange={(e) => setNewClassTeacher(e.target.value)}
                >
                  <option value="">-- No Teacher Assigned --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Max Students (Capacity)</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  className="form-input"
                  value={newClassCapacity}
                  onChange={(e) => setNewClassCapacity(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowClassModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">
                  {editingClassId ? 'Save Changes' : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRINCIPAL GRADE / SECTION / CAPACITY CONFIGURATOR */}
      {showGradeConfigModal && (
        <div className="modal-overlay" onClick={() => setShowGradeConfigModal(false)}>
          <div className="modal-box" style={{ maxWidth: '560px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                Configure Grades, Sections &amp; Capacity
              </h3>
              <button className="btn btn-outline btn-sm" onClick={() => setShowGradeConfigModal(false)}>X</button>
            </div>
            <form onSubmit={handleSaveGradeStructure}>
              <div className="form-group">
                <label className="form-label">Grade Range Preset</label>
                <select
                  className="form-select"
                  value={gradeConfigForm.preset}
                  onChange={(e) => {
                    const p = e.target.value;
                    if (p === '1-8') {
                      setGradeConfigForm((prev) => ({ ...prev, preset: p, fromGrade: 1, toGrade: 8, includeKg: false }));
                    } else if (p === '1-12') {
                      setGradeConfigForm((prev) => ({ ...prev, preset: p, fromGrade: 1, toGrade: 12, includeKg: false }));
                    } else if (p === 'kg-12') {
                      setGradeConfigForm((prev) => ({ ...prev, preset: p, fromGrade: 1, toGrade: 12, includeKg: true }));
                    } else {
                      setGradeConfigForm((prev) => ({ ...prev, preset: p }));
                    }
                  }}
                >
                  <option value="1-12">Primary + Secondary (Grade 1 – Grade 12)</option>
                  <option value="1-8">Primary Only (Grade 1 – Grade 8)</option>
                  <option value="kg-12">KG-1, KG-2 + Grade 1 – Grade 12</option>
                  <option value="custom">Custom Grade List</option>
                </select>
              </div>

              {gradeConfigForm.preset === 'custom' ? (
                <div className="form-group">
                  <label className="form-label">Custom Grades (comma-separated)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. KG-1, KG-2, Grade 1, Grade 2, Grade 3"
                    value={gradeConfigForm.customGrades}
                    onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, customGrades: e.target.value }))}
                    required
                  />
                </div>
              ) : (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label className="form-label">From Grade</label>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      className="form-input"
                      value={gradeConfigForm.fromGrade}
                      onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, fromGrade: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">To Grade</label>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      className="form-input"
                      value={gradeConfigForm.toGrade}
                      onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, toGrade: e.target.value }))}
                    />
                  </div>
                </div>
              )}

              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Sections per Grade</label>
                  <select
                    className="form-select"
                    value={gradeConfigForm.sectionsPerGrade}
                    onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, sectionsPerGrade: Number(e.target.value) }))}
                  >
                    <option value={1}>1 Section (A)</option>
                    <option value={2}>2 Sections (A, B)</option>
                    <option value={3}>3 Sections (A, B, C)</option>
                    <option value={4}>4 Sections (A, B, C, D)</option>
                    <option value={5}>5 Sections (A, B, C, D, E)</option>
                    <option value={6}>6 Sections (A–F)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Max Students / Section</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    className="form-input"
                    value={gradeConfigForm.defaultCapacity}
                    onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, defaultCapacity: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px', fontSize: '0.86rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={gradeConfigForm.includeKg}
                    onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, includeKg: e.target.checked }))}
                  />
                  Include KG-1 &amp; KG-2
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={gradeConfigForm.updateExistingCapacity}
                    onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, updateExistingCapacity: e.target.checked }))}
                  />
                  Update capacity on existing sections
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={gradeConfigForm.removeEmptyUnlisted}
                    onChange={(e) => setGradeConfigForm((prev) => ({ ...prev, removeEmptyUnlisted: e.target.checked }))}
                  />
                  Archive empty sections outside this grade range
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowGradeConfigModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingGradeConfig}>
                  {savingGradeConfig ? 'Saving...' : 'Apply Grade Structure'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT TEACHER */}
      {showTeacherModal && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {editingTeacherId ? 'Edit Teacher & Class Assignments' : 'Register New Teacher'}
              </h3>
              <button className="btn btn-outline btn-sm" onClick={() => setShowTeacherModal(false)}>X</button>
            </div>
            <form onSubmit={handleSaveTeacher}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Sayid Aladiih"
                  value={teacherForm.full_name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, full_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Phone Number (WhatsApp / SMS)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="+2519... or 09..."
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address (Optional)</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="teacher@school.edu"
                    value={teacherForm.email}
                    onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                  />
                </div>
              </div>

              {!editingTeacherId ? (
                <div className="form-group">
                  <label className="form-label">Temporary Password</label>
                  <input
                    type="text"
                    className="form-input"
                    value={teacherForm.password}
                    onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                    required
                  />
                </div>
              ) : (
                <div className="form-group">
                  <label className="form-label">Reset Password (Optional - leave blank to keep current)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter new password (min. 6 characters)"
                    value={teacherForm.password}
                    onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                  />
                </div>
              )}

              {/* 4-Digit Teacher ID Code */}
              <div className="form-group">
                <label className="form-label">4-Digit Teacher ID Code (Optional - Auto-generated if blank)</label>
                <input
                  type="text"
                  maxLength={4}
                  pattern="\d{4}"
                  className="form-input"
                  placeholder="e.g. 1001 (leave blank to auto-generate)"
                  value={teacherForm.teacher_code}
                  onChange={(e) => setTeacherForm({ ...teacherForm, teacher_code: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                />
                <p className="form-help">Macallinku wuxuu ku soo geli karaa 4-digit ID code-kan iyo password-kiisa.</p>
              </div>

              {/* Subject Taught */}
              <div className="form-group">
                <label className="form-label">Subject(s) Taught / Maadada uu Dhigayo</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Mathematics, Physics, Biology, Arabic"
                  value={teacherForm.subject}
                  onChange={(e) => setTeacherForm({ ...teacherForm, subject: e.target.value })}
                />
                <p className="form-help">Qor maadada ama maadooyinka uu macallinkani bixinayo.</p>
              </div>

              {/* Teaching Classes */}
              <div className="form-group">
                <label className="form-label">Classes Taught / Fasallada uu u Dhigayo</label>
                <select
                  className="form-select"
                  value=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    if (val === '__ALL__') {
                      setTeacherForm({ ...teacherForm, assigned_classes: 'All Classes' });
                      return;
                    }
                    const current = (teacherForm.assigned_classes || '')
                      .split(',')
                      .map((s) => s.trim())
                      .filter((s) => s && s.toLowerCase() !== 'all classes');
                    if (!current.includes(val)) {
                      setTeacherForm({
                        ...teacherForm,
                        assigned_classes: [...current, val].join(', ')
                      });
                    }
                  }}
                >
                  <option value="">-- Dooro Fasallada uu Dhigayo (Select Class) --</option>
                  <option value="__ALL__">All Classes (Dhammaan Fasallada)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.class_name}>{c.class_name}</option>
                  ))}
                </select>
                {teacherForm.assigned_classes && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                    {teacherForm.assigned_classes
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((clsName) => (
                        <span
                          key={clsName}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            background: 'var(--primary-light)',
                            color: 'var(--primary)',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: '1px solid var(--border)'
                          }}
                        >
                          {clsName}
                          <button
                            type="button"
                            onClick={() => {
                              const next = teacherForm.assigned_classes
                                .split(',')
                                .map((s) => s.trim())
                                .filter((s) => s && s !== clsName);
                              setTeacherForm({ ...teacherForm, assigned_classes: next.join(', ') });
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--danger)',
                              fontWeight: 700,
                              lineHeight: 1,
                              padding: 0
                            }}
                            title="Ka saar"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                  </div>
                )}
                <p className="form-help">Ka dooro liiska fasallada uu maadada u galo (waxaad dooran kartaa hal ama dhowr fasal).</p>
              </div>

              {/* Form Master of which class? */}
              <div className="form-group">
                <label className="form-label">Class-ka uu Form Master u Noqonayo (Optional)</label>
                <select
                  className="form-select"
                  value={teacherForm.form_master_class_id}
                  onChange={(e) => setTeacherForm({ ...teacherForm, form_master_class_id: e.target.value })}
                >
                  <option value="">-- None (Form Master ma ahan) --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.class_name}</option>
                  ))}
                </select>
                <p className="form-help">Haddii uu fasal gaar ah mas'uul/form master ka yahay, halkan ka dooro.</p>
              </div>

              {/* Optional Profile Photo */}
              <div className="form-group">
                <label className="form-label">Profile Photo / Sawirka Macallinka (Optional - Mana ahan waajib)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  {teacherForm.avatar_url ? (
                    <img src={teacherForm.avatar_url} alt="Teacher Preview" className="preview-thumb" />
                  ) : (
                    <div className="preview-thumb" style={{ background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Camera size={20} color="var(--text-muted)" />
                    </div>
                  )}
                  <div>
                    <input
                      type="file"
                      accept="image/*"
                      id="teacherPhotoInput"
                      style={{ display: 'none' }}
                      onChange={(e) => handleImageUpload(e, (base64) => setTeacherForm({ ...teacherForm, avatar_url: base64 }))}
                    />
                    <label htmlFor="teacherPhotoInput" className="btn btn-outline btn-sm">
                      <Upload size={14} /> Soo Geli Sawir
                    </label>
                    {teacherForm.avatar_url && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ marginLeft: '8px', color: 'var(--danger)' }}
                        onClick={() => setTeacherForm({ ...teacherForm, avatar_url: '' })}
                      >
                        Kasaar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowTeacherModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">
                  {editingTeacherId ? 'Save Changes' : 'Register Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT STUDENT */}
      {showStudentModal && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {editingStudentId ? 'Edit Student Profile' : 'Register New Student'}
              </h3>
              <button className="btn btn-outline btn-sm" onClick={() => setShowStudentModal(false)}>X</button>
            </div>
            <form onSubmit={handleSaveStudent}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Student Full Name"
                  value={studentForm.full_name}
                  onChange={(e) => setStudentForm({ ...studentForm, full_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Admission No</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="GW-2026-003"
                    value={studentForm.admission_no}
                    onChange={(e) => setStudentForm({ ...studentForm, admission_no: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Assign Class</label>
                  <select
                    className="form-select"
                    value={studentForm.class_id}
                    onChange={(e) => setStudentForm({ ...studentForm, class_id: e.target.value })}
                    required
                  >
                    <option value="">-- Choose Class --</option>
                    {classes.map((c) => {
                      const cnt = Number(c.student_count || 0);
                      const cap = Number(c.capacity || 40);
                      const isFull = cnt >= cap;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.class_name} ({cnt}/{cap}{isFull ? ' - BUUXA → Section ku xiga' : ''})
                        </option>
                      );
                    })}
                  </select>
                  <p className="form-help">Section kasta wuxuu leeyahay xadkiisa ardayda (capacity); hadduu buuxsamo wuxuu si toos ah u gelayaa section-ka ku xiga.</p>
                </div>
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Student / Parent Phone (WhatsApp)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="+2519... or 09..."
                    value={studentForm.phone}
                    onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address (Optional)</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="student@school.edu"
                    value={studentForm.email}
                    onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                  />
                </div>
              </div>

              {!editingStudentId && (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label className="form-label">Tuition Fee (Birr)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-input"
                      value={studentForm.tuition_amount}
                      onChange={(e) => setStudentForm({ ...studentForm, tuition_amount: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Password</label>
                    <input
                      type="text"
                      className="form-input"
                      value={studentForm.password}
                      onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                      required
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowStudentModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">
                  {editingStudentId ? 'Save Changes' : 'Enroll Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



      {/* MODAL: RECORD PAYMENT */}
      {paymentModal.show && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Record Tuition Payment</h3>
              <button className="btn btn-outline btn-sm" onClick={() => setPaymentModal({ show: false, fee: null, amount: '', notify: true })}>X</button>
            </div>
            <form onSubmit={handleRecordPayment}>
              <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', marginBottom: '14px', fontSize: '0.85rem' }}>
                <div>Student: <strong>{paymentModal.fee.student_name}</strong> ({paymentModal.fee.admission_no})</div>
                <div>Remaining Balance: <strong style={{ color: 'var(--danger)' }}>{Number(paymentModal.fee.balance).toFixed(2)} Birr</strong></div>
              </div>

              <div className="form-group">
                <label className="form-label">Payment Amount (Birr)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={paymentModal.fee.balance}
                  className="form-input"
                  value={paymentModal.amount}
                  onChange={(e) => setPaymentModal({ ...paymentModal, amount: e.target.value })}
                  required
                />
              </div>

              {schoolInfo.whatsapp_paused !== false && schoolInfo.whatsapp_paused !== 0 ? (
                <div style={{
                  background: '#fffbeb',
                  border: '1px solid #fcd34d',
                  color: '#92400e',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  marginBottom: '12px',
                  fontWeight: 600
                }}>
                  Receipt Messaging: Paused / Scheduled Later — Rasiidka dibadda (WhatsApp / Email) hadda waa la hakiyay; lacag-bixintu waxay si toos ah uga muuqanaysaa Student Portal-ka.
                </div>
              ) : (
                <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="notifyReceipt"
                    checked={paymentModal.notify}
                    onChange={(e) => setPaymentModal({ ...paymentModal, notify: e.target.checked })}
                  />
                  <label htmlFor="notifyReceipt" style={{ fontSize: '0.85rem', cursor: 'pointer' }}>
                    Send payment receipt notification (Phone / WhatsApp)
                  </label>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setPaymentModal({ show: false, fee: null, amount: '', notify: true })}>Cancel</button>
                <button type="submit" className="btn btn-primary">Record Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BULK IMPORT STUDENTS (CSV / EXCEL) */}
      <ImportStudentsModal
        isOpen={showImportStudentsModal}
        onClose={() => setShowImportStudentsModal(false)}
        classes={classes}
        existingStudents={students}
        onClassesCreated={(updatedClasses) => {
          if (Array.isArray(updatedClasses)) {
            setClasses(updatedClasses);
            setStats((prev) => prev ? { ...prev, total_classes: updatedClasses.length } : prev);
          }
        }}
        onImportSuccess={async (res) => {
          if (res?.message) showNotification(res.message);
          const [stuRes, clsRes] = await Promise.allSettled([
            apiRequest('/users/students'),
            apiRequest('/classes')
          ]);
          if (stuRes.status === 'fulfilled' && stuRes.value.success) {
            setStudents(stuRes.value.students);
            setStats((prev) => prev ? { ...prev, total_students: stuRes.value.students.length } : prev);
          }
          if (clsRes.status === 'fulfilled' && clsRes.value.success) {
            setClasses(clsRes.value.classes);
            setStats((prev) => prev ? { ...prev, total_classes: clsRes.value.classes.length } : prev);
          }
        }}
      />
      {/* MODAL: BULK IMPORT TEACHERS (CSV / EXCEL) */}
      <ImportTeachersModal
        isOpen={showImportTeachersModal}
        onClose={() => setShowImportTeachersModal(false)}
        classes={classes}
        existingTeachers={teachers}
        onImportSuccess={async (res) => {
          if (res?.message) showNotification(res.message);
          const [tRes, sRes, cRes] = await Promise.allSettled([
            apiRequest('/users/teachers'),
            apiRequest('/subjects'),
            apiRequest('/classes')
          ]);
          if (tRes.status === 'fulfilled' && tRes.value.success) {
            setTeachers(tRes.value.teachers);
            setStats((prev) => prev ? { ...prev, total_teachers: tRes.value.teachers.length } : prev);
          }
          if (sRes.status === 'fulfilled' && sRes.value.success) {
            setSubjects(sRes.value.subjects || []);
          }
          if (cRes.status === 'fulfilled' && cRes.value.success) {
            setClasses(cRes.value.classes);
            setStats((prev) => prev ? { ...prev, total_classes: cRes.value.classes.length } : prev);
          }
        }}
      />
      {/* CONFIRM DELETE GRADE / SECTION MODAL */}
      {deleteConfirmModal && (
        <div className="modal-overlay" onClick={() => !deletingTarget && setDeleteConfirmModal(null)}>
          <div className="modal-box" style={{ maxWidth: '460px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, margin: 0, color: 'var(--danger)' }}>
                {deleteConfirmModal.type === 'grade'
                  ? 'Delete Grade Level'
                  : deleteConfirmModal.type === 'bulk_teachers'
                    ? 'Delete All Teachers'
                    : 'Delete Section'}
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={deletingTarget}
                onClick={() => setDeleteConfirmModal(null)}
              >
                X
              </button>
            </div>
            <div style={{ fontSize: '0.92rem', lineHeight: 1.55, color: 'var(--text-main)' }}>
              <p style={{ marginTop: 0 }}>
                Ma hubtaa inaad tirtirto{' '}
                <strong>{deleteConfirmModal.name}</strong>?
              </p>
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 12px', marginBottom: '12px', fontSize: '0.85rem', color: '#991b1b' }}>
                {deleteConfirmModal.type === 'bulk_teachers' ? (
                  <div><strong>Teachers to Move to Recycle Bin:</strong> {deleteConfirmModal.sectionsCount}</div>
                ) : (
                  <>
                    <div><strong>Affected Sections:</strong> {deleteConfirmModal.sectionsCount}</div>
                    <div><strong>Enrolled Students:</strong> {deleteConfirmModal.studentCount}</div>
                  </>
                )}
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 0 }}>
                Tani waa <strong>Soft Delete</strong> — waxaa loo rari doonaa <strong>Recycle Bin</strong> waana la soo celin karaa (Restore) markasta haddii loo baahdo.
              </p>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '18px' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={deletingTarget}
                onClick={() => setDeleteConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: '#dc2626', borderColor: '#dc2626' }}
                disabled={deletingTarget}
                onClick={executeDeleteTarget}
              >
                {deletingTarget ? 'Deleting...' : 'Move to Recycle Bin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT SUBJECT */}
      {showSubjectModal && (
        <div className="modal-overlay" onClick={() => !savingSubject && setShowSubjectModal(false)}>
          <div className="modal-box" style={{ maxWidth: '540px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                {editingSubjectId ? 'Edit Subject Assignment' : 'Create Subject'}
              </h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowSubjectModal(false)} disabled={savingSubject}>
                X
              </button>
            </div>
            <form onSubmit={handleSaveSubject}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Subject Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Mathematics, Chemistry, Biology"
                    value={subjectForm.subject_name}
                    onChange={(e) => setSubjectForm((prev) => ({ ...prev, subject_name: e.target.value }))}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Subject Code (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. MATH-101"
                    value={subjectForm.subject_code}
                    onChange={(e) => setSubjectForm((prev) => ({ ...prev, subject_code: e.target.value }))}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Assign Teacher</label>
                <select
                  className="form-select"
                  value={subjectForm.teacher_id}
                  onChange={(e) => setSubjectForm((prev) => ({ ...prev, teacher_id: e.target.value }))}
                >
                  <option value="">-- Select Teacher (Optional) --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}{t.teacher_code ? ` (ID: ${t.teacher_code})` : ''}{t.subject ? ` — ${t.subject}` : ''}
                    </option>
                  ))}
                </select>
                {teachers.length === 0 && (
                  <p className="form-help" style={{ color: '#b45309' }}>
                    No teachers added yet. You can create the subject now and assign a teacher later.
                  </p>
                )}
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="form-label" style={{ margin: 0 }}>
                    Assign Class(es) / Section(s) ({subjectForm.class_ids.length} selected)
                  </label>
                  {classes.length > 0 && (
                    <div style={{ display: 'flex', gap: '8px', fontSize: '0.78rem' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                        onClick={() => setSubjectForm((prev) => ({ ...prev, class_ids: classes.map((c) => Number(c.id)) }))}
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                        onClick={() => setSubjectForm((prev) => ({ ...prev, class_ids: [] }))}
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                {classes.length === 0 ? (
                  <p className="form-help" style={{ color: '#b45309' }}>
                    No classes created yet. You can create the subject now and assign classes later.
                  </p>
                ) : (
                  <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px', padding: '8px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '6px', background: '#f8fafc' }}>
                    {classes.map((c) => {
                      const cid = Number(c.id);
                      const checked = subjectForm.class_ids.includes(cid);
                      return (
                        <label
                          key={cid}
                          style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', cursor: 'pointer', padding: '3px 4px', borderRadius: '4px', background: checked ? '#dbeafe' : 'transparent' }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const isChecked = e.target.checked;
                              setSubjectForm((prev) => ({
                                ...prev,
                                class_ids: isChecked
                                  ? [...prev.class_ids, cid]
                                  : prev.class_ids.filter((id) => id !== cid)
                              }));
                            }}
                          />
                          <span>{c.class_name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowSubjectModal(false)} disabled={savingSubject}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingSubject}>
                  {savingSubject ? 'Saving...' : editingSubjectId ? 'Save Subject' : 'Create Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WHATSAPP DISPATCH QUEUE (FEE RECEIPTS) */}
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
        defaultTerm={schoolInfo.active_term || 'Term 1 - 2026'}
      />
    </div>
  );
};

export default SuperAdminDashboard;
