import assert from 'node:assert/strict';
import test from 'node:test';
import { hasFunctionalStorageConsent } from './browser-consent';

function setConsentCookie(cookie: string, floorVersion: number) {
    Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
            cookie,
            documentElement: { dataset: { cookieConsentFloor: String(floorVersion) } },
        },
    });
}

test('functional browser storage requires an explicit current consent', () => {
    setConsentCookie('', 0);
    assert.equal(hasFunctionalStorageConsent(), false);

    setConsentCookie('water_cookie_consent=v1%3A2%3A1', 2);
    assert.equal(hasFunctionalStorageConsent(), true);

    setConsentCookie('water_cookie_consent=v1%3A1%3A1', 2);
    assert.equal(hasFunctionalStorageConsent(), false);

    setConsentCookie('water_cookie_consent=v1%3A2%3A0', 2);
    assert.equal(hasFunctionalStorageConsent(), false);
});
