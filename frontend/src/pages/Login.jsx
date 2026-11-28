import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { School, Eye, EyeOff, ArrowLeft, ShieldCheck } from 'lucide-react';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [platformName, setPlatformName] = useState('SchoolCloud');
  const { user, login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await apiRequest('/platform/settings');
        if (res.success && res.settings) {
          if (res.settings.platform_name) setPlatformName(res.settings.platform_name);
        }
      } catch (err) {
        // Fallback to default brand name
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
    setInfoMsg('');
    setLoading(true);
    try {
      const loggedUser = await login(email, password);
      if (loggedUser.role === 'root_admin') navigate('/master');
      else if (loggedUser.role === 'super_admin') navigate('/admin');
      else if (loggedUser.role === 'teacher') navigate('/teacher');
      else navigate('/student');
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

  const handleSocialNotice = (provider) => {
    setError('');
    setInfoMsg(`${provider} SSO waxaa lagu maamulaa xisaabta dugsigaaga. Fadlan isticmaal Email-ka iyo Password-ka dugsiga.`);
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
              src="/login-illustration.jpg"
              alt="School Dashboard Illustration"
              className="login-illustration-img"
            />
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="login-right-panel">
          <div className="login-brand-row">
            <span className="login-brand-icon">
              <School size={18} />
            </span>
            <span className="login-brand-name">{platformName}</span>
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
                type="email"
                className="login-soft-input"
                placeholder="Email"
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

          <div className="login-social-grid">
            <button
              type="button"
              className="login-social-btn"
              onClick={() => handleSocialNotice('Facebook')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#1877F2" aria-hidden="true">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              <span>Facebook</span>
            </button>

            <button
              type="button"
              className="login-social-btn"
              onClick={() => handleSocialNotice('Google')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>Google</span>
            </button>
          </div>

          <div className="login-demo-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 600, color: '#64748b', marginBottom: '8px' }}>
              <ShieldCheck size={14} color="#4f63f6" />
              <span>Demo Accounts (Password: Password123!):</span>
            </div>

            <div className="login-demo-grid">
              <button
                type="button"
                className="login-demo-pill featured"
                onClick={() => setDemo('axmedjidhe12@gmail.com')}
              >
                Master Admin (Sayid Aladiih)
              </button>
              <button
                type="button"
                className="login-demo-pill"
                onClick={() => setDemo('admin@greenwood.edu')}
              >
                Principal (Greenwood)
              </button>
              <button
                type="button"
                className="login-demo-pill"
                onClick={() => setDemo('admin@stpatricks.edu')}
              >
                Principal (St. Patrick)
              </button>
              <button
                type="button"
                className="login-demo-pill"
                onClick={() => setDemo('principal@halgan.edu')}
              >
                Principal (Halgan)
              </button>
              <button
                type="button"
                className="login-demo-pill"
                onClick={() => setDemo('sarah.jenkins@greenwood.edu')}
              >
                Teacher (Greenwood)
              </button>
              <button
                type="button"
                className="login-demo-pill"
                onClick={() => setDemo('john.doe@student.greenwood.edu')}
              >
                Student (Greenwood)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
