'use server';

import { randomInt } from 'crypto';
import { headers } from 'next/headers';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { getMemberPinSettings } from '@/lib/member-pin-settings';
import { checkRateLimit } from '@/lib/ratelimit';
import {
    isValidMemberPin,
    isValidMemberSetupCode,
    MAX_MEMBER_PIN_SETUP_BATCH_SIZE,
} from '@/lib/member-auth-policy';
import {
    clearMemberSessionCookie,
    createMemberSessionCookie,
    getMemberSession,
    requireAdmin,
    recordAuditLog,
} from '@/lib/auth';

export async function getMemberPinEnabled() {
    return (await getMemberPinSettings()).enabled;
}

export async function loginMemberWithoutPin(memberId: number) {
    if ((await getMemberPinSettings()).enabled) {
        return { success: false, error: 'ระบบเปิดใช้ PIN แล้ว กรุณาเปิดหน้าต่างยืนยันใหม่' };
    }
    if (!Number.isInteger(memberId) || memberId <= 0) return { success: false, error: 'สมาชิกไม่ถูกต้อง' };
    const member = await prisma.member.findUnique({ where: { id: memberId } });
    if (!member) return { success: false, error: 'ไม่พบสมาชิก' };
    await createMemberSessionCookie({ ...member, pinChangedAt: member.pinChangedAt ?? new Date(0), withoutPin: true });
    return { success: true, member: { id: member.id, name: member.name, groupId: member.groupId } };
}

const AUTH_WINDOW_MS = 15 * 60 * 1000;

async function canAttemptMemberAuth(memberId: number, action: 'login' | 'setup' | 'change') {
    const headerStore = await headers();
    const ip = headerStore.get('x-forwarded-for')?.split(',')[0]?.trim()
        || headerStore.get('x-real-ip')
        || 'unknown';

    return checkRateLimit(`member-${action}:${memberId}`, 6, AUTH_WINDOW_MS)
        && checkRateLimit(`member-${action}-ip:${ip}`, 30, AUTH_WINDOW_MS);
}

export async function getAuthenticatedMember() {
    const member = await getMemberSession();
    if (!member) return null;
    return { id: member.id, name: member.name, groupId: member.groupId };
}

export async function loginMember(memberId: number, pin: string) {
    if (!Number.isInteger(memberId) || memberId <= 0 || !isValidMemberPin(pin)) {
        return { success: false, error: 'กรุณาตรวจสอบชื่อสมาชิกและ PIN 6 หลัก' };
    }

    if (!(await canAttemptMemberAuth(memberId, 'login'))) {
        return { success: false, error: 'ลองยืนยันหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่' };
    }

    const member = await prisma.member.findUnique({
        where: { id: memberId },
        select: {
            id: true,
            name: true,
            groupId: true,
            pinHash: true,
            pinChangedAt: true,
            pinMustChange: true,
        },
    });

    if (!member) {
        return { success: false, error: 'PIN ไม่ถูกต้อง หรือยังไม่ได้ตั้ง PIN กรุณาติดต่อผู้ดูแลระบบ' };
    }
    if (!member.pinHash || !member.pinChangedAt) {
        return {
            success: false,
            needsSetup: true,
            error: 'PIN ถูกรีเซ็ตแล้ว กรุณากรอกรหัสตั้งต้นและตั้ง PIN ใหม่',
        };
    }
    if (!(await bcrypt.compare(pin, member.pinHash))) {
        return { success: false, error: 'PIN ไม่ถูกต้อง' };
    }
    if (member.pinMustChange) {
        return {
            success: false,
            needsPinChange: true,
            error: 'กรุณาตั้ง PIN ส่วนตัวใหม่ก่อนใช้งาน',
        };
    }

    await createMemberSessionCookie({
        id: member.id,
        name: member.name,
        groupId: member.groupId,
        pinChangedAt: member.pinChangedAt,
    });
    return { success: true, member: { id: member.id, name: member.name, groupId: member.groupId } };
}

export async function setupMemberPin(memberId: number, setupCode: string, pin: string, confirmPin: string) {
    if (!Number.isInteger(memberId) || memberId <= 0
        || !isValidMemberSetupCode(setupCode)
        || !isValidMemberPin(pin)
        || pin !== confirmPin) {
        return { success: false, error: 'ตรวจสอบรหัสตั้งต้นและ PIN 6 หลักอีกครั้ง' };
    }

    if (!(await canAttemptMemberAuth(memberId, 'setup'))) {
        return { success: false, error: 'ลองยืนยันหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่' };
    }

    const member = await prisma.member.findUnique({
        where: { id: memberId },
        select: { id: true, name: true, groupId: true, pinSetupCodeHash: true, pinSetupExpiresAt: true },
    });
    const now = new Date();
    if (!member?.pinSetupCodeHash
        || !member.pinSetupExpiresAt
        || member.pinSetupExpiresAt <= now
        || !(await bcrypt.compare(setupCode, member.pinSetupCodeHash))) {
        return { success: false, error: 'รหัสตั้งต้นไม่ถูกต้องหรือหมดอายุ กรุณาติดต่อผู้ดูแลระบบ' };
    }

    const pinHash = await bcrypt.hash(pin, 10);
    const pinChangedAt = now;
    const update = await prisma.member.updateMany({
        where: {
            id: member.id,
            pinSetupCodeHash: member.pinSetupCodeHash,
            pinSetupExpiresAt: { gt: now },
        },
        data: {
            pinHash,
            pinChangedAt,
            pinMustChange: false,
            pinSetupCodeHash: null,
            pinSetupExpiresAt: null,
        },
    });
    if (update.count !== 1) {
        return { success: false, error: 'รหัสตั้งต้นถูกใช้ไปแล้ว กรุณาติดต่อผู้ดูแลระบบ' };
    }

    await createMemberSessionCookie({
        id: member.id,
        name: member.name,
        groupId: member.groupId,
        pinChangedAt,
    });
    await recordAuditLog('MEMBER_PIN_SET', `MemberId: ${member.id}`);
    return { success: true, member: { id: member.id, name: member.name, groupId: member.groupId } };
}

export async function changeMemberPinFromSharedDefault(
    memberId: number,
    initialPin: string,
    newPin: string,
    confirmPin: string,
) {
    if (!Number.isInteger(memberId) || memberId <= 0
        || !isValidMemberPin(initialPin)
        || !isValidMemberPin(newPin)
        || newPin !== confirmPin
        || newPin === initialPin) {
        return { success: false, error: 'กำหนด PIN ใหม่ 6 หลัก และต้องไม่ซ้ำกับ PIN เริ่มต้น' };
    }

    if (!(await canAttemptMemberAuth(memberId, 'change'))) {
        return { success: false, error: 'ลองยืนยันหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่' };
    }

    const member = await prisma.member.findUnique({
        where: { id: memberId },
        select: {
            id: true,
            name: true,
            groupId: true,
            pinHash: true,
            pinChangedAt: true,
            pinMustChange: true,
        },
    });
    if (!member?.pinMustChange || !member.pinHash || !member.pinChangedAt
        || !(await bcrypt.compare(initialPin, member.pinHash))) {
        return { success: false, error: 'PIN เริ่มต้นไม่ถูกต้องหรือไม่ต้องเปลี่ยนแล้ว' };
    }

    const pinHash = await bcrypt.hash(newPin, 10);
    const pinChangedAt = new Date();
    const update = await prisma.member.updateMany({
        where: {
            id: member.id,
            pinHash: member.pinHash,
            pinChangedAt: member.pinChangedAt,
            pinMustChange: true,
        },
        data: {
            pinHash,
            pinChangedAt,
            pinMustChange: false,
            pinSetupCodeHash: null,
            pinSetupExpiresAt: null,
        },
    });
    if (update.count !== 1) {
        return { success: false, error: 'PIN ถูกเปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่' };
    }

    await createMemberSessionCookie({
        id: member.id,
        name: member.name,
        groupId: member.groupId,
        pinChangedAt,
    });
    await recordAuditLog('MEMBER_PIN_CHANGED_FROM_DEFAULT', `MemberId: ${member.id}`);
    return { success: true, member: { id: member.id, name: member.name, groupId: member.groupId } };
}

export async function issueMemberPinSetupCode(memberId: number) {
    const admin = await requireAdmin();
    if (!Number.isInteger(memberId) || memberId <= 0) {
        return { success: false, error: 'รหัสสมาชิกไม่ถูกต้อง' };
    }

    const member = await prisma.member.findUnique({
        where: { id: memberId },
        select: { id: true, name: true },
    });
    if (!member) return { success: false, error: 'ไม่พบสมาชิก' };

    const code = randomInt(0, 100_000_000).toString().padStart(8, '0');
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.member.update({
        where: { id: member.id },
        data: {
            pinHash: null,
            pinChangedAt: new Date(),
            pinMustChange: false,
            pinSetupCodeHash: codeHash,
            pinSetupExpiresAt: expiresAt,
        },
    });
    await recordAuditLog('ISSUE_MEMBER_PIN_SETUP_CODE', `MemberId: ${member.id}`, admin);

    return { success: true, code, memberName: member.name, expiresAt };
}

export async function issueMemberPinSetupCodes(memberIds: number[]) {
    const admin = await requireAdmin();
    if (!Array.isArray(memberIds)
        || memberIds.length === 0
        || memberIds.length > MAX_MEMBER_PIN_SETUP_BATCH_SIZE
        || memberIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
        return {
            success: false,
            error: `เลือกสมาชิกตั้งแต่ 1 ถึง ${MAX_MEMBER_PIN_SETUP_BATCH_SIZE} คน`,
        };
    }

    const uniqueIds = [...new Set(memberIds)];
    const foundMembers = await prisma.member.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true, name: true },
    });
    const membersById = new Map(foundMembers.map((member) => [member.id, member]));
    const members = uniqueIds.map((id) => membersById.get(id)).filter((member) => member !== undefined);
    if (members.length !== uniqueIds.length) {
        return { success: false, error: 'มีสมาชิกบางรายไม่อยู่ในระบบ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง' };
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const issuedCodes: { memberId: number; memberName: string; code: string; codeHash: string }[] = [];
    const generatedCodes = new Set<string>();
    for (let offset = 0; offset < members.length; offset += 8) {
        const batch = await Promise.all(members.slice(offset, offset + 8).map(async (member) => {
            let code: string;
            do {
                code = randomInt(0, 100_000_000).toString().padStart(8, '0');
            } while (generatedCodes.has(code));
            generatedCodes.add(code);
            const codeHash = await bcrypt.hash(code, 10);
            return { memberId: member.id, memberName: member.name, code, codeHash };
        }));
        issuedCodes.push(...batch);
    }

    await prisma.$transaction(async (transaction) => {
        for (const { memberId, codeHash } of issuedCodes) {
            const update = await transaction.member.updateMany({
                where: { id: memberId },
                data: {
                    pinHash: null,
                    pinChangedAt: new Date(),
                    pinMustChange: false,
                    pinSetupCodeHash: codeHash,
                    pinSetupExpiresAt: expiresAt,
                },
            });
            if (update.count !== 1) {
                throw new Error(`Failed to issue PIN setup code for member ${memberId}`);
            }
        }
    }, { maxWait: 10_000, timeout: 30_000 });

    await recordAuditLog(
        'ISSUE_MEMBER_PIN_SETUP_CODES',
        `Count: ${issuedCodes.length}; MemberIds: ${uniqueIds.join(',')}`,
        admin,
    );

    return {
        success: true,
        entries: issuedCodes.map(({ memberName, code }) => ({ memberName, code })),
        expiresAt,
    };
}

export async function issueAllMemberPinSetupCodes() {
    await requireAdmin();
    const members = await prisma.member.findMany({
        select: { id: true },
        orderBy: { id: 'asc' },
    });
    if (members.length === 0) {
        return { success: false, error: 'ยังไม่มีสมาชิกในระบบ' };
    }
    if (members.length > MAX_MEMBER_PIN_SETUP_BATCH_SIZE) {
        return {
            success: false,
            error: `มีสมาชิก ${members.length} คน เกินขีดจำกัด ${MAX_MEMBER_PIN_SETUP_BATCH_SIZE} คนต่อครั้ง`,
        };
    }
    return issueMemberPinSetupCodes(members.map((member) => member.id));
}

export async function resetAllMemberPinsToDefault(pin: string) {
    const admin = await requireAdmin();
    if (!isValidMemberPin(pin)) {
        return { success: false, error: 'PIN เริ่มต้นต้องเป็นตัวเลข 6 หลัก' };
    }

    const memberCount = await prisma.member.count();
    if (memberCount === 0) return { success: false, error: 'ยังไม่มีสมาชิกในระบบ' };

    const pinHash = await bcrypt.hash(pin, 10);
    const pinChangedAt = new Date();
    const update = await prisma.member.updateMany({
        data: {
            pinHash,
            pinChangedAt,
            pinMustChange: true,
            pinSetupCodeHash: null,
            pinSetupExpiresAt: null,
        },
    });
    await recordAuditLog(
        'RESET_ALL_MEMBER_PINS_TO_SHARED_DEFAULT',
        `Count: ${update.count}; ForcedChange: true`,
        admin,
    );
    return { success: true, count: update.count };
}

export async function logoutMember() {
    await clearMemberSessionCookie();
    return { success: true };
}
