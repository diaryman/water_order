'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { clearFunctionalBrowserStorage } from '@/lib/browser-consent';

type ConsentChoice = {
    version: number;
    functional: boolean;
} | null;

function readConsentChoice(): ConsentChoice {
    const entry = document.cookie
        .split('; ')
        .find((cookie) => cookie.startsWith('water_cookie_consent='));
    if (!entry) return null;

    try {
        const value = decodeURIComponent(entry.slice(entry.indexOf('=') + 1));
        const [format, versionText, functionalText] = value.split(':');
        const version = Number(versionText);
        if (format !== 'v1' || !Number.isInteger(version) || !['0', '1'].includes(functionalText)) {
            return null;
        }
        return { version, functional: functionalText === '1' };
    } catch {
        return null;
    }
}

export default function CookieConsentManager({
    currentVersion,
    consentFloorVersion,
}: {
    currentVersion: number;
    consentFloorVersion: number;
}) {
    const [visible, setVisible] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [functional, setFunctional] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const saved = readConsentChoice();
        const needsChoice = !saved || saved.version < consentFloorVersion || saved.version > currentVersion;
        const hasCurrentConsent = Boolean(
            saved
            && saved.version >= consentFloorVersion
            && saved.version <= currentVersion,
        );
        setFunctional(hasCurrentConsent ? saved?.functional ?? false : false);
        setVisible(needsChoice);
        if (needsChoice) clearFunctionalBrowserStorage();
    }, [consentFloorVersion, currentVersion]);

    useEffect(() => {
        const openSettings = () => {
            const saved = readConsentChoice();
            setFunctional(saved?.functional ?? false);
            setShowSettings(true);
            setVisible(true);
            setError('');
        };
        window.addEventListener('water-open-cookie-settings', openSettings);
        return () => window.removeEventListener('water-open-cookie-settings', openSettings);
    }, []);

    async function saveChoice(decision: 'ACCEPT_ALL' | 'NECESSARY_ONLY' | 'CUSTOM', selected: boolean) {
        setSaving(true);
        setError('');
        try {
            const response = await fetch('/api/privacy/consent', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ decision, functional: selected }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'บันทึกการตั้งค่าไม่สำเร็จ');

            const storageCleared = selected || clearFunctionalBrowserStorage();
            setFunctional(selected);
            setVisible(!storageCleared);
            setShowSettings(false);
            if (!storageCleared) {
                setError('การตั้งค่าถูกบันทึกแล้ว แต่เบราว์เซอร์ลบข้อมูลเดิมไม่สำเร็จ โปรดล้างข้อมูลเว็บไซต์จากการตั้งค่าเบราว์เซอร์');
            }
            window.dispatchEvent(new CustomEvent('water-cookie-consent-changed', {
                detail: { functional: selected },
            }));
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'บันทึกการตั้งค่าไม่สำเร็จ กรุณาลองใหม่');
        } finally {
            setSaving(false);
        }
    }

    if (!visible) return null;

    return (
        <aside
            className="position-fixed bottom-0 start-0 end-0 p-3"
            style={{ zIndex: 1090 }}
            aria-label="การตั้งค่าคุกกี้"
            aria-live="polite"
        >
            <div className="container" style={{ maxWidth: 900 }}>
                <section className="bg-white border rounded-4 shadow-lg p-3 p-md-4">
                    <div className="d-flex flex-column flex-md-row justify-content-between gap-3">
                        <div>
                            <h2 className="h5 fw-bold mb-2">การใช้คุกกี้และพื้นที่จัดเก็บ</h2>
                            <p className="small text-secondary mb-2">
                                คุกกี้ที่จำเป็นใช้สำหรับเข้าสู่ระบบและปิดไม่ได้ ส่วนการจดจำสมาชิก รายการโปรด
                                และร่างออเดอร์เป็นตัวเลือกเพิ่มเติม อ่าน
                                {' '}<Link href="/cookies">นโยบายคุกกี้</Link>
                                {' '}และ <Link href="/privacy">ประกาศความเป็นส่วนตัว</Link>
                            </p>
                            <div className="small text-muted">
                                คุกกี้จำเป็น: เปิดใช้งานเสมอ · พื้นที่จัดเก็บเพื่อความสะดวก: {functional ? 'เปิด' : 'ปิด'}
                            </div>
                        </div>
                        <div className="d-flex flex-column gap-2 flex-shrink-0">
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={saving}
                                onClick={() => saveChoice('ACCEPT_ALL', true)}
                            >
                                ยอมรับทั้งหมด
                            </button>
                            <button
                                type="button"
                                className="btn btn-outline-secondary"
                                disabled={saving}
                                onClick={() => saveChoice('NECESSARY_ONLY', false)}
                            >
                                ปฏิเสธคุกกี้ที่ไม่จำเป็น
                            </button>
                            <button
                                type="button"
                                className="btn btn-link btn-sm"
                                aria-expanded={showSettings}
                                onClick={() => setShowSettings((value) => !value)}
                            >
                                ตั้งค่าคุกกี้
                            </button>
                        </div>
                    </div>

                    {showSettings && (
                        <div className="mt-3 pt-3 border-top">
                            <div className="d-flex flex-column flex-sm-row justify-content-between gap-3 align-items-sm-center">
                                <div>
                                    <div className="fw-semibold">คุกกี้จำเป็น <span className="badge text-bg-light">เปิดตลอด</span></div>
                                    <div className="small text-muted">ใช้รักษาการเข้าสู่ระบบและความปลอดภัยของระบบ</div>
                                </div>
                                <div className="form-check form-switch">
                                    <input
                                        id="functionalStorageConsent"
                                        className="form-check-input"
                                        type="checkbox"
                                        role="switch"
                                        checked={functional}
                                        onChange={(event) => setFunctional(event.target.checked)}
                                    />
                                    <label className="form-check-label fw-semibold" htmlFor="functionalStorageConsent">
                                        พื้นที่จัดเก็บเพื่อความสะดวก
                                    </label>
                                    <div className="small text-muted">จดจำสมาชิก รายการโปรด และร่างออเดอร์</div>
                                </div>
                            </div>
                            <div className="d-flex justify-content-end mt-3">
                                <button
                                    type="button"
                                    className="btn btn-dark"
                                    disabled={saving}
                                    onClick={() => saveChoice('CUSTOM', functional)}
                                >
                                    {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
                                </button>
                            </div>
                        </div>
                    )}

                    {error && <div className="alert alert-danger small mt-3 mb-0" role="alert">{error}</div>}
                </section>
            </div>
        </aside>
    );
}
