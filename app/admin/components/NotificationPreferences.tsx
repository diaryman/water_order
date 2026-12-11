'use client';

import { useState, useEffect } from 'react';
import { getFunctionalStorageItem, hasFunctionalStorageConsent, setFunctionalStorageItem } from '@/lib/browser-consent';

interface NotificationPreferences {
  enableSound: boolean;
  enableDesktop: boolean;
  enableEmail: boolean;
  pollingInterval: number;
  notificationTypes: {
    ORDER_CREATED: boolean;
    SLIP_UPLOADED: boolean;
    STATUS_CHANGED: boolean;
    LOW_STOCK: boolean;
  };
}

interface NotificationPreferencesProps {
  adminId: number | null;
}

const DEFAULT_PREFERENCES: NotificationPreferences = {
  enableSound: true,
  enableDesktop: true,
  enableEmail: false,
  pollingInterval: 30,
  notificationTypes: {
    ORDER_CREATED: true,
    SLIP_UPLOADED: true,
    STATUS_CHANGED: true,
    LOW_STOCK: true,
  }
};

export default function NotificationPreferences({ adminId }: NotificationPreferencesProps) {
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFERENCES);
  const [hasChanged, setHasChanged] = useState(false);

  // Load preferences from localStorage
  useEffect(() => {
    if (!adminId || !hasFunctionalStorageConsent()) return;
    const saved = getFunctionalStorageItem(`notif_prefs_${adminId}`);
    if (saved) {
      try {
        setPreferences(JSON.parse(saved));
      } catch (e) {
        console.error('Error loading preferences:', e);
      }
    }
  }, [adminId]);

  const handleSave = () => {
    if (!adminId) return;
    if (!hasFunctionalStorageConsent()) {
      window.dispatchEvent(new Event('water-open-cookie-settings'));
      alert('โปรดอนุญาตพื้นที่จัดเก็บเพื่อความสะดวกในตั้งค่าคุกกี้ก่อนบันทึก');
      return;
    }
    setFunctionalStorageItem(`notif_prefs_${adminId}`, JSON.stringify(preferences));
    setHasChanged(false);
    alert('✅ บันทึกการตั้งค่าการแจ้งเตือนแล้ว');
  };

  const togglePreference = (key: keyof NotificationPreferences) => {
    setPreferences(prev => ({ ...prev, [key]: !prev[key] }));
    setHasChanged(true);
  };

  const toggleNotificationType = (type: keyof typeof preferences.notificationTypes) => {
    setPreferences(prev => ({
      ...prev,
      notificationTypes: {
        ...prev.notificationTypes,
        [type]: !prev.notificationTypes[type]
      }
    }));
    setHasChanged(true);
  };

  const handleIntervalChange = (value: number) => {
    setPreferences(prev => ({ ...prev, pollingInterval: value }));
    setHasChanged(true);
  };

  return (
    <div className="card border-0 shadow-sm">
      <div className="card-header bg-light border-0">
        <h5 className="mb-0">
          <i className="bi bi-bell-fill text-primary me-2"></i>
          ตั้งค่าการแจ้งเตือน
        </h5>
      </div>

      <div className="card-body">
        {/* Sound & Desktop Notifications */}
        <div className="mb-4">
          <h6 className="fw-bold mb-3">
            <i className="bi bi-volume-up me-2"></i>ช่องทางการแจ้งเตือน
          </h6>

          <div className="form-check form-switch mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="soundToggle"
              checked={preferences.enableSound}
              onChange={() => togglePreference('enableSound')}
            />
            <label className="form-check-label" htmlFor="soundToggle">
              🔊 เล่นเสียงแจ้งเตือน
              <small className="d-block text-muted">ส่งเสียงเมื่อมีการแจ้งเตือนใหม่</small>
            </label>
          </div>

          <div className="form-check form-switch mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="desktopToggle"
              checked={preferences.enableDesktop}
              onChange={() => togglePreference('enableDesktop')}
            />
            <label className="form-check-label" htmlFor="desktopToggle">
              🖥️ การแจ้งเตือนบนเดสก์ท็อป
              <small className="d-block text-muted">แสดงการแจ้งเตือนจากเบราว์เซอร์ (ต้องอนุญาตก่อน)</small>
            </label>
          </div>

          <div className="form-check form-switch">
            <input
              className="form-check-input"
              type="checkbox"
              id="emailToggle"
              checked={preferences.enableEmail}
              onChange={() => togglePreference('enableEmail')}
              disabled
            />
            <label className="form-check-label" htmlFor="emailToggle">
              📧 การแจ้งเตือนทางอีเมล
              <small className="d-block text-muted">
                ยังไม่เปิดใช้งาน — จะเพิ่มในรุ่นถัดไป
              </small>
            </label>
          </div>
        </div>

        <hr />

        {/* Polling Interval */}
        <div className="mb-4">
          <h6 className="fw-bold mb-3">
            <i className="bi bi-hourglass-split me-2"></i>ความถี่ในการตรวจสอบ
          </h6>
          <p className="text-muted small">กำหนดช่วงเวลาที่ระบบตรวจหาการแจ้งเตือนใหม่</p>

          <div className="d-flex align-items-center gap-3">
            <input
              type="range"
              className="form-range"
              min="10"
              max="120"
              step="10"
              value={preferences.pollingInterval}
              onChange={(e) => handleIntervalChange(parseInt(e.target.value))}
            />
            <span className="badge bg-primary">
              {preferences.pollingInterval}s
            </span>
          </div>

          <small className="text-muted d-block mt-2">
            ⚡ ค่าน้อยจะตรวจบ่อยขึ้นและใช้ทรัพยากรมากขึ้น
          </small>
        </div>

        <hr />

        {/* Notification Types */}
        <div className="mb-4">
          <h6 className="fw-bold mb-3">
            <i className="bi bi-bell me-2"></i>ประเภทการแจ้งเตือน
          </h6>

          <div className="form-check mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="orderCreated"
              checked={preferences.notificationTypes.ORDER_CREATED}
              onChange={() => toggleNotificationType('ORDER_CREATED')}
            />
            <label className="form-check-label" htmlFor="orderCreated">
              📦 มีคำสั่งซื้อใหม่
            </label>
          </div>

          <div className="form-check mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="slipUploaded"
              checked={preferences.notificationTypes.SLIP_UPLOADED}
              onChange={() => toggleNotificationType('SLIP_UPLOADED')}
            />
            <label className="form-check-label" htmlFor="slipUploaded">
              📄 มีการอัปโหลดสลิป
            </label>
          </div>

          <div className="form-check mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="statusChanged"
              checked={preferences.notificationTypes.STATUS_CHANGED}
              onChange={() => toggleNotificationType('STATUS_CHANGED')}
            />
            <label className="form-check-label" htmlFor="statusChanged">
              🔄 สถานะคำสั่งซื้อเปลี่ยนแปลง
            </label>
          </div>

          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id="lowStock"
              checked={preferences.notificationTypes.LOW_STOCK}
              onChange={() => toggleNotificationType('LOW_STOCK')}
            />
            <label className="form-check-label" htmlFor="lowStock">
              ⚠️ สินค้าใกล้หมด
            </label>
          </div>
        </div>

        {/* Save Button */}
        {hasChanged && (
          <div className="alert alert-info small mb-0">
            <i className="bi bi-info-circle me-2"></i>
            มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก
          </div>
        )}
      </div>

      <div className="card-footer bg-light border-0">
        <button
          className="btn btn-primary btn-sm"
          onClick={handleSave}
          disabled={!hasChanged}
        >
          <i className="bi bi-check-circle me-1"></i>
          บันทึกการตั้งค่า
        </button>
        <button
          className="btn btn-outline-secondary btn-sm ms-2"
          onClick={() => {
            setPreferences(DEFAULT_PREFERENCES);
            setHasChanged(true);
          }}
        >
          <i className="bi bi-arrow-clockwise me-1"></i>
          คืนค่าเริ่มต้น
        </button>
      </div>
    </div>
  );
}
