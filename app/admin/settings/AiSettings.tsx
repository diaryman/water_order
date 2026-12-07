'use client';

import { useState, useTransition } from 'react';
import { saveAiSettings, testAiSlipVerification, type AiSettings, type AdminAiSettings } from '@/app/admin/actions';
import { useToast } from '@/app/components/ToastProvider';

const GEMINI_MODELS = [
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (เร็ว แม่นยำมาก มี Free Tier) — แนะนำ' },
    { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (โควต้าฟรีสูงที่สุด)' },
    { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
];

export default function AiSettingsForm({ current }: { current: AdminAiSettings }) {
    const { success, error } = useToast();
    const [form, setForm] = useState<AdminAiSettings>(current);
    const [isPending, startTransition] = useTransition();
    const [showKey, setShowKey] = useState(false);

    // Live Slip Tester State
    const [testAmount, setTestAmount] = useState<string>('100');
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState<any>(null);

    const set = (key: keyof AiSettings, value: string | boolean) =>
        setForm(prev => ({ ...prev, [key]: value }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        startTransition(async () => {
            const res = await saveAiSettings(form);
            if (res?.error) {
                error(res.error);
            } else {
                success('บันทึกการตั้งค่าระบบตรวจสลิปเรียบร้อยแล้ว');
                setForm(prev => ({
                    ...prev,
                    geminiApiKey: '',
                    visionApiKey: '',
                    geminiKeyConfigured: Boolean(prev.geminiApiKey || prev.geminiKeyConfigured),
                    visionKeyConfigured: Boolean(prev.visionApiKey || prev.visionKeyConfigured),
                }));
            }
        });
    };

    const handleTestSlip = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setTesting(true);
        setTestResult(null);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await testAiSlipVerification(fd, Number(testAmount) || 0);
            setTestResult(res);
            if (res.success) {
                success('ทดสอบอ่านสลิปเสร็จสิ้น');
            } else {
                error(res.error || 'ทดสอบไม่สำเร็จ');
            }
        } catch (err: any) {
            error(err?.message || 'เกิดข้อผิดพลาดในการทดสอบ');
        } finally {
            e.target.value = '';
            setTesting(false);
        }
    };

    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-cpu me-2 text-primary"></i>
                ระบบตรวจสอบสลิปอัตโนมัติ (ฟรี &amp; Hybrid QR)
            </h2>
            <p className="text-muted mb-4 small">
                ระบบจะอ่าน <strong>BOT Mini QR Code ท้ายสลิป</strong> ในเครื่องฟรีก่อนเสมอเพื่อระบุธนาคารและป้องกันสลิปซ้ำ จากนั้นส่งวิเคราะห์รายละเอียดด้วย AI ฟรีที่คุณเลือก
            </p>

            {/* Built-in Free Anti-Duplicate Banner */}
            <div className="alert alert-light border d-flex align-items-start gap-2 small mb-4">
                <i className="bi bi-qr-code-scan text-primary fs-5 mt-1"></i>
                <div>
                    <div className="fw-bold text-dark">ตัวอ่าน BOT QR Code ในเครื่อง (เปิดใช้งานอัตโนมัติ · ฟรี 100%)</div>
                    <div className="text-muted">
                        ถอดรหัส <code>transRef</code> และรหัสธนาคารจาก QR ท้ายสลิปโดยตรง ทำให้ป้องกันการนำสลิปเดิมมาวนใช้ซ้ำได้ แม้ผู้ใช้จะแคปหน้าจอหรือครอปรูปใหม่ก็ตาม
                    </div>
                </div>
            </div>

            <form onSubmit={handleSubmit}>
                {/* Slip Verify Toggle */}
                <div className="card border shadow-sm rounded-3 mb-4">
                    <div className="card-body p-4 d-flex align-items-center justify-content-between gap-3">
                        <div>
                            <h6 className="fw-bold mb-1">
                                <i className={`bi ${form.slipVerifyEnabled ? 'bi-shield-check text-success' : 'bi-shield-x text-secondary'} me-2`}></i>
                                เปิดใช้งาน AI ตรวจยอดและชื่อผู้รับอัตโนมัติ
                            </h6>
                            <p className="text-muted small mb-0">
                                {form.slipVerifyEnabled
                                    ? 'เปิดอยู่ — สลิปที่ยอดและชื่อผู้รับตรงจะอนุมัติเป็น "ชำระแล้ว" อัตโนมัติ (หากไม่ตรงจะส่งให้แอดมินตรวจ)'
                                    : 'ปิดอยู่ — ระบบยังคงกันสลิปซ้ำด้วย QR ให้ แต่ให้แอดมินเป็นผู้กดอนุมัติเองทุกใบ'}
                            </p>
                        </div>
                        <div className="form-check form-switch mb-0">
                            <input
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                id="slipVerifyToggle"
                                style={{ width: '3rem', height: '1.5rem', cursor: 'pointer' }}
                                checked={form.slipVerifyEnabled}
                                onChange={e => set('slipVerifyEnabled', e.target.checked)}
                            />
                        </div>
                    </div>
                </div>

                {/* Free Provider Selection */}
                <div className={`card border shadow-sm rounded-3 mb-4 ${!form.slipVerifyEnabled ? 'opacity-50 pe-none' : ''}`}>
                    <div className="card-body p-4">
                        <h6 className="fw-bold mb-3">เลือก AI Provider (ไม่มีค่า AWS Bedrock)</h6>
                        <div className="row g-3">
                            {[
                                {
                                    id: 'gemini',
                                    label: 'Google Gemini Vision (แนะนำ)',
                                    desc: 'ฟรีผ่าน Google AI Studio Free Tier · อ่านภาษาไทยและแยกผู้โอน/ผู้รับแม่นยำมาก',
                                    badge: 'ฟรี · แนะนำ',
                                    icon: 'bi-stars',
                                },
                                {
                                    id: 'openai_compat',
                                    label: 'Ollama / Free Vision API',
                                    desc: 'รันฟรีบนเซิร์ฟเวอร์ของคุณ (เช่น 10.10.10.75:11434) หรือ Groq / OpenRouter Free',
                                    badge: 'ฟรี · ภายในองค์กร',
                                    icon: 'bi-hdd-network',
                                },
                                {
                                    id: 'typhoon',
                                    label: 'Typhoon OCR + Pathumma',
                                    desc: 'ระบบเดิม (ต้องมี TYPHOON_API_KEY ใน .env ของเซิร์ฟเวอร์)',
                                    badge: 'สำรอง',
                                    icon: 'bi-lightning',
                                },
                            ].map(opt => {
                                const selected = form.aiProvider === opt.id;
                                return (
                                    <div key={opt.id} className="col-md-4">
                                        <div
                                            className={`p-3 rounded-3 border h-100 ${selected ? 'border-primary bg-primary bg-opacity-10' : 'bg-white'}`}
                                            style={{ cursor: 'pointer' }}
                                            onClick={() => set('aiProvider', opt.id as AiSettings['aiProvider'])}
                                        >
                                            <div className="d-flex align-items-center justify-content-between mb-1">
                                                <i className={`bi ${opt.icon} text-primary`}></i>
                                                <span className={`badge ${selected ? 'bg-primary' : 'bg-light text-dark border'}`} style={{ fontSize: '0.68rem' }}>
                                                    {selected ? 'กำลังเลือก' : opt.badge}
                                                </span>
                                            </div>
                                            <div className="fw-bold small mb-1">{opt.label}</div>
                                            <div className="text-muted" style={{ fontSize: '0.76rem' }}>{opt.desc}</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Gemini Config */}
                        {form.aiProvider === 'gemini' && (
                            <div className="mt-4 pt-3 border-top">
                                <div className="row g-3">
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">Gemini API Key (รับฟรีที่ Google AI Studio)</label>
                                        <div className="input-group input-group-sm">
                                            <input
                                                type={showKey ? 'text' : 'password'}
                                                className="form-control font-monospace"
                                                value={form.geminiApiKey}
                                                onChange={e => set('geminiApiKey', e.target.value)}
                                                placeholder={form.geminiKeyConfigured ? 'ตั้งค่าไว้แล้ว — เว้นว่างเพื่อใช้คีย์เดิม' : 'AIza...'}
                                                autoComplete="new-password"
                                            />
                                            <button type="button" className="btn btn-outline-secondary" onClick={() => setShowKey(v => !v)}>
                                                <i className={`bi ${showKey ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                                            </button>
                                        </div>
                                        <div className="form-text small">
                                            สร้างคีย์ฟรีได้ที่ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>
                                            {form.geminiKeyConfigured && <span className="text-success ms-2">✓ บันทึกคีย์ไว้แล้ว</span>}
                                        </div>
                                    </div>
                                    <div className="col-md-6">
                                        <label className="form-label small fw-semibold">โมเดล Gemini</label>
                                        <select
                                            className="form-select form-select-sm"
                                            value={form.geminiModel}
                                            onChange={e => set('geminiModel', e.target.value)}
                                        >
                                            {GEMINI_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Ollama / OpenAI-Compatible Config */}
                        {form.aiProvider === 'openai_compat' && (
                            <div className="mt-4 pt-3 border-top">
                                <div className="d-flex flex-wrap gap-2 mb-3">
                                    <span className="small text-muted align-self-center">ค่าสำเร็จรูป:</span>
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-secondary"
                                        onClick={() => {
                                            set('visionBaseUrl', 'http://10.10.10.75:11434/v1');
                                            set('visionModelId', 'qwen2.5vl:7b');
                                        }}
                                    >
                                        Ollama Server (10.10.10.75)
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-secondary"
                                        onClick={() => {
                                            set('visionBaseUrl', 'https://api.groq.com/openai/v1');
                                            set('visionModelId', 'meta-llama/llama-4-scout-17b-16e-instruct');
                                        }}
                                    >
                                        Groq Free Tier
                                    </button>
                                </div>
                                <div className="row g-3">
                                    <div className="col-md-5">
                                        <label className="form-label small fw-semibold">Endpoint Base URL</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm font-monospace"
                                            value={form.visionBaseUrl}
                                            onChange={e => set('visionBaseUrl', e.target.value)}
                                            placeholder="http://10.10.10.75:11434/v1"
                                        />
                                    </div>
                                    <div className="col-md-4">
                                        <label className="form-label small fw-semibold">Model ID (ต้องรองรับ Vision)</label>
                                        <input
                                            type="text"
                                            className="form-control form-control-sm font-monospace"
                                            value={form.visionModelId}
                                            onChange={e => set('visionModelId', e.target.value)}
                                            placeholder="qwen2.5vl:7b"
                                        />
                                    </div>
                                    <div className="col-md-3">
                                        <label className="form-label small fw-semibold">API Key (ถ้ามี)</label>
                                        <input
                                            type={showKey ? 'text' : 'password'}
                                            className="form-control form-control-sm font-monospace"
                                            value={form.visionApiKey}
                                            onChange={e => set('visionApiKey', e.target.value)}
                                            placeholder={form.visionKeyConfigured ? 'ตั้งไว้แล้ว' : 'Ollama ไม่ต้องใส่'}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {form.aiProvider === 'typhoon' && (
                            <div className="mt-4 pt-3 border-top">
                                <div className="alert alert-success d-flex align-items-center gap-2 mb-0">
                                    <i className="bi bi-check-circle-fill"></i>
                                    <span>Typhoon API เชื่อมต่อผ่าน server environment แล้ว {current.typhoonConfigured ? 'และพร้อมใช้งาน' : 'แต่ยังไม่พบคีย์'}</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Recipient Verification */}
                <div className="card border shadow-sm rounded-3 mb-4">
                    <div className="card-body p-4">
                        <h6 className="fw-bold mb-3"><i className="bi bi-person-check me-2 text-success"></i>ข้อมูลบัญชีผู้รับ (สำหรับเทียบความถูกต้องบนสลิป)</h6>
                        <div className="row g-3">
                            <div className="col-md-8">
                                <label className="form-label small fw-semibold">ชื่อ-นามสกุลผู้รับเงิน</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    value={form.recipientName}
                                    onChange={e => set('recipientName', e.target.value)}
                                    placeholder="เช่น ฑีภากรณ์ สำเภา"
                                    required
                                />
                                <div className="form-text small">ระบบจะตัดคำนำหน้าออกและเทียบทั้งชื่อและนามสกุลอย่างเข้มงวด</div>
                            </div>
                            <div className="col-md-4">
                                <label className="form-label small fw-semibold">เลขท้ายบัญชี / พร้อมเพย์ (4 หลัก)</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    value={form.recipientAccountSuffix}
                                    onChange={e => set('recipientAccountSuffix', e.target.value.replace(/\D/g, '').slice(0, 4))}
                                    placeholder="เช่น 1991"
                                    maxLength={4}
                                    required
                                />
                                <div className="form-text small">เลข 4 ตัวท้ายของบัญชีที่รับโอน</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="d-flex justify-content-end mb-4">
                    <button type="submit" className="btn btn-primary px-4 fw-semibold" disabled={isPending}>
                        {isPending ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า AI'}
                    </button>
                </div>
            </form>

            {/* Live Slip Tester */}
            <div className="card border shadow-sm rounded-3 bg-light">
                <div className="card-body p-4">
                    <h6 className="fw-bold mb-1"><i className="bi bi-vial me-2 text-primary"></i>ทดสอบตรวจสลิปจริง (Live Test)</h6>
                    <p className="text-muted small mb-3">บันทึกการตั้งค่าด้านบนก่อน แล้วอัปโหลดรูปสลิปตัวอย่างเพื่อดูผลถอดรหัส QR และ AI ได้ทันที (ไม่บันทึกไฟล์ลงระบบ)</p>
                    <div className="row g-2 align-items-end">
                        <div className="col-md-4">
                            <label className="form-label small fw-semibold">ยอดเงินที่คาดหวัง (บาท)</label>
                            <input
                                type="number"
                                className="form-control form-control-sm"
                                value={testAmount}
                                onChange={e => setTestAmount(e.target.value)}
                            />
                        </div>
                        <div className="col-md-8">
                            <label className="form-label small fw-semibold">เลือกรูปสลิปเพื่อทดสอบ</label>
                            <input
                                type="file"
                                className="form-control form-control-sm"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handleTestSlip}
                                disabled={testing}
                            />
                        </div>
                    </div>

                    {testing && (
                        <div className="mt-3 small text-muted">
                            <span className="spinner-border spinner-border-sm me-2"></span>กำลังถอดรหัส QR และวิเคราะห์รูปสลิป...
                        </div>
                    )}

                    {testResult && (
                        <div className="mt-3 bg-white border rounded-3 p-3 small">
                            <div className="fw-bold mb-2">ผลการตรวจสอบ:</div>
                            <div className="mb-2">
                                <strong>1. BOT QR Code:</strong>{' '}
                                {testResult.qrInfo?.isBotSlipQr ? (
                                    <span className="text-success">
                                        พบ QR มาตรฐานธนาคาร · {testResult.qrInfo.sendingBankName} · Ref: <code>{testResult.qrInfo.transRef}</code>
                                    </span>
                                ) : (
                                    <span className="text-warning">ไม่พบ BOT Slip QR ในรูปนี้</span>
                                )}
                            </div>
                            {testResult.analysis ? (
                                <pre className="bg-light p-2 rounded border mb-0" style={{ fontSize: '0.75rem', whiteSpace: 'pre-wrap' }}>
                                    {JSON.stringify(testResult.analysis, null, 2)}
                                </pre>
                            ) : (
                                <div className="text-danger">AI ไม่สามารถอ่านรูปได้ (ตรวจสอบ API Key / Endpoint / Model อีกครั้ง)</div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
