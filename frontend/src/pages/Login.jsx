import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { Eye, EyeOff, ArrowLeft } from 'lucide-react';
import SomclassLogo from '../components/SomclassLogo';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [platformName, setPlatformName] = useState('SOMclass');

  const { user, login } = useAuth();
  const navigate = useNavigate();

  const trimmedIdentifier = email.trim();
  const isStudentAdmissionInput =
    trimmedIdentifier.length > 0 &&
    !trimmedIdentifier.includes('@');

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

  const setDemo = (identifier, demoPassword = 'Password123!') => {
    setError('');
    setInfoMsg('');
    setEmail(identifier);
    setPassword(demoPassword);
  };

  const handleForgotPassword = () => {
    setError('');
    setInfoMsg('Fadlan la xiriir Maamulaha Dugsiga (Principal) ama Master Admin-ka si laguu cusboonaysiiyo password-ka.');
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
                placeholder="Email, 4-Digit Teacher ID, or Student Admission No"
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
                placeholder={isStudentAdmissionInput && !/^\d{4}$/.test(trimmedIdentifier) ? 'Password (Not required for Student ID)' : 'Password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={!isStudentAdmissionInput}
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('axmedjidhe12@gmail.com', 'Password123!')}>
                <span><strong>Master Admin:</strong> axmedjidhe12@gmail.com</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('admin@greenwood.edu', 'Password123!')}>
                <span><strong>Principal:</strong> admin@greenwood.edu</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('1001', 'Password123!')}>
                <span><strong>Teacher:</strong> 1001 / sarah.jenkins@greenwood.edu</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }} onClick={() => setDemo('GW-2026-001', '')}>
                <span><strong>Student:</strong> GW-2026-001 <em style={{ color: '#16a34a' }}>(No Password Required)</em></span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>Fill</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
