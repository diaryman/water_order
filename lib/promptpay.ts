/**
 * PromptPay EMV QR Code Payload Generator
 * Standard: EMVCo Merchant QR Code / Thai QR Payment
 * Supports: Phone number & National ID
 */

function crc16(data: string): string {
    let crc = 0xffff;
    for (let i = 0; i < data.length; i++) {
        crc ^= data.charCodeAt(i) << 8;
        for (let j = 0; j < 8; j++) {
            if (crc & 0x8000) {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc <<= 1;
            }
            crc &= 0xffff;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag: string, value: string): string {
    const length = value.length.toString().padStart(2, '0');
    return `${tag}${length}${value}`;
}

/**
 * Format PromptPay Target ID (Phone: 01, National ID: 02, e-Wallet: 03)
 */
function formatPromptPayTarget(id: string): { tag: string; value: string } {
    const cleaned = id.replace(/[^0-9]/g, '');
    if (cleaned.length === 10 && cleaned.startsWith('0')) {
        return { tag: '01', value: '0066' + cleaned.slice(1) };
    }
    if (cleaned.length === 13) {
        return { tag: '02', value: cleaned };
    }
    if (cleaned.length === 15) {
        return { tag: '03', value: cleaned };
    }
    return { tag: '02', value: cleaned };
}

/**
 * Generate PromptPay EMV QR payload string
 * @param promptpayId Phone number (0812345678) or National ID (13 digits)
 * @param amount Amount in THB (e.g. 85.00). If undefined, generates open-amount QR.
 */
export function generatePromptPayPayload(promptpayId: string, amount?: number): string {
    const target = formatPromptPayTarget(promptpayId);

    const payloadFormatIndicator = tlv('00', '01');
    const pointOfInitiation = tlv('01', amount !== undefined ? '12' : '11');
    const guid = tlv('00', 'A000000677010111');
    const targetTag = tlv(target.tag, target.value);
    const merchantAccountInfo = tlv('29', guid + targetTag);
    const transactionCurrency = tlv('53', '764');

    let transactionAmount = '';
    if (amount !== undefined && amount > 0) {
        transactionAmount = tlv('54', amount.toFixed(2));
    }

    const countryCode = tlv('58', 'TH');
    const crcPlaceholder = '6304';

    const payload =
        payloadFormatIndicator +
        pointOfInitiation +
        merchantAccountInfo +
        transactionCurrency +
        transactionAmount +
        countryCode +
        crcPlaceholder;

    const checksum = crc16(payload);
    return payload + checksum;
}
