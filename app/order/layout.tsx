import {
    getTheme,
    getSiteLayout,
    getOrgSettings,
    getAnnouncementSettings,
    getPinAnnouncementSettings,
} from '@/app/admin/actions';
import { getCurrentRound } from '@/app/actions';
import FrontNav from '@/app/components/FrontNav';
import Link from 'next/link';
import PublicAnnouncementBanner from '@/app/components/PublicAnnouncementBanner';

// รอบสั่งน้ำเปลี่ยนจากหน้า Admin ได้ จึงต้องอ่านสถานะล่าสุดจากฐานข้อมูลทุกครั้ง
export const dynamic = 'force-dynamic';

export default async function OrderLayout({ children }: { children: React.ReactNode }) {
    const [theme, siteLayout, round, org, announcement, pinAnnouncement] = await Promise.all([
        getTheme(),
        getSiteLayout(),
        getCurrentRound(),
        getOrgSettings(),
        getAnnouncementSettings(),
        getPinAnnouncementSettings(),
    ]);

    const isClosed = !round || !round.isAcceptingOrders;

    if (isClosed) {
        return (
            <div data-theme={theme} data-layout={siteLayout} className="app-shell">
                <FrontNav isOpen={false} orgName={org.orgName} />
                <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />
                <div className="container py-5 text-center" style={{ maxWidth: '480px' }}>
                    <div className="app-panel p-5">
                        <div className="mb-3" style={{ fontSize: '2.2rem', color: 'var(--w-ink-muted)' }}><i className="bi bi-lock"></i></div>
                        <h4 style={{ fontWeight: 700, color: 'var(--w-ink)', marginBottom: '0.5rem' }}>
                            ปิดรับออเดอร์แล้ว
                        </h4>
                        <p style={{ color: 'var(--w-ink-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                            {round
                                ? `รอบ "${round.roundName}" ยังไม่เปิดรับออเดอร์ในขณะนี้`
                                : 'ยังไม่มีรอบสั่งซื้อที่เปิดใช้งาน'}
                        </p>
                        <Link href="/" className="app-btn-ink">
                            <i className="bi bi-arrow-left"></i> กลับหน้าหลัก
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div data-theme={theme} data-layout={siteLayout} className="app-shell">
            <FrontNav isOpen={true} orgName={org.orgName} />
            <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />
            {children}
        </div>
    );
}
