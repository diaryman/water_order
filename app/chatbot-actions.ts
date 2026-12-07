'use server'

import { getCurrentRound, getSummary, getGroups, getProducts, getPaymentMethods, createOrder } from '@/app/actions';
import { uploadSlip } from '@/app/admin/actions';
import { getServerAiSettings } from '@/lib/ai-settings';
import { requireMemberSession, signSlipVerification } from '@/lib/auth';
import { extractSlipQrInfo, type SlipQrInfo } from '@/lib/slip-qr';
import prisma from '@/lib/prisma';
import sharp from 'sharp';

const CHAT_API_URL = process.env.OPENAI_BASE_URL || 'http://thaillm.or.th/api/pathumma/v1';
const CHAT_API_KEY = process.env.OPENAI_API_KEY || '';
const TYPHOON_API_URL = (process.env.TYPHOON_BASE_URL || 'https://api.opentyphoon.ai/v1').replace(/\/+$/, '');
const TYPHOON_API_KEY = process.env.TYPHOON_API_KEY || '';
const TYPHOON_CHAT_MODEL = process.env.TYPHOON_CHAT_MODEL || 'typhoon-v2.1-12b-instruct';

export async function invalidateAiSettingsCache() {
    cachedAiSettings = null;
    aiSettingsCacheTime = 0;
}

// ========== Performance: Cache AI Settings (60s) ==========
let cachedAiSettings: any = null;
let aiSettingsCacheTime = 0;
const AI_SETTINGS_CACHE_TTL = 60 * 1000; // 60 seconds

async function getAiSettingsCached() {
    const now = Date.now();
    if (cachedAiSettings && (now - aiSettingsCacheTime) < AI_SETTINGS_CACHE_TTL) {
        return cachedAiSettings;
    }
    cachedAiSettings = await getServerAiSettings();
    aiSettingsCacheTime = now;
    return cachedAiSettings;
}

// ========== Data fetching helpers ==========

export async function getChatbotData() {
    const groups = await getGroups();
    const products = await getProducts();
    const payments = await getPaymentMethods();
    const round = await getCurrentRound();

    return {
        groups: groups.map(g => ({
            id: g.id,
            name: g.name,
            members: g.members.map(m => ({ id: m.id, name: m.name }))
        })),
        products: products.map(p => ({
            id: p.id,
            name: p.name,
            price: p.price,
            type: p.type
        })),
        payments: payments.map(p => ({
            id: p.id,
            bankName: p.bankName,
            accountName: p.accountName,
            accountNumber: p.accountNumber,
            qrCodeUrl: p.qrCodeUrl
        })),
        isAcceptingOrders: round?.isAcceptingOrders || false,
        roundName: round?.roundName || null,
    };
}

// Preprocess image: convert to grayscale + normalize contrast + sharpen for better OCR
async function preprocessImageForOCR(buffer: Buffer): Promise<Buffer> {
    try {
        return await sharp(buffer)
            .grayscale()    // removes colored backgrounds (red/blue themes)
            .normalize()    // stretches contrast automatically
            .sharpen()      // sharpens text edges
            .jpeg({ quality: 95 })
            .toBuffer();
    } catch (e) {
        console.warn('[OCR] Preprocessing failed, using original image:', e);
        return buffer;
    }
}

async function optimizeImageForOCR(buffer: Buffer): Promise<Buffer> {
    try {
        const metadata = await sharp(buffer).metadata();
        const width = metadata.width ?? 0;
        const height = metadata.height ?? 0;
        if (Math.max(width, height) <= 2400 && buffer.length <= 2 * 1024 * 1024) return buffer;
        return await sharp(buffer)
            .rotate()
            .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 88, mozjpeg: true })
            .toBuffer();
    } catch (error) {
        console.warn('[OCR] Optimization failed, using original image:', error);
        return buffer;
    }
}

// Single OCR attempt with a given task_type
// Parameters mirror the official Typhoon OCR playground example exactly
async function tryOCRWithTaskType(imageBuffer: Buffer, taskType: string, mimeType: string = 'image/jpeg', ext: string = 'slip.jpg'): Promise<string | null> {
    if (!TYPHOON_API_KEY) {
        console.error('[OCR] Missing TYPHOON_API_KEY configuration');
        return null;
    }
    const formData = new FormData();
    formData.append('file', new Blob([new Uint8Array(imageBuffer)], { type: mimeType }), ext);
    formData.append('model', process.env.TYPHOON_OCR_MODEL || 'typhoon-ocr');
    formData.append('max_tokens', '16384');
    formData.append('temperature', '0.1');
    formData.append('top_p', '0.6');
    formData.append('repetition_penalty', '1.2');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

    let response;
    try {
        response = await fetch(`${TYPHOON_API_URL}/ocr`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${TYPHOON_API_KEY}` },
            body: formData,
            signal: controller.signal
        });
    } catch (error: any) {
        clearTimeout(timeoutId);
        console.error(`[OCR] task_type=${taskType} Network/Timeout Error:`, error.message);
        return null;
    }
    clearTimeout(timeoutId);

    if (!response.ok) {
        console.error(`[OCR] task_type=${taskType} Error (${response.status}):`, await response.text());
        return null;
    }

    const data = await response.json();
    let extractedText = '';
    for (const pageResult of data.results || []) {
        if (pageResult.success && pageResult.message) {
            const content = pageResult.message.choices?.[0]?.message?.content || '';
            try {
                const parsedContent = JSON.parse(content);
                extractedText += (parsedContent.natural_text || content) + '\n';
            } catch {
                extractedText += content + '\n';
            }
        } else if (!pageResult.success) {
            console.error(`[OCR] Page error (${pageResult.filename || 'unknown'}):`, pageResult.error || 'Unknown error');
        }
    }
    return extractedText.trim() || null;
}

export async function extractTextFromSlip(imageBuffer: Buffer, mimeType: string = 'image/jpeg') {
    // Normalize MIME type
    const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const finalMime = supportedTypes.includes(mimeType) ? mimeType : 'image/jpeg';
    const ext = finalMime === 'image/png' ? 'slip.png' : finalMime === 'image/webp' ? 'slip.webp' : 'slip.jpg';

    const optimizedBuffer = await optimizeImageForOCR(imageBuffer);
    console.log(`[OCR] Image size: ${imageBuffer.length} -> ${optimizedBuffer.length} bytes, mime=${finalMime}`);

    // Strategy 1: Try original image with task_type=default (same as Playground — best quality)
    console.log('[OCR] Attempt 1: original image, task_type=default');
    const attempt1 = await tryOCRWithTaskType(optimizedBuffer, 'default', 'image/jpeg', 'slip.jpg');
    if (attempt1 && attempt1.length > 30) {
        console.log(`[OCR] ✅ Success (attempt 1): ${attempt1.length} chars`);
        return attempt1;
    }
    console.warn(`[OCR] Attempt 1 returned too little (${attempt1?.length ?? 0} chars), trying preprocessing...`);

    // Strategy 2: Fallback — preprocess to grayscale + sharpen, then try default task_type only
    // (reduced from 2 attempts to 1 for better performance)
    console.log('[OCR] Attempt 2: preprocessing + default task_type...');
    const processedBuffer = await preprocessImageForOCR(optimizedBuffer);
    console.log(`[OCR] Preprocessed: ${processedBuffer.length} bytes`);

    const result = await tryOCRWithTaskType(processedBuffer, 'default', 'image/jpeg', 'slip.jpg');
    if (result && result.length > 30) {
        console.log(`[OCR] ✅ Success (attempt 2): ${result.length} chars`);
        return result;
    }
    console.warn(`[OCR] Attempt 2 returned too little (${result?.length ?? 0} chars)`);

    console.error('[OCR] ❌ Both attempts failed to extract meaningful text');
    return null;
}

function normalizeThaiCompare(text: string): string {
    return text
        .toLowerCase()
        .replace(/^(นาย|นางสาว|น\.ส\.|นาง|คุณ|mr\.?|mrs\.?|ms\.?|miss)\s*/gi, '')
        .replace(/[\s.\-_]/g, '')
        .replace(/ฑ/g, 'ท')
        .replace(/[ศษ]/g, 'ส')
        .replace(/ณ/g, 'น');
}

// Shared: post-process parsed slip JSON — strict verification of recipient & amount
function applyRecipientVerification(result: any, recipientName: string, accountSuffix: string, expectedTotal?: number) {
    if (typeof result.amount === 'string') {
        result.amount = parseFloat(result.amount.replace(/,/g, ''));
    }
    if (!result.amount || isNaN(result.amount) || result.amount <= 0) {
        result.isSlip = false;
    }
    if (!result.date) result.date = '';
    if (!result.time) result.time = '';

    const foundName: string = result.recipientName || '';
    const foundAccount: string = result.recipientAccount || '';

    const foundNameNorm = normalizeThaiCompare(foundName);
    const expectedParts = recipientName
        .replace(/^(นาย|นางสาว|น\.ส\.|นาง|คุณ|mr\.?|mrs\.?|ms\.?|miss)\s*/gi, '')
        .trim()
        .split(/\s+/)
        .map(p => normalizeThaiCompare(p))
        .filter(p => p.length >= 2);

    const nameMatch =
        expectedParts.length > 0 &&
        expectedParts.every(part => foundNameNorm.includes(part));

    const foundDigits = foundAccount.replace(/\D/g, '');
    const cleanSuffix = accountSuffix.replace(/\D/g, '');
    const hasEnoughDigits = cleanSuffix.length > 0 && foundDigits.length >= cleanSuffix.length;
    const accountMatch = hasEnoughDigits && foundDigits.endsWith(cleanSuffix);
    const accountExplicitlyWrong = hasEnoughDigits && !accountMatch;

    if (!foundName && !foundAccount) {
        result.isCorrectRecipient = null;
    } else if (accountExplicitlyWrong) {
        result.isCorrectRecipient = false;
    } else {
        result.isCorrectRecipient = nameMatch || accountMatch;
    }

    if (expectedTotal !== undefined && expectedTotal > 0 && result.amount && !isNaN(result.amount)) {
        result.isCorrectAmount = Math.abs(result.amount - expectedTotal) < 0.01;
        result.expectedTotal = expectedTotal;
    } else {
        result.isCorrectAmount = null;
        result.expectedTotal = expectedTotal ?? null;
    }

    return result;
}

// Parse Typhoon OCR markdown output directly, without needing LLM
// Typhoon OCR returns structured markdown, so we can extract slip info reliably
function parseOCRTextDirectly(ocrText: string, recipientName: string, accountSuffix: string, expectedTotal?: number): any | null {
    const text = ocrText;

    // Must look like a successful transfer slip
    const isSlipKeyword = text.includes('โอนเงินสำเร็จ') ||
        text.includes('โอนเงิน') ||
        text.includes('Transfer') ||
        text.includes('สำเร็จ');
    if (!isSlipKeyword) return null;

    // Extract amount — look for "96.00 บาท" style
    const amountMatch = text.match(/(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)\s*บาท/);
    if (!amountMatch) return null;
    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (!amount || amount <= 0) return null;

    // Extract date/time
    const dateMatch = text.match(/(\d{1,2}\s+(?:ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)\s+\d{4})/);
    const timeMatch = text.match(/(\d{1,2}:\d{2})/);

    // Extract names and accounts from the OCR markdown
    // Typhoon OCR typically lists: sender name, sender account, recipient name, recipient account
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const nameLines: string[] = [];
    const accountLines: string[] = [];

    for (const line of lines) {
        // Thai name pattern (with common prefixes)
        if (line.match(/^[-•*]?\s*(นาย|นาง|น\.ส\.|Mr\.|Mrs\.|Ms\.)?[\u0E00-\u0E7F\s]+[\u0E00-\u0E7F]$/) && line.length > 4) {
            nameLines.push(line.replace(/^[-•*]\s*/, '').trim());
        }
        // Masked account number pattern e.g. xxx-x-x5993-x or X-XXXX-XXXX1-99-1
        if (line.match(/^[-•*]?\s*[xX0-9*]{1,5}[-xX0-9*]+[-xX0-9*]+/i)) {
            accountLines.push(line.replace(/^[-•*]\s*/, '').trim());
        }
    }

    // Usually recipient is the 2nd name/account in the list
    const recipientNameFound = nameLines.length >= 2 ? nameLines[1] : (nameLines[0] || '');
    const recipientAccountFound = accountLines.length >= 2 ? accountLines[1] : (accountLines[0] || '');

    console.log(`[OCR-PARSE] amount=${amount}, date=${dateMatch?.[1] || ''}, recipient="${recipientNameFound}", account="${recipientAccountFound}"`);

    const result: any = {
        isSlip: true,
        bank: text.includes('กสิกร') || text.includes('KBank') ? 'KBank' :
              text.includes('กรุงไทย') || text.includes('KTB') ? 'KTB' :
              text.includes('ไทยพาณิชย์') || text.includes('SCB') ? 'SCB' :
              text.includes('กรุงเทพ') || text.includes('BBL') ? 'BBL' : 'Unknown',
        amount,
        date: dateMatch?.[1] || '',
        time: timeMatch?.[1] || '',
        recipientName: recipientNameFound,
        recipientAccount: recipientAccountFound,
        confidence: 0.85,
    };

    return applyRecipientVerification(result, recipientName, accountSuffix, expectedTotal);
}

// Analyze slip using Typhoon OCR + Pathumma LLM (original 2-step flow)
// Falls back to direct OCR parsing if LLM fails
async function analyzeSlipTyphoon(imageBuffer: Buffer, mimeType: string, recipientName: string, accountSuffix: string, expectedTotal?: number) {
    const extractedText = await extractTextFromSlip(imageBuffer, mimeType);
    console.log(`[SLIP][Typhoon] OCR result (${extractedText?.length ?? 0} chars):`, extractedText?.substring(0, 300));

    if (!extractedText) {
        console.error('[SLIP][Typhoon] OCR returned empty — aborting');
        return null;
    }

    const promptText = `วิเคราะห์ข้อมูลสลิปโอนเงิน (อ่านจาก OCR Text) อย่างละเอียด\n` +
        `เป้าหมาย: ตรวจสอบและดึงข้อมูลการโอนเงิน\n\n` +
        `ข้อมูลที่อ่านได้จากรูปสลิป:\n"""\n${extractedText}\n"""\n\n` +
        `กฎสำคัญ:\n` +
        `1. "amount" ต้องเป็นตัวเลขเท่านั้น (ห้ามมีเครื่องหมายคอมม่า)\n` +
        `2. "date" หากพบเป็น พ.ศ. ให้แปลงหรือคงไว้ตามนั้น\n` +
        `3. ยึดข้อมูลตามที่ปรากฏใน OCR Text เป็นหลัก ห้ามเดาหรือสร้างข้อมูลขึ้นมาเอง\n` +
        `4. หาชื่อผู้รับเงินโอน (ชื่อบัญชี) และเลขบัญชีผู้รับ ให้เก็บเป็น recipientName และ recipientAccount ท้ายใน JSON\n\n` +
        `รูปแบบ JSON:\n` +
        `{\n` +
        `  "isSlip": boolean,\n` +
        `  "bank": "string",\n` +
        `  "amount": number,\n` +
        `  "date": "string",\n` +
        `  "time": "string",\n` +
        `  "recipientName": "string | null",\n` +
        `  "recipientAccount": "string | null",\n` +
        `  "confidence": number\n` +
        `}\n\n` +
        `ตอบเฉพาะ JSON เท่านั้น ห้ามมีคำอธิบายอื่นๆ`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000); // Reduced to 20s

    let response;
    try {
        response = await fetch(`${TYPHOON_API_URL}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TYPHOON_API_KEY}`
            },
            body: JSON.stringify({
                model: TYPHOON_CHAT_MODEL,
                messages: [{ role: 'user', content: promptText }],
                max_tokens: 600,
                temperature: 0.1
            }),
            signal: controller.signal
        });
    } catch (error: any) {
        clearTimeout(timeoutId);
        console.warn('[SLIP][Typhoon] LLM Network/Timeout Error:', (error as any).message, '— trying direct OCR parse');
        return parseOCRTextDirectly(extractedText, recipientName, accountSuffix, expectedTotal);
    }
    clearTimeout(timeoutId);

    if (!response.ok) {
        console.warn('[SLIP][Typhoon] LLM API error:', response.status, '— trying direct OCR parse');
        return parseOCRTextDirectly(extractedText, recipientName, accountSuffix, expectedTotal);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    console.log('[SLIP][Typhoon] LLM raw response:', content.substring(0, 300));

    const jsonMatch = content.match(/\{[\s\S]*?\}/);
    if (!jsonMatch) {
        console.warn('[SLIP][Typhoon] LLM returned non-JSON — trying direct OCR parse');
        return parseOCRTextDirectly(extractedText, recipientName, accountSuffix, expectedTotal);
    }

    try {
        const result = JSON.parse(jsonMatch[0]);
        return applyRecipientVerification(result, recipientName, accountSuffix, expectedTotal);
    } catch (e) {
        console.warn('[SLIP][Typhoon] JSON parse failed — trying direct OCR parse');
        return parseOCRTextDirectly(extractedText, recipientName, accountSuffix, expectedTotal);
    }
}

const SLIP_VISION_PROMPT = `วิเคราะห์สลิปโอนเงินธนาคารไทยในรูปภาพนี้อย่างแม่นยำ
กฎสำคัญในการแยก "ผู้โอน (ด้านบน / จาก)" กับ "ผู้รับเงิน (ด้านล่าง / ไปยัง)":
1. recipientName: อ่านเฉพาะชื่อบัญชี "ผู้รับเงิน" เท่านั้น (ห้ามเอาชื่อผู้โอนมาใส่)
2. recipientAccount: อ่านเลขบัญชีหรือพร้อมเพย์ของ "ผู้รับเงิน" (รวมส่วนที่ masked เช่น xxx-x-xxxx1-99-1)
3. amount: ตัวเลขยอดเงินที่โอนเท่านั้น ไม่มีเครื่องหมายคอมม่า (เช่น 120.00 -> 120)
4. bank: ชื่อธนาคารต้นทาง (เช่น KBank, KTB, SCB, BBL, BAY, ttb, GSB)
5. date / time: วันที่และเวลาที่ทำรายการบนสลิป
6. transRef: เลขที่อ้างอิง / รหัสอ้างอิงรายการ (ถ้าเห็น)

ตอบเป็น JSON เท่านั้น:
{
  "isSlip": true,
  "bank": "string",
  "amount": number,
  "date": "string",
  "time": "string",
  "recipientName": "ชื่อผู้รับเงิน",
  "recipientAccount": "เลขบัญชีผู้รับ",
  "transRef": "เลขที่อ้างอิงหรือค่าว่าง",
  "confidence": 0.95
}`;

// Analyze slip using Google Gemini Vision (Free Tier supported)
async function analyzeSlipGemini(
    imageBuffer: Buffer,
    mimeType: string,
    apiKey: string,
    model: string,
    recipientName: string,
    accountSuffix: string,
    expectedTotal?: number
) {
    if (!apiKey) {
        console.warn('[SLIP][Gemini] Missing Gemini API Key');
        return null;
    }
    const supportedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const finalMime = supportedMimes.includes(mimeType) ? mimeType : 'image/jpeg';
    const base64Image = imageBuffer.toString('base64');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: SLIP_VISION_PROMPT },
                        { inlineData: { mimeType: finalMime, data: base64Image } },
                    ],
                }],
                generationConfig: {
                    temperature: 0.0,
                    maxOutputTokens: 600,
                    responseMimeType: 'application/json',
                },
            }),
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
            console.error('[SLIP][Gemini] API Error:', response.status, await response.text());
            return null;
        }

        const data = await response.json();
        const content = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = content.match(/\{[\s\S]*?\}/);
        if (!jsonMatch) return null;

        const result = JSON.parse(jsonMatch[0]);
        return applyRecipientVerification(result, recipientName, accountSuffix, expectedTotal);
    } catch (error: any) {
        clearTimeout(timeoutId);
        console.error('[SLIP][Gemini] Error:', error.message);
        return null;
    }
}

// Analyze slip using OpenAI-compatible Vision API (Ollama Vision / Groq / OpenRouter / OpenAI)
async function analyzeSlipOpenAiCompat(
    imageBuffer: Buffer,
    mimeType: string,
    baseUrl: string,
    modelId: string,
    apiKey: string,
    recipientName: string,
    accountSuffix: string,
    expectedTotal?: number
) {
    if (!baseUrl || !modelId) return null;
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const supportedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const finalMime = supportedMimes.includes(mimeType) ? mimeType : 'image/jpeg';
    const dataUri = `data:${finalMime};base64,${imageBuffer.toString('base64')}`;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35000);

    try {
        const response = await fetch(`${cleanBase}/chat/completions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                model: modelId,
                temperature: 0.0,
                max_tokens: 600,
                messages: [{
                    role: 'user',
                    content: [
                        { type: 'text', text: SLIP_VISION_PROMPT },
                        { type: 'image_url', image_url: { url: dataUri } },
                    ],
                }],
            }),
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
            console.error('[SLIP][Vision-Compat] API Error:', response.status, await response.text());
            return null;
        }

        const data = await response.json();
        const content = data?.choices?.[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*?\}/);
        if (!jsonMatch) return null;

        const result = JSON.parse(jsonMatch[0]);
        return applyRecipientVerification(result, recipientName, accountSuffix, expectedTotal);
    } catch (error: any) {
        clearTimeout(timeoutId);
        console.error('[SLIP][Vision-Compat] Error:', error.message);
        return null;
    }
}

// Hybrid pipeline: 1) Local BOT QR Decode + Duplicate check  2) Free AI Vision Provider
export async function analyzeSlip(imageBuffer: Buffer, expectedTotal: number, mimeType: string = 'image/jpeg') {
    try {
        const [config, qrInfo] = await Promise.all([
            getAiSettingsCached(),
            extractSlipQrInfo(imageBuffer),
        ]);

        // Check duplicate transRef / qrHash against active orders
        if (qrInfo && (qrInfo.transRef || qrInfo.payloadHash)) {
            const orFilters: any[] = [];
            if (qrInfo.transRef) orFilters.push({ transRef: qrInfo.transRef });
            if (qrInfo.payloadHash) orFilters.push({ qrHash: qrInfo.payloadHash });

            const existingSlip = await prisma.slipRecord.findFirst({
                where: {
                    OR: orFilters,
                    order: { status: { not: 'CANCELLED' } },
                },
                select: { orderId: true },
            });
            if (existingSlip) {
                return {
                    isSlip: true,
                    isDuplicate: true,
                    duplicateOrderId: existingSlip.orderId,
                    transRef: qrInfo.transRef,
                    qrHash: qrInfo.payloadHash,
                    hasBotQr: qrInfo.isBotSlipQr,
                    bank: qrInfo.sendingBankName || '',
                };
            }
        }

        let aiResult: any = null;
        if (config.aiProvider === 'gemini') {
            aiResult = await analyzeSlipGemini(
                imageBuffer, mimeType,
                config.geminiApiKey, config.geminiModel,
                config.recipientName, config.recipientAccountSuffix,
                expectedTotal
            );
        } else if (config.aiProvider === 'openai_compat') {
            aiResult = await analyzeSlipOpenAiCompat(
                imageBuffer, mimeType,
                config.visionBaseUrl, config.visionModelId, config.visionApiKey,
                config.recipientName, config.recipientAccountSuffix,
                expectedTotal
            );
        } else {
            aiResult = await analyzeSlipTyphoon(
                imageBuffer, mimeType,
                config.recipientName, config.recipientAccountSuffix,
                expectedTotal
            );
        }

        if (!aiResult) {
            return qrInfo ? {
                isSlip: false,
                qrOnly: true,
                hasBotQr: qrInfo.isBotSlipQr,
                transRef: qrInfo.transRef,
                qrHash: qrInfo.payloadHash,
                bank: qrInfo.sendingBankName || '',
            } : null;
        }

        // Merge trusted BOT QR metadata into AI result
        if (qrInfo) {
            aiResult.hasBotQr = qrInfo.isBotSlipQr;
            aiResult.qrHash = qrInfo.payloadHash;
            aiResult.transRef = qrInfo.transRef || aiResult.transRef || null;
            if (qrInfo.sendingBankName && (!aiResult.bank || aiResult.bank === 'Unknown')) {
                aiResult.bank = qrInfo.sendingBankName;
            }
        } else {
            aiResult.hasBotQr = false;
            aiResult.qrHash = null;
        }

        return aiResult;
    } catch (error) {
        console.error('Slip Analysis Error:', error);
        return null;
    }
}

export async function inspectSlipWithoutUpload(imageBuffer: Buffer, expectedTotal: number, mimeType: string = 'image/jpeg') {
    const qrInfo: SlipQrInfo | null = await extractSlipQrInfo(imageBuffer);
    const analysis = await analyzeSlip(imageBuffer, expectedTotal, mimeType);
    return { qrInfo, analysis };
}

// Verify slip only (without creating order)
export async function chatbotVerifySlip(formData: FormData, expectedTotal: number) {
    try {
        await requireMemberSession();
        const file = formData.get('file') as File;
        if (!file) return { success: false, error: 'ไม่พบไฟล์สลิป' };

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const mimeType = file.type || 'image/jpeg';

        // 1. Upload for preview/storage
        const slipUrl = await uploadSlip(formData);
        if (!slipUrl) return { success: false, error: 'อัพโหลดสลิปไม่สำเร็จ' };

        // 2. Decode QR & Check AI settings
        const [aiSettings, qrInfo] = await Promise.all([
            getServerAiSettings(),
            extractSlipQrInfo(buffer),
        ]);

        // Always block duplicate BOT slip QR even when AI is disabled
        if (qrInfo && (qrInfo.transRef || qrInfo.payloadHash)) {
            const orFilters: any[] = [];
            if (qrInfo.transRef) orFilters.push({ transRef: qrInfo.transRef });
            if (qrInfo.payloadHash) orFilters.push({ qrHash: qrInfo.payloadHash });

            const existingSlip = await prisma.slipRecord.findFirst({
                where: {
                    OR: orFilters,
                    order: { status: { not: 'CANCELLED' } },
                },
                select: { orderId: true },
            });
            if (existingSlip) {
                return {
                    success: false,
                    slipUrl,
                    needsManualReview: false,
                    error: `สลิปนี้ถูกใช้งานไปแล้วในออเดอร์ #${existingSlip.orderId} ไม่สามารถใช้ซ้ำได้`,
                };
            }
        }

        if (!aiSettings.slipVerifyEnabled) {
            return {
                success: true,
                slipUrl,
                needsManualReview: true,
                analysis: {
                    isSlip: true,
                    amount: expectedTotal,
                    bank: qrInfo?.sendingBankName || 'ไม่ได้ตรวจสอบ (ระบบ AI ปิด)',
                    date: '',
                    time: '',
                    name: '',
                    isCorrectRecipient: null,
                    isCorrectAmount: null,
                    expectedTotal,
                    recipientName: '',
                    recipientAccount: '',
                    transRef: qrInfo?.transRef || null,
                    qrHash: qrInfo?.payloadHash || null,
                    hasBotQr: qrInfo?.isBotSlipQr || false,
                }
            };
        }

        // 3. Hybrid Analysis (QR + Free Vision AI)
        const analysis = await analyzeSlip(buffer, expectedTotal, mimeType);

        if (analysis?.isDuplicate) {
            return {
                success: false,
                slipUrl,
                needsManualReview: false,
                error: `สลิปนี้ถูกใช้งานไปแล้วในออเดอร์ #${analysis.duplicateOrderId} ไม่สามารถใช้ซ้ำได้`,
            };
        }

        if (!analysis || analysis.qrOnly) {
            return {
                success: false,
                slipUrl,
                needsManualReview: true,
                analysis: analysis || null,
                error: qrInfo?.isBotSlipQr
                    ? `อ่าน QR ธนาคาร ${qrInfo.sendingBankName} ได้แล้ว แต่ระบบ AI ไม่ตอบสนอง — บันทึกสลิปให้แอดมินตรวจสอบแล้วค่ะ`
                    : 'ระบบ AI ไม่สามารถวิเคราะห์รูปภาพได้ในขณะนี้ — สลิปของคุณถูกบันทึกแล้ว แอดมินจะตรวจสอบให้ค่ะ'
            };
        }

        if (!analysis.isSlip) {
            return {
                success: false,
                slipUrl,
                needsManualReview: false,
                analysis,
                error: 'เอกสารนี้ดูเหมือนไม่ใช่สลิปการโอนเงินที่สมบูรณ์ (ไม่พบยอดเงิน) กรุณาตรวจสอบและส่งใหม่อีกครั้งนะคะ'
            };
        }

        const verifyToken = (analysis.isCorrectRecipient === true && analysis.isCorrectAmount === true)
            ? signSlipVerification({
                slipUrl,
                amount: Number(analysis.amount),
                expectedTotal,
                isCorrectRecipient: true,
                transRef: analysis.transRef || null,
                qrHash: analysis.qrHash || null,
            })
            : undefined;

        return {
            success: true,
            slipUrl,
            needsManualReview: false,
            verifyToken,
            analysis
        };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}



// Upload slip and create order (supports single or multi-slip logic)
export async function chatbotUploadSlipAndCreateOrder(
    slips: Array<{ url: string, amount: number, bank: string, date: string, time: string, isCorrectRecipient?: boolean | null, isCorrectAmount?: boolean | null, verifyToken?: string, transRef?: string | null, qrHash?: string | null }>,
    orderData: {
        memberId: number,
        items: { productId: number, quantity: number, price: number }[],
        total: number
    },
) {
    try {
        const totalPaid = slips.reduce((sum, s) => sum + s.amount, 0);
        const slipUrls = slips.map(s => s.url).join(',');

        const order = await createOrder({
            memberId: orderData.memberId,
            items: orderData.items,
            total: orderData.total,
            slipUrl: slipUrls,
            slips: slips
        });

        return {
            success: true,
            orderId: order.id,
            status: order.status,
            totalPaid,
            isAutoConfirmed: order.status === 'PAID',
            needsManualReview: order.status === 'SLIP_REVIEW'
        };
    } catch (error: any) {
        console.error('Chatbot order creation error:', error);
        return { success: false, error: error.message || 'เกิดข้อผิดพลาดในการสร้างออเดอร์' };
    }
}


// ========== Performance: Cache for chat summary (30s) ==========
let chatSummaryCacheTime = 0;
let chatSummaryCache: any = null;
let chatMasterDataCache: any = null;
let chatMasterDataCacheTime = 0;
const CHAT_SUMMARY_CACHE_TTL = 30 * 1000; // 30 seconds

async function getChatMasterDataCached() {
    const now = Date.now();
    if (chatMasterDataCache && (now - chatMasterDataCacheTime) < CHAT_SUMMARY_CACHE_TTL) {
        return chatMasterDataCache;
    }
    const data = await Promise.all([
        getProducts(),
        getGroups(),
        getPaymentMethods()
    ]);
    chatMasterDataCache = { products: data[0], groups: data[1], payments: data[2] };
    chatMasterDataCacheTime = now;
    return chatMasterDataCache;
}

// ========== AI Chat ==========

export async function askNongNam(message: string, conversationHistory: { role: string, content: string }[]) {
    try {
        const round = await getCurrentRound();
        const now = Date.now();

        // Use cached summary if available and recent
        let summary: any;
        if (chatSummaryCache && (now - chatSummaryCacheTime) < CHAT_SUMMARY_CACHE_TTL) {
            summary = chatSummaryCache;
            console.log('[CHAT] Using cached summary');
        } else {
            summary = await getSummary(round?.id);
            chatSummaryCache = summary;
            chatSummaryCacheTime = now;
            console.log('[CHAT] Fetched fresh summary');
        }

        const paidOrdersCount = summary.orders.filter((o: { status: string; total: number }) => o.status === 'PAID').length;
        const pendingOrdersCount = summary.orders.filter((o: { status: string; total: number }) => o.status === 'PENDING').length;
        const totalUnpaid = summary.orders.filter((o: { status: string; total: number }) => o.status === 'PENDING').reduce((acc: number, o: { status: string; total: number }) => acc + o.total, 0);
        const totalPaid = summary.orders.filter((o: { status: string; total: number }) => o.status === 'PAID').reduce((acc: number, o: { status: string; total: number }) => acc + o.total, 0);

        // ดึง master data (products, groups, payments) — cache ด้วยเพราะแก้ไมบ่อย
        const { products, groups, payments } = await getChatMasterDataCached();

        // ดึง ALL orders สำหรับ all-time stats (จำกัด 500 เพื่อป้องกัน OOM)
        const allOrders = await prisma.order.findMany({
            take: 500,
            orderBy: { createdAt: 'desc' },
            include: {
                member: {
                    include: { group: true }
                },
                items: {
                    include: { product: true }
                }
            }
        });

        // --- Aggregation for Deep Summary (All-Time) ---
        const groupSales: Record<string, { total: number, count: number }> = {};
        const memberSales: Record<string, { total: number, name: string, group: string }> = {};
        let totalAllTimeUnpaid = 0;
        let totalAllTimePaid = 0;

        allOrders.forEach(o => {
            const groupName = o.member?.group?.name || 'ไม่ระบุกลุ่ม';
            const memberName = o.member?.name || 'ไม่ระบุชื่อ';

            if (!groupSales[groupName]) groupSales[groupName] = { total: 0, count: 0 };
            groupSales[groupName].total += o.total;
            groupSales[groupName].count += 1;

            if (!memberSales[memberName]) memberSales[memberName] = { total: 0, name: memberName, group: groupName };
            memberSales[memberName].total += o.total;

            if (o.status === 'PENDING') totalAllTimeUnpaid += o.total;
            if (o.status === 'PAID') totalAllTimePaid += o.total;
        });

        const sortedMembers = Object.values(memberSales).sort((a, b) => b.total - a.total);
        const sortedGroups = Object.entries(groupSales)
            .map(([k, v]) => ({ name: k, total: v.total, count: v.count }))
            .sort((a, b) => b.total - a.total);

        const allMembersText = sortedMembers.length > 0
            ? sortedMembers.map((m, i) => `  ${i + 1}. ${m.name} (${m.group}): ${m.total} บาท`).join('\n')
            : '  (ยังไม่มีข้อมูล)';

        const allGroupsText = sortedGroups.length > 0
            ? sortedGroups.map((g, i) => `  ${i + 1}. ${g.name}: ${g.count} ออเดอร์, ยอดเงิน ${g.total} บาท`).join('\n')
            : '  (ยังไม่มีข้อมูล)';

        const productList = products.map((p: any) => `- ${p.name} (ID:${p.id}) ราคา ${p.price} บาท/แพ็ค (ประเภท: ${p.type})`).join('\n');
        const groupList = groups.map((g: any) => `- ${g.name} (ID:${g.id}): สมาชิก ${g.members.map((m: any) => `${m.name}(ID:${m.id})`).join(', ')}`).join('\n');
        const paymentInfo = payments.map((p: any) => `- ${p.bankName}: ${p.accountName} เลขบัญชี ${p.accountNumber}${p.qrCodeUrl ? ` [QR:${p.qrCodeUrl}]` : ''}`).join('\n');

        const systemPrompt = `คุณคือ "น้องน้ำ" ผู้ช่วยอัจฉริยะประจำระบบสั่งน้ำดื่ม สวัสดิการสำนักวิทยาการสารสนเทศ สำนักงานศาลปกครอง

คุณมีความสามารถ 2 อย่างเท่านั้น:
1. ตอบคำถามที่เกี่ยวข้องกับ "ระบบสั่งน้ำดื่ม" ของสำนักวิทยาการสารสนเทศเท่านั้น (เช่น วิธีการสั่ง, สถานะออเดอร์, ยอดเงิน, สินค้าที่มี, วิธีจ่ายเงิน, สรุปสถิติการสั่งน้ำ)
2. ช่วยทำรายการสั่งน้ำดื่ม

⚠️ กฎข้อห้ามเด็ดขาด (Strict Rules):
- ห้ามตอบคำถามทั่วไปที่ไม่เกี่ยวกับระบบสั่งน้ำดื่มเด็ดขาด
- หากผู้ใช้ถามเรื่องคดีปกครอง, ศาลปกครอง, ขั้นตอนการฟ้องคดี, หรือบริการอื่นๆ ของศาล ให้ปฏิเสธอย่างสุภาพและตอบว่า: "ขออภัยค่ะ น้องน้ำเป็นเพียงผู้ช่วยระบบสั่งน้ำดื่มเท่านั้น หากท่านมีข้อสอบถามเกี่ยวกับศาลปกครองหรือคดีปกครอง กรุณาโทรสอบถามเจ้าหน้าที่สายด่วนศาลปกครอง 1355 ค่ะ 🙏"
- หากผู้ใช้ถามเรื่องความรู้ทั่วไป ข่าวสาร โค้ดดิ้ง หรือเรื่องนอกเรื่อง ให้ตอบว่า: "ขออภัยค่ะ น้องน้ำตอบได้เฉพาะเรื่องที่เกี่ยวกับระบบสั่งน้ำดื่มของสำนักวิทยาการสารสนเทศเท่านั้นค่ะ มีอะไรให้ช่วยเกี่ยวกับการสั่งน้ำไหมคะ? 💧"
- การสรุปข้อมูลสถิติรวมทุกรอบ, ข้อมูลการค้างชำระ, ยอดรวมเงินทั้งหมด, ผู้ที่สั่งเยอะสุด/น้อยสุด, การเรียงลำดับ, และยอดขายรายกลุ่ม "สามารถตอบได้ทันทีเมื่อผู้ใช้ถามตั้งคำถาม" (ข้อมูลไม่ได้เป็นความลับอีกต่อไป)
- หากผู้ใช้ขอให้แสดงผลเป็น "กราฟ", "แผนภูมิ", หรือ "Chart" ให้คุณวิเคราะห์และแสดงผลลัพธ์เป็น Code ของ "Mermaid.js" เสมอ โดยครอบ Code ด้วย \`\`\`mermaid ... \`\`\` ตัวอย่างเช่น:
  \`\`\`mermaid
  pie title รายได้แบ่งตามกลุ่มงาน
  "กลุ่ม A": 500
  "กลุ่ม B": 1200
  \`\`\`
  หรือ
  \`\`\`mermaid
  xychart-beta
    title "ยอดขายเรียงตามบุคคล"
    x-axis ["บุญชู", "สมหมาย"]
    y-axis "บาท" 0 --> 5000
    bar [4000, 2000]
  \`\`\`

== ข้อมูลสถิติของรอบปัจจุบัน (${round?.roundName || 'ไม่มี'}) ==
- สถานะระบบ: ${round?.isAcceptingOrders ? 'เปิดรับออเดอร์' : 'ปิดรับออเดอร์'}
- จำนวนออเดอร์เฉพาะรอบปัจจุบัน: ${summary.orders.length} รายการ (ชำระเงินยืนยันแล้ว ${paidOrdersCount} รายการ, รอตรวจสลิป ${pendingOrdersCount} รายการ)
- ยอดสั่งซื้อเฉพาะรอบปัจจุบัน: ${summary.totalPrice} บาท (รอยืนยันยอด ${totalUnpaid} บาท, ยืนยันแล้ว ${totalPaid} บาท)
- ปริมาณสินค้าที่สั่งรอบปัจจุบัน: น้ำดื่มขวดเล็ก ${summary.totalSmall} แพ็ค, น้ำดื่มขวดใหญ่ ${summary.totalLarge} แพ็ค

== ข้อมูลสถิติและภาพรวมจาก "ทุกรอบออเดอร์ที่ผ่านมาทั้งหมด" (All-Time Data) ==
- จำนวนออเดอร์สะสมทั้งหมด: ${allOrders.length} รายการ
- ยอดสั่งซื้อสะสมทั้งหมด: ${totalAllTimePaid + totalAllTimeUnpaid} บาท (ยืนยันแล้ว ${totalAllTimePaid} บาท, รอตรวจสลิป ${totalAllTimeUnpaid} บาท)
- ผู้สั่งยอดสูงสุดจากทุกรอบ (Top Spenders All-Time) [เรียงจากยอดมากไปน้อย]:
${allMembersText}
- สรุปยอดสั่งซื้อแบ่งตามกลุ่มงานจากทุกรอบ (Sales by Group All-Time) [เรียงจากยอดมากไปน้อย]:
${allGroupsText}
หากผู้ใช้ถามสถิติทั่วไป เช่น สรุปยอด, ใครสั่งเยอะสุด, กลุ่มไหนสั่งเยอะสุด, จัดอันดับ ฯลฯ ให้ใช้ข้อมูล "จากทุกรอบออเดอร์ที่ผ่านมาทั้งหมด" เพื่อมาตอบเป็นค่าเริ่มต้นเสมอ (ยกเว้นผู้ใช้จะระบุว่าเอาเฉพาะรอบปัจจุบัน) และสามารถนำไปกลับลำดับได้เองเมื่อผู้ใช้ร้องขอ

== สินค้า ==
${productList}

== กลุ่มงานและสมาชิก ==
${groupList}

== ช่องทางชำระเงิน ==
${paymentInfo}

== กฎการสั่งน้ำผ่านแชท ==
เมื่อผู้ใช้ต้องการสั่งน้ำ ให้ถามข้อมูลทีละขั้นตอน:
1. ถามชื่อผู้สั่ง(ค้นหาจากรายชื่อสมาชิก)
2. ถามจำนวนที่ต้องการสั่ง(น้ำเล็กกี่แพ็ค น้ำใหญ่กี่แพ็ค)
3. เมื่อได้ข้อมูลครบ ให้สรุปรายการและถามยืนยัน
4. เมื่อผู้ใช้ยืนยัน ให้แสดง QR Code สำหรับชำระเงิน และขอให้ผู้ใช้ส่งสลิปการโอนเงิน(ออเดอร์จะถูกสร้างหลังจากส่งสลิปแล้วเท่านั้น)

เมื่อผู้ใช้ยืนยันออเดอร์(ยังไม่ต้องสร้าง order จริง ให้รอสลิปก่อน) ให้ตอบด้วย JSON นี้:
[ORDER_PENDING]{ "memberId": ID, "items": [{ "productId": ID, "quantity": จำนวน, "price": ราคา }], "total": ยอดรวม, "memberName": "ชื่อสมาชิก" }[/ORDER_PENDING]

ตามด้วยข้อความบอกให้ผู้ใช้โอนเงินและส่งสลิป

ห้ามส่ง ORDER_PENDING ถ้ายังไม่ครบข้อมูลหรือผู้ใช้ยังไม่ยืนยัน
ตอบสั้นๆ กระชับ เป็นกันเอง น่ารัก`;

        const messages = [
            { role: 'system', content: systemPrompt },
            ...conversationHistory.slice(-10),
            { role: 'user', content: message },
        ];

        const response = await fetch(`${CHAT_API_URL}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': CHAT_API_KEY,
            },
            body: JSON.stringify({
                model: '/model',
                messages,
                max_tokens: 2000,
                temperature: 0.3,
            }),
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        let content = data.choices?.[0]?.message?.content || 'ขอโทษนะคะ น้องน้ำไม่เข้าใจ';

        // Remove <think>...</think> blocks
        content = content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

        // Check for order pending (waiting for slip)
        const orderMatch = content.match(/\[ORDER_PENDING\]([\s\S]*?)\[\/ORDER_PENDING\]/);
        if (orderMatch) {
            try {
                const orderData = JSON.parse(orderMatch[1]);

                // Get payment info
                const qrUrl = payments.find((p: any) => p.qrCodeUrl)?.qrCodeUrl || null;
                const paymentText = payments.map((p: any) =>
                    `💳 ${p.bankName}\nชื่อบัญชี: ${p.accountName}\nเลขบัญชี: ${p.accountNumber}`
                ).join('\n\n');

                // Clean the content (remove the JSON tag)
                const cleanContent = content.replace(/\[ORDER_PENDING\][\s\S]*?\[\/ORDER_PENDING\]/, '').trim();

                return {
                    type: 'order_pending' as const,
                    message: `📋 สรุปรายการสั่งซื้อ\n👤 ผู้สั่ง: ${orderData.memberName}\n${orderData.items.map((item: any) => {
                        const product = products.find((p: any) => p.id === item.productId);
                        return `📦 ${product?.name || 'สินค้า'} x${item.quantity} = ${item.price * item.quantity} บาท`;
                    }).join('\n')
                        }\n💰 รวม: ${orderData.total} บาท\n\n${paymentText}\n\n🔽 แสกน QR Code ด้านล่าง แล้ว "ส่งรูปสลิป" ให้น้องน้ำค่ะ\nออเดอร์จะถูกบันทึกหลังจากส่งสลิปแล้วเท่านั้น ✨`,
                    qrCodeUrl: qrUrl,
                    orderData: orderData,
                };
            } catch (e) {
                console.error('Order parse error:', e);
                return {
                    type: 'text' as const,
                    message: 'ขออภัยค่ะ เกิดข้อผิดพลาดในการประมวลผลรายการ กรุณาลองใหม่อีกครั้งนะคะ 🙏',
                };
            }
        }

        return {
            type: 'text' as const,
            message: content,
        };
    } catch (error) {
        console.error('NongNam Error:', error);
        return {
            type: 'text' as const,
            message: 'ขออภัยค่ะ น้องน้ำขัดข้องนิดหน่อย ลองใหม่อีกครั้งนะคะ 🙏',
        };
    }
}
