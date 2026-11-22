import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../services/api';
import {
  School, Lock, Mail, ArrowRight, ArrowLeft, ShieldCheck,
  Fingerprint, CheckCircle2, Sun, Moon, AlertCircle, Sparkles
} from 'lucide-react';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [platformName, setPlatformName] = useState('School Management Cloud');
  const [platformColor, setPlatformColor] = useState('#2563eb');
  
  // Biometric / Fingerprint Modal State
  const [showBiometricModal, setShowBiometricModal] = useState(false);
  const [biometricTargetEmail, setBiometricTargetEmail] = useState('axmedjidhe12@gmail.com');
  const [biometricScanning, setBiometricScanning] = useState(false);
  const [biometricSuccess, setBiometricSuccess] = useState(false);
  const [biometricError, setBiometricError] = useState('');

  const { user, login, biometricAuth } = useAuth();
  const { theme, toggleTheme, isDark } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await apiRequest('/platform/settings');
        if (res.success && res.settings) {
          if (res.settings.platform_name) setPlatformName(res.settings.platform_name);
          if (res.settings.theme_color) {
            setPlatformColor(res.settings.theme_color);
            document.documentElement.style.setProperty('--primary', res.settings.theme_color);
            document.documentElement.style.setProperty('--primary-light', res.settings.theme_color + '15');
          }
        }
      } catch (err) {
        // Fallback to defaults
      }
    };
    fetchSettings();
  }, []);

  // If already authenticated, redirect straight to their dashboard
  useEffect(() => {
    if (user) {
      if (user.role === 'root_admin') navigate('/master', { replace: true });
      else if (user.role === 'super_admin') navigate('/admin', { replace: true });
      else if (user.role === 'teacher') navigate('/teacher', { replace: true });
      else navigate('/student', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedUser = await login(email, password);
      redirectByRole(loggedUser.role);
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const redirectByRole = (role) => {
    if (role === 'root_admin') navigate('/master');
    else if (role === 'super_admin') navigate('/admin');
    else if (role === 'teacher') navigate('/teacher');
    else navigate('/student');
  };

  const setDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('Password123!');
  };

  // Open Fingerprint Scanner Modal
  const handleOpenBiometric = () => {
    setBiometricTargetEmail(email || 'axmedjidhe12@gmail.com');
    setBiometricError('');
    setBiometricSuccess(false);
    setBiometricScanning(false);
    setShowBiometricModal(true);
  };

  // Trigger Biometric Scan Animation & Authentication
  const handleTriggerBiometricScan = async (targetEmail) => {
    const emailToAuth = targetEmail || biometricTargetEmail;
    setBiometricScanning(true);
    setBiometricError('');

    try {
      // Simulate real biometric sensor interaction (800ms scan duration)
      await new Promise((resolve) => setTimeout(resolve, 850));

      // Attempt device WebAuthn if available
      if (window.PublicKeyCredential && window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
        try {
          await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        } catch {
          // Fallback to simulation
        }
      }

      const loggedUser = await biometricAuth(emailToAuth);
      setBiometricScanning(false);
      setBiometricSuccess(true);

      // Brief delay to display success animation before redirect
      setTimeout(() => {
        setShowBiometricModal(false);
        redirectByRole(loggedUser.role);
      }, 700);
    } catch (err) {
      setBiometricScanning(false);
      setBiometricError(err.message || 'Biometric verification failed.');
    }
  };

  return (
    <div className="auth-wrapper" style={{ flexDirection: 'column', gap: '16px' }}>
      {/* Top Navigation Ribbon */}
      <div style={{ width: '100%', maxWidth: '440px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--secondary)',
            textDecoration: 'none',
            fontSize: '0.88rem',
            fontWeight: 600,
            padding: '6px 12px',
            borderRadius: '6px',
            background: 'var(--surface)',
            border: '1px solid var(--border)'
          }}
        >
          <ArrowLeft size={16} />
          <span>Ku Laabo Bogga Hore (Back to Home)</span>
        </Link>

        {/* Dark Mode Toggle */}
        <button
          className="theme-toggle-btn"
          onClick={toggleTheme}
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle Theme"
        >
          {isDark ? <Sun size={17} color="#fbbf24" /> : <Moon size={17} color="#64748b" />}
        </button>
      </div>

      <div className="auth-card">
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{
            display: 'inline-flex',
            padding: '12px',
            background: 'var(--primary-light)',
            color: platformColor,
            borderRadius: '12px',
            marginBottom: '12px'
          }}>
            <School size={32} />
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-main)' }}>
            School Portal Login
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '4px' }}>
            {platformName}
          </p>
        </div>

        {error && (
          <div style={{
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '0.85rem',
            marginBottom: '16px',
            border: '1px solid #fecaca'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <div style={{ position: 'relative' }}>
              <input
                type="email"
                className="form-input"
                style={{ paddingLeft: '36px' }}
                placeholder="name@school.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Mail size={16} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                type="password"
                className="form-input"
                style={{ paddingLeft: '36px' }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Lock size={16} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '8px', padding: '10px', fontWeight: 600 }}
            disabled={loading}
          >
            {loading ? 'Authenticating...' : 'Sign In to Portal'}
            <ArrowRight size={16} />
          </button>
        </form>

        {/* Biometric Fingerprint Login Divider & Button */}
        <div style={{ margin: '18px 0', position: 'relative', textAlign: 'center' }}>
          <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '1px', background: 'var(--border)' }} />
          <span style={{ position: 'relative', background: 'var(--surface)', padding: '0 10px', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            AMA / OR BIOMETRICS
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenBiometric}
          className="btn btn-outline"
          style={{
            width: '100%',
            padding: '10px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            borderColor: '#10b981',
            color: '#059669',
            background: 'var(--success-bg)'
          }}
        >
          <Fingerprint size={20} />
          <span>Sign In with Fingerprint (Far Taabasho)</span>
        </button>

        {/* Demo Accounts Box */}
        <div className="demo-box" style={{ marginTop: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--secondary)', marginBottom: '8px' }}>
            <ShieldCheck size={16} color="var(--primary)" />
            <span>Click to fill Demo Accounts (Password: Password123!):</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ fontWeight: 600, gridColumn: 'span 2', borderColor: 'var(--primary)' }}
              onClick={() => setDemo('axmedjidhe12@gmail.com')}
            >
              Master Admin (Sayid Aladiih)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setDemo('admin@greenwood.edu')}
            >
              Principal (Greenwood)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setDemo('admin@stpatricks.edu')}
            >
              Principal (St. Patrick)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setDemo('principal@halgan.edu')}
            >
              Principal (Halgan)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setDemo('sarah.jenkins@greenwood.edu')}
            >
              Teacher (Greenwood)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setDemo('john.doe@student.greenwood.edu')}
            >
              Student (Greenwood)
            </button>
          </div>
        </div>
      </div>

      {/* BIOMETRIC / FINGERPRINT SCANNER MODAL */}
      {showBiometricModal && (
        <div className="modal-overlay" style={{ zIndex: 120 }}>
          <div className="modal-box" style={{ maxWidth: '420px', textAlign: 'center', padding: '28px 24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Fingerprint size={20} color="#10b981" />
                <strong style={{ fontSize: '1rem', color: 'var(--text-main)' }}>Biometric Sensor Verification</strong>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowBiometricModal(false)}
                style={{ borderRadius: '50%', width: '28px', height: '28px', padding: 0 }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '20px' }}>
              Farta saar qalabka scanner-ka ama dooro koontada aad rabto inaad farta ku furto:
            </p>

            {/* Glowing Biometric Scanner Animation Area */}
            <div
              onClick={() => !biometricScanning && handleTriggerBiometricScan()}
              style={{
                width: '130px',
                height: '130px',
                margin: '0 auto 20px auto',
                borderRadius: '50%',
                background: biometricSuccess
                  ? '#dcfce7'
                  : biometricScanning
                  ? 'rgba(16, 185, 129, 0.15)'
                  : 'var(--primary-light)',
                border: `3px dashed ${biometricSuccess ? '#16a34a' : biometricScanning ? '#10b981' : 'var(--primary)'}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: biometricScanning ? 'wait' : 'pointer',
                position: 'relative',
                overflow: 'hidden',
                transition: 'all 0.3s ease',
                boxShadow: biometricScanning ? '0 0 25px rgba(16, 185, 129, 0.4)' : 'none'
              }}
              title="Click or touch to scan fingerprint"
            >
              {/* Laser Scan Beam Keyframe */}
              {biometricScanning && (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: '#10b981',
                    boxShadow: '0 0 12px #10b981, 0 0 6px #34d399',
                    animation: 'scannerMove 1.2s infinite alternate ease-in-out'
                  }}
                />
              )}

              {biometricSuccess ? (
                <CheckCircle2 size={54} color="#16a34a" />
              ) : (
                <Fingerprint
                  size={56}
                  color={biometricScanning ? '#10b981' : platformColor}
                  style={{ transition: 'transform 0.2s', transform: biometricScanning ? 'scale(1.08)' : 'scale(1)' }}
                />
              )}
            </div>

            <div style={{ marginBottom: '16px' }}>
              {biometricSuccess ? (
                <span style={{ fontWeight: 700, color: '#16a34a', fontSize: '0.95rem' }}>
                  ✓ Aqoonsiga Waa La Xaqiijiyay! (Verified)
                </span>
              ) : biometricScanning ? (
                <span style={{ fontWeight: 600, color: '#059669', fontSize: '0.9rem' }}>
                  Baadhayaa farta... (Scanning fingerprint...)
                </span>
              ) : (
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Guji ama farta saar si aad u gasho
                </span>
              )}
            </div>

            {biometricError && (
              <div style={{
                background: 'var(--danger-bg)',
                color: 'var(--danger)',
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                marginBottom: '14px',
                border: '1px solid #fecaca'
              }}>
                {biometricError}
              </div>
            )}

            {/* Quick Profile Selector for Biometrics */}
            <div style={{ background: 'var(--bg)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)', textAlign: 'left', marginBottom: '16px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                DOORO KOONTADA FAR-TAABASHADA (BIOMETRIC USER):
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => handleTriggerBiometricScan('axmedjidhe12@gmail.com')}
                  disabled={biometricScanning}
                  className="btn btn-outline btn-sm"
                  style={{ justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 10px' }}
                >
                  <span><strong>Sayid Aladiih</strong> (Master Admin)</span>
                  <Fingerprint size={14} color="#10b981" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerBiometricScan('admin@greenwood.edu')}
                  disabled={biometricScanning}
                  className="btn btn-outline btn-sm"
                  style={{ justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 10px' }}
                >
                  <span><strong>Eleanor Vance</strong> (Principal Greenwood)</span>
                  <Fingerprint size={14} color="#10b981" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerBiometricScan('sarah.jenkins@greenwood.edu')}
                  disabled={biometricScanning}
                  className="btn btn-outline btn-sm"
                  style={{ justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 10px' }}
                >
                  <span><strong>Sarah Jenkins</strong> (Teacher)</span>
                  <Fingerprint size={14} color="#10b981" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerBiometricScan('john.doe@student.greenwood.edu')}
                  disabled={biometricScanning}
                  className="btn btn-outline btn-sm"
                  style={{ justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 10px' }}
                >
                  <span><strong>John Doe</strong> (Student)</span>
                  <Fingerprint size={14} color="#10b981" />
                </button>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowBiometricModal(false)}
              style={{ width: '100%' }}
            >
              Ku Gal Furaha & Password-ka (Use Password Instead)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
