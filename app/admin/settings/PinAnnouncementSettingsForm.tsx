'use client';

import { useEffect, useState, useTransition } from 'react';
import {
    savePinAnnouncementSettings,
    saveMemberPinEnabled,
    type PinAnnouncementSettings,
} from '@/app/admin/actions';
import { getMemberPinEnabled } from '@/app/member-auth-actions';
import { useToast } from '@/app/components/ToastProvider';

export default function PinAnnouncementSettingsForm({ current }: { current: PinAnnouncementSettings }) {
    const [pinEnabled, setPinEnabled] = useState<boolean | null>(null);
    useEffect(() => { getMemberPinEnabled().then(setPinEnabled).catch(() => error('โหลดสถานะ PIN ไม่สำเร็จ กรุณารีเฟรชหน้า')); }, []);
    const { success, error } = useToast();
    const [form, setForm] = useState<PinAnnouncementSettings>(current);
    const [isPending, startTransition] = useTransition();

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        startTransition(async () => {
            try {
                const result = await savePinAnnouncementSettings(form);
                if (result?.error) error(result.error);
                else success('บันทึกประกาศ PIN เรียบร้อยแล้ว');
            } catch {
                error('บันทึกประกาศ PIN ไม่สำเร็จ กรุณาลองใหม่');
            }
        });
    }

    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-key me-2 text-warning"></i>ประกาศตั้ง PIN สมาชิก
            </h2>
            <p className="text-muted small mb-4">
                แยกจากประกาศทั่วไปเพื่อไม่ให้เขียนทับข้อความเดิม แสดงบนหน้าหลัก หน้าสั่งซื้อ และหน้าออเดอร์
            </p>
            <div className="card p-4 mb-4">
                <h3 className="h5">ระบบ PIN สมาชิก</h3>
                <p className="small text-muted">เมื่อปิด สมาชิกสามารถเลือกชื่อและเข้าใช้งานได้โดยไม่ต้องกรอก PIN เมื่อเปิดอีกครั้งจะต้องยืนยันด้วย PIN</p>
                <label className="form-check form-switch">
                    <input type="checkbox" role="switch" className="form-check-input" checked={pinEnabled === true} disabled={pinEnabled === null || isPending}
                        onChange={(event) => {
                            const enabled = event.target.checked;
                            startTransition(async () => {
                                try {
                                    const result = await saveMemberPinEnabled(enabled);
                                    if (result.error) error(result.error);
                                    else { setPinEnabled(enabled); success('บันทึกระบบ PIN แล้ว'); }
                                } catch { error('บันทึกระบบ PIN ไม่สำเร็จ'); }
                            });
                        }} />
                    เปิดใช้ PIN สมาชิก
                </label>
            </div>
            <form onSubmit={handleSubmit} className="card p-4 border rounded-3 shadow-sm bg-white">
                <div className="form-check form-switch mb-4">
                    <input
                        id="pinAnnouncementEnabled"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={form.enabled}
                        onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
                    />
                    <label className="form-check-label fw-semibold" htmlFor="pinAnnouncementEnabled">
                        เปิดแสดงประกาศ PIN
                    </label>
                </div>
                <div className="mb-3">
                    <label className="form-label small fw-bold text-secondary" htmlFor="pinAnnouncementTitle">หัวข้อ</label>
                    <input
                        id="pinAnnouncementTitle"
                        className="form-control"
                        maxLength={80}
                        value={form.title}
                        onChange={(event) => setForm({ ...form, title: event.target.value })}
                    />
                </div>
                <div className="mb-4">
                    <label className="form-label small fw-bold text-secondary" htmlFor="pinAnnouncementMessage">ข้อความประกาศ</label>
                    <textarea
                        id="pinAnnouncementMessage"
                        className="form-control"
                        rows={5}
                        maxLength={1000}
                        required={form.enabled}
                        value={form.message}
                        onChange={(event) => setForm({ ...form, message: event.target.value })}
                    />
                    <div className="form-text text-end">{form.message.length}/1,000 ตัวอักษร</div>
                </div>
                <div className="alert alert-warning small">
                    ข้อความประกาศช่วยแจ้งสมาชิก แต่การบังคับเปลี่ยน PIN ต้องใช้คำสั่งรีเซ็ต/ออก PIN ตั้งต้นในหน้าจัดการสมาชิก
                    ควรใช้รหัสตั้งต้นเฉพาะบุคคลและไม่ประกาศ PIN ตั้งต้นร่วม
                </div>
                <div className="d-flex justify-content-end">
                    <button type="submit" disabled={isPending} className="btn btn-primary px-4 fw-semibold">
                        {isPending ? 'กำลังบันทึก...' : 'บันทึกประกาศ PIN'}
                    </button>
                </div>
            </form>
        </div>
    );
}
