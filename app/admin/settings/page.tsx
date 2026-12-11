import {
    getTheme,
    getSiteLayout,
    getAiSettingsForAdmin,
    getPromptPaySettings,
    getOrgSettings,
    getAnnouncementSettings,
    getPinAnnouncementSettings,
    getLegalPolicyAdminData,
    getAdminAccounts,
    getCurrentAdminId,
} from '@/app/admin/actions';
import SettingsTabs from './SettingsTabs';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
    const [
        currentTheme,
        currentLayout,
        aiSettings,
        promptpaySettings,
        orgSettings,
        announcementSettings,
        pinAnnouncementSettings,
        legalPolicyData,
        adminAccounts,
        currentAdminId,
    ] = await Promise.all([
        getTheme(),
        getSiteLayout(),
        getAiSettingsForAdmin(),
        getPromptPaySettings(),
        getOrgSettings(),
        getAnnouncementSettings(),
        getPinAnnouncementSettings(),
        getLegalPolicyAdminData(),
        getAdminAccounts(),
        getCurrentAdminId(),
    ]);

    return (
        <SettingsTabs
            currentTheme={currentTheme}
            currentLayout={currentLayout}
            aiSettings={aiSettings}
            promptpaySettings={promptpaySettings}
            orgSettings={orgSettings}
            announcementSettings={announcementSettings}
            pinAnnouncementSettings={pinAnnouncementSettings}
            legalPolicyData={legalPolicyData}
            adminAccounts={adminAccounts}
            currentAdminId={currentAdminId}
        />
    );
}
