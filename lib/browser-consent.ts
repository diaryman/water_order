const CONSENT_COOKIE_NAME = 'water_cookie_consent';

type BrowserStorageKind = 'local' | 'session';

export function hasFunctionalStorageConsent(): boolean {
    if (typeof document === 'undefined') return false;

    const cookie = document.cookie
        .split('; ')
        .find((entry) => entry.startsWith(`${CONSENT_COOKIE_NAME}=`));
    if (!cookie) return false;

    const [, value] = cookie.split('=');
    try {
        const [format, versionText, functionalText] = decodeURIComponent(value || '').split(':');
        const savedVersion = Number(versionText);
        const consentFloor = Number(document.documentElement.dataset.cookieConsentFloor || 0);

        return format === 'v1'
            && Number.isInteger(savedVersion)
            && savedVersion >= consentFloor
            && functionalText === '1';
    } catch {
        return false;
    }
}

export function getFunctionalStorageItem(key: string, storage: BrowserStorageKind = 'local'): string | null {
    if (!hasFunctionalStorageConsent() || typeof window === 'undefined') return null;
    try {
        return (storage === 'local' ? window.localStorage : window.sessionStorage).getItem(key);
    } catch (error) {
        console.error('Failed to read functional browser storage:', error);
        return null;
    }
}

export function setFunctionalStorageItem(
    key: string,
    value: string,
    storage: BrowserStorageKind = 'local',
): void {
    if (!hasFunctionalStorageConsent() || typeof window === 'undefined') return;
    try {
        (storage === 'local' ? window.localStorage : window.sessionStorage).setItem(key, value);
    } catch (error) {
        console.error('Failed to save functional browser storage:', error);
    }
}

export function removeBrowserStorageItem(key: string, storage: BrowserStorageKind = 'local'): void {
    if (typeof window === 'undefined') return;
    try {
        (storage === 'local' ? window.localStorage : window.sessionStorage).removeItem(key);
    } catch (error) {
        console.error('Failed to remove browser storage:', error);
    }
}

export function clearFunctionalBrowserStorage(): boolean {
    if (typeof window === 'undefined') return true;

    try {
        for (const key of [
            'water_order_favorites_v1',
            'water_order_notifications_v1',
            'water_selectedGroupId',
            'water_selectedMemberId',
            'water_order_draft_v1',
        ]) {
            window.localStorage.removeItem(key);
            window.sessionStorage.removeItem(key);
        }

        for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
            const key = window.localStorage.key(index);
            if (key?.startsWith('water_last_order_status_') || key?.startsWith('notif_prefs_')) {
                window.localStorage.removeItem(key);
            }
        }
        return true;
    } catch (error) {
        console.error('Failed to clear functional browser storage:', error);
        return false;
    }
}
