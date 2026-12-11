import 'server-only';

import prisma from '@/lib/prisma';
import { DEFAULT_LEGAL_POLICIES, type LegalPolicyKind } from '@/lib/privacy-policy-content';

export async function ensureDefaultPolicyVersions() {
    for (const policy of DEFAULT_LEGAL_POLICIES) {
        const current = await prisma.policyVersion.findFirst({
            where: { kind: policy.kind, isCurrent: true },
            select: { id: true },
        });
        if (current) continue;

        const latest = await prisma.policyVersion.findFirst({
                where: { kind: policy.kind },
                orderBy: { version: 'desc' },
                select: { id: true },
        });
        if (latest) {
            await prisma.policyVersion.update({
                where: { id: latest.id },
                data: { isCurrent: true },
            });
        } else {
            await prisma.policyVersion.upsert({
                where: { kind_version: { kind: policy.kind, version: 1 } },
                update: {},
                create: { ...policy, version: 1, isCurrent: true },
            });
        }
    }
}

export async function getPublishedPolicy(kind: LegalPolicyKind) {
    await ensureDefaultPolicyVersions();
    const policy = await prisma.policyVersion.findFirst({
        where: { kind, isCurrent: true },
        orderBy: { version: 'desc' },
    });
    if (!policy) throw new Error(`No published ${kind} policy is available`);
    return policy;
}

export async function getCookieConsentBootstrap() {
    await ensureDefaultPolicyVersions();
    const [current, consentFloor] = await Promise.all([
        prisma.policyVersion.findFirst({
            where: { kind: 'COOKIE', isCurrent: true },
            orderBy: { version: 'desc' },
            select: { version: true },
        }),
        prisma.policyVersion.findFirst({
            where: { kind: 'COOKIE', requiresReconsent: true },
            orderBy: { version: 'desc' },
            select: { version: true },
        }),
    ]);
    if (!current) throw new Error('No published cookie policy is available');

    return {
        currentVersion: current.version,
        consentFloorVersion: consentFloor?.version ?? 0,
    };
}
