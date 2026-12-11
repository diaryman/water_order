'use client';

import { useState } from 'react';
import { updateOrderStatus } from '@/app/admin/actions';
import { useToast } from '@/app/components/ToastProvider';
import { ConfirmModal } from '@/app/components/ConfirmModal';
import Link from 'next/link';

interface PendingOrder {
  id: number;
  status: string;
  total: number;
  slipUrl?: string | null;
  slips?: { url: string }[];
  member: {
    name: string;
    group: {
      name: string;
    };
  };
  createdAt: string | Date;
}

interface PendingApprovalsProps {
  orders: PendingOrder[];
  totalCount: number;
  onStatusChange?: () => void;
  onPreviewSlip?: (url: string) => void;
}

export default function PendingApprovals({ orders, totalCount, onStatusChange, onPreviewSlip }: PendingApprovalsProps) {
  const { success, error } = useToast();
  const [updating, setUpdating] = useState<number | null>(null);
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    orderId?: number;
    targetStatus?: 'PAID' | 'CANCELLED';
    memberName?: string;
  }>({ isOpen: false });

  const pendingOrders = orders.filter(o => o.status === 'PENDING' || o.status === 'SLIP_REVIEW');

  const handleConfirm = async () => {
    if (!confirmState.orderId || !confirmState.targetStatus) return;
    const { orderId, targetStatus } = confirmState;
    setConfirmState({ isOpen: false });
    setUpdating(orderId);
    try {
      const reason = targetStatus === 'PAID' ? 'อนุมัติการชำระเงินจากแดชบอร์ด' : 'ยกเลิกโดยแอดมิน';
      await updateOrderStatus(orderId, targetStatus, reason);
      success(targetStatus === 'PAID' ? `อนุมัติออเดอร์ #${orderId} เรียบร้อยแล้ว` : `ยกเลิกออเดอร์ #${orderId} แล้ว`);
      onStatusChange?.();
    } catch (err) {
      error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอัปเดตสถานะ');
    } finally {
      setUpdating(null);
    }
  };

  if (pendingOrders.length === 0) {
    return (
      <div className="card border shadow-sm" style={{ borderRadius: '12px' }}>
        <div className="card-body p-4 text-center text-muted">
          <i className="bi bi-check2-circle text-success fs-2 d-block mb-2"></i>
          <div className="fw-semibold">ไม่มีรายการค้างตรวจสอบ</div>
          <small>คำสั่งซื้อทั้งหมดได้รับการตรวจยืนยันแล้ว</small>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="card border shadow-sm" style={{ borderRadius: '12px', overflow: 'hidden' }}>
        <div className="card-header bg-white border-bottom py-3 d-flex justify-content-between align-items-center">
          <h5 className="card-title mb-0 fw-bold fs-6">
            <i className="bi bi-exclamation-diamond text-warning me-2"></i>
            รายการรออนุมัติ / ตรวจสลิป ({totalCount})
          </h5>
          <Link href="/admin/orders?status=SLIP_REVIEW" className="btn btn-sm btn-outline-primary">
            จัดการทั้งหมด
          </Link>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 small">
            <thead className="table-light">
              <tr>
                <th className="ps-3">เลขที่</th>
                <th>ผู้สั่งซื้อ</th>
                <th>กลุ่มงาน</th>
                <th>สถานะ</th>
                <th className="text-end">ยอดเงิน</th>
                <th className="text-center">สลิป</th>
                <th>เวลา</th>
                <th className="text-end pe-3">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {pendingOrders.map((order) => {
                const slipUrl = order.slips?.[0]?.url || order.slipUrl;
                return (
                  <tr key={order.id}>
                    <td className="ps-3 fw-bold">#{order.id}</td>
                    <td className="fw-semibold">{order.member.name}</td>
                    <td><span className="badge bg-light text-dark border">{order.member.group.name}</span></td>
                    <td>
                      {order.status === 'SLIP_REVIEW' ? (
                        <span className="badge text-white" style={{ backgroundColor: '#ea580c' }}>รอตรวจสลิป</span>
                      ) : (
                        <span className="badge bg-warning text-dark">รอตรวจสอบ</span>
                      )}
                    </td>
                    <td className="text-end fw-bold tabular-nums">
                      ฿{order.total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="text-center">
                      {slipUrl ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary py-0 px-2"
                          onClick={() => onPreviewSlip?.(slipUrl)}
                        >
                          <i className="bi bi-image me-1"></i>ดูสลิป
                        </button>
                      ) : (
                        <span className="text-muted">ไม่มี</span>
                      )}
                    </td>
                    <td className="text-muted text-nowrap">
                      {new Date(order.createdAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="text-end pe-3 text-nowrap">
                      <button
                        type="button"
                        className="btn btn-sm btn-success me-1"
                        disabled={updating === order.id}
                        onClick={() => setConfirmState({ isOpen: true, orderId: order.id, targetStatus: 'PAID', memberName: order.member.name })}
                      >
                        <i className="bi bi-check-lg me-1"></i>อนุมัติ
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        disabled={updating === order.id}
                        onClick={() => setConfirmState({ isOpen: true, orderId: order.id, targetStatus: 'CANCELLED', memberName: order.member.name })}
                        aria-label={`ยกเลิกออเดอร์ ${order.id}`}
                      >
                        <i className="bi bi-x-lg"></i>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {totalCount > pendingOrders.length && (
          <div className="border-top px-3 py-2 small text-muted">
            แสดงรายการเก่าที่สุด {pendingOrders.length} จากทั้งหมด {totalCount} รายการ
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.targetStatus === 'PAID' ? 'ยืนยันการอนุมัติชำระเงิน' : 'ยืนยันการยกเลิกคำสั่งซื้อ'}
        message={
          confirmState.targetStatus === 'PAID'
            ? `ต้องการอนุมัติออเดอร์ #${confirmState.orderId} (${confirmState.memberName}) เป็น "ชำระแล้ว" ใช่หรือไม่?`
            : `ต้องการยกเลิกออเดอร์ #${confirmState.orderId} (${confirmState.memberName}) ใช่หรือไม่?`
        }
        confirmText={confirmState.targetStatus === 'PAID' ? 'อนุมัติชำระแล้ว' : 'ยืนยันยกเลิก'}
        cancelText="ปิด"
        isDangerous={confirmState.targetStatus === 'CANCELLED'}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState({ isOpen: false })}
      />
    </>
  );
}
