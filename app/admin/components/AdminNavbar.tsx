'use client';

import Link from 'next/link';
import { useState } from 'react';
import { logout } from '@/app/admin/actions';
import NotificationCenter from './NotificationCenter';
import { usePathname } from 'next/navigation';

interface AdminNavbarProps {
  adminId: number | null;
  adminUsername?: string | null;
  pendingOrderCount?: number;
}

const NAV_GROUPS = [
  {
    title: 'ปฏิบัติการ',
    items: [
      { href: '/admin/dashboard', label: 'ภาพรวมระบบ', icon: 'bi-speedometer2' },
      { href: '/admin/orders', label: 'จัดการคำสั่งซื้อ', icon: 'bi-receipt', showBadge: true },
      { href: '/admin/rounds', label: 'รอบสั่งซื้อ', icon: 'bi-calendar-event' },
    ],
  },
  {
    title: 'ข้อมูลหลัก',
    items: [
      { href: '/admin/products', label: 'สินค้า', icon: 'bi-box-seam' },
      { href: '/admin/members', label: 'สมาชิกและกลุ่มงาน', icon: 'bi-people' },
      { href: '/admin/payments', label: 'ช่องทางชำระเงิน', icon: 'bi-wallet2' },
    ],
  },
  {
    title: 'รายงาน & ระบบ',
    items: [
      { href: '/admin/history', label: 'ประวัติรายรอบ', icon: 'bi-clock-history' },
      { href: '/admin/logs', label: 'บันทึกกิจกรรม', icon: 'bi-journal-text' },
      { href: '/admin/settings', label: 'ตั้งค่าระบบ', icon: 'bi-gear' },
    ],
  },
];

export default function AdminNavbar({ adminId, adminUsername, pendingOrderCount = 0 }: AdminNavbarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // ไม่แสดง Sidebar/Topbar บนหน้า Login หรือหน้า Print
  if (pathname === '/admin/login' || pathname.endsWith('/print')) {
    return null;
  }

  const renderLinks = (onNavigate?: () => void) => (
    <div className="d-flex flex-column gap-3">
      {NAV_GROUPS.map(group => (
        <div key={group.title}>
          <div className="px-3 mb-1 text-uppercase fw-semibold" style={{ fontSize: '0.68rem', letterSpacing: '0.06em', color: '#94a3b8' }}>
            {group.title}
          </div>
          <div className="d-flex flex-column gap-1">
            {group.items.map(item => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className="d-flex align-items-center justify-content-between px-3 py-2 rounded-2 text-decoration-none"
                  style={{
                    fontSize: '0.86rem',
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? '#ffffff' : '#cbd5e1',
                    background: isActive ? 'rgba(59, 130, 246, 0.25)' : 'transparent',
                    borderLeft: isActive ? '3px solid #60a5fa' : '3px solid transparent',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span className="d-flex align-items-center gap-2">
                    <i className={`bi ${item.icon}`}></i>
                    <span>{item.label}</span>
                  </span>
                  {item.showBadge && pendingOrderCount > 0 && (
                    <span className="badge rounded-pill bg-warning text-dark" style={{ fontSize: '0.7rem' }}>
                      {pendingOrderCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Topbar */}
      <header
        className="sticky-top border-bottom"
        style={{ height: '56px', zIndex: 1030, background: 'var(--t-surface, #fff)', borderColor: 'var(--t-border, #e2e8f0)' }}
      >
        <div className="h-100 px-3 px-lg-4 d-flex align-items-center justify-content-between">
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-lg-none"
              onClick={() => setMobileOpen(v => !v)}
              aria-label="เปิดเมนูผู้ดูแลระบบ"
            >
              <i className="bi bi-list fs-5"></i>
            </button>
            <Link href="/admin/dashboard" className="d-flex align-items-center gap-2 text-decoration-none text-dark fw-bold">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-2"
                style={{ width: '30px', height: '30px', background: 'var(--t-primary, #1d4ed8)', color: '#fff', fontSize: '0.9rem' }}
              >
                <i className="bi bi-droplet-fill"></i>
              </span>
              <span className="d-none d-sm-inline" style={{ fontSize: '0.92rem' }}>ระบบจัดการสวัสดิการน้ำดื่ม</span>
            </Link>
          </div>

          <div className="d-flex align-items-center gap-2">
            <Link href="/" target="_blank" className="btn btn-sm btn-outline-secondary d-none d-sm-inline-flex align-items-center gap-1">
              <i className="bi bi-box-arrow-up-right"></i>
              <span>หน้าเว็บไซต์</span>
            </Link>
            <NotificationCenter adminId={adminId} />
            {adminUsername && (
              <span className="badge bg-light text-dark border d-none d-md-inline-flex align-items-center gap-1 px-2 py-2">
                <i className="bi bi-person-badge text-primary"></i>
                {adminUsername}
              </span>
            )}
            <form action={logout}>
              <button className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1">
                <i className="bi bi-box-arrow-right"></i>
                <span className="d-none d-sm-inline">ออกจากระบบ</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Desktop Fixed Sidebar */}
      <aside
        className="d-none d-lg-block position-fixed start-0 overflow-auto p-3"
        style={{
          top: '56px',
          bottom: 0,
          width: '240px',
          background: 'var(--t-hero-bg, #0f172a)',
          borderRight: '1px solid var(--t-border, #1e293b)',
          zIndex: 1020,
        }}
      >
        {renderLinks()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="d-lg-none position-fixed top-0 start-0 w-100 h-100"
          style={{ background: 'rgba(15, 23, 42, 0.5)', zIndex: 1040 }}
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-100 p-3 overflow-auto"
            style={{ width: '260px', background: 'var(--t-hero-bg, #0f172a)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom border-secondary">
              <span className="text-white fw-bold small">เมนูผู้ดูแลระบบ</span>
              <button type="button" className="btn-close btn-close-white btn-sm" onClick={() => setMobileOpen(false)}></button>
            </div>
            {renderLinks(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <style>{`
        @media (min-width: 992px) {
          .admin-main-shell {
            margin-left: 240px;
          }
        }
      `}</style>
    </>
  );
}
