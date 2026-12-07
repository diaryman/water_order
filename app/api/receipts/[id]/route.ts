import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { createReceiptPdf } from '@/lib/receipt-pdf';
import { getMemberSession } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const member = await getMemberSession();
  if (!member) {
    return NextResponse.json({ error: 'กรุณายืนยันตัวตนสมาชิกก่อนดาวน์โหลดใบเสร็จ' }, { status: 401 });
  }

  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: 'เลขที่ออเดอร์ไม่ถูกต้อง' }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      member: {
        select: {
          id: true,
          name: true,
          groupId: true,
          group: { select: { id: true, name: true } },
        },
      },
      items: { include: { product: true } },
      round: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!order) return NextResponse.json({ error: 'ไม่พบคำสั่งซื้อ' }, { status: 404 });
  if (order.memberId !== member.id) {
    return NextResponse.json({ error: 'ไม่มีสิทธิ์เข้าถึงใบเสร็จนี้' }, { status: 403 });
  }
  if (order.status !== 'PAID' && order.status !== 'COMPLETED') {
    return NextResponse.json({ error: 'คำสั่งซื้อนี้ยังไม่ยืนยันการชำระเงิน' }, { status: 403 });
  }

  const receiptNumber = `RC-${order.id.toString().padStart(6, '0')}`;
  const verificationUrl = `${request.nextUrl.origin}/receipt/${order.id}`;
  const pdf = await createReceiptPdf(order, verificationUrl);
  const download = request.nextUrl.searchParams.get('download') === '1';

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="receipt-${receiptNumber}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
