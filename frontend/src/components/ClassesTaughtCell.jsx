import React, { useState, useRef, useEffect } from 'react';

/**
 * Compact display for a teacher's assigned classes.
 * Shows at most 2 compact pills + a "+N more" badge with hover tooltip and click popover.
 */
export const ClassesTaughtCell = ({ classesStr, emptyLabel = 'All classes' }) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const items = String(classesStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length === 0) {
    return <em style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{emptyLabel}</em>;
  }

  const visible = items.slice(0, 2);
  const remaining = items.length - visible.length;
  const fullText = items.join(', ');

  return (
    <div
      ref={wrapperRef}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap', whiteSpace: 'nowrap' }}
    >
      {visible.map((cls) => (
        <span
          key={cls}
          title={cls}
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: '999px',
            background: '#eff6ff',
            color: 'var(--primary)',
            border: '1px solid #dbeafe',
            fontSize: '0.75rem',
            fontWeight: 600,
            maxWidth: '120px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {cls}
        </span>
      ))}

      {remaining > 0 && (
        <button
          type="button"
          title={fullText}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((prev) => !prev);
          }}
          style={{
            display: 'inline-block',
            padding: '2px 8px',
            borderRadius: '999px',
            background: '#f1f5f9',
            color: 'var(--text-main)',
            border: '1px solid var(--border)',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap'
          }}
        >
          +{remaining} more
        </button>
      )}

      {open && remaining > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 50,
            minWidth: '220px',
            maxWidth: '300px',
            whiteSpace: 'normal',
            background: '#ffffff',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)',
            padding: '10px'
          }}
        >
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
            All Classes Taught ({items.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {items.map((cls) => (
              <span
                key={cls}
                style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: '#eff6ff',
                  color: 'var(--primary)',
                  border: '1px solid #dbeafe',
                  fontSize: '0.74rem',
                  fontWeight: 600
                }}
              >
                {cls}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ClassesTaughtCell;
