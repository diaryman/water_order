import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getMemberSession, verifySlipVerification } from '@/lib/auth';
import { checkRateLimit } from '@/lib/ratelimit';

export async function POST(request: NextRequest) {
    try {
        const member = await getMemberSession();
        if (!member) {
            return NextResponse.json({ error: 'กรุณายืนยันตัวตนสมาชิกก่อนส่งสลิป' }, { status: 401 });
        }

        const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
        if (!checkRateLimit(`submit-slip:${ip}`, 15, 60_000)) {
            return NextResponse.json({ error: 'ทำรายการถี่เกินไป กรุณารอสักครู่' }, { status: 429 });
        }

        const body = await request.json();
        const { orderId, slipUrl, amount, bank, date, time, verifyToken, transRef, qrHash } = body;

        const parsedOrderId = Number(orderId);
        if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0 || typeof slipUrl !== 'string' || !slipUrl.startsWith('/uploads/')) {
            return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 });
        }

        const order = await prisma.order.findUnique({ where: { id: parsedOrderId } });
        if (!order) {
            return NextResponse.json({ error: 'ไม่พบคำสั่งซื้อ' }, { status: 404 });
        }
        if (order.memberId !== member.id) {
            return NextResponse.json({ error: 'ไม่มีสิทธิ์ส่งสลิปสำหรับคำสั่งซื้อนี้' }, { status: 403 });
        }

        if (order.status === 'CANCELLED' || order.status === 'COMPLETED' || order.status === 'PAID') {
            return NextResponse.json({ error: 'ไม่สามารถแนบสลิปเพิ่มในสถานะนี้ได้' }, { status: 409 });
        }

        // ตรวจสอบลายเซ็น HMAC จากผลวิเคราะห์ฝั่ง Server เท่านั้น ห้ามเชื่อค่า boolean จาก Browser
        let canAutoApprove = false;
        const autoApproveEnabled = process.env.AUTO_APPROVE_SLIPS === 'true';
        let verifiedTransRef: string | null = typeof transRef === 'string' && transRef ? transRef : null;
        let verifiedQrHash: string | null = typeof qrHash === 'string' && qrHash ? qrHash : null;

        if (typeof verifyToken === 'string' && verifyToken.length > 0) {
            const verified = verifySlipVerification(verifyToken);
            if (verified) {
                verifiedTransRef = verified.transRef || verifiedTransRef;
                verifiedQrHash = verified.qrHash || verifiedQrHash;
                if (
                    verified.slipUrl === slipUrl &&
                    autoApproveEnabled &&
                    verified.isCorrectRecipient &&
                    Math.abs(verified.amount - order.total) < 0.01 &&
                    verified.amount >= order.total - 0.01
                ) {
                    canAutoApprove = true;
                }
            }
        }

        const dupOr: any[] = [{ url: slipUrl }];
        if (verifiedTransRef) dupOr.push({ transRef: verifiedTransRef });
        if (verifiedQrHash) dupOr.push({ qrHash: verifiedQrHash });

        const parsedAmount = amount ? Number(amount) : null;

        const newStatus = canAutoApprove ? 'PAID' : 'SLIP_REVIEW';
        const reasonText = canAutoApprove
            ? 'แนบสลิปชำระเงินและระบบ AI ตรวจสอบยอดตรง อนุมัติอัตโนมัติ'
            : 'แนบสลิปชำระเงินผ่านระบบ รอแอดมินตรวจสอบ';

        const submissionResult = await prisma.$transaction(async (tx) => {
            // Serialize duplicate checks with SQLite's database-wide write lock.
            await tx.$executeRaw`UPDATE "Order" SET "status" = "status" WHERE "id" = ${parsedOrderId}`;
            const currentOrder = await tx.order.findUnique({ where: { id: parsedOrderId } });
            if (!currentOrder || currentOrder.memberId !== member.id || !['PENDING', 'SLIP_REVIEW'].includes(currentOrder.status)) {
                return { type: 'status-changed' as const };
            }

            const duplicateSlip = await tx.slipRecord.findFirst({
                where: {
                    OR: dupOr,
                    order: { status: { not: 'CANCELLED' } },
                    orderId: { not: parsedOrderId },
                },
            });
            if (duplicateSlip) {
                return { type: 'duplicate' as const, orderId: duplicateSlip.orderId };
            }

            const existingForOrder = await tx.slipRecord.findFirst({
                where: { orderId: parsedOrderId, url: slipUrl },
                orderBy: { id: 'desc' },
            });
            if (existingForOrder) {
                return { type: 'already-submitted' as const };
            }

            await tx.slipRecord.create({
                data: {
                    orderId: parsedOrderId,
                    url: slipUrl,
                    bank: bank || null,
                    amount: parsedAmount,
                    date: date || null,
                    time: time || null,
                    transRef: verifiedTransRef,
                    qrHash: verifiedQrHash,
                },
            });

            const updated = await tx.order.updateMany({
                where: { id: parsedOrderId, memberId: member.id, status: currentOrder.status },
                data: {
                    status: newStatus,
                    slipUrl: slipUrl,
                },
            });
            if (updated.count !== 1) throw new Error('สถานะออเดอร์เปลี่ยนแล้ว กรุณาโหลดหน้าใหม่');

            await tx.orderStatusHistory.create({
                data: {
                    orderId: parsedOrderId,
                    fromStatus: currentOrder.status,
                    toStatus: newStatus,
                    reason: reasonText,
                },
            });

            return { type: 'submitted' as const };
        });

        if (submissionResult.type === 'duplicate') {
            return NextResponse.json({
                error: `สลิปนี้ถูกใช้งานในออเดอร์ #${submissionResult.orderId} แล้ว`,
            }, { status: 409 });
        }
        if (submissionResult.type === 'status-changed') {
            return NextResponse.json({ error: 'สถานะออเดอร์เปลี่ยนแล้ว กรุณาโหลดหน้าใหม่' }, { status: 409 });
        }
        if (submissionResult.type === 'already-submitted') {
            return NextResponse.json({
                success: true,
                status: order.status === 'PAID' ? 'PAID' : 'SLIP_REVIEW',
                isAutoApproved: order.status === 'PAID',
                duplicateSubmission: true,
            });
        }

        try {
            const [allAdmins, member] = await Promise.all([
                prisma.admin.findMany({ select: { id: true } }),
                prisma.member.findUnique({ where: { id: order.memberId }, select: { name: true } }),
            ]);
            const memberName = member?.name || 'สมาชิก';
            const transferDetail = parsedAmount ? ` (ยอด ${parsedAmount.toFixed(2)}฿)` : '';
            const notificationTitle = canAutoApprove ? 'สลิปได้รับการอนุมัติอัตโนมัติ' : 'มีสลิปใหม่รอตรวจ';
            const notificationMsg = canAutoApprove
                ? `${memberName} ชำระเงินคำสั่งซื้อ #${parsedOrderId}${transferDetail} สำเร็จ`
                : `${memberName} แนบสลิปสำหรับคำสั่งซื้อ #${parsedOrderId}${transferDetail} (รอตรวจสอบ)`;

            await Promise.all(
                allAdmins.map(admin =>
                    prisma.notification.create({
                        data: {
                            type: canAutoApprove ? 'STATUS_CHANGED' : 'SLIP_UPLOADED',
                            adminId: admin.id,
                            orderId: parsedOrderId,
                            title: notificationTitle,
                            message: notificationMsg,
                        },
                    })
                )
            );
        } catch (e) {
            console.error('[submit-slip] Error creating admin notifications:', e);
        }

        await prisma.auditLog.create({
            data: {
                action: canAutoApprove ? 'SLIP_AUTO_APPROVED' : 'SLIP_UPLOADED',
                details: `Order: ${parsedOrderId}, Status: ${newStatus}`,
                ip,
            },
        }).catch(() => {});

        return NextResponse.json({
            success: true,
            status: newStatus,
            isAutoApproved: canAutoApprove,
        });
    } catch (error) {
        console.error('[submit-slip] Error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
