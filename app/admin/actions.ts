'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { canTransitionOrderStatus, ORDER_STATUSES } from '@/lib/order-status-policy'
import prisma from '@/lib/prisma'
import bcrypt from 'bcryptjs'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import sharp from 'sharp'
import {
    LoginSchema,
    CreateGroupSchema,
    CreateMemberSchema,
    CreateProductSchema,
    UpdateProductSchema,
} from '@/lib/schemas'
import { checkRateLimit } from '@/lib/ratelimit'
import { AI_DEFAULTS, getServerAiSettings, type AiSettings } from '@/lib/ai-settings'
import { DEFAULT_LEGAL_POLICIES, type LegalPolicyKind } from '@/lib/privacy-policy-content'
import { ensureDefaultPolicyVersions } from '@/lib/privacy-policies'
import {
    createAdminSessionCookie,
    clearAdminSessionCookie,
    getSessionAdmin,
    requireAdmin,
    recordAuditLog,
} from '@/lib/auth'

export type { AiSettings } from '@/lib/ai-settings'

const VALID_ORDER_STATUSES = new Set<string>(ORDER_STATUSES);

// --- Authentication ---
export async function login(_prevState: any, formData: FormData) {
    const headerStore = await headers()
    const ip = headerStore.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!checkRateLimit(`login:${ip}`, 10, 60_000)) {
        return { error: 'ทำรายการถี่เกินไป กรุณารอสักครู่ (Rate Limit)' }
    }
    const username = (formData.get('username') as string || '').trim()
    const password = formData.get('password') as string || ''

    const validation = LoginSchema.safeParse({ username, password })
    if (!validation.success) {
        return { error: validation.error.issues[0].message }
    }

    try {
        const admin = await prisma.admin.findUnique({ where: { username } })
        if (!admin || !bcrypt.compareSync(password, admin.passwordHash)) {
            await recordAuditLog('LOGIN_FAILED', `Failed login attempt for username: ${username}`)
            return { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }
        }

        await createAdminSessionCookie({ id: admin.id, username: admin.username })
        await recordAuditLog('LOGIN', `User: ${username}`, { id: admin.id, username: admin.username })
    } catch (error) {
        console.error('Login error:', error)
        return { error: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ' }
    }

    redirect('/admin/dashboard')
}

export async function logout() {
    const session = await getSessionAdmin()
    if (session) {
        await recordAuditLog('LOGOUT', `User logged out`, session)
    }
    await clearAdminSessionCookie()
    redirect('/admin/login')
}

export async function checkAuth() {
    const session = await getSessionAdmin()
    return !!session
}

export async function getCurrentAdminId(): Promise<number | null> {
    const session = await getSessionAdmin()
    return session?.id ?? null
}

// --- Groups & Members ---
export async function getGroups() {
    await requireAdmin()
    const groups = await prisma.group.findMany({
        include: {
            members: {
                select: { id: true, name: true, groupId: true, pinHash: true, pinMustChange: true },
                orderBy: { name: 'asc' },
            },
        },
        orderBy: { name: 'asc' },
    })
    return groups.map((group) => ({
        ...group,
        members: group.members.map(({ pinHash, ...member }) => ({
            ...member,
            hasPin: Boolean(pinHash),
        })),
    }))
}

export async function createGroup(name: string) {
    const admin = await requireAdmin()
    const cleanName = name.trim()
    const validation = CreateGroupSchema.safeParse({ name: cleanName })
    if (!validation.success) return { error: validation.error.issues[0].message }

    const existing = await prisma.group.findFirst({ where: { name: cleanName } })
    if (existing) return { error: 'ชื่อกลุ่มงานนี้มีอยู่แล้ว' }

    await prisma.group.create({ data: { name: cleanName } })
    await recordAuditLog('CREATE_GROUP', `Name: ${cleanName}`, admin)
    revalidatePath('/admin/members')
    revalidatePath('/order')
    return { success: true }
}

export async function updateGroup(id: number, name: string) {
    const admin = await requireAdmin()
    const cleanName = name.trim()
    if (!cleanName) return { error: 'กรุณากรอกชื่อกลุ่มงาน' }

    const existing = await prisma.group.findFirst({
        where: { name: cleanName, NOT: { id } },
    })
    if (existing) return { error: 'ชื่อกลุ่มงานนี้มีอยู่แล้ว' }

    await prisma.group.update({ where: { id }, data: { name: cleanName } })
    await recordAuditLog('UPDATE_GROUP', `GroupId: ${id}, Name: ${cleanName}`, admin)
    revalidatePath('/admin/members')
    return { success: true }
}

export async function deleteGroup(id: number) {
    const admin = await requireAdmin()
    const group = await prisma.group.findUnique({
        where: { id },
        include: { members: { include: { orders: { select: { id: true } } } } },
    })
    if (!group) return { error: 'ไม่พบกลุ่มงาน' }

    const hasOrders = group.members.some((m) => m.orders.length > 0)
    if (hasOrders) {
        return { error: 'ไม่สามารถลบได้ เนื่องจากมีสมาชิกในกลุ่มนี้ที่มีประวัติการสั่งซื้อ' }
    }

    await prisma.$transaction([
        prisma.member.deleteMany({ where: { groupId: id } }),
        prisma.group.delete({ where: { id } }),
    ])
    await recordAuditLog('DELETE_GROUP', `GroupId: ${id}, Name: ${group.name}`, admin)
    revalidatePath('/admin/members')
    return { success: true }
}

export async function createMember(name: string, groupId: number) {
    const admin = await requireAdmin()
    const cleanName = name.trim()
    const validation = CreateMemberSchema.safeParse({ name: cleanName, groupId })
    if (!validation.success) return { error: validation.error.issues[0].message }

    const existing = await prisma.member.findFirst({ where: { name: cleanName, groupId } })
    if (existing) return { error: 'มีรายชื่อนี้อยู่ในกลุ่มงานแล้ว' }

    await prisma.member.create({ data: { name: cleanName, groupId } })
    await recordAuditLog('CREATE_MEMBER', `Name: ${cleanName}, GroupId: ${groupId}`, admin)
    revalidatePath('/admin/members')
    revalidatePath('/order')
    return { success: true }
}

export async function updateMember(id: number, name: string, groupId: number) {
    const admin = await requireAdmin()
    const cleanName = name.trim()
    if (!cleanName) return { error: 'กรุณากรอกชื่อสมาชิก' }

    const existing = await prisma.member.findFirst({
        where: { name: cleanName, groupId, NOT: { id } },
    })
    if (existing) return { error: 'มีรายชื่อนี้อยู่ในกลุ่มงานแล้ว' }

    await prisma.member.update({ where: { id }, data: { name: cleanName, groupId } })
    await recordAuditLog('UPDATE_MEMBER', `MemberId: ${id}, Name: ${cleanName}, GroupId: ${groupId}`, admin)
    revalidatePath('/admin/members')
    return { success: true }
}

export async function moveMembersToGroup(memberIds: number[], targetGroupId: number) {
    const admin = await requireAdmin()
    if (!memberIds.length) return { error: 'กรุณาเลือกสมาชิกอย่างน้อย 1 คน' }

    await prisma.member.updateMany({
        where: { id: { in: memberIds } },
        data: { groupId: targetGroupId },
    })
    await recordAuditLog('MOVE_MEMBERS', `Moved ${memberIds.length} member(s) to GroupId: ${targetGroupId}`, admin)
    revalidatePath('/admin/members')
    return { success: true }
}

export async function deleteMember(id: number) {
    const admin = await requireAdmin()
    try {
        const orderCount = await prisma.order.count({ where: { memberId: id } })
        if (orderCount > 0) {
            return { error: `ไม่สามารถลบได้ เนื่องจากมีประวัติการสั่งซื้อ (${orderCount} รายการ)` }
        }
        const member = await prisma.member.delete({ where: { id } })
        await recordAuditLog('DELETE_MEMBER', `MemberId: ${id}, Name: ${member.name}`, admin)
        revalidatePath('/admin/members')
        return { success: true }
    } catch (error) {
        console.error('Delete Member Error:', error)
        return { error: 'ไม่สามารถลบได้ (อาจมีประวัติการสั่งซื้อ)' }
    }
}

function parseCsvLine(line: string): string[] {
    const result: string[] = []
    let current = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
        const char = line[i]
        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"'
                i++
            } else {
                inQuotes = !inQuotes
            }
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim())
            current = ''
        } else {
            current += char
        }
    }
    result.push(current.trim())
    return result
}

export async function importMembersCSV(csvContent: string) {
    const admin = await requireAdmin()
    const cleanContent = csvContent.replace(/^\uFEFF/, '')
    const lines = cleanContent.split(/\r\n|\n|\r/).filter(line => line.trim() !== '')

    let count = 0
    let skipped = 0
    const errors: string[] = []

    for (let i = 0; i < lines.length; i++) {
        const parts = parseCsvLine(lines[i])
        if (parts.length < 2) {
            skipped++
            continue
        }

        const name = parts[0].trim()
        const groupName = parts[1].trim()

        if (!name || !groupName) {
            skipped++
            continue
        }

        if (name === 'ชื่อ-สกุล' || name === 'ชื่อ-นามสกุล' || name.toLowerCase() === 'name') {
            continue
        }

        try {
            let group = await prisma.group.findFirst({ where: { name: groupName } })
            if (!group) {
                group = await prisma.group.create({ data: { name: groupName } })
            }

            const existing = await prisma.member.findFirst({
                where: { name, groupId: group.id },
            })

            if (!existing) {
                await prisma.member.create({
                    data: { name, groupId: group.id },
                })
                count++
            } else {
                skipped++
            }
        } catch (error) {
            console.error(error)
            errors.push(`บรรทัด ${i + 1}: เกิดข้อผิดพลาด (${name})`)
        }
    }

    await recordAuditLog('IMPORT_MEMBERS_CSV', `Added: ${count}, Skipped: ${skipped}`, admin)
    revalidatePath('/admin/members')
    return { success: true, count, skipped, errors }
}

// --- Products ---
export async function getAdminProducts() {
    await requireAdmin()
    return await prisma.product.findMany({ orderBy: { id: 'asc' } })
}

export async function createProduct(name: string, price: number, type: string, image?: string | null) {
    const admin = await requireAdmin()
    const validation = CreateProductSchema.safeParse({ name, price, type: type as any, image })
    if (!validation.success) return { error: validation.error.issues[0].message }

    await prisma.product.create({
        data: {
            name: validation.data.name,
            price: validation.data.price,
            type: validation.data.type,
            image: validation.data.image || null,
            isAvailable: true,
        },
    })
    await recordAuditLog('CREATE_PRODUCT', `Name: ${validation.data.name}, Price: ${validation.data.price}`, admin)
    revalidatePath('/admin/products')
    revalidatePath('/order')
    return { success: true }
}

export async function updateProduct(
    id: number,
    data: { name: string; price: number; type: string; image?: string | null; isAvailable: boolean }
) {
    const admin = await requireAdmin()
    const validation = UpdateProductSchema.safeParse(data)
    if (!validation.success) return { error: validation.error.issues[0].message }

    await prisma.product.update({
        where: { id },
        data: {
            name: validation.data.name,
            price: validation.data.price,
            type: validation.data.type,
            image: validation.data.image !== undefined ? validation.data.image : undefined,
            isAvailable: validation.data.isAvailable ?? true,
        },
    })
    await recordAuditLog('UPDATE_PRODUCT', `ProductId: ${id}, Name: ${validation.data.name}, Price: ${validation.data.price}`, admin)
    revalidatePath('/admin/products')
    revalidatePath('/order')
    return { success: true }
}

export async function deleteProduct(id: number) {
    const admin = await requireAdmin()
    try {
        const product = await prisma.product.delete({ where: { id } })
        await recordAuditLog('DELETE_PRODUCT', `ProductId: ${id}, Name: ${product.name}`, admin)
        revalidatePath('/admin/products')
        revalidatePath('/order')
        return { success: true }
    } catch {
        return { error: 'ไม่สามารถลบได้ เนื่องจากมีประวัติการสั่งซื้อสินค้านี้ (แนะนำให้ปิดการขายแทน)' }
    }
}

export async function updateProductPrice(id: number, price: number) {
    const admin = await requireAdmin()
    if (!Number.isFinite(price) || price <= 0) throw new Error('ราคาต้องมากกว่า 0')
    await prisma.product.update({ where: { id }, data: { price } })
    await recordAuditLog('UPDATE_PRODUCT_PRICE', `ProductId: ${id}, Price: ${price}`, admin)
    revalidatePath('/admin/products')
    revalidatePath('/order')
}

export async function toggleProductAvailability(id: number, isAvailable: boolean) {
    const admin = await requireAdmin()
    await prisma.product.update({ where: { id }, data: { isAvailable } })
    await recordAuditLog('TOGGLE_PRODUCT', `ProductId: ${id}, Available: ${isAvailable}`, admin)
    revalidatePath('/admin/products')
    revalidatePath('/order')
}

// --- Payment Methods ---
export async function getAdminPaymentMethods() {
    await requireAdmin()
    return await prisma.paymentMethod.findMany({ orderBy: { id: 'asc' } })
}

export async function createPaymentMethod(bankName: string, accountName: string, accountNumber: string, qrCodeUrl?: string) {
    const admin = await requireAdmin()
    await prisma.paymentMethod.create({
        data: { bankName: bankName.trim(), accountName: accountName.trim(), accountNumber: accountNumber.trim(), qrCodeUrl: qrCodeUrl || null, isActive: true },
    })
    await recordAuditLog('CREATE_PAYMENT_METHOD', `Bank: ${bankName.trim()}`, admin)
    revalidatePath('/admin/payments')
    return { success: true }
}

export async function updatePaymentMethod(id: number, bankName: string, accountName: string, accountNumber: string, qrCodeUrl?: string) {
    const admin = await requireAdmin()
    await prisma.paymentMethod.update({
        where: { id },
        data: { bankName: bankName.trim(), accountName: accountName.trim(), accountNumber: accountNumber.trim(), qrCodeUrl: qrCodeUrl || null },
    })
    await recordAuditLog('UPDATE_PAYMENT_METHOD', `Id: ${id}, Bank: ${bankName.trim()}`, admin)
    revalidatePath('/admin/payments')
    return { success: true }
}

export async function deletePaymentMethod(id: number) {
    const admin = await requireAdmin()
    await prisma.paymentMethod.delete({ where: { id } })
    await recordAuditLog('DELETE_PAYMENT_METHOD', `Id: ${id}`, admin)
    revalidatePath('/admin/payments')
    return { success: true }
}

export async function togglePaymentMethod(id: number, isActive: boolean) {
    const admin = await requireAdmin()
    await prisma.paymentMethod.update({ where: { id }, data: { isActive } })
    await recordAuditLog('TOGGLE_PAYMENT_METHOD', `Id: ${id}, Active: ${isActive}`, admin)
    revalidatePath('/admin/payments')
}

export async function deleteRound(id: number) {
    const admin = await requireAdmin()
    try {
        const orderCount = await prisma.order.count({ where: { roundId: id } })
        if (orderCount > 0) {
            return { error: `ไม่สามารถลบรอบได้ เนื่องจากมี ${orderCount} รายการสั่งซื้อในรอบนี้` }
        }
        const round = await prisma.orderRound.delete({ where: { id } })
        await recordAuditLog('DELETE_ROUND', `RoundId: ${id}, Name: ${round.roundName}`, admin)
        revalidatePath('/admin/rounds')
        return { success: true }
    } catch {
        return { error: 'เกิดข้อผิดพลาดในการลบรอบ' }
    }
}

// --- Orders ---
export async function getAdminOrders(roundId?: number, page = 1, pageSize = 100) {
    await requireAdmin()
    const safePage = Math.max(1, Math.floor(page))
    const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize)))
    const whereClause: any = {}
    if (roundId && roundId > 0) {
        whereClause.roundId = roundId
    }

    return await prisma.order.findMany({
        where: whereClause,
        skip: (safePage - 1) * safePageSize,
        take: safePageSize,
        include: {
            member: { include: { group: true } },
            items: { include: { product: true } },
            round: true,
            slips: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
}

export async function getAdminOrdersFiltered(params: {
    roundId?: number
    status?: string
    groupId?: number
    search?: string
    page?: number
    pageSize?: number
}) {
    await requireAdmin()
    const page = Math.max(1, params.page || 1)
    const pageSize = Math.min(100, Math.max(10, params.pageSize || 25))
    const where: any = {}

    if (params.roundId && params.roundId > 0) {
        where.roundId = params.roundId
    }
    if (params.status && params.status !== 'ALL') {
        where.status = params.status
    }
    if (params.groupId && params.groupId > 0) {
        where.member = { ...where.member, groupId: params.groupId }
    }
    if (params.search && params.search.trim()) {
        const q = params.search.trim()
        const numericId = Number(q.replace('#', ''))
        where.OR = [
            { member: { name: { contains: q } } },
            { member: { group: { name: { contains: q } } } },
            ...(Number.isInteger(numericId) && numericId > 0 ? [{ id: numericId }] : []),
        ]
    }

    const baseRoundWhere = params.roundId && params.roundId > 0 ? { roundId: params.roundId } : {}

    const [orders, totalCount, pendingCount, slipReviewCount, paidCount, completedCount] = await Promise.all([
        prisma.order.findMany({
            where,
            skip: (page - 1) * pageSize,
            take: pageSize,
            include: {
                member: { include: { group: true } },
                items: { include: { product: true } },
                round: true,
                slips: { orderBy: { createdAt: 'desc' } },
            },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.order.count({ where }),
        prisma.order.count({ where: { ...baseRoundWhere, status: 'PENDING' } }),
        prisma.order.count({ where: { ...baseRoundWhere, status: 'SLIP_REVIEW' } }),
        prisma.order.count({ where: { ...baseRoundWhere, status: 'PAID' } }),
        prisma.order.count({ where: { ...baseRoundWhere, status: 'COMPLETED' } }),
    ])

    return {
        orders,
        totalCount,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
        counts: { pendingCount, slipReviewCount, paidCount, completedCount },
    }
}

export async function createOrderAsAdmin(data: {
    memberId: number
    roundId: number
    items: { productId: number; quantity: number }[]
    status: string
    note?: string
}) {
    const admin = await requireAdmin()
    const validStatuses = ['PENDING', 'SLIP_REVIEW', 'PAID', 'COMPLETED']
    if (!validStatuses.includes(data.status)) {
        return { error: 'สถานะไม่ถูกต้อง' }
    }
    if (!data.items.length) {
        return { error: 'กรุณาเลือกสินค้าอย่างน้อย 1 รายการ' }
    }

    const [member, round, products] = await Promise.all([
        prisma.member.findUnique({ where: { id: data.memberId } }),
        prisma.orderRound.findUnique({ where: { id: data.roundId } }),
        prisma.product.findMany({ where: { id: { in: data.items.map(i => i.productId) } } }),
    ])

    if (!member) return { error: 'ไม่พบสมาชิก' }
    if (!round) return { error: 'ไม่พบรอบสั่งซื้อ' }

    const productMap = new Map(products.map(p => [p.id, p]))
    const normalizedItems = data.items.map(item => {
        const prod = productMap.get(item.productId)
        if (!prod) throw new Error('ไม่พบสินค้า')
        return { productId: prod.id, quantity: Math.max(1, item.quantity), price: prod.price }
    })
    const serverTotal = normalizedItems.reduce((sum, i) => sum + i.price * i.quantity, 0)

    const order = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
            data: {
                memberId: member.id,
                roundId: round.id,
                total: serverTotal,
                status: data.status,
                transferInfo: data.note?.trim() || `สร้างโดยแอดมิน (${admin.username})`,
                items: { create: normalizedItems },
            },
        })
        await tx.orderStatusHistory.create({
            data: {
                orderId: created.id,
                fromStatus: 'NEW',
                toStatus: data.status,
                changedBy: admin.id,
                reason: data.note?.trim() || 'สร้างออเดอร์โดยผู้ดูแลระบบ',
            },
        })
        return created
    })

    await recordAuditLog('ADMIN_CREATE_ORDER', `OrderId: ${order.id}, Member: ${member.name}, Total: ${serverTotal}`, admin)
    revalidatePath('/admin/orders')
    revalidatePath('/admin/dashboard')
    revalidatePath('/')
    return { success: true, orderId: order.id }
}

export async function bulkUpdateOrderStatus(ids: number[], status: string) {
    const admin = await requireAdmin()
    if (!VALID_ORDER_STATUSES.has(status)) {
        throw new Error('สถานะคำสั่งซื้อไม่ถูกต้อง');
    }
    if (ids.length === 0 || ids.some(id => !Number.isInteger(id) || id <= 0)) {
        throw new Error('ไม่พบคำสั่งซื้อที่เลือก');
    }

    const uniqueIds = [...new Set(ids)]

    const orders = await prisma.order.findMany({
        where: { id: { in: uniqueIds } },
    })
    if (orders.length !== uniqueIds.length) {
        throw new Error('ไม่พบคำสั่งซื้อบางรายการ กรุณาโหลดรายการใหม่');
    }
    const blockedOrder = orders.find(order => !canTransitionOrderStatus(order.status, status))
    if (blockedOrder) {
        throw new Error(`ไม่สามารถเปลี่ยนสถานะออเดอร์ #${blockedOrder.id} จาก ${blockedOrder.status} เป็น ${status} ได้`);
    }

    await prisma.$transaction(async (tx) => {
        for (const order of orders) {
            const updated = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status } })
            if (updated.count !== 1) throw new Error(`สถานะออเดอร์ #${order.id} เปลี่ยนแล้ว กรุณาโหลดรายการใหม่`)
            await tx.orderStatusHistory.create({
                data: {
                    orderId: order.id,
                    fromStatus: order.status,
                    toStatus: status,
                    changedBy: admin.id,
                    reason: 'อัปเดตสถานะแบบกลุ่ม',
                },
            })
        }
    })

    await recordAuditLog('BULK_UPDATE_ORDER_STATUS', `Orders: [${uniqueIds.join(', ')}], Status → ${status}`, admin)
    revalidatePath('/admin/orders')
    revalidatePath('/admin/dashboard')
    revalidatePath('/')
}

export async function updateOrderStatus(id: number, status: string, reason?: string) {
    const admin = await requireAdmin()
    if (!VALID_ORDER_STATUSES.has(status)) {
        throw new Error('สถานะคำสั่งซื้อไม่ถูกต้อง');
    }

    const currentOrder = await prisma.order.findUnique({
        where: { id },
        include: { member: true },
    })
    if (!currentOrder) throw new Error('Order not found')

    const previousStatus = currentOrder.status
    if (!canTransitionOrderStatus(previousStatus, status)) {
        throw new Error(`ไม่สามารถเปลี่ยนสถานะจาก ${previousStatus} เป็น ${status} ได้`);
    }

    await prisma.$transaction(async (tx) => {
        const updated = await tx.order.updateMany({ where: { id, status: previousStatus }, data: { status } })
        if (updated.count !== 1) throw new Error('สถานะออเดอร์เปลี่ยนแล้ว กรุณาโหลดรายการใหม่')
        await tx.orderStatusHistory.create({
            data: {
                orderId: id,
                fromStatus: previousStatus,
                toStatus: status,
                changedBy: admin.id,
                reason: reason || undefined,
            },
        })
    })

    try {
        const allAdmins = await prisma.admin.findMany({ select: { id: true } })
        const statusDisplay = getStatusDisplay(status)
        const memberName = currentOrder.member.name

        await Promise.all(
            allAdmins
                .filter(a => a.id !== admin.id)
                .map(target =>
                    prisma.notification.create({
                        data: {
                            type: 'STATUS_CHANGED',
                            adminId: target.id,
                            orderId: id,
                            title: 'อัปเดตสถานะคำสั่งซื้อ',
                            message: `ออเดอร์ #${id} (${memberName}) → ${statusDisplay}`,
                        },
                    })
                )
        )
    } catch (error) {
        console.error('[updateOrderStatus] Error creating notifications:', error)
    }

    await recordAuditLog('UPDATE_ORDER_STATUS', `Order: ${id}, Status: ${previousStatus} → ${status}, Reason: ${reason || 'N/A'}`, admin)
    revalidatePath('/admin/orders')
    revalidatePath('/admin/dashboard')
    revalidatePath('/')
}

function getStatusDisplay(status: string): string {
    const statusMap: { [key: string]: string } = {
        PENDING: 'รอตรวจสอบ',
        SLIP_REVIEW: 'รอตรวจสลิป',
        PAID: 'จ่ายแล้ว',
        COMPLETED: 'สำเร็จ',
        CANCELLED: 'ยกเลิก',
    }
    return statusMap[status] || status
}

export async function updateOrder(
    id: number,
    data: {
        memberId: number
        items: { productId: number; quantity: number; price: number }[]
        total: number
    }
) {
    const admin = await requireAdmin()
    const products = await prisma.product.findMany({
        where: { id: { in: data.items.map(i => i.productId) } },
    })
    const productMap = new Map(products.map(p => [p.id, p]))
    const normalizedItems = data.items.map(item => {
        const prod = productMap.get(item.productId)
        return {
            productId: item.productId,
            quantity: Math.max(1, item.quantity),
            price: prod ? prod.price : item.price,
        }
    })
    const serverTotal = normalizedItems.reduce((s, i) => s + i.price * i.quantity, 0)

    await prisma.$transaction([
        prisma.orderItem.deleteMany({ where: { orderId: id } }),
        prisma.order.update({
            where: { id },
            data: {
                memberId: data.memberId,
                total: serverTotal,
                items: { create: normalizedItems },
            },
        }),
    ])
    await recordAuditLog('UPDATE_ORDER', `OrderId: ${id}, MemberId: ${data.memberId}, Total: ${serverTotal}`, admin)
    revalidatePath('/admin/orders')
    revalidatePath('/admin/dashboard')
    revalidatePath('/')
    return { success: true }
}

export async function deleteOrder(id: number) {
    const admin = await requireAdmin()
    await prisma.$transaction([
        prisma.slipRecord.deleteMany({ where: { orderId: id } }),
        prisma.notification.deleteMany({ where: { orderId: id } }),
        prisma.orderStatusHistory.deleteMany({ where: { orderId: id } }),
        prisma.orderItem.deleteMany({ where: { orderId: id } }),
        prisma.order.delete({ where: { id } }),
    ])
    await recordAuditLog('DELETE_ORDER', `OrderId: ${id}`, admin)
    revalidatePath('/admin/orders')
    revalidatePath('/admin/dashboard')
    revalidatePath('/')
    return { success: true }
}

// --- File Upload (used by order slip upload & admin) ---
export async function uploadFile(formData: FormData) {
    const headerStore = await headers()
    const ip = headerStore.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!checkRateLimit(`upload:${ip}`, 20, 60_000)) {
        throw new Error('อัปโหลดถี่เกินไป กรุณารอสักครู่')
    }

    const file = formData.get('file') as File
    if (!file) return null

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
    const maxBytes = 5 * 1024 * 1024
    if (!allowedTypes.has(file.type)) {
        throw new Error('รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP เท่านั้น')
    }
    if (file.size <= 0 || file.size > maxBytes) {
        throw new Error('ไฟล์ต้องมีขนาดไม่เกิน 5 MB')
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    try {
        const metadata = await sharp(buffer).metadata()
        if (!metadata.format || !['jpeg', 'png', 'webp'].includes(metadata.format)) {
            throw new Error('ชนิดข้อมูลภาพไม่ถูกต้อง')
        }
    } catch {
        throw new Error('ไฟล์ภาพเสียหายหรือไม่ใช่รูปภาพที่รองรับ')
    }

    const uploadDir = path.join(process.cwd(), 'public/uploads')
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true })
    }

    const extension = file.type === 'image/png' ? '.png' : file.type === 'image/webp' ? '.webp' : '.jpg'
    const filename = `${Date.now()}-${randomUUID()}${extension}`
    const filepath = path.join(uploadDir, filename)
    fs.writeFileSync(filepath, buffer)

    return `/uploads/${filename}`
}

export const uploadSlip = uploadFile

// --- Dashboard Stats ---
export async function getDashboardStats(roundId?: number, search?: string, status?: string) {
    await requireAdmin()
    const whereClause: any = {}
    if (roundId && roundId > 0) {
        whereClause.roundId = roundId
    }

    if (search) {
        const numericId = Number(search.replace('#', ''))
        whereClause.OR = [
            { member: { name: { contains: search } } },
            ...(Number.isInteger(numericId) && numericId > 0 ? [{ id: numericId }] : []),
        ]
    }

    if (status && status !== 'ALL') {
        whereClause.status = status
    }

    const nonCancelledWhere = status === 'CANCELLED'
        ? whereClause
        : { ...whereClause, status: whereClause.status || { not: 'CANCELLED' } }

    const roundScopeWhere = roundId && roundId > 0 ? { roundId } : {}

    const [totalMembers, totalOrders, orderTotalsByStatus, recentOrders, buyerAggregates, pendingQueue, pendingQueueTotal, productAggregates] = await Promise.all([
        prisma.member.count(),
        prisma.order.count({ where: nonCancelledWhere }),
        prisma.order.groupBy({
            by: ['status'],
            where: nonCancelledWhere,
            _count: { _all: true },
            _sum: { total: true },
        }),
        prisma.order.findMany({
            where: whereClause,
            take: 10,
            orderBy: { createdAt: 'desc' },
            include: {
                member: { include: { group: true } },
                round: true,
                slips: { orderBy: { createdAt: 'desc' } },
            },
        }),
        prisma.order.groupBy({
            by: ['memberId'],
            where: nonCancelledWhere,
            _count: { _all: true },
            _sum: { total: true },
        }),
        prisma.order.findMany({
            where: {
                ...roundScopeWhere,
                status: { in: ['PENDING', 'SLIP_REVIEW'] },
            },
            take: 50,
            orderBy: { createdAt: 'asc' },
            include: {
                member: { include: { group: true } },
                round: true,
                slips: { orderBy: { createdAt: 'desc' } },
            },
        }),
        prisma.order.count({
            where: {
                ...roundScopeWhere,
                status: { in: ['PENDING', 'SLIP_REVIEW'] },
            },
        }),
        prisma.orderItem.groupBy({
            by: ['productId'],
            where: { order: nonCancelledWhere },
            _sum: { quantity: true },
        }),
    ])

    const [members, products] = await Promise.all([
        prisma.member.findMany({
            where: { id: { in: buyerAggregates.map(aggregate => aggregate.memberId) } },
            include: { group: true },
        }),
        prisma.product.findMany({
            where: { id: { in: productAggregates.map(aggregate => aggregate.productId) } },
            select: { id: true, type: true },
        }),
    ])

    let totalRevenue = 0
    let totalSmall = 0
    let totalLarge = 0

    const statusStats = new Map(orderTotalsByStatus.map(stat => [stat.status, stat]))
    for (const stat of orderTotalsByStatus) {
        totalRevenue += stat._sum.total || 0
    }

    const productTypeById = new Map(products.map(product => [product.id, product.type]))
    for (const aggregate of productAggregates) {
        const quantity = aggregate._sum.quantity || 0
        if (productTypeById.get(aggregate.productId) === 'SMALL') totalSmall += quantity
        if (productTypeById.get(aggregate.productId) === 'LARGE') totalLarge += quantity
    }

    const pendingCount = statusStats.get('PENDING')?._count._all || 0
    const slipReviewCount = statusStats.get('SLIP_REVIEW')?._count._all || 0
    const unpaidAmount =
        (statusStats.get('PENDING')?._sum.total || 0) +
        (statusStats.get('SLIP_REVIEW')?._sum.total || 0)
    const paidAmount =
        (statusStats.get('PAID')?._sum.total || 0) +
        (statusStats.get('COMPLETED')?._sum.total || 0)
    const completedCount = statusStats.get('COMPLETED')?._count._all || 0

    const memberById = new Map(members.map(member => [member.id, member]))
    const groupStats: Record<string, number> = {}
    const topBuyers = buyerAggregates.flatMap(aggregate => {
        const member = memberById.get(aggregate.memberId)
        if (!member) return []
        const total = aggregate._sum.total || 0
        groupStats[member.group.name] = (groupStats[member.group.name] || 0) + total
        return [{
            name: member.name,
            groupName: member.group.name,
            total,
            orderCount: aggregate._count._all,
        }]
    })

    const topGroups = Object.entries(groupStats)
        .map(([name, total]) => ({ name, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5)

    topBuyers.sort((a, b) => b.total - a.total || b.orderCount - a.orderCount)
    topBuyers.splice(5)

    return {
        totalMembers,
        totalOrders,
        totalRevenue,
        totalSmall,
        totalLarge,
        recentOrders,
        pendingQueue,
        pendingQueueTotal,
        summaryCounts: {
            pendingCount,
            slipReviewCount,
            unpaidAmount,
            paidAmount,
            completedCount,
            completionRate: totalOrders > 0 ? Math.round((completedCount / totalOrders) * 100) : 0,
        },
        topGroups,
        topBuyers,
    }
}

export async function getAuditLogs(search?: string, date?: string) {
    await requireAdmin()
    const where: any = {}

    if (search) {
        where.OR = [
            { action: { contains: search } },
            { details: { contains: search } },
            { ip: { contains: search } },
        ]
    }

    if (date) {
        const startDate = new Date(date)
        const endDate = new Date(date)
        endDate.setDate(endDate.getDate() + 1)

        where.createdAt = {
            gte: startDate,
            lt: endDate,
        }
    }

    return await prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
    })
}

// --- Site Settings (Theme & Layout) ---
export async function getTheme(): Promise<string> {
    const setting = await prisma.siteSetting.findUnique({ where: { key: 'theme' } })
    return setting?.value || 'ocean'
}

export async function setTheme(theme: string) {
    const admin = await requireAdmin()
    const validThemes = ['ocean', 'sunrise', 'nature', 'violet', 'rose', 'slate', 'dark-night', 'glass', 'mono', 'aurora', 'warm-paper', 'candy', 'tropical']
    if (!validThemes.includes(theme)) return { error: 'ธีมไม่ถูกต้อง' }

    await prisma.siteSetting.upsert({
        where: { key: 'theme' },
        update: { value: theme },
        create: { key: 'theme', value: theme },
    })
    await recordAuditLog('CHANGE_THEME', `Theme: ${theme}`, admin)
    revalidatePath('/', 'layout')
    return { success: true }
}

export async function getSiteLayout(): Promise<string> {
    const setting = await prisma.siteSetting.findUnique({ where: { key: 'site_layout' } })
    return setting?.value || 'classic'
}

export async function setSiteLayout(layout: string) {
    const admin = await requireAdmin()
    const validLayouts = ['classic', 'compact', 'wide', 'focus', 'portal', 'split', 'bento', 'app-dock']
    if (!validLayouts.includes(layout)) return { error: 'รูปแบบเลย์เอาต์ไม่ถูกต้อง' }

    await prisma.siteSetting.upsert({
        where: { key: 'site_layout' },
        update: { value: layout },
        create: { key: 'site_layout', value: layout },
    })
    await recordAuditLog('CHANGE_SITE_LAYOUT', `Layout: ${layout}`, admin)
    revalidatePath('/', 'layout')
    return { success: true }
}

// --- Organization Settings ---
export type OrgSettings = {
    orgName: string
    orgSubtitle: string
    pickupLocation: string
    pickupNote: string
}

export async function getOrgSettings(): Promise<OrgSettings> {
    const rows = await prisma.siteSetting.findMany({
        where: { key: { in: ['org_name', 'org_subtitle', 'pickup_location', 'pickup_note'] } },
    })
    const map = Object.fromEntries(rows.map(r => [r.key, r.value]))
    return {
        orgName: map.org_name || 'สวัสดิการสำนักวิทยาการสารสนเทศ',
        orgSubtitle: map.org_subtitle || 'สำนักงานศาลปกครอง',
        pickupLocation: map.pickup_location || 'จุดรับสวัสดิการน้ำดื่ม สำนักวิทยาการสารสนเทศ',
        pickupNote: map.pickup_note || 'กรุณาตรวจสอบรายชื่อและจำนวนแพ็คก่อนรับสินค้า',
    }
}

export async function saveOrgSettings(data: OrgSettings) {
    const admin = await requireAdmin()
    if (!data.orgName?.trim()) return { error: 'กรุณาระบุชื่อหน่วยงาน/สวัสดิการ' }

    const entries = [
        { key: 'org_name', value: data.orgName.trim() },
        { key: 'org_subtitle', value: (data.orgSubtitle || '').trim() },
        { key: 'pickup_location', value: (data.pickupLocation || '').trim() },
        { key: 'pickup_note', value: (data.pickupNote || '').trim() },
    ]
    await Promise.all(entries.map(({ key, value }) =>
        prisma.siteSetting.upsert({
            where: { key },
            update: { value },
            create: { key, value },
        })
    ))
    await recordAuditLog('UPDATE_ORG_SETTINGS', `Org: ${data.orgName.trim()}`, admin)
    revalidatePath('/', 'layout')
    return { success: true }
}

export type AnnouncementSettings = {
    enabled: boolean
    title: string
    message: string
}

export async function getAnnouncementSettings(): Promise<AnnouncementSettings> {
    const rows = await prisma.siteSetting.findMany({
        where: { key: { in: ['announcement_enabled', 'announcement_title', 'announcement_message'] } },
    })
    const values = Object.fromEntries(rows.map(({ key, value }) => [key, value]))
    return {
        enabled: values.announcement_enabled === 'true',
        title: values.announcement_title || 'ประกาศ',
        message: values.announcement_message || '',
    }
}

export async function saveAnnouncementSettings(data: AnnouncementSettings) {
    const admin = await requireAdmin()
    if (typeof data?.enabled !== 'boolean') return { error: 'สถานะการประกาศไม่ถูกต้อง' }

    const title = typeof data.title === 'string' ? data.title.trim() : ''
    const message = typeof data.message === 'string' ? data.message.trim() : ''
    if (title.length > 80) return { error: 'หัวข้อประกาศต้องไม่เกิน 80 ตัวอักษร' }
    if (message.length > 1000) return { error: 'ข้อความประกาศต้องไม่เกิน 1,000 ตัวอักษร' }
    if (data.enabled && !message) return { error: 'กรุณาระบุข้อความก่อนเปิดประกาศ' }

    const entries = [
        { key: 'announcement_enabled', value: String(data.enabled) },
        { key: 'announcement_title', value: title || 'ประกาศ' },
        { key: 'announcement_message', value: message },
    ]
    await prisma.$transaction(entries.map(({ key, value }) =>
        prisma.siteSetting.upsert({
            where: { key },
            update: { value },
            create: { key, value },
        })
    ))
    await recordAuditLog(
        'UPDATE_ANNOUNCEMENT',
        `Enabled: ${data.enabled}; MessageLength: ${message.length}`,
        admin,
    )
    revalidatePath('/', 'page')
    revalidatePath('/order', 'layout')
    revalidatePath('/my-orders', 'layout')
    return { success: true }
}

export type PinAnnouncementSettings = {
    enabled: boolean
    title: string
    message: string
}

const DEFAULT_PIN_ANNOUNCEMENT: PinAnnouncementSettings = {
    enabled: true,
    title: 'โปรดตั้ง PIN ส่วนตัวก่อนใช้งาน',
    message: 'เพื่อความปลอดภัยของบัญชีสมาชิก กรุณาเข้าสู่ระบบและเปลี่ยน PIN ตั้งต้นเป็น PIN ส่วนตัว 6 หลักก่อนใช้งานระบบ อย่าเปิดเผย PIN ให้ผู้อื่น หากยังไม่ได้รับรหัสตั้งต้นหรือพบปัญหา กรุณาติดต่อผู้ดูแลระบบของหน่วยงาน',
}

export async function getPinAnnouncementSettings(): Promise<PinAnnouncementSettings> {
    const keys = ['pin_announcement_enabled', 'pin_announcement_title', 'pin_announcement_message']
    const rows = await prisma.siteSetting.findMany({ where: { key: { in: keys } } })
    const values = Object.fromEntries(rows.map(({ key, value }) => [key, value]))
    return {
        enabled: values.pin_announcement_enabled === undefined
            ? DEFAULT_PIN_ANNOUNCEMENT.enabled
            : values.pin_announcement_enabled === 'true',
        title: values.pin_announcement_title || DEFAULT_PIN_ANNOUNCEMENT.title,
        message: (values.pin_announcement_message || DEFAULT_PIN_ANNOUNCEMENT.message)
            .replace(/(?:รหัสตั้งต้นคือ|PIN(?:\s*ตั้งต้น)?(?:\s*คือ)?)\s*\d{6}/gi, 'กรุณาติดต่อผู้ดูแลระบบเพื่อรับรหัสตั้งต้น'),
    }
}

export async function savePinAnnouncementSettings(data: PinAnnouncementSettings) {
    const admin = await requireAdmin()
    if (typeof data?.enabled !== 'boolean') return { error: 'สถานะประกาศ PIN ไม่ถูกต้อง' }

    const title = typeof data.title === 'string' ? data.title.trim() : ''
    const message = typeof data.message === 'string' ? data.message.trim() : ''
    if (!title || title.length > 80) return { error: 'หัวข้อประกาศ PIN ต้องมี 1 ถึง 80 ตัวอักษร' }
    if (message.length > 1000) return { error: 'ข้อความประกาศ PIN ต้องไม่เกิน 1,000 ตัวอักษร' }
    if (data.enabled && !message) return { error: 'กรุณาระบุข้อความก่อนเปิดประกาศ PIN' }
    if (/(?:PIN|รหัส(?:ตั้งต้น|เริ่มต้น))[^\n]{0,40}\b\d{6}\b/i.test(message)) {
        return { error: 'อย่าระบุ PIN ตั้งต้นในประกาศสาธารณะ' }
    }

    const entries = [
        { key: 'pin_announcement_enabled', value: String(data.enabled) },
        { key: 'pin_announcement_title', value: title },
        { key: 'pin_announcement_message', value: message },
    ]
    await prisma.$transaction(entries.map(({ key, value }) =>
        prisma.siteSetting.upsert({
            where: { key },
            update: { value },
            create: { key, value },
        })
    ))
    await recordAuditLog('UPDATE_PIN_ANNOUNCEMENT', `Enabled: ${data.enabled}; MessageLength: ${message.length}`, admin)
    revalidatePath('/', 'layout')
    return { success: true }
}

export type LegalPolicyDraft = {
    title: string
    content: string
}

const LEGAL_POLICY_DRAFT_KEYS: Record<LegalPolicyKind, string> = {
    PRIVACY: 'privacy_policy_draft',
    COOKIE: 'cookie_policy_draft',
}

async function getLegalPolicyDrafts() {
    const rows = await prisma.siteSetting.findMany({
        where: { key: { in: Object.values(LEGAL_POLICY_DRAFT_KEYS) } },
    })
    const values = new Map(rows.map(({ key, value }) => [key, value]))
    const drafts = {} as Record<LegalPolicyKind, LegalPolicyDraft>

    for (const policy of DEFAULT_LEGAL_POLICIES) {
        const stored = values.get(LEGAL_POLICY_DRAFT_KEYS[policy.kind])
        if (!stored) {
            drafts[policy.kind] = { title: policy.title, content: policy.content }
            continue
        }
        try {
            const parsed: unknown = JSON.parse(stored)
            if (
                parsed
                && typeof parsed === 'object'
                && 'title' in parsed
                && 'content' in parsed
                && typeof parsed.title === 'string'
                && typeof parsed.content === 'string'
            ) {
                drafts[policy.kind] = { title: parsed.title, content: parsed.content }
                continue
            }
        } catch (error) {
            console.error(`[legal-policy] Invalid saved draft for ${policy.kind}:`, error)
        }
        drafts[policy.kind] = { title: policy.title, content: policy.content }
    }
    return drafts
}

export async function getLegalPolicyAdminData() {
    await requireAdmin()
    await ensureDefaultPolicyVersions()
    const [drafts, versions, consents] = await Promise.all([
        getLegalPolicyDrafts(),
        prisma.policyVersion.findMany({
            where: { kind: { in: ['PRIVACY', 'COOKIE'] } },
            include: { publishedBy: { select: { username: true } } },
            orderBy: { publishedAt: 'desc' },
            take: 20,
        }),
        prisma.cookieConsent.findMany({
            include: {
                member: { select: { name: true } },
                policyVersion: { select: { version: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
        }),
    ])
    const currentPolicies = await prisma.policyVersion.findMany({
        where: { kind: { in: ['PRIVACY', 'COOKIE'] }, isCurrent: true },
    })
    return {
        drafts,
        currentPolicies: currentPolicies.map(({ id, kind, version, title, content, publishedAt }) => ({
            id, kind, version, title, content, publishedAt,
        })),
        versions: versions.map(({ publishedBy, ...version }) => ({
            ...version,
            publishedByName: publishedBy?.username ?? null,
        })),
        consents: consents.map(({ member, policyVersion, ...consent }) => ({
            ...consent,
            memberName: member?.name ?? null,
            policyVersion: policyVersion.version,
        })),
    }
}

export type LegalPolicyAdminData = Awaited<ReturnType<typeof getLegalPolicyAdminData>>

export async function saveLegalPolicyDraft(kind: LegalPolicyKind, data: LegalPolicyDraft) {
    const admin = await requireAdmin()
    if (kind !== 'PRIVACY' && kind !== 'COOKIE') return { error: 'ประเภทนโยบายไม่ถูกต้อง' }

    const title = typeof data?.title === 'string' ? data.title.trim() : ''
    const content = typeof data?.content === 'string' ? data.content.trim() : ''
    if (!title || title.length > 120) return { error: 'หัวข้อต้องมี 1 ถึง 120 ตัวอักษร' }
    if (!content || content.length > 20000) return { error: 'เนื้อหาต้องมี 1 ถึง 20,000 ตัวอักษร' }

    await prisma.siteSetting.upsert({
        where: { key: LEGAL_POLICY_DRAFT_KEYS[kind] },
        update: { value: JSON.stringify({ title, content }) },
        create: { key: LEGAL_POLICY_DRAFT_KEYS[kind], value: JSON.stringify({ title, content }) },
    })
    await recordAuditLog('SAVE_LEGAL_POLICY_DRAFT', `Kind: ${kind}; Length: ${content.length}`, admin)
    return { success: true }
}

export async function publishLegalPolicy(
    kind: LegalPolicyKind,
    data: LegalPolicyDraft,
    requiresReconsent: boolean,
) {
    const admin = await requireAdmin()
    if (kind !== 'PRIVACY' && kind !== 'COOKIE') return { error: 'ประเภทนโยบายไม่ถูกต้อง' }
    if (typeof requiresReconsent !== 'boolean') return { error: 'สถานะการขอความยินยอมใหม่ไม่ถูกต้อง' }
    if (kind !== 'COOKIE' && requiresReconsent) return { error: 'ขอความยินยอมใหม่ได้เฉพาะนโยบายคุกกี้' }

    const title = typeof data?.title === 'string' ? data.title.trim() : ''
    const content = typeof data?.content === 'string' ? data.content.trim() : ''
    if (!title || title.length > 120) return { error: 'หัวข้อต้องมี 1 ถึง 120 ตัวอักษร' }
    if (!content || content.length > 20000) return { error: 'เนื้อหาต้องมี 1 ถึง 20,000 ตัวอักษร' }

    await ensureDefaultPolicyVersions()
    const published = await prisma.$transaction(async (tx) => {
        const latest = await tx.policyVersion.findFirst({
            where: { kind },
            orderBy: { version: 'desc' },
            select: { version: true },
        })
        await tx.policyVersion.updateMany({ where: { kind, isCurrent: true }, data: { isCurrent: false } })
        const version = (latest?.version ?? 0) + 1
        const policy = await tx.policyVersion.create({
            data: {
                kind,
                version,
                title,
                content,
                isCurrent: true,
                requiresReconsent: kind === 'COOKIE' && requiresReconsent,
                publishedById: admin.id,
            },
        })
        await tx.siteSetting.upsert({
            where: { key: LEGAL_POLICY_DRAFT_KEYS[kind] },
            update: { value: JSON.stringify({ title, content }) },
            create: { key: LEGAL_POLICY_DRAFT_KEYS[kind], value: JSON.stringify({ title, content }) },
        })
        return policy
    })

    await recordAuditLog('PUBLISH_LEGAL_POLICY', `Kind: ${kind}; Version: ${published.version}`, admin)
    revalidatePath('/privacy')
    revalidatePath('/cookies')
    revalidatePath('/', 'layout')
    return { success: true, version: published.version }
}

// --- Admin Accounts Management ---
export async function getAdminAccounts() {
    await requireAdmin()
    return await prisma.admin.findMany({
        select: { id: true, username: true, createdAt: true, updatedAt: true },
        orderBy: { id: 'asc' },
    })
}

export async function createAdminAccount(username: string, password: string) {
    const admin = await requireAdmin()
    const cleanUser = username.trim()
    if (!cleanUser || cleanUser.length < 3) return { error: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' }
    if (!password || password.length < 6) return { error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' }

    const existing = await prisma.admin.findUnique({ where: { username: cleanUser } })
    if (existing) return { error: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' }

    const passwordHash = bcrypt.hashSync(password, 10)
    await prisma.admin.create({ data: { username: cleanUser, passwordHash } })
    await recordAuditLog('CREATE_ADMIN', `Created admin: ${cleanUser}`, admin)
    revalidatePath('/admin/settings')
    return { success: true }
}

export async function changeAdminPassword(targetAdminId: number, newPassword: string) {
    const admin = await requireAdmin()
    if (!newPassword || newPassword.length < 6) {
        return { error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' }
    }
    const target = await prisma.admin.findUnique({ where: { id: targetAdminId } })
    if (!target) return { error: 'ไม่พบบัญชีผู้ดูแลระบบ' }

    const passwordHash = bcrypt.hashSync(newPassword, 10)
    await prisma.admin.update({ where: { id: targetAdminId }, data: { passwordHash } })
    await recordAuditLog('CHANGE_ADMIN_PASSWORD', `Changed password for: ${target.username}`, admin)
    return { success: true }
}

export async function deleteAdminAccount(targetAdminId: number) {
    const admin = await requireAdmin()
    if (admin.id === targetAdminId) {
        return { error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' }
    }
    const count = await prisma.admin.count()
    if (count <= 1) {
        return { error: 'ต้องมีผู้ดูแลระบบอย่างน้อย 1 บัญชี' }
    }
    const target = await prisma.admin.delete({ where: { id: targetAdminId } })
    await recordAuditLog('DELETE_ADMIN', `Deleted admin: ${target.username}`, admin)
    revalidatePath('/admin/settings')
    return { success: true }
}

// --- AI / Slip Verification Settings ---
export type AdminAiSettings = AiSettings & {
    geminiKeyConfigured: boolean
    visionKeyConfigured: boolean
}

export async function getAiSettingsForAdmin(): Promise<AdminAiSettings> {
    await requireAdmin()
    const settings = await getServerAiSettings()
    return {
        ...settings,
        geminiApiKey: '',
        visionApiKey: '',
        geminiKeyConfigured: Boolean(settings.geminiApiKey),
        visionKeyConfigured: Boolean(settings.visionApiKey),
    }
}

export async function saveAiSettings(settings: AiSettings) {
    const admin = await requireAdmin()
    const validProviders = ['gemini', 'openai_compat', 'typhoon']
    if (!validProviders.includes(settings.aiProvider)) return { error: 'AI provider ไม่ถูกต้อง' }
    if (!settings.recipientName?.trim()) return { error: 'กรุณากรอกชื่อผู้รับเงิน' }
    if (!settings.recipientAccountSuffix?.trim()) return { error: 'กรุณากรอกเลขท้ายบัญชี' }

    const current = await getServerAiSettings()
    const geminiApiKey = settings.geminiApiKey?.trim() || current.geminiApiKey
    const visionApiKey = settings.visionApiKey?.trim() || current.visionApiKey

    if (settings.slipVerifyEnabled && settings.aiProvider === 'gemini' && !geminiApiKey) {
        return { error: 'กรุณากรอก Gemini API Key (รับฟรีได้ที่ Google AI Studio)' }
    }
    if (settings.slipVerifyEnabled && settings.aiProvider === 'openai_compat') {
        if (!settings.visionBaseUrl?.trim()) return { error: 'กรุณาระบุ Endpoint Base URL' }
        if (!settings.visionModelId?.trim()) return { error: 'กรุณาระบุชื่อโมเดล Vision' }
    }
    if (settings.slipVerifyEnabled && settings.aiProvider === 'typhoon' && !process.env.TYPHOON_API_KEY) {
        return { error: 'ยังไม่ได้ตั้งค่า Typhoon API Key ในเซิร์ฟเวอร์' }
    }

    const entries: { key: string; value: string }[] = [
        { key: 'slip_verify_enabled', value: String(settings.slipVerifyEnabled) },
        { key: 'ai_provider', value: settings.aiProvider },
        { key: 'ai_recipient_name', value: settings.recipientName.trim() },
        { key: 'ai_recipient_account_suffix', value: settings.recipientAccountSuffix.trim() },
        { key: 'gemini_api_key', value: geminiApiKey || '' },
        { key: 'gemini_model', value: settings.geminiModel || AI_DEFAULTS.geminiModel },
        { key: 'vision_base_url', value: settings.visionBaseUrl?.trim() || AI_DEFAULTS.visionBaseUrl },
        { key: 'vision_model_id', value: settings.visionModelId?.trim() || AI_DEFAULTS.visionModelId },
        { key: 'vision_api_key', value: visionApiKey || '' },
    ]

    await Promise.all(entries.map(({ key, value }) =>
        prisma.siteSetting.upsert({
            where: { key },
            update: { value },
            create: { key, value },
        })
    ))

    const { invalidateAiSettingsCache } = await import('@/app/chatbot-actions')
    await invalidateAiSettingsCache()

    await recordAuditLog('UPDATE_AI_SETTINGS', `Provider: ${settings.aiProvider}, Recipient: ${settings.recipientName}`, admin)
    revalidatePath('/admin/settings')
    return { success: true }
}

export async function testAiSlipVerification(formData: FormData, expectedTotal: number = 0) {
    await requireAdmin()
    const file = formData.get('file') as File
    if (!file) return { success: false, error: 'กรุณาเลือกรูปสลิปสำหรับทดสอบ' }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const mimeType = file.type || 'image/jpeg'

    const { inspectSlipWithoutUpload } = await import('@/app/chatbot-actions')
    const { qrInfo, analysis } = await inspectSlipWithoutUpload(buffer, expectedTotal, mimeType)
    return { success: true, qrInfo, analysis }
}

// --- PromptPay QR Settings ---
export async function getPromptPaySettings() {
    const settings = await prisma.siteSetting.findMany({
        where: { key: { in: ['promptpay_id', 'promptpay_account_name'] } },
    })
    const map = Object.fromEntries(settings.map(s => [s.key, s.value]))
    const configuredId = map['promptpay_id'] || ''
    const accountName = map['promptpay_account_name'] || ''
    const isConfigured = /^(?:\d{10}|\d{13})$/.test(configuredId) && Boolean(accountName.trim())
    return {
        promptpayId: isConfigured ? configuredId : '',
        accountName: isConfigured ? accountName : '',
    }
}

export async function savePromptPaySettings(data: { promptpayId: string; accountName: string }) {
    const admin = await requireAdmin()
    if (!data.promptpayId?.trim()) return { error: 'กรุณาระบุหมายเลขพร้อมเพย์' }
    if (!data.accountName?.trim()) return { error: 'กรุณาระบุชื่อบัญชี' }

    const cleanId = data.promptpayId.replace(/[^0-9]/g, '')
    if (cleanId.length !== 10 && cleanId.length !== 13) {
        return { error: 'หมายเลขพร้อมเพย์ต้องเป็นเบอร์โทรศัพท์ (10 หลัก) หรือเลขบัตรประชาชน (13 หลัก)' }
    }

    await prisma.$transaction([
        prisma.siteSetting.upsert({
            where: { key: 'promptpay_id' },
            update: { value: cleanId },
            create: { key: 'promptpay_id', value: cleanId },
        }),
        prisma.siteSetting.upsert({
            where: { key: 'promptpay_account_name' },
            update: { value: data.accountName.trim() },
            create: { key: 'promptpay_account_name', value: data.accountName.trim() },
        }),
    ])

    await recordAuditLog('UPDATE_PROMPTPAY_SETTINGS', `PromptPay ID: ${cleanId}, Name: ${data.accountName.trim()}`, admin)
    revalidatePath('/', 'layout')
    revalidatePath('/order')
    return { success: true }
}

export async function saveMemberPinEnabled(enabled: boolean) {
    const admin = await requireAdmin();
    if (typeof enabled !== 'boolean') return { error: 'สถานะ PIN ไม่ถูกต้อง' };
    await prisma.siteSetting.upsert({
        where: { key: 'member_pin_enabled' },
        create: { key: 'member_pin_enabled', value: String(enabled) },
        update: { value: String(enabled) },
    });
    await recordAuditLog('CHANGE_MEMBER_PIN', `Enabled: ${enabled}`, admin);
    revalidatePath('/', 'layout');
    return { success: true };
}
