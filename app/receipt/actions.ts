'use server'

import prisma from '@/lib/prisma'
import { getMemberSession } from '@/lib/auth'

export async function getOrder(orderId: number) {
    const member = await getMemberSession();
    if (!member || !Number.isInteger(orderId) || orderId <= 0) return null;

    const order = await prisma.order.findFirst({
        where: { id: orderId, memberId: member.id },
        include: {
            member: {
                select: {
                    id: true,
                    name: true,
                    groupId: true,
                    group: { select: { id: true, name: true } },
                },
            },
            items: {
                include: { product: true }
            },
            round: true
        }
    })

    return order;
}
