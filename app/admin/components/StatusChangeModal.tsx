'use client';

import { useState } from 'react';
import { updateOrderStatus } from '@/app/admin/actions';

interface StatusChangeModalProps {
  isOpen: boolean;
  orderId?: number;
  orderMember?: string;
  currentStatus?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

const STATUS_TRANSITIONS: { [key: string]: { status: string; label: string; color: string }[] } = {
  'PENDING': [
    { status: 'PAID', label: 'จ่ายแล้ว', color: 'success' },
    { status: 'CANCELLED', label: 'ยกเลิก', color: 'danger' }
  ],
  'PAID': [
    { status: 'COMPLETED', label: 'สำเร็จ', color: 'success' },
    { status: 'PENDING', label: 'กลับไปรอตรวจสอบ', color: 'warning' }
  ],
  'COMPLETED': [
    { status: 'PENDING', label: 'กลับไปรอตรวจสอบ', color: 'warning' }
  ],
  'CANCELLED': [
    { status: 'PENDING', label: 'กลับเป็นรอตรวจสอบ', color: 'warning' }
  ]
};

export default function StatusChangeModal({
  isOpen,
  orderId,
  orderMember,
  currentStatus,
  onClose,
  onSuccess
}: StatusChangeModalProps) {
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [reason, setReason] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleChangeStatus = async () => {
    if (!orderId || !selectedStatus) return;

    setIsLoading(true);
    try {
      await updateOrderStatus(orderId, selectedStatus, reason || undefined);
      alert(`✅ Status changed to ${selectedStatus}`);
      onSuccess?.();
      handleClose();
    } catch (error) {
      alert('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setSelectedStatus('');
    setReason('');
    onClose();
  };

  const availableTransitions = currentStatus ? STATUS_TRANSITIONS[currentStatus] || [] : [];

  if (!isOpen) return null;

  return (
    <div
      className="modal d-block"
      style={{
        backgroundColor: 'rgba(0,0,0,0.5)',
        animation: 'fadeIn 0.3s ease'
      }}
    >
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(30px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .modal-content-animated {
          animation: slideUp 0.3s ease;
        }
      `}</style>

      <div className="modal-dialog modal-dialog-centered modal-content-animated">
        <div className="modal-content border-0 shadow-lg">
          {/* Header */}
          <div className="modal-header bg-gradient border-0">
            <h5 className="modal-title fw-bold">
              <i className="bi bi-arrow-repeat me-2 text-primary"></i>
              เปลี่ยนสถานะออเดอร์
            </h5>
            <button
              type="button"
              className="btn-close"
              onClick={handleClose}
              disabled={isLoading}
            ></button>
          </div>

          {/* Body */}
          <div className="modal-body">
            {/* Order Info */}
            {orderMember && (
              <div className="alert alert-light border mb-3">
                <small className="text-muted">Order ID: <strong>#{orderId}</strong></small>
                <br />
                <small className="text-muted">Member: <strong>{orderMember}</strong></small>
                <br />
                <small className="text-muted">Current Status:
                  <span className="badge bg-primary ms-2">{currentStatus}</span>
                </small>
              </div>
            )}

            {/* Status Options */}
            <label className="form-label fw-bold small">เลือกสถานะใหม่</label>
            <div className="d-flex flex-wrap gap-2 mb-3">
              {availableTransitions.length > 0 ? (
                availableTransitions.map(transition => (
                  <button
                    key={transition.status}
                    className={`btn btn-sm ${
                      selectedStatus === transition.status
                        ? `btn-${transition.color}`
                        : `btn-outline-${transition.color}`
                    }`}
                    onClick={() => setSelectedStatus(transition.status)}
                    disabled={isLoading}
                  >
                    {transition.label}
                  </button>
                ))
              ) : (
                <p className="text-muted small">ไม่มีการเปลี่ยนสถานะที่เป็นไปได้</p>
              )}
            </div>

            {/* Reason Input */}
            {selectedStatus && (
              <div className="mb-3 animate__animated animate__fadeIn">
                <label className="form-label fw-bold small">เหตุผล/หมายเหตุ (ไม่บังคับ)</label>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  placeholder="เพิ่มหมายเหตุเกี่ยวกับการเปลี่ยนสถานะนี้..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={isLoading}
                />
                <small className="text-muted d-block mt-1">
                  {reason.length}/200
                </small>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer border-0">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleClose}
              disabled={isLoading}
            >
              ยกเลิก
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleChangeStatus}
              disabled={!selectedStatus || isLoading}
            >
              {isLoading ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2"></span>
                  กำลังบันทึก...
                </>
              ) : (
                <>
                  <i className="bi bi-check-circle me-1"></i>
                  ยืนยัน
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
