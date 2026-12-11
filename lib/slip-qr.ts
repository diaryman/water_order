import 'server-only';

import sharp, { type Sharp } from 'sharp';
import jsQR from 'jsqr';
import { createHash } from 'crypto';

const THAI_BANK_CODES: Record<string, string> = {
    '002': 'BBL (กรุงเทพ)',
    '004': 'KBank (กสิกรไทย)',
    '006': 'KTB (กรุงไทย)',
    '011': 'ttb (ทหารไทยธนชาต)',
    '014': 'SCB (ไทยพาณิชย์)',
    '022': 'CIMB Thai',
    '024': 'UOB',
    '025': 'BAY (กรุงศรี)',
    '030': 'GSB (ออมสิน)',
    '033': 'GHB (อาคารสงเคราะห์)',
    '034': 'BAAC (ธ.ก.ส.)',
    '067': 'TISCO',
    '069': 'KKP (เกียรตินาคินภัทร)',
    '070': 'ICBC',
    '071': 'Thai Credit',
    '073': 'LH Bank',
};

export interface SlipQrInfo {
    rawPayload: string;
    payloadHash: string;
    isBotSlipQr: boolean;
    sendingBankCode: string | null;
    sendingBankName: string | null;
    transRef: string | null;
}

function parseTlv(payload: string): Map<string, string> {
    const map = new Map<string, string>();
    let i = 0;
    while (i + 4 <= payload.length) {
        const tag = payload.slice(i, i + 2);
        const lenStr = payload.slice(i + 2, i + 4);
        const len = parseInt(lenStr, 10);
        if (isNaN(len) || len < 0 || i + 4 + len > payload.length) {
            break;
        }
        const value = payload.slice(i + 4, i + 4 + len);
        map.set(tag, value);
        i += 4 + len;
    }
    return map;
}

export function parseBotSlipQrPayload(rawPayload: string): SlipQrInfo {
    const payloadHash = createHash('sha256').update(rawPayload).digest('hex');
    const topTlv = parseTlv(rawPayload);
    const tag00 = topTlv.get('00');

    if (tag00) {
        const subTlv = parseTlv(tag00);
        const apiId = subTlv.get('00');
        const bankCode = subTlv.get('01') || null;
        const transRef = subTlv.get('02') || null;

        if (apiId === '000001' || (bankCode && transRef)) {
            return {
                rawPayload,
                payloadHash,
                isBotSlipQr: true,
                sendingBankCode: bankCode,
                sendingBankName: bankCode ? THAI_BANK_CODES[bankCode] || `Bank(${bankCode})` : null,
                transRef,
            };
        }
    }

    return {
        rawPayload,
        payloadHash,
        isBotSlipQr: false,
        sendingBankCode: null,
        sendingBankName: null,
        transRef: null,
    };
}

async function tryDecodeBuffer(pipeline: Sharp): Promise<string | null> {
    try {
        const { data, info } = await pipeline
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });

        const code = jsQR(new Uint8ClampedArray(data), info.width, info.height, {
            inversionAttempts: 'attemptBoth',
        });
        return code?.data || null;
    } catch {
        return null;
    }
}

/**
 * Extracts and parses the Thai bank Mini QR code from a slip image buffer.
 * Uses multi-pass cropping & contrast normalization for reliable decoding on compressed screenshots.
 */
export async function extractSlipQrInfo(imageBuffer: Buffer): Promise<SlipQrInfo | null> {
    try {
        const { data: orientedBuf, info } = await sharp(imageBuffer)
            .rotate()
            .toBuffer({ resolveWithObject: true });

        const width = info.width || 0;
        const height = info.height || 0;
        if (!width || !height) return null;

        // Pass 1: Full image scaled nicely
        const targetW = Math.min(1400, Math.max(width, 900));
        let qrText = await tryDecodeBuffer(
            sharp(orientedBuf).resize({ width: targetW, withoutEnlargement: false })
        );

        // Pass 2: Bottom 55% of slip (where Thai bank Mini QR sits) upscaled + sharpened
        if (!qrText && height > 200) {
            const cropTop = Math.floor(height * 0.45);
            const cropHeight = height - cropTop;
            qrText = await tryDecodeBuffer(
                sharp(orientedBuf)
                    .extract({ left: 0, top: cropTop, width, height: cropHeight })
                    .resize({ width: Math.max(width * 2, 1200) })
                    .sharpen()
            );
        }

        // Pass 3: High-contrast normalized grayscale on bottom half
        if (!qrText && height > 200) {
            const cropTop = Math.floor(height * 0.45);
            const cropHeight = height - cropTop;
            qrText = await tryDecodeBuffer(
                sharp(orientedBuf)
                    .extract({ left: 0, top: cropTop, width, height: cropHeight })
                    .grayscale()
                    .normalize()
                    .resize({ width: Math.max(width * 2, 1200) })
                    .sharpen()
            );
        }

        if (!qrText) return null;
        return parseBotSlipQrPayload(qrText);
    } catch (e) {
        console.warn('[SLIP-QR] Failed to decode QR:', e);
        return null;
    }
}
