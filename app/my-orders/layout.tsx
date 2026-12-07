import { getTheme, getSiteLayout, getOrgSettings } from '@/app/admin/actions';
import { getCurrentRound } from '@/app/actions';
import FrontNav from '@/app/components/FrontNav';

export default async function MyOrdersLayout({ children }: { children: React.ReactNode }) {
    const [theme, siteLayout, round, org] = await Promise.all([getTheme(), getSiteLayout(), getCurrentRound(), getOrgSettings()]);
    return (
        <div data-theme={theme} data-layout={siteLayout} className="app-shell">
            <FrontNav isOpen={!!round?.isAcceptingOrders} orgName={org.orgName} />
            {children}
        </div>
    );
}
