import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import mime from 'mime';

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ filename: string }> }) {
    const { filename } = await params;

    if (!filename || !SAFE_FILENAME_RE.test(filename) || filename.includes('..')) {
        return new NextResponse('Invalid filename', { status: 400 });
    }

    const uploadRoot = path.resolve(process.cwd(), 'public/uploads');
    const filePath = path.resolve(uploadRoot, path.basename(filename));

    if (!filePath.startsWith(uploadRoot + path.sep)) {
        return new NextResponse('Forbidden', { status: 403 });
    }

    if (!fs.existsSync(filePath)) {
        return new NextResponse('File not found', { status: 404 });
    }

    const fileBuffer = fs.readFileSync(filePath);
    const contentType = mime.getType(filePath) || 'application/octet-stream';

    return new NextResponse(fileBuffer, {
        headers: {
            'Content-Type': contentType,
            'Cache-Control': 'private, max-age=3600',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
