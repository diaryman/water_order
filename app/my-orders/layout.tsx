import { getTheme, getSiteLayout, getOrgSettings, getAnnouncementSettings } from '@/app/admin/actions';
import { getCurrentRound } from '@/app/actions';
import FrontNav from '@/app/components/FrontNav';
import PublicAnnouncementBanner from '@/app/components/PublicAnnouncementBanner';

export default async function MyOrdersLayout({ children }: { children: React.ReactNode }) {
    const [theme, siteLayout, round, org, announcement] = await Promise.all([
        getTheme(),
        getSiteLayout(),
        getCurrentRound(),
        getOrgSettings(),
        getAnnouncementSettings(),
    ]);
    return (
        <div data-theme={theme} data-layout={siteLayout} className="app-shell">
            <FrontNav isOpen={!!round?.isAcceptingOrders} orgName={org.orgName} />
            <PublicAnnouncementBanner announcement={announcement} />
            {children}
        </div>
    );
}
