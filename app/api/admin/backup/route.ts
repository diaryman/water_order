import { NextResponse } from 'next/server';
import { createReadStream } from 'fs';
import fs from 'fs/promises';
import { execFile } from 'child_process';
import path from 'path';
import os from 'os';
import { promisify } from 'util';
import { getSessionAdmin, recordAuditLog } from '@/lib/auth';
import { checkRateLimit } from '@/lib/ratelimit';
import { resolveSqliteDatabasePath } from '@/lib/database-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const execFileAsync = promisify(execFile);

export async function GET() {
    const admin = await getSessionAdmin();
    if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!checkRateLimit(`admin-backup:${admin.id}`, 3, 60_000)) {
        return NextResponse.json({ error: 'ดาวน์โหลด backup ถี่เกินไป กรุณารอสักครู่' }, { status: 429 });
    }

    let dbPath: string;
    try {
        dbPath = resolveSqliteDatabasePath(process.env.DATABASE_URL, process.cwd());
    } catch (error) {
        console.error('[admin-backup] Invalid database configuration:', error);
        return NextResponse.json({ error: 'การตั้งค่าฐานข้อมูลไม่รองรับการสำรองข้อมูล' }, { status: 500 });
    }

    try {
        await fs.access(dbPath);
        await fs.access(path.resolve(process.cwd(), 'public/uploads'));
    } catch {
        return NextResponse.json({ error: 'ไม่พบไฟล์ฐานข้อมูลหรือโฟลเดอร์ uploads' }, { status: 404 });
    }

    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'water-order-backup-'));
    const snapshotDir = path.join(workDir, 'snapshot');
    const uploadSnapshotDir = path.join(snapshotDir, 'uploads');
    const databaseSnapshotPath = path.join(snapshotDir, 'database.sqlite');
    const archivePath = path.join(workDir, 'water-backup.tar.gz');
    let cleanupTask: Promise<void> | undefined;
    const cleanup = () => {
        cleanupTask ??= fs.rm(workDir, { recursive: true, force: true }).catch((error) => {
            console.error('[admin-backup] Failed to remove temporary backup files:', error);
        });
        return cleanupTask;
    };

    try {
        await fs.mkdir(snapshotDir, { recursive: true });

        const escapedSnapshotPath = databaseSnapshotPath.replace(/'/g, "''");
        await execFileAsync('sqlite3', [
            dbPath,
            `VACUUM INTO '${escapedSnapshotPath}'`,
        ]);
        await fs.cp(path.resolve(process.cwd(), 'public/uploads'), uploadSnapshotDir, { recursive: true });
        await execFileAsync('tar', [
            '-czf',
            archivePath,
            '-C',
            snapshotDir,
            'database.sqlite',
            'uploads',
        ]);
        const archiveStats = await fs.stat(archivePath);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

        await recordAuditLog(
            'DOWNLOAD_FULL_BACKUP',
            `Downloaded database and uploads backup (${archiveStats.size} bytes)`,
            admin,
        );

        const fileStream = createReadStream(archivePath);
        const iterator = fileStream[Symbol.asyncIterator]();
        const body = new ReadableStream<Uint8Array>({
            async pull(controller) {
                try {
                    const item = await iterator.next();
                    if (item.done) {
                        controller.close();
                        await cleanup();
                        return;
                    }
                    controller.enqueue(item.value);
                } catch (error) {
                    await cleanup();
                    console.error('[admin-backup] Failed while streaming backup:', error);
                    controller.error(error);
                }
            },
            async cancel() {
                await iterator.return?.();
                await cleanup();
            },
        });

        return new NextResponse(body, {
            headers: {
                'Content-Type': 'application/gzip',
                'Content-Disposition': `attachment; filename="water-backup-${stamp}.tar.gz"`,
                'Content-Length': String(archiveStats.size),
                'Cache-Control': 'private, no-store',
            },
        });
    } catch (error) {
        await cleanup();
        console.error('[admin-backup] Failed to create backup:', error);
        return NextResponse.json({ error: 'ไม่สามารถสร้างไฟล์สำรองได้ กรุณาตรวจสอบ log ของระบบ' }, { status: 500 });
    }
}
