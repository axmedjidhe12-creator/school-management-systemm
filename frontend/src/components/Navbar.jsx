import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { LogOut, KeyRound, Eye, EyeOff, X, CheckCircle, User } from 'lucide-react';
import SomclassLogo, { SomclassIcon } from './SomclassLogo';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [showPwdModal, setShowPwdModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwdFields, setShowPwdFields] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileDetails, setProfileDetails] = useState({ loading: false, subjects: [], classes: [], school: null, stats: null });

  if (!user || location.pathname === '/' || location.pathname === '/login') return null;

  const canChangePassword = ['root_admin', 'super_admin', 'teacher'].includes(user.role);
  const canViewProfile = ['super_admin', 'teacher'].includes(user.role);

  const openProfileModal = async () => {
    setShowProfileModal(true);
    setProfileDetails((prev) => ({ ...prev, loading: true }));
    try {
      if (user.role === 'teacher') {
        const [subjRes, clsRes] = await Promise.all([
          apiRequest('/subjects').catch(() => null),
          apiRequest('/classes').catch(() => null)
        ]);
        setProfileDetails({
          loading: false,
          subjects: subjRes?.success ? subjRes.subjects || [] : [],
          classes: clsRes?.success ? clsRes.classes || [] : [],
          school: null,
          stats: null
        });
      } else if (user.role === 'super_admin') {
        const [schoolRes, statsRes] = await Promise.all([
          apiRequest('/schools/current').catch(() => null),
          apiRequest('/reports/dashboard-stats').catch(() => null)
        ]);
        setProfileDetails({
          loading: false,
          subjects: [],
          classes: [],
          school: schoolRes?.success ? schoolRes.school : null,
          stats: statsRes?.success ? statsRes.stats : null
        });
      }
    } catch (e) {
      setProfileDetails((prev) => ({ ...prev, loading: false }));
    }
  };

  const openPwdModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwdError('');
    setPwdSuccess('');
    setShowPwdModal(true);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    if (newPassword.length < 6) {
      setPwdError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('New Password and Confirm New Password do not match.');
      return;
    }

    setPwdLoading(true);
    try {
      const res = await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword
        })
      });
      setPwdSuccess(res.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwdError(err.message || 'Failed to update password.');
    } finally {
      setPwdLoading(false);
    }
  };

  const roleLabels = {
    root_admin: 'Master Admin',
    super_admin: 'School Principal',
    teacher: 'Teacher',
    student: 'Student'
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase();
  };

  const handleBrandClick = () => {
    navigate('/');
  };

  return (
    <header className="navbar">
      <div className="nav-inner">
        <div className="brand" onClick={handleBrandClick} style={{ cursor: 'pointer' }}>
          {user.role === 'root_admin' ? (
            <SomclassLogo size={38} showSubtitle subtitleText="MASTER ADMINISTRATION" hideSubOnMobile />
          ) : (
            <>
              {user.school_logo ? (
                <img src={user.school_logo} alt={user.school_name} className="brand-logo" />
              ) : (
                <SomclassIcon size={38} />
              )}
              <div className="brand-text">
                <span className="brand-title">
                  {user.school_name || 'SOMclass'}
                </span>
                <span className="brand-subtitle">
                  {user.school_motto || 'Multi-Tenant System'}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="nav-user">
          <div
            className="user-badge"
            onClick={canViewProfile ? openProfileModal : undefined}
            style={{ cursor: canViewProfile ? 'pointer' : 'default' }}
            title={canViewProfile ? 'View User Profile' : undefined}
          >
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.full_name} className="avatar-img" />
            ) : (
              <div className="avatar-placeholder">
                {getInitials(user.full_name)}
              </div>
            )}
            <div>
              <span className="user-name">{user.full_name}</span>
              <div>
                <span className={`role-pill role-${user.role}`}>
                  {roleLabels[user.role] || user.role}
                </span>
              </div>
            </div>
          </div>

          {canViewProfile && (
            <button
              className="btn btn-outline btn-sm"
              onClick={openProfileModal}
              title="User Profile"
              aria-label="User Profile"
            >
              <User size={15} />
            </button>
          )}

          {canChangePassword && (
            <button
              className="btn btn-outline btn-sm"
              onClick={openPwdModal}
              title="Change Password"
              aria-label="Change Password"
            >
              <KeyRound size={15} />
            </button>
          )}

          <button className="btn btn-outline btn-sm" onClick={logout} title="Sign Out">
            <LogOut size={16} />
            <span style={{ display: 'none', sm: 'inline' }}>Logout</span>
          </button>
        </div>
      </div>

      {showProfileModal && (
        <div className="modal-overlay" onClick={() => setShowProfileModal(false)}>
          <div className="modal-box" style={{ maxWidth: '480px', width: '94%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <User size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
                  {user.role === 'teacher' ? 'Teacher Profile' : 'Principal Profile'}
                </h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowProfileModal(false)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid var(--border)', marginBottom: '14px' }}>
              <div className="avatar-placeholder" style={{ width: '46px', height: '46px', fontSize: '1rem' }}>
                {getInitials(user.full_name)}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem' }}>{user.full_name}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {roleLabels[user.role] || user.role} • {user.school_name || 'SOMclass'}
                </div>
              </div>
            </div>

            {user.role === 'teacher' ? (
              <div style={{ display: 'grid', gap: '10px', fontSize: '0.88rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>4-Digit Teacher ID</div>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--primary)' }}>{user.teacher_code || '—'}</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Phone Number</div>
                    <div style={{ fontWeight: 600 }}>{user.phone || 'Not set'}</div>
                  </div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Assigned Subject(s)</div>
                  <div style={{ fontWeight: 600 }}>
                    {profileDetails.subjects.length > 0
                      ? Array.from(new Set(profileDetails.subjects.map((s) => s.subject_name))).join(', ')
                      : (user.subject || 'Not assigned')}
                  </div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Classes Taught</div>
                  <div style={{ fontWeight: 600 }}>
                    {profileDetails.classes.length > 0
                      ? profileDetails.classes.map((c) => c.class_name).join(', ')
                      : (user.assigned_classes || 'None')}
                  </div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Form Master Class</div>
                  <div style={{ fontWeight: 600 }}>
                    {(() => {
                      const fm = profileDetails.classes.filter((c) => Number(c.teacher_id) === Number(user.id)).map((c) => c.class_name);
                      return fm.length > 0 ? fm.join(', ') : 'None';
                    })()}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '10px', fontSize: '0.88rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>School Name</div>
                    <div style={{ fontWeight: 700 }}>{profileDetails.school?.school_name || user.school_name || '—'}</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Active Term</div>
                    <div style={{ fontWeight: 600 }}>{profileDetails.school?.active_term || 'Term 1 - 2026'}</div>
                  </div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Contact Info</div>
                  <div>Phone: <strong>{profileDetails.school?.messaging_number || profileDetails.school?.phone || user.phone || 'Not set'}</strong></div>
                  <div>Email: <strong>{profileDetails.school?.school_email || user.email || 'Not set'}</strong></div>
                </div>
                {profileDetails.stats && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', textAlign: 'center' }}>
                    <div style={{ padding: '8px', borderRadius: '8px', background: '#eff6ff' }}>
                      <div style={{ fontSize: '0.72rem', color: '#1e40af' }}>Students</div>
                      <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{profileDetails.stats.total_students}</div>
                    </div>
                    <div style={{ padding: '8px', borderRadius: '8px', background: '#fef3c7' }}>
                      <div style={{ fontSize: '0.72rem', color: '#92400e' }}>Teachers</div>
                      <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{profileDetails.stats.total_teachers}</div>
                    </div>
                    <div style={{ padding: '8px', borderRadius: '8px', background: '#ecfdf5' }}>
                      <div style={{ fontSize: '0.72rem', color: '#065f46' }}>Classes</div>
                      <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{profileDetails.stats.total_classes}</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setShowProfileModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {showPwdModal && (
        <div className="modal-overlay" onClick={() => !pwdLoading && setShowPwdModal(false)}>
          <div className="modal-box" style={{ maxWidth: '420px', width: '94%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <KeyRound size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Change Password</h3>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowPwdModal(false)}
                disabled={pwdLoading}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleChangePassword}>
              {pwdError && (
                <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: 'var(--danger)', fontSize: '0.84rem', marginBottom: '12px' }}>
                  {pwdError}
                </div>
              )}
              {pwdSuccess && (
                <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '0.84rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={15} />
                  <span>{pwdSuccess}</span>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Current Password</label>
                <input
                  type={showPwdFields ? 'text' : 'password'}
                  className="form-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">New Password (min. 6 characters)</label>
                <input
                  type={showPwdFields ? 'text' : 'password'}
                  className="form-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Confirm New Password</label>
                <input
                  type={showPwdFields ? 'text' : 'password'}
                  className="form-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '14px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowPwdFields((p) => !p)}
                >
                  {showPwdFields ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{showPwdFields ? 'Hide' : 'Show'}</span>
                </button>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="btn btn-outline" onClick={() => setShowPwdModal(false)} disabled={pwdLoading}>
                    Close
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={pwdLoading}>
                    {pwdLoading ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
