'use client';

import { useState, useTransition } from 'react';
import { saveOrgSettings, type OrgSettings } from '@/app/admin/actions';
import { useToast } from '@/app/components/ToastProvider';

export default function OrgSettingsForm({ current }: { current: OrgSettings }) {
    const { success, error } = useToast();
    const [form, setForm] = useState<OrgSettings>(current);
    const [isPending, startTransition] = useTransition();

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        startTransition(async () => {
            const res = await saveOrgSettings(form);
            if (res?.error) {
                error(res.error);
            } else {
                success('บันทึกข้อมูลองค์กรและจุดรับสินค้าเรียบร้อยแล้ว');
            }
        });
    };

    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-building me-2 text-primary"></i>ข้อมูลหน่วยงานและจุดรับสินค้า
            </h2>
            <p className="text-muted small mb-4">กำหนดชื่อหน่วยงาน ข้อความรอง และรายละเอียดจุดรับน้ำดื่มที่แสดงบนหน้าเว็บไซต์</p>

            <form onSubmit={handleSubmit} className="card p-4 border rounded-3 shadow-sm bg-white">
                <div className="mb-3">
                    <label className="form-label small fw-bold text-secondary">ชื่อหน่วยงาน / สวัสดิการ *</label>
                    <input
                        type="text"
                        className="form-control"
                        value={form.orgName}
                        onChange={e => setForm({ ...form, orgName: e.target.value })}
                        required
                    />
                </div>
                <div className="mb-3">
                    <label className="form-label small fw-bold text-secondary">สังกัด / ชื่อรอง</label>
                    <input
                        type="text"
                        className="form-control"
                        value={form.orgSubtitle}
                        onChange={e => setForm({ ...form, orgSubtitle: e.target.value })}
                    />
                </div>
                <div className="mb-3">
                    <label className="form-label small fw-bold text-secondary">จุดรับสวัสดิการน้ำดื่ม</label>
                    <input
                        type="text"
                        className="form-control"
                        value={form.pickupLocation}
                        onChange={e => setForm({ ...form, pickupLocation: e.target.value })}
                    />
                </div>
                <div className="mb-4">
                    <label className="form-label small fw-bold text-secondary">หมายเหตุเพิ่มเติม</label>
                    <textarea
                        className="form-control"
                        rows={2}
                        value={form.pickupNote}
                        onChange={e => setForm({ ...form, pickupNote: e.target.value })}
                    />
                </div>
                <div className="d-flex justify-content-end">
                    <button type="submit" disabled={isPending} className="btn btn-primary px-4 fw-semibold">
                        {isPending ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                    </button>
                </div>
            </form>
        </div>
    );
}
