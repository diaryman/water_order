'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useNotifications } from '@/app/admin/hooks/useNotifications';
import { formatDistanceToNow } from 'date-fns';
import { th } from 'date-fns/locale';
import { playNotificationSound, showDesktopNotification, requestNotificationPermission } from '@/app/admin/utils/notificationSound';
import { getFunctionalStorageItem } from '@/lib/browser-consent';

interface NotificationCenterProps {
  adminId: number | null;
}

export default function NotificationCenter({ adminId }: NotificationCenterProps) {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications(adminId);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const seenNotificationIds = useRef<Set<number>>(new Set());

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Play sound and show desktop notification when new notifications arrive
  useEffect(() => {
    const newUnread = notifications.filter(n => !n.isRead && !seenNotificationIds.current.has(n.id));
    notifications.forEach(n => seenNotificationIds.current.add(n.id));
    if (newUnread.length > 0) {
      const prefs = getFunctionalStorageItem(`notif_prefs_${adminId}`);
      const preferences = prefs ? JSON.parse(prefs) : { enableSound: true, enableDesktop: true };

      if (preferences.enableSound) {
        playNotificationSound();
      }

      if (preferences.enableDesktop) {
        requestNotificationPermission();
        showDesktopNotification(`You have ${newUnread.length} new notification(s)`, {
          tag: 'new-orders',
          requireInteraction: false
        });
      }
    }
  }, [notifications, adminId]);

  // Get notification icon based on type
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'ORDER_CREATED':
        return <i className="bi bi-plus-circle text-primary"></i>;
      case 'SLIP_UPLOADED':
        return <i className="bi bi-file-earmark-text text-success"></i>;
      case 'STATUS_CHANGED':
        return <i className="bi bi-arrow-repeat text-warning"></i>;
      case 'LOW_STOCK':
        return <i className="bi bi-exclamation-triangle text-danger"></i>;
      default:
        return <i className="bi bi-bell text-secondary"></i>;
    }
  };

  // Get notification badge color based on type
  const getNotificationBgClass = (type: string) => {
    switch (type) {
      case 'ORDER_CREATED':
        return 'bg-primary-light';
      case 'SLIP_UPLOADED':
        return 'bg-success-light';
      case 'STATUS_CHANGED':
        return 'bg-warning-light';
      case 'LOW_STOCK':
        return 'bg-danger-light';
      default:
        return 'bg-secondary-light';
    }
  };

  // Get order link
  const getOrderLink = (notification: any) => {
    if (notification.orderId) {
      return `/admin/orders?orderId=${notification.orderId}`;
    }
    return '/admin/orders';
  };

  return (
    <div className="position-relative" ref={dropdownRef}>
      {/* Notification Bell Button */}
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary position-relative d-inline-flex align-items-center justify-content-center"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notifications"
        title={`${unreadCount} unread notifications`}
        style={{ width: '34px', height: '32px', color: '#334155' }}
      >
        <i className="bi bi-bell fs-6"></i>
        {unreadCount > 0 && (
          <span
            className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
            style={{ fontSize: '0.62rem' }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          className="position-absolute end-0 mt-2 shadow-lg rounded-3 bg-white text-dark"
          style={{
            width: '380px',
            maxHeight: '500px',
            overflowY: 'auto',
            zIndex: 1050,
            border: '1px solid rgba(0,0,0,0.1)',
            animation: 'slideDown 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards',
          }}
        >
          <style>{`
            @keyframes slideDown {
              from {
                opacity: 0;
                transform: translateY(-10px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }
            @keyframes fadeIn {
              from { opacity: 0; }
              to { opacity: 1; }
            }
          `}</style>
          {/* Header */}
          <div className="p-3 border-bottom d-flex justify-content-between align-items-center bg-light rounded-top-3">
            <h6 className="mb-0 fw-bold" style={{ color: '#212529' }}>
              <i className="bi bi-bell-fill me-2 text-primary"></i>
              Notifications
            </h6>
            {unreadCount > 0 && (
              <button
                className="btn btn-sm btn-outline-secondary"
                onClick={() => markAllAsRead()}
                style={{ fontSize: '0.8rem' }}
              >
                Mark all as read
              </button>
            )}
          </div>

          {/* Notifications List */}
          {notifications.length === 0 ? (
            <div className="p-4 text-center text-muted">
              <i className="bi bi-inbox" style={{ fontSize: '2rem', opacity: 0.3 }}></i>
              <p className="mt-2 mb-0 small">No notifications</p>
            </div>
          ) : (
            <div className="list-group list-group-flush">
              {notifications.slice(0, 10).map((notification) => (
                <div
                  key={notification.id}
                  className={`list-group-item px-3 py-2 border-0 cursor-pointer transition ${
                    !notification.isRead ? 'bg-light' : ''
                  }`}
                  style={{ cursor: 'pointer' }}
                >
                  <Link
                    href={getOrderLink(notification)}
                    className="text-decoration-none text-reset"
                    onClick={() => setIsOpen(false)}
                  >
                    <div className="d-flex gap-2">
                      {/* Icon */}
                      <div
                        className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${getNotificationBgClass(
                          notification.type
                        )}`}
                        style={{ width: '36px', height: '36px' }}
                      >
                        {getNotificationIcon(notification.type)}
                      </div>

                      {/* Content */}
                      <div className="flex-grow-1 min-width-0">
                        <div className="d-flex justify-content-between align-items-start">
                          <p className="mb-1 fw-600 small text-truncate" style={{ color: '#212529' }}>{notification.title}</p>
                          {!notification.isRead && (
                            <span className="badge bg-primary ms-2" style={{ fontSize: '0.65rem' }}>
                              NEW
                            </span>
                          )}
                        </div>
                        <p className="mb-1 small text-truncate" style={{ color: '#495057' }}>{notification.message}</p>
                        <small style={{ color: '#6c757d' }}>
                          {formatDistanceToNow(new Date(notification.createdAt), {
                            addSuffix: true,
                            locale: th,
                          })}
                        </small>
                      </div>

                      {/* Mark as read button */}
                      {!notification.isRead && (
                        <button
                          className="btn btn-sm btn-ghost p-0 ms-2"
                          onClick={(e) => {
                            e.preventDefault();
                            markAsRead(notification.id);
                          }}
                          aria-label="Mark as read"
                        >
                          <i className="bi bi-check-circle text-primary"></i>
                        </button>
                      )}
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          )}

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="p-3 border-top bg-light rounded-bottom-3 text-center">
              <Link
                href="/admin/notifications"
                className="btn btn-sm btn-outline-primary w-100"
                onClick={() => setIsOpen(false)}
              >
                View all notifications →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
