'use client';

import { useState, useTransition } from 'react';
import { savePromptPaySettings } from '@/app/admin/actions';

export default function PromptPaySettingsForm({ current }: { current: { promptpayId: string; accountName: string } }) {
    const [promptpayId, setPromptpayId] = useState(current.promptpayId || '');
    const [accountName, setAccountName] = useState(current.accountName || '');
    const [promptPayConfigured, setPromptPayConfigured] = useState(Boolean(current.promptpayId));
    const [isPending, startTransition] = useTransition();
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setMsg(null);
        startTransition(async () => {
            const res = await savePromptPaySettings({ promptpayId, accountName });
            if (res?.error) {
                setMsg({ type: 'error', text: res.error });
            } else {
                setPromptPayConfigured(true);
                setMsg({ type: 'success', text: '✅ บันทึกการตั้งค่า PromptPay เรียบร้อยแล้ว' });
            }
        });
    };

    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-qr-code-scan me-2 text-primary"></i>
                ตั้งค่าบัญชีรับเงิน (PromptPay Dynamic QR)
            </h2>
            <p className="text-muted mb-4 small">
                กำหนดหมายเลขพร้อมเพย์และชื่อบัญชีสำหรับสร้าง QR Code ชำระเงินอัตโนมัติของระบบ
            </p>

            {!promptPayConfigured && (
                <div className="alert alert-warning small" role="status">
                    ยังไม่ได้ตั้งค่าบัญชี PromptPay ระบบจึงไม่แสดง QR จนกว่าจะบันทึกข้อมูลบัญชีรับเงินจริง
                </div>
            )}

            {msg && (
                <div className={`alert border-0 py-2 px-3 rounded-3 mb-4 small ${msg.type === 'success' ? 'alert-success' : 'alert-danger'}`}>
                    {msg.text}
                </div>
            )}

            <form onSubmit={handleSubmit} className="card p-4 border rounded-3 shadow-sm bg-white">
                <div className="mb-3">
                    <label className="form-label fw-bold small text-secondary">
                        หมายเลขพร้อมเพย์ (เลขบัตร ปชช. 13 หลัก หรือ เบอร์โทรศัพท์ 10 หลัก) <span className="text-danger">*</span>
                    </label>
                    <input
                        type="text"
                        className="form-control"
                        placeholder="กรอกหมายเลขพร้อมเพย์ของหน่วยงาน"
                        value={promptpayId}
                        onChange={e => setPromptpayId(e.target.value)}
                        required
                    />
                    <div className="form-text small text-muted">
                        กรอกเฉพาะตัวเลข ไม่ต้องใส่ขีด (-) ระบบจะนำไปสร้าง QR Code ตามมาตรฐาน EMVCo / Thai QR
                    </div>
                </div>

                <div className="mb-4">
                    <label className="form-label fw-bold small text-secondary">
                        ชื่อบัญชีผู้รับเงิน <span className="text-danger">*</span>
                    </label>
                    <input
                        type="text"
                        className="form-control"
                        placeholder="กรอกชื่อบัญชีผู้รับเงินจริง"
                        value={accountName}
                        onChange={e => setAccountName(e.target.value)}
                        required
                    />
                    <div className="form-text small text-muted">
                        ชื่อนี้จะแสดงบนการ์ด PromptPay และหน้าชำระเงินเพื่อให้ผู้สั่งซื้อตรวจสอบก่อนโอน
                    </div>
                </div>

                <div className="d-flex justify-content-end">
                    <button
                        type="submit"
                        disabled={isPending}
                        className="btn btn-primary px-4 fw-semibold"
                        style={{ minWidth: 140 }}
                    >
                        {isPending ? (
                            <>
                                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                กำลังบันทึก...
                            </>
                        ) : (
                            <>
                                <i className="bi bi-save me-1"></i> บันทึกการตั้งค่า
                            </>
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
}
