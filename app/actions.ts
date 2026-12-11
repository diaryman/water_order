'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { CreateOrderSchema } from '@/lib/schemas';
import { requireAdmin, requireMemberSession, recordAuditLog, verifySlipVerification } from '@/lib/auth';

export async function getGroups() {
    return await prisma.group.findMany({
        include: {
            members: {
                select: { id: true, name: true, groupId: true },
            },
        },
    })
}

export async function getMembers(groupId: number) {
    return await prisma.member.findMany({
        where: { groupId },
        select: { id: true, name: true, groupId: true },
    })
}

export async function getProducts() {
    return await prisma.product.findMany({
        where: { isAvailable: true }
    })
}

export async function getPaymentMethods() {
    return await prisma.paymentMethod.findMany({
        where: { isActive: true }
    })
}

export async function getPromptPayConfig() {
    const settings = await prisma.siteSetting.findMany({
        where: {
            key: { in: ['promptpay_id', 'promptpay_account_name'] }
        }
    });
    const map = Object.fromEntries(settings.map(s => [s.key, s.value]));
    const configuredId = map['promptpay_id'] || '';
    const accountName = map['promptpay_account_name'] || '';
    const isConfigured = /^(?:\d{10}|\d{13})$/.test(configuredId) && Boolean(accountName.trim());
    return {
        promptpayId: isConfigured ? configuredId : '',
        accountName: isConfigured ? accountName : ''
    };
}

export async function cancelMemberOrder(orderId: number) {
    const member = await requireMemberSession();
    const order = await prisma.order.findUnique({
        where: { id: orderId }
    });

    if (!order) {
        throw new Error('ไม่พบคำสั่งซื้อ');
    }

    if (order.memberId !== member.id) {
        throw new Error('ไม่มีสิทธิ์ยกเลิกคำสั่งซื้อนี้');
    }

    if (order.status !== 'PENDING' && order.status !== 'SLIP_REVIEW') {
        throw new Error('สามารถยกเลิกได้เฉพาะออเดอร์ที่ยังไม่ได้ยืนยันชำระเงินเท่านั้น');
    }

    await prisma.$transaction(async (tx) => {
        const updated = await tx.order.updateMany({
            where: { id: orderId, memberId: member.id, status: order.status },
            data: { status: 'CANCELLED' }
        });
        if (updated.count !== 1) {
            throw new Error('สถานะออเดอร์เปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่');
        }

        await tx.orderStatusHistory.create({
            data: {
                orderId,
                fromStatus: order.status,
                toStatus: 'CANCELLED',
                reason: 'ยกเลิกโดยผู้สั่งซื้อ'
            }
        });
    });

    revalidatePath('/my-orders');
    revalidatePath('/');
    return { success: true };
}


export async function getRounds() {
    return await prisma.orderRound.findMany({
        orderBy: { createdAt: 'desc' }
    })
}

export async function createRound(name: string, endDate?: string) {
    const admin = await requireAdmin();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('กรุณากรอกชื่อรอบการสั่งซื้อ');

    const round = await prisma.orderRound.create({
        data: {
            roundName: cleanName,
            isActive: true,
            isAcceptingOrders: false,
            startDate: new Date(),
            endDate: endDate ? new Date(endDate) : null,
        }
    })
    await recordAuditLog('CREATE_ROUND', `Round: ${cleanName}`, admin);
    revalidatePath('/admin/rounds')
    revalidatePath('/')
    return round
}

export async function toggleRoundStatus(id: number, isAcceptingOrders: boolean) {
    const admin = await requireAdmin();
    if (isAcceptingOrders) {
        await prisma.$transaction([
            prisma.orderRound.updateMany({
                where: { id: { not: id } },
                data: { isActive: false, isAcceptingOrders: false }
            }),
            prisma.orderRound.update({
                where: { id },
                data: { isActive: true, isAcceptingOrders: true }
            })
        ]);
    } else {
        await prisma.orderRound.update({
            where: { id },
            data: { isAcceptingOrders: false }
        })
    }
    await recordAuditLog('TOGGLE_ROUND_STATUS', `RoundId: ${id}, Open: ${isAcceptingOrders}`, admin);
    revalidatePath('/admin/rounds')
    revalidatePath('/')
    revalidatePath('/order')
    return await prisma.orderRound.findUnique({ where: { id } })
}

export async function updateRoundName(id: number, roundName: string) {
    const admin = await requireAdmin();
    const cleanName = roundName.trim();
    if (!cleanName) throw new Error('กรุณากรอกชื่อรอบการสั่งซื้อ');
    const round = await prisma.orderRound.update({
        where: { id },
        data: { roundName: cleanName }
    })
    await recordAuditLog('UPDATE_ROUND_NAME', `RoundId: ${id}, Name: ${cleanName}`, admin);
    revalidatePath('/admin/rounds')
    revalidatePath('/')
    return round
}

export async function updateRoundSchedule(id: number, endDate: string | null) {
    const admin = await requireAdmin();
    const round = await prisma.orderRound.update({
        where: { id },
        data: { endDate: endDate ? new Date(endDate) : null }
    })
    await recordAuditLog('UPDATE_ROUND_SCHEDULE', `RoundId: ${id}, EndDate: ${endDate || 'none'}`, admin);
    revalidatePath('/admin/rounds')
    revalidatePath('/')
    return round
}

export async function getCurrentRound() {
    const round = await prisma.orderRound.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' }
    });

    if (round && round.isAcceptingOrders && round.endDate && new Date(round.endDate) < new Date()) {
        // อัปเดตปิดรับออเดอร์อัตโนมัติเมื่อเลยกำหนดเวลา
        await prisma.orderRound.update({
            where: { id: round.id },
            data: { isAcceptingOrders: false }
        });
        round.isAcceptingOrders = false;
    }

    return round;
}

export async function createOrder(data: {
    memberId: number,
    items: { productId: number, quantity: number, price: number }[],
    total: number,
    slipUrl?: string,
    status?: string,
    slips?: { url: string, bank: string, amount: number, date: string, time: string, verifyToken?: string, transRef?: string | null, qrHash?: string | null }[]
}) {
    const memberSession = await requireMemberSession();
    if (memberSession.id !== data.memberId) {
        throw new Error('ไม่มีสิทธิ์สั่งซื้อในนามสมาชิกนี้');
    }

    // Validate Input
    const validation = CreateOrderSchema.safeParse(data);
    if (!validation.success) {
        throw new Error(validation.error.issues[0].message);
    }

    const activeRound = await getCurrentRound()

    if (!activeRound || !activeRound.isAcceptingOrders) {
        throw new Error("ขณะนี้ปิดรับออเดอร์แล้ว")
    }

    const member = await prisma.member.findUnique({ where: { id: data.memberId } });
    if (!member) {
        throw new Error('ไม่พบสมาชิกที่เลือก');
    }

    // คำนวณราคาจากฐานข้อมูลเสมอ ไม่ใช้ price/total จาก Browser
    const productIds = [...new Set(data.items.map(item => item.productId))];
    const products = await prisma.product.findMany({
        where: { id: { in: productIds }, isAvailable: true },
    });
    if (products.length !== productIds.length) {
        throw new Error('มีสินค้าที่ปิดขายหรือไม่พบในระบบ กรุณารีเฟรชแล้วลองใหม่');
    }
    const productMap = new Map(products.map(product => [product.id, product]));
    const normalizedItems = data.items.map(item => {
        if (item.quantity > 100) throw new Error('สั่งสินค้าได้ไม่เกิน 100 แพ็คต่อรายการ');
        const product = productMap.get(item.productId);
        if (!product) throw new Error('ไม่พบสินค้าที่เลือก');
        return { productId: product.id, quantity: item.quantity, price: product.price };
    });
    const serverTotal = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

    // ตรวจสอบสลิปซ้ำกับออเดอร์อื่นที่ยังไม่ถูกยกเลิก (เช็คทั้ง URL, transRef และ qrHash)
    const slipUrlsToCheck = (data.slips || []).map(s => s.url).filter(Boolean);
    const transRefsToCheck = (data.slips || []).map(s => s.transRef).filter((v): v is string => Boolean(v));
    const qrHashesToCheck = (data.slips || []).map(s => s.qrHash).filter((v): v is string => Boolean(v));
    const dupOr: any[] = [];
    if (slipUrlsToCheck.length > 0) dupOr.push({ url: { in: slipUrlsToCheck } });
    if (transRefsToCheck.length > 0) dupOr.push({ transRef: { in: transRefsToCheck } });
    if (qrHashesToCheck.length > 0) dupOr.push({ qrHash: { in: qrHashesToCheck } });

    if (dupOr.length > 0) {
        const duplicateSlip = await prisma.slipRecord.findFirst({
            where: {
                OR: dupOr,
                order: { status: { not: 'CANCELLED' } },
            },
        });
        if (duplicateSlip) {
            throw new Error(`สลิปนี้ถูกใช้งานในออเดอร์ #${duplicateSlip.orderId} แล้ว กรุณาอัปโหลดสลิปใหม่`);
        }
    }

    // ตัดสินสถานะจากลายเซ็น HMAC ของผล AI ฝั่ง Server เท่านั้น
    let finalStatus = 'PENDING';
    if (data.slips && data.slips.length > 0) {
        const urls = data.slips.map(s => s.url).filter(Boolean);
        const transRefs = data.slips.map(s => s.transRef).filter((v): v is string => Boolean(v));
        const qrHashes = data.slips.map(s => s.qrHash).filter((v): v is string => Boolean(v));
        if (new Set(urls).size !== urls.length || new Set(transRefs).size !== transRefs.length || new Set(qrHashes).size !== qrHashes.length) {
            throw new Error('ไม่สามารถใช้สลิปหรือรหัสธุรกรรมซ้ำในคำสั่งซื้อเดียวกันได้');
        }
        let verifiedTotal = 0;
        let allVerified = process.env.AUTO_APPROVE_SLIPS === 'true';
        for (const slip of data.slips) {
            if (!slip.verifyToken) {
                allVerified = false;
                break;
            }
            const verified = verifySlipVerification(slip.verifyToken);
            if (!verified || verified.slipUrl !== slip.url || !verified.isCorrectRecipient || Math.abs(verified.expectedTotal - serverTotal) >= 0.01) {
                allVerified = false;
                break;
            }
            verifiedTotal += verified.amount;
        }
        if (allVerified && verifiedTotal >= serverTotal - 0.01) {
            finalStatus = 'PAID';
        } else {
            finalStatus = 'SLIP_REVIEW';
        }
    }

    const transferSummary = data.slips && data.slips.length > 0
        ? data.slips.map((s) => `${s.bank} (${s.amount}฿ ${s.date} ${s.time})`).join(' | ')
        : undefined;

    const order = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
            data: {
                memberId: data.memberId,
                roundId: activeRound.id,
                total: serverTotal,
                status: finalStatus,
                slipUrl: data.slipUrl,
                transferInfo: transferSummary,
                items: {
                    create: normalizedItems.map(item => ({
                        productId: item.productId,
                        quantity: item.quantity,
                        price: item.price
                    }))
                },
                slips: data.slips ? {
                    create: data.slips.map((s) => ({
                        url: s.url,
                        bank: s.bank,
                        amount: s.amount,
                        date: s.date,
                        time: s.time,
                        transRef: s.transRef || null,
                        qrHash: s.qrHash || null,
                    }))
                } : undefined
            },
            include: {
                member: {
                    select: { id: true, name: true, groupId: true },
                },
            }
        });

        await tx.orderStatusHistory.create({
            data: {
                orderId: created.id,
                fromStatus: 'NEW',
                toStatus: finalStatus,
                reason: finalStatus === 'PAID'
                    ? 'ระบบ AI ตรวจสอบสลิปผ่านอัตโนมัติ'
                    : finalStatus === 'SLIP_REVIEW'
                    ? 'แนบสลิปแล้ว รอแอดมินตรวจสอบ'
                    : 'สร้างคำสั่งซื้อใหม่'
            }
        });

        return created;
    });

    // Create notification for admins about new order
    try {
        const allAdmins = await prisma.admin.findMany({ select: { id: true } });
        const memberName = order.member.name;
        const itemCount = normalizedItems.length;

        await Promise.all(
            allAdmins.map(admin =>
                prisma.notification.create({
                    data: {
                        type: finalStatus === 'SLIP_REVIEW' ? 'SLIP_UPLOADED' : 'ORDER_CREATED',
                        adminId: admin.id,
                        orderId: order.id,
                        title: finalStatus === 'PAID'
                            ? `ชำระเงินอัตโนมัติ: ${memberName}`
                            : finalStatus === 'SLIP_REVIEW'
                            ? `สลิปรอตรวจสอบ: ${memberName}`
                            : `ออเดอร์ใหม่จาก ${memberName}`,
                        message: `${itemCount} รายการ · ยอดรวม ฿${serverTotal.toFixed(2)}`,
                    }
                })
            )
        );
    } catch (error) {
        console.error('[createOrder] Error creating notifications:', error);
    }

    revalidatePath('/') // Update homepage summary
    revalidatePath('/admin/orders')
    revalidatePath('/admin/dashboard')
    return order
}

export async function getSummary(roundId?: number) {
    // ถ้าไม่ส่ง roundId มา ดึง round ล่าสุดแค่ครั้งเดียว
    let targetRoundId = roundId;

    if (!targetRoundId) {
        const lastRound = await prisma.orderRound.findFirst({ orderBy: { createdAt: 'desc' } });
        if (lastRound) targetRoundId = lastRound.id;
    }

    if (!targetRoundId) {
        return {
            orderCount: 0,
            activeOrderCount: 0,
            pendingOrdersCount: 0,
            slipReviewOrdersCount: 0,
            paidOrdersCount: 0,
            completedOrdersCount: 0,
            cancelledOrdersCount: 0,
            totalUnpaid: 0,
            totalPaid: 0,
            totalSmall: 0,
            totalLarge: 0,
            totalPrice: 0,
            orders: [],
            topBuyers: [],
        };
    }

    const orders = await prisma.order.findMany({
        where: { roundId: targetRoundId },
        select: {
            id: true,
            status: true,
            total: true,
            createdAt: true,
            member: {
                select: {
                    id: true,
                    name: true,
                    group: { select: { name: true } },
                },
            },
            items: {
                select: {
                    quantity: true,
                    price: true,
                    product: { select: { name: true, type: true } },
                },
            },
        },
        orderBy: { createdAt: 'desc' },
    });

    const summary = {
        orderCount: orders.length,
        activeOrderCount: 0,
        pendingOrdersCount: 0,
        slipReviewOrdersCount: 0,
        paidOrdersCount: 0,
        completedOrdersCount: 0,
        cancelledOrdersCount: 0,
        totalUnpaid: 0,
        totalPaid: 0,
        totalSmall: 0,
        totalLarge: 0,
        totalPrice: 0,
    };
    const buyers = new Map<number, {
        memberId: number;
        name: string;
        groupName: string;
        totalQuantity: number;
        totalAmount: number;
        orderCount: number;
    }>();

    orders.forEach(order => {
        if (order.status === 'CANCELLED') {
            summary.cancelledOrdersCount += 1;
            return;
        }

        summary.activeOrderCount += 1;
        summary.totalPrice += order.total;

        const buyer = buyers.get(order.member.id) || {
            memberId: order.member.id,
            name: order.member.name,
            groupName: order.member.group?.name || 'ไม่ระบุหน่วยงาน',
            totalQuantity: 0,
            totalAmount: 0,
            orderCount: 0,
        };
        buyer.totalQuantity += order.items.reduce((quantity, item) => quantity + item.quantity, 0);
        buyer.totalAmount += order.total;
        buyer.orderCount += 1;
        buyers.set(order.member.id, buyer);

        if (order.status === 'PENDING') {
            summary.pendingOrdersCount += 1;
            summary.totalUnpaid += order.total;
        }
        if (order.status === 'SLIP_REVIEW') summary.slipReviewOrdersCount += 1;
        if (order.status === 'PAID') {
            summary.paidOrdersCount += 1;
            summary.totalPaid += order.total;
        }
        if (order.status === 'COMPLETED') summary.completedOrdersCount += 1;

        order.items.forEach(item => {
            if (item.product.type === 'SMALL') summary.totalSmall += item.quantity;
            if (item.product.type === 'LARGE') summary.totalLarge += item.quantity;
        });
    });

    const topBuyers = Array.from(buyers.values())
        .sort((a, b) =>
            b.totalQuantity - a.totalQuantity ||
            b.totalAmount - a.totalAmount ||
            a.name.localeCompare(b.name, 'th')
        )
        .slice(0, 5)
        .map(({ memberId, name, groupName, totalQuantity, orderCount }) => ({
            memberId,
            name,
            groupName,
            totalQuantity,
            orderCount,
        }));

    return {
        ...summary,
        orders: orders.map(order => ({
            id: order.id,
            status: order.status,
            createdAt: order.createdAt,
            member: {
                name: order.member.name,
                groupName: order.member.group?.name || 'ไม่ระบุหน่วยงาน',
            },
            items: order.items.map(({ quantity, product }) => ({ quantity, product })),
        })),
        topBuyers,
    };
}

export async function getMemberOrders(roundId?: number) {
    const member = await requireMemberSession();
    const where: any = { memberId: member.id }
    if (roundId) where.roundId = roundId

    return await prisma.order.findMany({
        where,
        include: {
            items: { include: { product: true } },
            round: true
        },
        orderBy: { createdAt: 'desc' },
        take: 50
    })
}

export async function getRoundSummaries() {
    const rounds = await prisma.orderRound.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
            orders: {
                include: { items: { include: { product: true } } }
            }
        }
    })

    return rounds.map(round => {
        let revenue = 0
        let totalSmall = 0
        let totalLarge = 0
        let paidCount = 0
        let pendingCount = 0
        let completedCount = 0
        let activeOrderCount = 0

        round.orders.forEach(order => {
            if (order.status === 'CANCELLED') return
            activeOrderCount++
            revenue += order.total
            if (order.status === 'COMPLETED') completedCount++
            else if (order.status === 'PAID') paidCount++
            else pendingCount++
            order.items.forEach(item => {
                if (item.product.type === 'SMALL') totalSmall += item.quantity
                if (item.product.type === 'LARGE') totalLarge += item.quantity
            })
        })

        return {
            id: round.id,
            roundName: round.roundName,
            isAcceptingOrders: round.isAcceptingOrders,
            isActive: round.isActive,
            createdAt: round.createdAt,
            endDate: round.endDate,
            orderCount: activeOrderCount,
            revenue,
            totalSmall,
            totalLarge,
            paidCount,
            pendingCount,
            completedCount,
        }
    })
}
