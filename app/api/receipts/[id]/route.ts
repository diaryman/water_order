import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { createReceiptPdf } from '@/lib/receipt-pdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: 'เลขที่ออเดอร์ไม่ถูกต้อง' }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      member: { include: { group: true } },
      items: { include: { product: true } },
      round: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!order) return NextResponse.json({ error: 'ไม่พบคำสั่งซื้อ' }, { status: 404 });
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
