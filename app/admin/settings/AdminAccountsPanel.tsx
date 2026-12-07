'use client';

import { useState, useTransition } from 'react';
import { createAdminAccount, changeAdminPassword, deleteAdminAccount } from '@/app/admin/actions';
import { useToast } from '@/app/components/ToastProvider';
import { ConfirmModal } from '@/app/components/ConfirmModal';

type AdminRow = {
    id: number;
    username: string;
    createdAt: Date | string;
};

export default function AdminAccountsPanel({
    initialAdmins,
    currentAdminId,
}: {
    initialAdmins: AdminRow[];
    currentAdminId: number | null;
}) {
    const { success, error } = useToast();
    const [admins, setAdmins] = useState<AdminRow[]>(initialAdmins);
    const [isPending, startTransition] = useTransition();

    const [newUsername, setNewUsername] = useState('');
    const [newPassword, setNewPassword] = useState('');

    const [passwordModal, setPasswordModal] = useState<{ id: number; username: string } | null>(null);
    const [changedPassword, setChangedPassword] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<AdminRow | null>(null);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        startTransition(async () => {
            const res = await createAdminAccount(newUsername, newPassword);
            if (res.error) {
                error(res.error);
            } else {
                success(`เพิ่มผู้ดูแล "${newUsername}" สำเร็จ`);
                setAdmins(prev => [...prev, { id: Date.now(), username: newUsername.trim(), createdAt: new Date() }]);
                setNewUsername('');
                setNewPassword('');
            }
        });
    };

    const handlePasswordSave = (e: React.FormEvent) => {
        e.preventDefault();
        if (!passwordModal) return;
        const target = passwordModal;
        startTransition(async () => {
            const res = await changeAdminPassword(target.id, changedPassword);
            if (res.error) {
                error(res.error);
            } else {
                success(`เปลี่ยนรหัสผ่านของ "${target.username}" เรียบร้อยแล้ว`);
                setPasswordModal(null);
                setChangedPassword('');
            }
        });
    };

    const handleDeleteConfirmed = () => {
        if (!deleteTarget) return;
        const target = deleteTarget;
        setDeleteTarget(null);
        startTransition(async () => {
            const res = await deleteAdminAccount(target.id);
            if (res.error) {
                error(res.error);
            } else {
                setAdmins(prev => prev.filter(a => a.id !== target.id));
                success(`ลบบัญชี "${target.username}" แล้ว`);
            }
        });
    };

    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-shield-lock me-2 text-primary"></i>จัดการบัญชีผู้ดูแลระบบ
            </h2>
            <p className="text-muted small mb-4">เพิ่มผู้ดูแล เปลี่ยนรหัสผ่าน และจัดการสิทธิ์การเข้าถึงระบบ</p>

            {/* Create New Admin */}
            <form onSubmit={handleCreate} className="card p-4 border rounded-3 shadow-sm bg-white mb-4">
                <h6 className="fw-bold mb-3">เพิ่มผู้ดูแลระบบใหม่</h6>
                <div className="row g-2 align-items-end">
                    <div className="col-md-5">
                        <label className="form-label small fw-semibold text-secondary">ชื่อผู้ใช้ (Username)</label>
                        <input
                            type="text"
                            className="form-control"
                            placeholder="อย่างน้อย 3 ตัวอักษร"
                            value={newUsername}
                            onChange={e => setNewUsername(e.target.value)}
                            required
                            minLength={3}
                        />
                    </div>
                    <div className="col-md-5">
                        <label className="form-label small fw-semibold text-secondary">รหัสผ่าน</label>
                        <input
                            type="password"
                            className="form-control"
                            placeholder="อย่างน้อย 6 ตัวอักษร"
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            required
                            minLength={6}
                        />
                    </div>
                    <div className="col-md-2">
                        <button type="submit" className="btn btn-primary w-100 fw-semibold" disabled={isPending}>
                            เพิ่มบัญชี
                        </button>
                    </div>
                </div>
            </form>

            {/* Admin List */}
            <div className="card border rounded-3 shadow-sm bg-white overflow-hidden">
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0 small">
                        <thead className="table-light">
                            <tr>
                                <th className="ps-4">ชื่อผู้ใช้</th>
                                <th>วันที่สร้าง</th>
                                <th className="text-end pe-4">จัดการ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {admins.map(a => (
                                <tr key={a.id}>
                                    <td className="ps-4 fw-bold">
                                        {a.username}
                                        {a.id === currentAdminId && (
                                            <span className="badge bg-primary bg-opacity-10 text-primary ms-2">บัญชีปัจจุบัน</span>
                                        )}
                                    </td>
                                    <td className="text-muted">
                                        {new Date(a.createdAt).toLocaleDateString('th-TH', { dateStyle: 'medium' })}
                                    </td>
                                    <td className="text-end pe-4">
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-primary me-1"
                                            onClick={() => { setPasswordModal({ id: a.id, username: a.username }); setChangedPassword(''); }}
                                        >
                                            <i className="bi bi-key me-1"></i>เปลี่ยนรหัสผ่าน
                                        </button>
                                        {a.id !== currentAdminId && admins.length > 1 && (
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-danger"
                                                onClick={() => setDeleteTarget(a)}
                                            >
                                                <i className="bi bi-trash"></i>
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {passwordModal && (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-50" style={{ zIndex: 1050 }} onClick={() => setPasswordModal(null)}>
                    <div className="bg-white rounded-3 shadow p-4" style={{ width: '400px', maxWidth: '95%' }} onClick={e => e.stopPropagation()}>
                        <h6 className="fw-bold mb-3">เปลี่ยนรหัสผ่าน: {passwordModal.username}</h6>
                        <form onSubmit={handlePasswordSave}>
                            <div className="mb-3">
                                <label className="form-label small fw-semibold">รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</label>
                                <input
                                    type="password"
                                    className="form-control"
                                    value={changedPassword}
                                    onChange={e => setChangedPassword(e.target.value)}
                                    required
                                    minLength={6}
                                    autoFocus
                                />
                            </div>
                            <div className="d-flex gap-2">
                                <button type="button" className="btn btn-secondary flex-fill" onClick={() => setPasswordModal(null)}>ยกเลิก</button>
                                <button type="submit" className="btn btn-primary flex-fill fw-bold" disabled={isPending}>บันทึก</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={!!deleteTarget}
                title="ลบบัญชีผู้ดูแลระบบ"
                message={`คุณต้องการลบบัญชีผู้ดูแล "${deleteTarget?.username}" ใช่หรือไม่?`}
                confirmText="ลบบัญชี"
                cancelText="ยกเลิก"
                isDangerous={true}
                onConfirm={handleDeleteConfirmed}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
}
