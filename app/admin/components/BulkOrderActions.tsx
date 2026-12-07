'use client';

import { useState } from 'react';
import { updateOrderStatus } from '@/app/admin/actions';

interface Order {
  id: number;
  status: string;
  total: number;
  member: {
    name: string;
  };
}

interface BulkOrderActionsProps {
  orders: Order[];
  selectedIds: number[];
  onActionComplete?: () => void;
}

export default function BulkOrderActions({
  orders,
  selectedIds,
  onActionComplete
}: BulkOrderActionsProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  if (selectedIds.length === 0) {
    return null;
  }

  const selectedOrders = orders.filter(o => selectedIds.includes(o.id));
  const totalAmount = selectedOrders.reduce((sum, o) => sum + o.total, 0);

  const handleBulkApprove = async () => {
    if (!confirm(`Approve ${selectedIds.length} orders? Total: ฿${totalAmount.toLocaleString()}`)) {
      return;
    }

    setIsProcessing(true);
    try {
      let completed = 0;
      for (const orderId of selectedIds) {
        await updateOrderStatus(orderId, 'PAID', 'Bulk approved by admin');
        completed++;
        setProgress(Math.round((completed / selectedIds.length) * 100));
      }
      onActionComplete?.();
      alert(`✅ Approved ${selectedIds.length} orders!`);
    } catch (error) {
      alert('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsProcessing(false);
      setProgress(0);
    }
  };

  const handleBulkReject = async () => {
    if (!confirm(`Reject ${selectedIds.length} orders? Total: ฿${totalAmount.toLocaleString()}`)) {
      return;
    }

    setIsProcessing(false);
    try {
      let completed = 0;
      for (const orderId of selectedIds) {
        await updateOrderStatus(orderId, 'CANCELLED', 'Bulk rejected by admin');
        completed++;
        setProgress(Math.round((completed / selectedIds.length) * 100));
      }
      onActionComplete?.();
      alert(`✅ Rejected ${selectedIds.length} orders!`);
    } catch (error) {
      alert('Error: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsProcessing(false);
      setProgress(0);
    }
  };

  return (
    <div className="sticky-bottom bg-white border-top shadow-lg p-3">
      <div className="container-fluid">
        <div className="row align-items-center g-3">
          {/* Summary */}
          <div className="col-md">
            <div className="d-flex align-items-center gap-3 flex-wrap">
              <span className="badge bg-primary p-2">
                {selectedIds.length} selected
              </span>
              <span className="text-muted small">
                Total: <strong>฿{totalAmount.toLocaleString()}</strong>
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          {isProcessing && (
            <div className="col-md-4">
              <div className="progress" style={{ height: '24px' }}>
                <div
                  className="progress-bar bg-success"
                  style={{ width: `${progress}%` }}
                >
                  {progress}%
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="col-md-auto d-flex gap-2">
            <button
              className="btn btn-sm btn-success"
              onClick={handleBulkApprove}
              disabled={isProcessing}
            >
              <i className="bi bi-check-circle me-1"></i>
              Approve All
            </button>
            <button
              className="btn btn-sm btn-danger"
              onClick={handleBulkReject}
              disabled={isProcessing}
            >
              <i className="bi bi-x-circle me-1"></i>
              Reject All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
