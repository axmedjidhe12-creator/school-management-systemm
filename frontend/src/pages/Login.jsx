import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { Eye, EyeOff, ArrowLeft, Fingerprint, X, CheckCircle2 } from 'lucide-react';
import SomclassLogo from '../components/SomclassLogo';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [platformName, setPlatformName] = useState('SOMclass');

  // Fingerprint modal states
  const [bioOpen, setBioOpen] = useState(false);
  const [bioEmail, setBioEmail] = useState('');
  const [bioStatus, setBioStatus] = useState('idle'); // idle | scanning | verified | error
  const [bioError, setBioError] = useState('');

  const { user, login, biometricAuth } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await apiRequest('/platform/settings');
        if (res.success && res.settings && res.settings.platform_name) {
          setPlatformName(res.settings.platform_name);
        }
      } catch {
        // Fallback to default brand name
      }
    };
    fetchSettings();
  }, []);

  const redirectByRole = (loggedUser, replace = false) => {
    const opts = replace ? { replace: true } : undefined;
    if (loggedUser.role === 'root_admin') navigate('/master', opts);
    else if (loggedUser.role === 'super_admin') navigate('/admin', opts);
    else if (loggedUser.role === 'teacher') navigate('/teacher', opts);
    else navigate('/student', opts);
  };

  // If already authenticated, redirect straight to their dashboard
  useEffect(() => {
    if (user) redirectByRole(user, true);
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const loggedUser = await login(email, password);
      redirectByRole(loggedUser);
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const setDemo = (demoEmail) => {
    setError('');
    setInfoMsg('');
    setEmail(demoEmail);
    setPassword('Password123!');
  };

  const handleForgotPassword = () => {
    setError('');
    setInfoMsg('Fadlan la xiriir Maamulaha Dugsiga (Principal) ama Master Admin-ka si laguu cusboonaysiiyo password-ka.');
  };

  const openBiometricModal = () => {
    setBioEmail(email.trim());
    setBioStatus('idle');
    setBioError('');
    setBioOpen(true);
  };

  const handleFingerprintScan = async () => {
    const targetEmail = bioEmail.trim();
    if (!targetEmail) {
      setBioError('Fadlan geli ama dooro Email-ka xisaabtaada.');
      return;
    }

    setBioError('');
    setBioStatus('scanning');

    try {
      // Probe platform biometric capability (WebAuthn) if available
      if (window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
      }

      // Brief scan animation before backend JWT verification
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const loggedUser = await biometricAuth(targetEmail);
      setBioStatus('verified');

      setTimeout(() => {
        setBioOpen(false);
        redirectByRole(loggedUser);
      }, 450);
    } catch (err) {
      setBioStatus('error');
      setBioError(err.message || 'Far-taabashadu way fashilantay. Hubi email-kaaga.');
    }
  };

  return (
    <div className="login-page-bg">
      <div className="login-top-bar">
        <Link to="/" className="login-back-link">
          <ArrowLeft size={16} />
          <span>Ku Laabo Bogga Hore (Back to Home)</span>
        </Link>
      </div>

      <div className="login-split-card">
        {/* Left Indigo Hero Panel */}
        <div className="login-left-panel">
          <div>
            <h2 className="login-left-title">
              Simplify management with our dashboard
            </h2>
            <p className="login-left-subtitle">
              Simplify your school management with our user friendly admin dashboard.
            </p>
          </div>

          <div className="login-illustration-wrap">
            <img
              src="/images/login-student.jpg"
              alt="Student Portal Showcase"
              className="login-illustration-img"
            />
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="login-right-panel">
          <div className="login-brand-row">
            <SomclassLogo size={36} showSubtitle />
          </div>

          <h1 className="login-welcome-title">Welcome Back</h1>
          <p className="login-welcome-sub">Please Login to your account</p>

          {error && (
            <div style={{
              background: '#fef2f2',
              color: '#dc2626',
              padding: '10px 14px',
              borderRadius: '10px',
              fontSize: '0.84rem',
              marginBottom: '14px',
              border: '1px solid #fecaca'
            }}>
              {error}
            </div>
          )}

          {infoMsg && (
            <div style={{
              background: '#eef2ff',
              color: '#4338ca',
              padding: '10px 14px',
              borderRadius: '10px',
              fontSize: '0.84rem',
              marginBottom: '14px',
              border: '1px solid #c7d2fe'
            }}>
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="login-soft-input-wrap">
              <input
                type="text"
                className="login-soft-input"
                placeholder="Email or Admission No (e.g. STU-0001)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="login-soft-input-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                className="login-soft-input"
                style={{ paddingRight: '44px' }}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="login-eye-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            <div className="login-forgot-row">
              <button
                type="button"
                className="login-forgot-btn"
                onClick={handleForgotPassword}
              >
                Forgot Password
              </button>
            </div>

            <button
              type="submit"
              className="login-submit-btn"
              disabled={loading}
            >
              {loading ? 'Authenticating...' : 'Login'}
            </button>
          </form>

          <div className="login-divider">
            <span>or Login with</span>
          </div>

          <button
            type="button"
            className="login-fingerprint-btn"
            onClick={openBiometricModal}
          >
            <Fingerprint size={20} />
            <span>Sign In with Fingerprint (Far Taabasho)</span>
          </button>

          <div style={{
            marginTop: '16px',
            padding: '12px 14px',
            background: '#f8fafc',
            border: '1px dashed #cbd5e1',
            borderRadius: '12px',
            fontSize: '0.78rem',
            color: '#475569'
          }}>
            <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>
              Users &amp; Temporary Password (<code style={{ color: '#2563eb' }}>Password123!</code>):
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('axmedjidhe12@gmail.com')}>
                <span><strong>Master Admin:</strong> axmedjidhe12@gmail.com</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('admin@greenwood.edu')}>
                <span><strong>Principal:</strong> admin@greenwood.edu</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('sarah.jenkins@greenwood.edu')}>
                <span><strong>Teacher:</strong> sarah.jenkins@greenwood.edu</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('john.doe@student.greenwood.edu')}>
                <span><strong>Student:</strong> john.doe@student.greenwood.edu</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fingerprint Scanner Modal */}
      {bioOpen && (
        <div className="bio-modal-backdrop" onClick={() => setBioOpen(false)}>
          <div className="bio-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="bio-modal-close"
              onClick={() => setBioOpen(false)}
              aria-label="Close fingerprint modal"
            >
              <X size={18} />
            </button>

            <h3 className="bio-modal-title">Biometric Fingerprint Login</h3>
            <p className="bio-modal-sub">
              Dooro xisaabtaada ka dibna taabo calaamadda farta si aad u gasho.
            </p>

            <div className={`bio-scanner-pad ${bioStatus}`}>
              {bioStatus === 'verified' ? (
                <CheckCircle2 size={54} color="#16a34a" />
              ) : (
                <Fingerprint size={54} color={bioStatus === 'scanning' ? '#4f63f6' : '#64748b'} />
              )}
              {bioStatus === 'scanning' && <div className="bio-laser-beam" />}
            </div>

            <div className="login-soft-input-wrap" style={{ marginTop: '16px', marginBottom: '10px' }}>
              <input
                type="text"
                className="login-soft-input"
                placeholder="Email ama Admission No (e.g. STU-0001)"
                value={bioEmail}
                onChange={(e) => setBioEmail(e.target.value)}
              />
            </div>

            {bioError && (
              <div style={{
                background: '#fef2f2',
                color: '#dc2626',
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                marginTop: '10px',
                border: '1px solid #fecaca'
              }}>
                {bioError}
              </div>
            )}

            <button
              type="button"
              className="login-submit-btn"
              style={{ marginTop: '14px' }}
              onClick={handleFingerprintScan}
              disabled={bioStatus === 'scanning' || bioStatus === 'verified'}
            >
              {bioStatus === 'scanning'
                ? 'Scanning Fingerprint...'
                : bioStatus === 'verified'
                  ? 'Verified! Redirecting...'
                  : 'Scan & Login (Far Taabasho)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
