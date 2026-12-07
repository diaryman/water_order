import {
    getTheme,
    getSiteLayout,
    getAiSettingsForAdmin,
    getPromptPaySettings,
    getOrgSettings,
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
        adminAccounts,
        currentAdminId,
    ] = await Promise.all([
        getTheme(),
        getSiteLayout(),
        getAiSettingsForAdmin(),
        getPromptPaySettings(),
        getOrgSettings(),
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
            adminAccounts={adminAccounts}
            currentAdminId={currentAdminId}
        />
    );
}
