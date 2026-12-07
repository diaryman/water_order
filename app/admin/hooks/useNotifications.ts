'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  getUnreadNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead
} from '@/app/admin/actions/notifications';

export interface Notification {
  id: number;
  adminId: number | null;
  type: string;
  orderId: number | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: Date;
  readAt: Date | null;
  order?: {
    id: number;
    total: number;
    status: string;
  };
}

export interface UseNotificationsReturn {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  markAsRead: (notificationId: number) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refetch: () => Promise<void>;
}

const POLLING_INTERVAL = 60000; // 60 seconds

export function useNotifications(adminId: number | null): UseNotificationsReturn {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch notifications
  const fetchNotifications = useCallback(async () => {
    if (!adminId) return;

    try {
      setIsLoading(true);
      const result = await getUnreadNotifications(adminId);

      if (result.success) {
        // Convert date strings to Date objects if needed
        const notificationsWithDates = (result.data || []).map((notif: any) => ({
          ...notif,
          createdAt: typeof notif.createdAt === 'string' ? new Date(notif.createdAt) : notif.createdAt,
          readAt: notif.readAt ? (typeof notif.readAt === 'string' ? new Date(notif.readAt) : notif.readAt) : null,
        }));

        setNotifications(notificationsWithDates);
        setUnreadCount(result.count || 0);
      }
    } catch (error) {
      console.error('[useNotifications] Error fetching notifications:', error);
    } finally {
      setIsLoading(false);
    }
  }, [adminId]);

  // Mark single notification as read
  const markAsRead = useCallback(async (notificationId: number) => {
    try {
      await markNotificationAsRead(notificationId);

      // Update local state
      setNotifications(prev =>
        prev.map(notif =>
          notif.id === notificationId ? { ...notif, isRead: true, readAt: new Date() } : notif
        )
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('[useNotifications] Error marking as read:', error);
    }
  }, []);

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    if (!adminId) return;

    try {
      await markAllNotificationsAsRead(adminId);

      // Update local state
      const now = new Date();
      setNotifications(prev =>
        prev.map(notif => ({ ...notif, isRead: true, readAt: now }))
      );
      setUnreadCount(0);
    } catch (error) {
      console.error('[useNotifications] Error marking all as read:', error);
    }
  }, [adminId]);

  // Set up polling
  useEffect(() => {
    if (!adminId) return;

    // Initial fetch
    fetchNotifications();

    // Set up polling interval
    const interval = setInterval(() => {
      fetchNotifications();
    }, POLLING_INTERVAL);

    return () => clearInterval(interval);
  }, [adminId, fetchNotifications]);

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    refetch: fetchNotifications,
  };
}
