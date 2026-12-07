'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function FrontNav({
    isOpen = true,
    orgName = 'สวัสดิการสำนักวิทยาการสารสนเทศ',
}: {
    isOpen?: boolean;
    orgName?: string;
}) {
    const path = usePathname();

    return (
        <header className="app-topbar">
            <div className="container d-flex align-items-center justify-content-between" style={{ maxWidth: '1160px', height: '60px', gap: '12px' }}>
                <Link href="/" className="d-flex align-items-center gap-2 text-decoration-none" style={{ color: 'var(--w-ink)' }}>
                    <span
                        className="d-inline-flex align-items-center justify-content-center"
                        style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '8px',
                            background: 'var(--w-brand)',
                            color: '#ffffff',
                            fontSize: '0.92rem',
                            flexShrink: 0,
                        }}
                    >
                        <i className="bi bi-droplet-fill"></i>
                    </span>
                    <div className="d-flex flex-column">
                        <span style={{ fontWeight: 700, fontSize: '0.92rem', lineHeight: 1.15, letterSpacing: '-0.02em' }}>
                            สวัสดิการน้ำดื่ม
                        </span>
                        <span className="d-none d-sm-inline" style={{ fontSize: '0.7rem', color: 'var(--w-ink-muted)', fontWeight: 500 }}>
                            {orgName}
                        </span>
                    </div>
                </Link>

                <nav className="d-flex align-items-center gap-1 gap-sm-2" aria-label="เมนูหลัก">
                    <Link href="/" className={`app-nav-link d-none d-sm-inline-flex ${path === '/' ? 'is-active' : ''}`}>
                        ภาพรวมรอบ
                    </Link>
                    <Link href="/my-orders" className={`app-nav-link ${path === '/my-orders' ? 'is-active' : ''}`}>
                        ออเดอร์ของฉัน
                    </Link>
                    {path !== '/order' && (
                        isOpen ? (
                            <Link href="/order" className="app-btn-ink ms-1" style={{ padding: '0.42rem 0.9rem', fontSize: '0.83rem' }}>
                                สั่งซื้อน้ำดื่ม <i className="bi bi-arrow-right"></i>
                            </Link>
                        ) : (
                            <span className="app-btn-outline ms-1" style={{ padding: '0.42rem 0.85rem', fontSize: '0.82rem', opacity: 0.55, cursor: 'not-allowed' }}>
                                ปิดรับออเดอร์
                            </span>
                        )
                    )}
                </nav>
            </div>
        </header>
    );
}
