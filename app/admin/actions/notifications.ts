'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export async function getUnreadNotifications(_adminId?: number) {
  try {
    const admin = await requireAdmin();
    const notifications = await prisma.notification.findMany({
      where: {
        adminId: admin.id,
        isRead: false,
      },
      include: {
        order: {
          select: {
            id: true,
            total: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return {
      success: true,
      data: notifications,
      count: notifications.length,
    };
  } catch (error) {
    console.error('[getUnreadNotifications] Error:', error);
    return {
      success: false,
      error: 'Failed to fetch notifications',
      data: [],
      count: 0,
    };
  }
}

export async function getAllNotifications(
  _adminId?: number,
  limit: number = 50,
  offset: number = 0
) {
  try {
    const admin = await requireAdmin();
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { adminId: admin.id },
        include: {
          order: {
            select: {
              id: true,
              total: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.notification.count({
        where: { adminId: admin.id },
      }),
    ]);

    return {
      success: true,
      data: notifications,
      total,
      count: notifications.length,
    };
  } catch (error) {
    console.error('[getAllNotifications] Error:', error);
    return {
      success: false,
      error: 'Failed to fetch notifications',
      data: [],
      total: 0,
      count: 0,
    };
  }
}

export async function markNotificationAsRead(notificationId: number) {
  try {
    const admin = await requireAdmin();
    await prisma.notification.updateMany({
      where: { id: notificationId, adminId: admin.id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { success: true, message: 'Marked as read' };
  } catch (error) {
    console.error('[markNotificationAsRead] Error:', error);
    return { success: false, error: 'Failed to mark as read' };
  }
}

export async function markAllNotificationsAsRead(_adminId?: number) {
  try {
    const admin = await requireAdmin();
    const result = await prisma.notification.updateMany({
      where: {
        adminId: admin.id,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return {
      success: true,
      message: `Marked ${result.count} notifications as read`,
      count: result.count,
    };
  } catch (error) {
    console.error('[markAllNotificationsAsRead] Error:', error);
    return { success: false, error: 'Failed to mark all as read', count: 0 };
  }
}

export async function deleteNotification(notificationId: number) {
  try {
    const admin = await requireAdmin();
    await prisma.notification.deleteMany({
      where: { id: notificationId, adminId: admin.id },
    });

    return { success: true, message: 'Notification deleted' };
  } catch (error) {
    console.error('[deleteNotification] Error:', error);
    return { success: false, error: 'Failed to delete notification' };
  }
}

export async function createNotification(
  type: string,
  title: string,
  message: string,
  adminId?: number,
  orderId?: number
) {
  try {
    const admin = await requireAdmin();
    const notification = await prisma.notification.create({
      data: {
        type,
        title,
        message,
        adminId: adminId ?? admin.id,
        orderId,
      },
    });

    return { success: true, data: notification };
  } catch (error) {
    console.error('[createNotification] Error:', error);
    return { success: false, error: 'Failed to create notification' };
  }
}

export async function getUnreadNotificationCount(_adminId?: number) {
  try {
    const admin = await requireAdmin();
    const count = await prisma.notification.count({
      where: {
        adminId: admin.id,
        isRead: false,
      },
    });

    return { success: true, count };
  } catch (error) {
    console.error('[getUnreadNotificationCount] Error:', error);
    return { success: false, error: 'Failed to fetch count', count: 0 };
  }
}

export async function getOrderStatusHistory(orderId: number) {
  try {
    await requireAdmin();
    const [order, history] = await Promise.all([
      prisma.order.findUnique({
        where: { id: orderId },
        select: { status: true },
      }),
      prisma.orderStatusHistory.findMany({
        where: { orderId },
        include: {
          changedByAdmin: {
            select: {
              id: true,
              username: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    if (!order) {
      return { success: false, error: 'ไม่พบคำสั่งซื้อ', data: [], currentStatus: null };
    }

    return {
      success: true,
      data: history,
      currentStatus: order.status,
    };
  } catch (error) {
    console.error('[getOrderStatusHistory] Error:', error);
    return {
      success: false,
      error: 'Failed to fetch order history',
      data: [],
      currentStatus: null,
    };
  }
}
