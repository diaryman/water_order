'use client';

import { useEffect, useState } from 'react';
import {
    changeMemberPinFromSharedDefault,
    loginMember,
    getMemberPinEnabled,
    loginMemberWithoutPin,
    setupMemberPin,
} from '@/app/member-auth-actions';

type AuthenticatedMember = { id: number; name: string; groupId: number };

export default function MemberPinDialog({
    memberId,
    memberName,
    onAuthenticated,
    onClose,
}: {
    memberId: number;
    memberName: string;
    onAuthenticated: (member: AuthenticatedMember) => void;
    onClose: () => void;
}) {
    const [pinEnabled, setPinEnabled] = useState<boolean | null>(null);
    useEffect(() => {
        getMemberPinEnabled().then(setPinEnabled).catch(() => setPinEnabled(true));
    }, []);
    const [mode, setMode] = useState<'login' | 'setup' | 'change'>('login');
    const [pin, setPin] = useState('');
    const [confirmPin, setConfirmPin] = useState('');
    const [setupCode, setSetupCode] = useState('');
    const [initialPin, setInitialPin] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        setSubmitting(true);

        try {
            const result = pinEnabled === false
                ? await loginMemberWithoutPin(memberId)
                : mode === 'login'
                ? await loginMember(memberId, pin)
                : mode === 'setup'
                    ? await setupMemberPin(memberId, setupCode, pin, confirmPin)
                    : await changeMemberPinFromSharedDefault(memberId, initialPin, pin, confirmPin);

            if (!result.success || !result.member) {
                if (mode === 'login' && 'needsPinChange' in result && result.needsPinChange) {
                    setMode('change');
                    setInitialPin(pin);
                    setPin('');
                    setConfirmPin('');
                    setError('');
                    return;
                }
                if (mode === 'login' && 'needsSetup' in result && result.needsSetup) {
                    setMode('setup');
                    setPin('');
                    setConfirmPin('');
                }
                setError(result.error || 'ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่');
                return;
            }

            onAuthenticated(result.member);
            onClose();
        } catch {
            setError('เกิดข้อผิดพลาด กรุณาลองใหม่');
        } finally {
            setSubmitting(false);
        }
    }

    if (pinEnabled !== true) {
        return (
            <div className="modal show d-block" role="dialog" aria-modal="true" aria-label="ยืนยันสมาชิก" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                <div className="modal-dialog modal-dialog-centered"><form className="modal-content p-4" onSubmit={handleSubmit}>
                    <h2 className="fs-5">ยืนยันสมาชิก {memberName}</h2>
                    {error && <p role="alert" className="text-danger">{error}</p>}
                    <div className="d-flex gap-2">
                        <button className="btn btn-primary" disabled={pinEnabled === null || submitting}>{pinEnabled === null ? 'กำลังโหลด...' : 'ยืนยันและดำเนินการต่อ'}</button>
                        <button type="button" className="btn btn-secondary" onClick={onClose}>ยกเลิก</button>
                    </div>
                </form></div>
            </div>
        );
    }

    return (
        <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="memberPinTitle" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content">
                    <div className="modal-header">
                        <div>
                            <h2 id="memberPinTitle" className="modal-title fs-5 fw-bold">
                                {mode === 'login'
                                    ? 'ยืนยันตัวตนสมาชิก'
                                    : mode === 'setup'
                                        ? 'ตั้ง PIN สมาชิก'
                                        : 'เปลี่ยน PIN เริ่มต้น'}
                            </h2>
                            <div className="small text-muted mt-1">{memberName}</div>
                        </div>
                        <button type="button" className="btn-close" onClick={onClose} aria-label="ปิด"></button>
                    </div>
                    <form onSubmit={handleSubmit}>
                        <div className="modal-body">
                            {mode === 'login' ? (
                                <>
                                    <label htmlFor="memberPin" className="form-label">PIN 6 หลัก</label>
                                    <input
                                        id="memberPin"
                                        className="form-control form-control-lg text-center"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        pattern="[0-9]{6}"
                                        maxLength={6}
                                        value={pin}
                                        onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                        autoFocus
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-link btn-sm px-0 mt-2"
                                        onClick={() => { setMode('setup'); setError(''); setPin(''); }}
                                    >
                                        ตั้ง PIN ครั้งแรก / ลืม PIN
                                    </button>
                                </>
                            ) : mode === 'setup' ? (
                                <>
                                    <p className="small text-muted">
                                        กรอกรหัสตั้งต้น 8 หลักที่ได้รับจากผู้ดูแล รหัสนี้ใช้ได้ครั้งเดียวและหมดอายุภายใน 24 ชั่วโมง
                                    </p>
                                    <label htmlFor="memberSetupCode" className="form-label">รหัสตั้งต้น</label>
                                    <input
                                        id="memberSetupCode"
                                        className="form-control mb-3"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        pattern="[0-9]{8}"
                                        maxLength={8}
                                        value={setupCode}
                                        onChange={(event) => setSetupCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
                                        autoFocus
                                        required
                                    />
                                    <label htmlFor="newMemberPin" className="form-label">ตั้ง PIN ใหม่ 6 หลัก</label>
                                    <input
                                        id="newMemberPin"
                                        className="form-control mb-3"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="new-password"
                                        pattern="[0-9]{6}"
                                        maxLength={6}
                                        value={pin}
                                        onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                        required
                                    />
                                    <label htmlFor="confirmMemberPin" className="form-label">ยืนยัน PIN</label>
                                    <input
                                        id="confirmMemberPin"
                                        className="form-control"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="new-password"
                                        pattern="[0-9]{6}"
                                        maxLength={6}
                                        value={confirmPin}
                                        onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-link btn-sm px-0 mt-2"
                                        onClick={() => { setMode('login'); setError(''); setSetupCode(''); setPin(''); setConfirmPin(''); }}
                                    >
                                        กลับไปกรอก PIN
                                    </button>
                                </>
                            ) : (
                                <>
                                    <p className="small text-muted">
                                        PIN เริ่มต้นใช้ได้เฉพาะครั้งแรก กรุณาตั้ง PIN ส่วนตัวใหม่ก่อนใช้งาน
                                    </p>
                                    <label htmlFor="newMemberPin" className="form-label">ตั้ง PIN ใหม่ 6 หลัก</label>
                                    <input
                                        id="newMemberPin"
                                        className="form-control mb-3"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="new-password"
                                        pattern="[0-9]{6}"
                                        maxLength={6}
                                        value={pin}
                                        onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                        autoFocus
                                        required
                                    />
                                    <label htmlFor="confirmMemberPin" className="form-label">ยืนยัน PIN</label>
                                    <input
                                        id="confirmMemberPin"
                                        className="form-control"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="new-password"
                                        pattern="[0-9]{6}"
                                        maxLength={6}
                                        value={confirmPin}
                                        onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                        required
                                    />
                                </>
                            )}
                            {error && <div className="alert alert-danger py-2 mt-3 mb-0" role="alert">{error}</div>}
                        </div>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-outline-secondary" onClick={onClose}>ยกเลิก</button>
                            <button type="submit" className="btn btn-primary" disabled={submitting}>
                                {submitting ? 'กำลังตรวจสอบ...' : mode === 'login' ? 'ยืนยัน' : 'ตั้ง PIN และเข้าใช้'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
