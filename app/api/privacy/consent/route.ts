import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getMemberSession } from '@/lib/auth';
import { ensureDefaultPolicyVersions } from '@/lib/privacy-policies';
import { checkRateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CONSENT_COOKIE = 'water_cookie_consent';
const CONSENT_ID_COOKIE = 'water_cookie_consent_id';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export async function POST(request: NextRequest) {
    const origin = request.headers.get('origin');
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim();
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim();
    const expectedHost = forwardedHost || request.headers.get('host') || request.nextUrl.host;
    const expectedProto = forwardedProto || request.nextUrl.protocol.replace(':', '');
    if (origin && origin !== `${expectedProto}://${expectedHost}`) {
        return NextResponse.json({ error: 'คำขอไม่ถูกต้อง' }, { status: 403 });
    }
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!checkRateLimit(`cookie-consent:${ip}`, 20, 60_000)) {
        return NextResponse.json({ error: 'ทำรายการถี่เกินไป กรุณารอสักครู่' }, { status: 429 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'รูปแบบคำขอไม่ถูกต้อง' }, { status: 400 });
    }

    if (!body || typeof body !== 'object') {
        return NextResponse.json({ error: 'ข้อมูลการตั้งค่าไม่ถูกต้อง' }, { status: 400 });
    }

    const { functional, decision } = body as { functional?: unknown; decision?: unknown };
    if (
        typeof functional !== 'boolean'
        || !['ACCEPT_ALL', 'NECESSARY_ONLY', 'CUSTOM'].includes(String(decision))
        || (decision === 'ACCEPT_ALL' && !functional)
        || (decision === 'NECESSARY_ONLY' && functional)
    ) {
        return NextResponse.json({ error: 'ตัวเลือกคุกกี้ไม่ถูกต้อง' }, { status: 400 });
    }

    try {
        await ensureDefaultPolicyVersions();
        const [policy, member] = await Promise.all([
            prisma.policyVersion.findFirst({
                where: { kind: 'COOKIE', isCurrent: true },
                orderBy: { version: 'desc' },
                select: { id: true, version: true },
            }),
            getMemberSession(),
        ]);
        if (!policy) throw new Error('No current cookie policy is available');

        const existingConsentId = request.cookies.get(CONSENT_ID_COOKIE)?.value;
        const consentId = existingConsentId && /^[0-9a-f-]{36}$/i.test(existingConsentId)
            ? existingConsentId
            : randomUUID();

        await prisma.cookieConsent.create({
            data: {
                consentId,
                memberId: member?.id,
                policyVersionId: policy.id,
                decision: String(decision),
                functional,
            },
        });

        const response = NextResponse.json({ success: true, functional });
        const secure = request.nextUrl.protocol === 'https:'
            || request.headers.get('x-forwarded-proto') === 'https';
        response.cookies.set(CONSENT_COOKIE, `v1:${policy.version}:${functional ? 1 : 0}`, {
            httpOnly: false,
            secure,
            sameSite: 'lax',
            maxAge: COOKIE_MAX_AGE,
            path: '/',
        });
        response.cookies.set(CONSENT_ID_COOKIE, consentId, {
            httpOnly: true,
            secure,
            sameSite: 'lax',
            maxAge: COOKIE_MAX_AGE,
            path: '/',
        });
        response.headers.set('Cache-Control', 'private, no-store');
        return response;
    } catch (error) {
        console.error('[privacy-consent] Failed to save cookie preferences:', error);
        return NextResponse.json({ error: 'บันทึกการตั้งค่าคุกกี้ไม่สำเร็จ กรุณาลองใหม่' }, { status: 500 });
    }
}
