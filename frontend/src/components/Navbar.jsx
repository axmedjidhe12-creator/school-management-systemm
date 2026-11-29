import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut } from 'lucide-react';
import SomclassLogo, { SomclassIcon } from './SomclassLogo';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user || location.pathname === '/' || location.pathname === '/login') return null;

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
              <div>
                <span style={{ fontWeight: 700 }}>
                  {user.school_name || 'SOMclass'}
                </span>
                <span style={{ fontSize: '0.75rem', fontWeight: 'normal', color: 'var(--text-muted)', display: 'block' }}>
                  {user.school_motto || 'Multi-Tenant System'}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="nav-user">
          <div className="user-badge">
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

          <button className="btn btn-outline btn-sm" onClick={logout} title="Sign Out">
            <LogOut size={16} />
            <span style={{ display: 'none', sm: 'inline' }}>Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
