'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setTheme } from '@/app/admin/actions';

const themeGroups = [{ label: 'ธีมระบบ', themes: [
    { id: 'ocean', name: 'Aqua Modern', nameEn: 'Aqua Modern', desc: 'ฟ้า สะอาด อ่านง่าย', cls: 'prev-ocean', icon: 'bi-water', activeColor: '#0284c7' },
    { id: 'nature', name: 'Nature', nameEn: 'Nature', desc: 'เขียว สดชื่น', cls: 'prev-nature', icon: 'bi-tree-fill', activeColor: '#16a34a' },
    { id: 'sunrise', name: 'Sunrise', nameEn: 'Sunrise', desc: 'ส้ม อบอุ่น', cls: 'prev-sunrise', icon: 'bi-sunrise-fill', activeColor: '#ea580c' },
    { id: 'violet', name: 'Violet', nameEn: 'Violet', desc: 'ม่วง ทันสมัย', cls: 'prev-violet', icon: 'bi-gem', activeColor: '#7c3aed' },
    { id: 'slate', name: 'Slate', nameEn: 'Slate', desc: 'เข้ม มินิมอล', cls: 'prev-slate', icon: 'bi-circle-half', activeColor: '#475569' },
    { id: 'dark-night', name: 'Dark Night', nameEn: 'Dark Night', desc: 'โหมดกลางคืน', cls: 'prev-dark-night', icon: 'bi-moon-stars-fill', activeColor: '#38bdf8' },
] }];

const allThemes = themeGroups.flatMap(g => g.themes);

export default function ThemePicker({ currentTheme }: { currentTheme: string }) {
    const [active, setActive] = useState(currentTheme);
    const [isPending, startTransition] = useTransition();
    const [msg, setMsg] = useState('');
    const router = useRouter();

    const handleSelect = (id: string) => {
        if (isPending) return;
        setActive(id);
        setMsg('');
        startTransition(async () => {
            const res = await setTheme(id);
            if (res?.error) {
                setMsg('❌ ' + res.error);
            } else {
                setMsg('✅ เปลี่ยนธีมเรียบร้อยแล้ว');
                router.refresh();
            }
        });
    };

    const activeTheme = allThemes.find(t => t.id === active);

    return (
        <div className="container py-4" style={{ maxWidth: 1020 }}>
            {/* Header */}
            <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-2">
                <div className="d-flex align-items-center gap-3 flex-wrap">
                    <h2 className="fw-bold mb-0">
                        <i className="bi bi-palette-fill me-2 text-primary"></i>
                        ตั้งค่าธีมหน้าเว็บไซต์
                    </h2>
                    {activeTheme && (
                        <span className="badge rounded-pill px-3 py-2"
                            style={{ background: activeTheme.activeColor, color: '#fff', fontSize: '0.78rem' }}>
                            <i className={`bi ${activeTheme.icon} me-1`}></i>
                            {activeTheme.nameEn} — กำลังใช้งาน
                        </span>
                    )}
                </div>
                <a href="/" target="_blank" className="btn btn-sm btn-outline-primary rounded-pill px-3">
                    <i className="bi bi-eye me-1"></i>ดูหน้าบ้าน
                </a>
            </div>
            <p className="text-muted mb-4 small">
                คลิกเลือกธีม → บันทึกอัตโนมัติ → กด <strong>"ดูหน้าบ้าน"</strong> เพื่อตรวจสอบผล
            </p>

            {msg && (
                <div className={`alert border-0 py-2 px-3 rounded-3 mb-4 small fw-semibold ${msg.startsWith('✅') ? 'alert-success' : 'alert-danger'}`}>
                    {msg}
                    {msg.startsWith('✅') && (
                        <a href="/" target="_blank" className="ms-2 link-success fw-bold">
                            <i className="bi bi-box-arrow-up-right me-1"></i>เปิดหน้าบ้าน
                        </a>
                    )}
                </div>
            )}

            {themeGroups.map(group => (
                <div key={group.label} className="mb-5">
                    <div className="d-flex align-items-center gap-2 mb-3">
                        <span className="fw-bold" style={{ fontSize: '0.9rem' }}>{group.label}</span>
                        <div className="flex-grow-1 border-bottom"></div>
                    </div>
                    <div className="row g-3">
                        {group.themes.map(t => (
                            <div key={t.id} className="col-6 col-md-4 col-lg-3">
                                <div
                                    className={`t-preview ${t.cls} ${active === t.id ? 'active' : ''}`}
                                    onClick={() => handleSelect(t.id)}
                                    style={{
                                        cursor: isPending ? 'wait' : 'pointer',
                                        opacity: isPending ? 0.7 : 1,
                                        borderColor: active === t.id ? t.activeColor : 'transparent',
                                        boxShadow: active === t.id ? `0 0 0 3px ${t.activeColor}44` : undefined,
                                        transition: 'all 0.2s ease',
                                    }}
                                >
                                    <div className="t-prev-header" style={{ padding: '16px 12px' }}>
                                        <i className={`bi ${t.icon} fs-2 d-block mb-1`}></i>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>{t.name}</span>
                                    </div>
                                    <div className="t-prev-body" style={{ padding: '8px 10px' }}>
                                        <div className="t-prev-stat mb-1">🫙 น้ำเล็ก: 12</div>
                                        <div className="t-prev-stat">🪣 น้ำใหญ่: 8</div>
                                    </div>
                                    <div className="text-center py-2" style={{ background: active === t.id ? `${t.activeColor}18` : '#f8f9fa', minHeight: '30px' }}>
                                        {active === t.id ? (
                                            <span className="badge rounded-pill px-2" style={{ background: t.activeColor, color: '#fff', fontSize: '0.68rem' }}>
                                                <i className="bi bi-check2-circle me-1"></i>ใช้อยู่
                                            </span>
                                        ) : (
                                            <span style={{ fontSize: '0.68rem', color: '#9ca3af' }}>คลิกเพื่อใช้</span>
                                        )}
                                    </div>
                                </div>
                                <div className="text-center mt-2">
                                    <strong className="small">{t.nameEn}</strong>
                                    <div className="text-muted mt-1" style={{ fontSize: '0.72rem', lineHeight: 1.3 }}>{t.desc}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}

            {isPending && (
                <div className="position-fixed bottom-0 start-50 translate-middle-x mb-4 shadow-lg rounded-pill px-4 py-2 bg-dark text-white small d-flex align-items-center gap-2" style={{ zIndex: 9999 }}>
                    <div className="spinner-border spinner-border-sm" role="status"></div>
                    กำลังบันทึกธีม...
                </div>
            )}
        </div>
    );
}
