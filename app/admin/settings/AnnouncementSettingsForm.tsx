'use client';

import { useState, useTransition } from 'react';
import {
    saveAnnouncementSettings,
    type AnnouncementSettings,
} from '@/app/admin/actions';
import PublicAnnouncementBanner from '@/app/components/PublicAnnouncementBanner';
import { useToast } from '@/app/components/ToastProvider';

export default function AnnouncementSettingsForm({
    current,
}: {
    current: AnnouncementSettings;
}) {
    const { success, error } = useToast();
    const [form, setForm] = useState<AnnouncementSettings>(current);
    const [isPending, startTransition] = useTransition();

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        startTransition(async () => {
            try {
                const result = await saveAnnouncementSettings(form);
                if (result?.error) {
                    error(result.error);
                } else {
                    success('บันทึกประกาศเรียบร้อยแล้ว');
                }
            } catch {
                error('บันทึกประกาศไม่สำเร็จ กรุณาลองใหม่');
            }
        });
    }

    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-megaphone me-2 text-primary"></i>ประกาศหน้าเว็บไซต์
            </h2>
            <p className="text-muted small mb-4">
                แสดงเป็นแถบด้านบนของหน้าหลัก หน้าสั่งซื้อ และหน้าออเดอร์ของฉัน โดยไม่รบกวนผู้ใช้ด้วย popup
            </p>

            <form onSubmit={handleSubmit} className="card p-4 border rounded-3 shadow-sm bg-white">
                <div className="form-check form-switch mb-4">
                    <input
                        id="announcementEnabled"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={form.enabled}
                        onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
                    />
                    <label className="form-check-label fw-semibold" htmlFor="announcementEnabled">
                        เปิดแสดงประกาศ
                    </label>
                </div>

                <div className="mb-3">
                    <label className="form-label small fw-bold text-secondary" htmlFor="announcementTitle">หัวข้อ</label>
                    <input
                        id="announcementTitle"
                        type="text"
                        className="form-control"
                        maxLength={80}
                        value={form.title}
                        onChange={(event) => setForm({ ...form, title: event.target.value })}
                    />
                    <div className="form-text">ไม่เกิน 80 ตัวอักษร</div>
                </div>

                <div className="mb-4">
                    <label className="form-label small fw-bold text-secondary" htmlFor="announcementMessage">ข้อความประกาศ</label>
                    <textarea
                        id="announcementMessage"
                        className="form-control"
                        rows={5}
                        maxLength={1000}
                        required={form.enabled}
                        value={form.message}
                        onChange={(event) => setForm({ ...form, message: event.target.value })}
                    />
                    <div className="form-text text-end">{form.message.length}/1,000 ตัวอักษร</div>
                </div>

                <div className="mb-4">
                    <div className="small fw-bold text-secondary mb-2">ตัวอย่างการแสดงผล</div>
                    {form.enabled && form.message.trim() ? (
                        <PublicAnnouncementBanner announcement={form} />
                    ) : (
                        <div className="alert alert-light border mb-0 small text-muted">
                            {form.enabled ? 'กรอกข้อความเพื่อดูตัวอย่างประกาศ' : 'ปิดประกาศอยู่'}
                        </div>
                    )}
                </div>

                <div className="d-flex justify-content-end">
                    <button type="submit" disabled={isPending} className="btn btn-primary px-4 fw-semibold">
                        {isPending ? 'กำลังบันทึก...' : 'บันทึกประกาศ'}
                    </button>
                </div>
            </form>
        </div>
    );
}
