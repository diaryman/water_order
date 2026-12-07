import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { generatePromptPayPayload } from '@/lib/promptpay';
import prisma from '@/lib/prisma';
import { checkRateLimit } from '@/lib/ratelimit';
import { getMemberSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!checkRateLimit(`payment-qr:${ip}`, 60, 60_000)) {
        return NextResponse.json({ error: 'เรียกสร้าง QR ถี่เกินไป กรุณารอสักครู่' }, { status: 429 });
    }
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('orderId');
    const amountParam = searchParams.get('amount');

    // ดึง PromptPay ID จาก SiteSetting ถ้ามี หากไม่มีใช้ค่า Default
    const promptpaySetting = await prisma.siteSetting.findUnique({
        where: { key: 'promptpay_id' },
    });
    const promptpayId = promptpaySetting?.value || '1340390001991';

    let totalAmount = 0;

    if (amountParam) {
        totalAmount = parseFloat(amountParam);
        if (!Number.isFinite(totalAmount) || totalAmount <= 0 || totalAmount > 1_000_000) {
            return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
        }
    } else if (orderId) {
        const member = await getMemberSession();
        if (!member) {
            return NextResponse.json({ error: 'กรุณายืนยันตัวตนสมาชิกก่อนดู QR' }, { status: 401 });
        }

        // ดึงข้อมูล order จาก DB
        const parsedOrderId = Number(orderId);
        if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
            return NextResponse.json({ error: 'Invalid orderId' }, { status: 400 });
        }
        const order = await prisma.order.findUnique({ where: { id: parsedOrderId } });

        if (!order) {
            return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        }
        if (order.memberId !== member.id) {
            return NextResponse.json({ error: 'ไม่มีสิทธิ์ดู QR ของคำสั่งซื้อนี้' }, { status: 403 });
        }
        totalAmount = order.total;
    } else {
        return NextResponse.json({ error: 'orderId or amount is required' }, { status: 400 });
    }

    // Gen PromptPay payload
    const payload = generatePromptPayPayload(promptpayId, totalAmount);

    // Gen QR Code เป็น PNG Buffer (สไตล์ขาวดำ เหมือน PromptPay จริง)
    const qrBuffer = await QRCode.toBuffer(payload, {
        type: 'png',
        width: 400,
        margin: 2,
        color: {
            dark: '#000000',
            light: '#FFFFFF',
        },
        errorCorrectionLevel: 'M',
    });

    return new NextResponse(new Uint8Array(qrBuffer), {
        status: 200,
        headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'no-store, no-cache',
        },
    });
}
