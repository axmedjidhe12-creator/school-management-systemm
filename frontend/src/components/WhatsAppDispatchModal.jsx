import React, { useState, useEffect } from 'react';
import { MessageCircle, Check, X, PhoneOff } from 'lucide-react';

/**
 * Clean One-by-One Per-Student WhatsApp Dispatch Queue Modal.
 * Each student row opens wa.me/<that_student_phone> with their own personalized message
 * and marks that row "Sent" once clicked.
 */
export const WhatsAppDispatchModal = ({ isOpen, onClose, title = 'WhatsApp Notifications (One-by-One)', queue = [] }) => {
  const [sentIds, setSentIds] = useState({});

  useEffect(() => {
    if (isOpen) {
      setSentIds({});
    }
  }, [isOpen, queue]);

  if (!isOpen) return null;

  const markSent = (key) => {
    setSentIds((prev) => ({ ...prev, [key]: true }));
  };

  const sentCount = Object.keys(sentIds).length;
  const sendableCount = queue.filter((q) => q.wa_link).length;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: '760px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageCircle size={20} color="#16a34a" />
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>{title}</h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {sendableCount} student(s) with phone numbers • {sentCount} sent
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="table-responsive" style={{ maxHeight: '360px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Phone Number</th>
                <th>Message Preview</th>
                <th style={{ width: '150px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {queue.length === 0 ? (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                    No notifications queued.
                  </td>
                </tr>
              ) : (
                queue.map((item, idx) => {
                  const rowKey = item.student_id || `${item.admission_no}_${idx}`;
                  const isSent = Boolean(sentIds[rowKey]) || item.status === 'sent_api';
                  return (
                    <tr key={rowKey}>
                      <td>
                        <strong>{item.student_name}</strong>
                        {item.admission_no && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{item.admission_no}</div>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                        {item.phone || <em style={{ color: 'var(--text-muted)', fontWeight: 400 }}>No phone</em>}
                      </td>
                      <td style={{ fontSize: '0.78rem', maxWidth: '280px', color: 'var(--text-muted)' }} title={item.message}>
                        {item.message}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {!item.wa_link ? (
                          <span className="badge badge-unpaid" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <PhoneOff size={12} /> No Phone
                          </span>
                        ) : isSent ? (
                          <span className="badge badge-paid" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Check size={12} /> Sent
                          </span>
                        ) : (
                          <a
                            href={item.wa_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markSent(rowKey)}
                            className="btn btn-sm"
                            style={{
                              background: '#16a34a',
                              color: '#ffffff',
                              borderColor: '#15803d',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              textDecoration: 'none'
                            }}
                          >
                            <MessageCircle size={13} /> Send WhatsApp
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Done / Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default WhatsAppDispatchModal;
