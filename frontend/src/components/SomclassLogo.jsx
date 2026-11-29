import React from 'react';

export const SomclassIcon = ({ size = 38 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    style={{ flexShrink: 0, display: 'block' }}
  >
    <defs>
      <linearGradient id="somclassLogoGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4d94f6" />
        <stop offset="100%" stopColor="#2260d8" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#somclassLogoGrad)" />
    <path
      d="M32 11.5L34.7 17.2L41 18L36.4 22.3L37.6 28.5L32 25.5L26.4 28.5L27.6 22.3L23 18L29.3 17.2L32 11.5Z"
      fill="#ffffff"
    />
    <path
      d="M14.5 34.5C19 32.5 26 32.8 31.2 35.6V50.5C26 47.7 19 47.4 14.5 49.4V34.5Z"
      fill="#ffffff"
    />
    <path
      d="M49.5 34.5C45 32.5 38 32.8 32.8 35.6V50.5C38 47.7 45 47.4 49.5 49.4V34.5Z"
      fill="#ffffff"
    />
    <path d="M18.5 38.5C21.5 37.6 25 37.8 27.8 39.2" stroke="#93b8f7" strokeWidth="2" strokeLinecap="round" />
    <path d="M18.5 43C21.5 42.1 25 42.3 27.8 43.7" stroke="#93b8f7" strokeWidth="2" strokeLinecap="round" />
    <path d="M45.5 38.5C42.5 37.6 39 37.8 36.2 39.2" stroke="#93b8f7" strokeWidth="2" strokeLinecap="round" />
    <path d="M45.5 43C42.5 42.1 39 42.3 36.2 43.7" stroke="#93b8f7" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SomclassLogo = ({
  size = 38,
  showSubtitle = false,
  subtitleText = 'SCHOOL MANAGEMENT SYSTEM',
  onDark = false,
  hideSubOnMobile = false
}) => {
  const fontSize = Math.max(1.05, size * 0.032) + 'rem';
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
      <SomclassIcon size={size} />
      <div style={{ minWidth: 0, lineHeight: 1.1 }}>
        <div
          className={hideSubOnMobile ? 'landing-brand-title' : undefined}
          style={{
            fontSize,
            letterSpacing: '-0.02em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          <span style={{ fontWeight: 800, color: onDark ? '#60a5fa' : '#2563eb' }}>SOM</span>
          <span style={{ fontWeight: 600, color: onDark ? '#ffffff' : '#1e293b' }}>class</span>
        </div>
        {showSubtitle && (
          <span
            className={hideSubOnMobile ? 'landing-brand-sub' : undefined}
            style={{
              display: 'block',
              fontSize: '0.62rem',
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: onDark ? '#94a3b8' : '#64748b',
              marginTop: '3px',
              whiteSpace: 'nowrap'
            }}
          >
            {subtitleText}
          </span>
        )}
      </div>
    </div>
  );
};

export default SomclassLogo;
