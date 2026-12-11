'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

export default function PolicyLinks() {
    const pathname = usePathname();
    if (pathname.startsWith('/admin')) return null;

    return (
        <footer className="container py-3 d-flex flex-wrap justify-content-center gap-3 small border-top text-muted">
            <Link href="/privacy">ความเป็นส่วนตัว</Link>
            <Link href="/cookies">นโยบายคุกกี้</Link>
            <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={() => window.dispatchEvent(new Event('water-open-cookie-settings'))}
            >
                ตั้งค่าคุกกี้
            </button>
        </footer>
    );
}
