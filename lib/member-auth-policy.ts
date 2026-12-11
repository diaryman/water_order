export const MAX_MEMBER_PIN_SETUP_BATCH_SIZE = 500;

export function isValidMemberPin(value: unknown): value is string {
    return typeof value === 'string' && /^\d{6}$/.test(value);
}

export function isValidMemberSetupCode(value: unknown): value is string {
    return typeof value === 'string' && /^\d{8}$/.test(value);
}

export function isCurrentMemberSession(
    payload: { type?: unknown; id?: unknown; pinChangedAt?: unknown; withoutPin?: unknown },
    member: { id: number; pinHash: string | null; pinChangedAt: Date | null; pinMustChange: boolean },
    pinEnabled = true,
): boolean {
    if (payload.withoutPin === true) {
        return !pinEnabled && payload.type === 'member' && Number(payload.id) === member.id
            && typeof payload.pinChangedAt === 'number'
            && payload.pinChangedAt === (member.pinChangedAt?.getTime() ?? 0);
    }
    return payload.type === 'member'
        && Number(payload.id) === member.id
        && Number.isFinite(Number(payload.pinChangedAt))
        && Boolean(member.pinHash)
        && !member.pinMustChange
        && member.pinChangedAt?.getTime() === Number(payload.pinChangedAt);
}
