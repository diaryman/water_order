import { getMemberPinSettings } from '@/lib/member-pin-settings';
import 'server-only';

import { cookies, headers } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { createHmac, timingSafeEqual } from 'crypto';
import prisma from '@/lib/prisma';
import { isCurrentMemberSession } from '@/lib/member-auth-policy';

const COOKIE_NAME = 'admin_session';

export function getJwtSecret(): Uint8Array {
    const secret = process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
        throw new Error('JWT_SECRET must contain at least 32 characters in production');
    }
    return new TextEncoder().encode(secret || 'water2-local-development-secret');
}

export interface AdminSession {
    id: number;
    username: string;
}

export async function createAdminSessionCookie(admin: AdminSession) {
    const token = await new SignJWT({ type: 'admin', id: admin.id, username: admin.username })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('24h')
        .sign(getJwtSecret());

    const headerStore = await headers();
    const proto = headerStore.get('x-forwarded-proto');
    const isHttps = proto === 'https';

    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, token, {
        httpOnly: true,
        secure: isHttps,
        maxAge: 60 * 60 * 24,
        path: '/',
        sameSite: 'lax',
    });
}

export async function clearAdminSessionCookie() {
    const cookieStore = await cookies();
    cookieStore.delete(COOKIE_NAME);
}

export async function getSessionAdmin(): Promise<AdminSession | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    try {
        const { payload } = await jwtVerify(token, getJwtSecret());
        const id = Number(payload.id);
        if (payload.type !== 'admin' || !Number.isInteger(id) || id <= 0) return null;
        const admin = await prisma.admin.findUnique({
            where: { id },
            select: { id: true, username: true },
        });
        if (!admin) return null;
        return admin;
    } catch {
        return null;
    }
}

export async function requireAdmin(): Promise<AdminSession> {
    const session = await getSessionAdmin();
    if (!session) {
        throw new Error('Unauthorized: กรุณาเข้าสู่ระบบผู้ดูแลระบบ');
    }
    return session;
}

const MEMBER_COOKIE_NAME = 'member_session';

export interface MemberSession {
    id: number;
    name: string;
    groupId: number;
    pinChangedAt: number;
}

export async function createMemberSessionCookie(member: {
    id: number;
    name: string;
    groupId: number;
    pinChangedAt: Date;
    withoutPin?: boolean;
}) {
    const pinChangedAt = member.pinChangedAt.getTime();
    const token = await new SignJWT({
        type: 'member',
        withoutPin: member.withoutPin === true,
        id: member.id,
        pinChangedAt,
    })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(getJwtSecret());

    const headerStore = await headers();
    const isHttps = headerStore.get('x-forwarded-proto') === 'https';
    const cookieStore = await cookies();
    cookieStore.set(MEMBER_COOKIE_NAME, token, {
        httpOnly: true,
        secure: isHttps,
        maxAge: 60 * 60 * 24 * 7,
        path: '/',
        sameSite: 'lax',
    });
}

export async function clearMemberSessionCookie() {
    const cookieStore = await cookies();
    cookieStore.delete(MEMBER_COOKIE_NAME);
}

export async function getMemberSession(): Promise<MemberSession | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get(MEMBER_COOKIE_NAME)?.value;
    if (!token) return null;

    try {
        const { payload } = await jwtVerify(token, getJwtSecret());
        const id = Number(payload.id);
        if (!Number.isInteger(id) || id <= 0) return null;

        const member = await prisma.member.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                groupId: true,
                pinHash: true,
                pinChangedAt: true,
                pinMustChange: true,
            },
        });
        const claims = { type: payload.type, id: payload.id, pinChangedAt: payload.pinChangedAt, withoutPin: payload.withoutPin };
        if (!member) return null;
        const pinEnabled = payload.withoutPin === true ? (await getMemberPinSettings()).enabled : true;
        if (!isCurrentMemberSession(claims, member, pinEnabled)) return null;

        return {
            id: member.id,
            name: member.name,
            groupId: member.groupId,
            pinChangedAt: member.pinChangedAt?.getTime() ?? 0,
        };
    } catch {
        return null;
    }
}

export async function requireMemberSession(): Promise<MemberSession> {
    const session = await getMemberSession();
    if (!session) {
        throw new Error('กรุณายืนยันตัวตนสมาชิกก่อนดำเนินการ');
    }
    return session;
}

export async function recordAuditLog(action: string, details: string, admin?: AdminSession | null) {
    try {
        const headerStore = await headers();
        const ip = headerStore.get('x-forwarded-for')?.split(',')[0]?.trim() || headerStore.get('x-real-ip') || 'unknown';
        const prefix = admin ? `[${admin.username}] ` : '';
        await prisma.auditLog.create({
            data: {
                action,
                details: `${prefix}${details}`,
                ip,
            },
        });
    } catch (e) {
        console.error('[AuditLog] Error:', e);
    }
}

/**
 * Signs server-side slip verification result so the client cannot forge
 * auto-approved payment status during checkout.
 */
export function signSlipVerification(payload: {
    slipUrl: string;
    amount: number;
    expectedTotal: number;
    isCorrectRecipient: boolean;
    transRef?: string | null;
    qrHash?: string | null;
}): string {
    const data = JSON.stringify({
        ...payload,
        exp: Date.now() + 30 * 60 * 1000, // 30 minutes
    });
    const encoded = Buffer.from(data).toString('base64url');
    const sig = createHmac('sha256', getJwtSecret()).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
}

export function verifySlipVerification(token: string): {
    slipUrl: string;
    amount: number;
    expectedTotal: number;
    isCorrectRecipient: boolean;
    transRef: string | null;
    qrHash: string | null;
} | null {
    try {
        const [encoded, sig] = token.split('.');
        if (!encoded || !sig) return null;
        const expectedSig = createHmac('sha256', getJwtSecret()).update(encoded).digest('base64url');
        const sigBuf = Buffer.from(sig);
        const expectedBuf = Buffer.from(expectedSig);
        if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
            return null;
        }
        const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        if (!parsed.exp || Date.now() > parsed.exp) return null;
        return {
            slipUrl: parsed.slipUrl,
            amount: Number(parsed.amount),
            expectedTotal: Number(parsed.expectedTotal),
            isCorrectRecipient: Boolean(parsed.isCorrectRecipient),
            transRef: parsed.transRef || null,
            qrHash: parsed.qrHash || null,
        };
    } catch {
        return null;
    }
}
