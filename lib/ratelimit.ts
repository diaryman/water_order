const rateLimit = new Map<string, { count: number; resetTime: number }>();
let lastCleanup = Date.now();

function cleanupExpired(now: number) {
    if (now - lastCleanup < 60_000 && rateLimit.size < 500) return;
    lastCleanup = now;
    for (const [key, value] of rateLimit.entries()) {
        if (now > value.resetTime) {
            rateLimit.delete(key);
        }
    }
}

export function checkRateLimit(key: string, limit: number = 10, windowMs: number = 60_000): boolean {
    const now = Date.now();
    cleanupExpired(now);

    const record = rateLimit.get(key);

    if (!record || now > record.resetTime) {
        rateLimit.set(key, { count: 1, resetTime: now + windowMs });
        return true;
    }

    if (record.count >= limit) {
        return false;
    }

    record.count++;
    return true;
}
