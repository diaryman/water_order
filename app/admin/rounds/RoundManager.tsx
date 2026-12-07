'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createRound, toggleRoundStatus, updateRoundName, updateRoundSchedule } from '@/app/actions';
import { deleteRound } from '@/app/admin/actions';
import { ConfirmModal } from '@/app/components/ConfirmModal';
import { useToast } from '@/app/components/ToastProvider';

type Round = {
    id: number;
    roundName: string;
    isAcceptingOrders: boolean;
    isActive: boolean;
    createdAt: Date | string;
    endDate?: Date | string | null;
};

const ITEMS_PER_PAGE = 8;

function toLocalDatetimeValue(date?: Date | string | null): string {
    if (!date) return '';
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function RoundManager({ initialRounds }: { initialRounds: Round[] }) {
    const router = useRouter();
    const { success, error } = useToast();
    const [rounds, setRounds] = useState<Round[]>(initialRounds);
    const [newRoundName, setNewRoundName] = useState('');
    const [newRoundEndDate, setNewRoundEndDate] = useState('');
    const [isPending, startTransition] = useTransition();
    const [currentPage, setCurrentPage] = useState(1);

    const [editModal, setEditModal] = useState<{ id: number; name: string; endDate: string } | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id?: number; roundName?: string }>({ isOpen: false });

    const totalPages = Math.max(1, Math.ceil(rounds.length / ITEMS_PER_PAGE));
    const paginatedRounds = rounds.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newRoundName.trim()) return;

        startTransition(async () => {
            try {
                const created = await createRound(newRoundName.trim(), newRoundEndDate || undefined);
                setRounds(prev => [created as Round, ...prev]);
                setNewRoundName('');
                setNewRoundEndDate('');
                success('สร้างรอบสั่งซื้อใหม่เรียบร้อยแล้ว');
                router.refresh();
            } catch (err: any) {
                error(err?.message || 'ไม่สามารถสร้างรอบได้');
            }
        });
    };

    const handleToggle = (id: number, currentStatus: boolean) => {
        startTransition(async () => {
            try {
                const nextStatus = !currentStatus;
                await toggleRoundStatus(id, nextStatus);
                setRounds(prev =>
                    prev.map(r => {
                        if (nextStatus) {
                            return r.id === id
                                ? { ...r, isActive: true, isAcceptingOrders: true }
                                : { ...r, isActive: false, isAcceptingOrders: false };
                        }
                        return r.id === id ? { ...r, isAcceptingOrders: false } : r;
                    })
                );
                success(nextStatus ? 'เปิดรับออเดอร์สำหรับรอบนี้แล้ว' : 'ปิดรับออเดอร์แล้ว');
                router.refresh();
            } catch (err: any) {
                error(err?.message || 'เกิดข้อผิดพลาด');
            }
        });
    };

    const handleSaveEdit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editModal || !editModal.name.trim()) return;
        const { id, name, endDate } = editModal;

        startTransition(async () => {
            try {
                await updateRoundName(id, name.trim());
                await updateRoundSchedule(id, endDate ? new Date(endDate).toISOString() : null);
                setRounds(prev =>
                    prev.map(r => (r.id === id ? { ...r, roundName: name.trim(), endDate: endDate || null } : r))
                );
                setEditModal(null);
                success('บันทึกข้อมูลรอบเรียบร้อยแล้ว');
                router.refresh();
            } catch (err: any) {
                error(err?.message || 'ไม่สามารถแก้ไขรอบได้');
            }
        });
    };

    const handleDeleteConfirmed = () => {
        if (!deleteConfirm.id) return;
        const targetId = deleteConfirm.id;
        setDeleteConfirm({ isOpen: false });

        startTransition(async () => {
            const result = await deleteRound(targetId);
            if (result.error) {
                error(result.error);
            } else {
                setRounds(prev => prev.filter(r => r.id !== targetId));
                success('ลบรอบเรียบร้อยแล้ว');
                router.refresh();
            }
        });
    };

    return (
        <div className="container py-4" style={{ maxWidth: '960px' }}>
            <div className="mb-4">
                <h1 className="h3 fw-bold mb-1">จัดการรอบการสั่งซื้อ</h1>
                <p className="text-muted small mb-0">สร้างรอบใหม่ เปิด/ปิดรับออเดอร์ และกำหนดเวลาปิดรับอัตโนมัติ</p>
            </div>

            {/* Create Form */}
            <form onSubmit={handleCreate} className="card border shadow-sm p-3 mb-4" style={{ borderRadius: '12px' }}>
                <div className="row g-2 align-items-end">
                    <div className="col-md-5">
                        <label className="form-label small fw-semibold text-muted">ชื่อรอบใหม่</label>
                        <input
                            type="text"
                            className="form-control"
                            value={newRoundName}
                            onChange={(e) => setNewRoundName(e.target.value)}
                            placeholder="เช่น รอบที่ 1/2569 (ธ.ค.)"
                            disabled={isPending}
                            required
                        />
                    </div>
                    <div className="col-md-5">
                        <label className="form-label small fw-semibold text-muted">ปิดรับอัตโนมัติ (ไม่บังคับ)</label>
                        <input
                            type="datetime-local"
                            className="form-control"
                            value={newRoundEndDate}
                            onChange={(e) => setNewRoundEndDate(e.target.value)}
                            disabled={isPending}
                        />
                    </div>
                    <div className="col-md-2">
                        <button type="submit" disabled={isPending} className="btn btn-primary w-100 fw-semibold">
                            <i className="bi bi-plus-lg me-1"></i>สร้างรอบ
                        </button>
                    </div>
                </div>
            </form>

            {/* List */}
            <div className="card border shadow-sm" style={{ borderRadius: '12px', overflow: 'hidden' }}>
                <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
                    <span className="fw-bold small">รายการรอบสั่งซื้อทั้งหมด ({rounds.length} รอบ)</span>
                    {totalPages > 1 && <span className="small text-muted">หน้า {currentPage}/{totalPages}</span>}
                </div>
                <div className="list-group list-group-flush">
                    {paginatedRounds.length === 0 ? (
                        <div className="p-5 text-center text-muted">ยังไม่มีรอบการสั่งซื้อ</div>
                    ) : (
                        paginatedRounds.map(round => (
                            <div key={round.id} className="list-group-item p-3 d-flex justify-content-between align-items-center flex-wrap gap-3">
                                <div>
                                    <div className="d-flex align-items-center gap-2 flex-wrap">
                                        <span className="fw-bold text-dark">{round.roundName}</span>
                                        {round.isAcceptingOrders ? (
                                            <span className="badge bg-success">กำลังเปิดรับออเดอร์</span>
                                        ) : round.isActive ? (
                                            <span className="badge bg-secondary">รอบปัจจุบัน (ปิดรับ)</span>
                                        ) : (
                                            <span className="badge bg-light text-muted border">ปิดแล้ว</span>
                                        )}
                                    </div>
                                    <div className="small text-muted mt-1">
                                        สร้างเมื่อ: {new Date(round.createdAt).toLocaleDateString('th-TH', { dateStyle: 'medium' })}
                                        {round.endDate && (
                                            <span className="ms-2">
                                                · ปิดรับอัตโนมัติ: {new Date(round.endDate).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })} น.
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="d-flex align-items-center gap-2 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => handleToggle(round.id, round.isAcceptingOrders)}
                                        disabled={isPending}
                                        className={`btn btn-sm ${round.isAcceptingOrders ? 'btn-warning text-dark' : 'btn-success'}`}
                                    >
                                        <i className={`bi ${round.isAcceptingOrders ? 'bi-pause-circle' : 'bi-play-circle'} me-1`}></i>
                                        {round.isAcceptingOrders ? 'ปิดรับออเดอร์' : 'เปิดรับออเดอร์'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEditModal({
                                            id: round.id,
                                            name: round.roundName,
                                            endDate: toLocalDatetimeValue(round.endDate),
                                        })}
                                        disabled={isPending}
                                        className="btn btn-sm btn-outline-primary"
                                        title="แก้ไขชื่อและเวลาปิดรับ"
                                    >
                                        <i className="bi bi-pencil me-1"></i>แก้ไข
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNewRoundName(`${round.roundName} (ใหม่)`)}
                                        disabled={isPending}
                                        className="btn btn-sm btn-outline-secondary"
                                        title="ใช้ชื่อนี้เป็นต้นแบบสร้างรอบใหม่"
                                    >
                                        <i className="bi bi-copy"></i>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeleteConfirm({ isOpen: true, id: round.id, roundName: round.roundName })}
                                        disabled={isPending}
                                        className="btn btn-sm btn-outline-danger"
                                        title="ลบรอบ"
                                    >
                                        <i className="bi bi-trash"></i>
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {totalPages > 1 && (
                <div className="d-flex justify-content-center gap-2 mt-3">
                    <button className="btn btn-sm btn-outline-secondary" disabled={currentPage <= 1} onClick={() => setCurrentPage(p => p - 1)}>ก่อนหน้า</button>
                    <button className="btn btn-sm btn-outline-secondary" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)}>ถัดไป</button>
                </div>
            )}

            {/* Edit Modal */}
            {editModal && (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-50" style={{ zIndex: 1050 }} onClick={() => setEditModal(null)}>
                    <div className="bg-white rounded-3 shadow p-4" style={{ width: '440px', maxWidth: '95%' }} onClick={e => e.stopPropagation()}>
                        <h5 className="fw-bold mb-3">แก้ไขข้อมูลรอบสั่งซื้อ</h5>
                        <form onSubmit={handleSaveEdit}>
                            <div className="mb-3">
                                <label className="form-label small fw-semibold">ชื่อรอบ</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    value={editModal.name}
                                    onChange={e => setEditModal({ ...editModal, name: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="mb-4">
                                <label className="form-label small fw-semibold">กำหนดเวลาปิดรับอัตโนมัติ (ปล่อยว่างหากไม่กำหนด)</label>
                                <input
                                    type="datetime-local"
                                    className="form-control"
                                    value={editModal.endDate}
                                    onChange={e => setEditModal({ ...editModal, endDate: e.target.value })}
                                />
                                {editModal.endDate && (
                                    <button type="button" className="btn btn-sm btn-link text-danger p-0 mt-1" onClick={() => setEditModal({ ...editModal, endDate: '' })}>
                                        ล้างเวลาปิดรับอัตโนมัติ
                                    </button>
                                )}
                            </div>
                            <div className="d-flex gap-2">
                                <button type="button" className="btn btn-secondary flex-fill" onClick={() => setEditModal(null)}>ยกเลิก</button>
                                <button type="submit" className="btn btn-primary flex-fill fw-bold" disabled={isPending}>บันทึก</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={deleteConfirm.isOpen}
                title="ลบรอบการสั่งซื้อ"
                message="หากรอบนี้มีคำสั่งซื้ออยู่จะไม่สามารถลบได้ คุณแน่ใจว่าต้องการลบหรือไม่?"
                itemName={deleteConfirm.roundName}
                confirmText="ลบ"
                cancelText="ยกเลิก"
                isDangerous={true}
                onConfirm={handleDeleteConfirmed}
                onCancel={() => setDeleteConfirm({ isOpen: false })}
            />
        </div>
    );
}
