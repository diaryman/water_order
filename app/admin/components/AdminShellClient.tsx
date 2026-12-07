'use client';

import { usePathname } from 'next/navigation';
import AdminNavbar from './AdminNavbar';

export default function AdminShellClient({
  adminId,
  adminUsername,
  pendingOrderCount,
  children,
}: {
  adminId: number | null;
  adminUsername: string | null;
  pendingOrderCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isBarePage = pathname === '/admin/login' || pathname.endsWith('/print');

  return (
    <>
      <AdminNavbar
        adminId={adminId}
        adminUsername={adminUsername}
        pendingOrderCount={pendingOrderCount}
      />
      <main className={isBarePage ? '' : 'admin-main-shell pb-5'}>
        {children}
      </main>
    </>
  );
}
