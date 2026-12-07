import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getSessionAdmin, recordAuditLog } from '@/lib/auth';
import { checkRateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    const admin = await getSessionAdmin();
    if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!checkRateLimit(`admin-backup:${admin.id}`, 3, 60_000)) {
        return NextResponse.json({ error: 'ดาวน์โหลด backup ถี่เกินไป กรุณารอสักครู่' }, { status: 429 });
    }

    const dbPath = path.resolve(process.cwd(), 'prisma/dev.db');
    if (!fs.existsSync(dbPath)) {
        return NextResponse.json({ error: 'Database file not found' }, { status: 404 });
    }

    const buffer = fs.readFileSync(dbPath);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    await recordAuditLog('DOWNLOAD_DB_BACKUP', `Downloaded dev.db backup (${buffer.length} bytes)`, admin);

    return new NextResponse(new Uint8Array(buffer), {
        headers: {
            'Content-Type': 'application/x-sqlite3',
            'Content-Disposition': `attachment; filename="water-backup-${stamp}.db"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
