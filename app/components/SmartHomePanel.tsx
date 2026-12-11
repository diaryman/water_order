'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getGroups, getMemberOrders } from '@/app/actions';
import { getAuthenticatedMember, logoutMember } from '@/app/member-auth-actions';
import PickupPassModal from './PickupPassModal';
import {
  getFunctionalStorageItem,
  hasFunctionalStorageConsent,
  removeBrowserStorageItem,
  setFunctionalStorageItem,
} from '@/lib/browser-consent';

type RoundInfo = {
  id: number;
  roundName: string;
  isAcceptingOrders: boolean;
  endDate: Date | string | null;
} | null;

type LatestOrder = {
  id: number;
  total: number;
  status: string;
  createdAt: Date | string;
  items: { quantity: number; product: { id: number; name: string } }[];
};

type RememberedProfile = { groupId: number; memberId: number; groupName: string; memberName: string };
type SavedPreset = {
  id: string;
  name: string;
  cart: Record<number, number>;
  items: { productId: number; name: string; quantity: number }[];
};

const FAVORITES_KEY = 'water_order_favorites_v1';
const NOTIFICATION_KEY = 'water_order_notifications_v1';

const STATUS_STEPS = [
  { key: 'PENDING', label: 'สั่งซื้อ' },
  { key: 'SLIP_REVIEW', label: 'ตรวจสลิป' },
  { key: 'PAID', label: 'ชำระแล้ว' },
  { key: 'COMPLETED', label: 'รับของ' },
];

function statusIndex(status: string) {
  if (status === 'COMPLETED') return 3;
  if (status === 'PAID') return 2;
  if (status === 'SLIP_REVIEW') return 1;
  return 0;
}

function formatCountdown(endDate: Date | string | null, now: number) {
  if (!endDate) return null;
  const diff = new Date(endDate).getTime() - now;
  if (diff <= 0) return 'หมดเวลารับออเดอร์แล้ว';
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  if (days > 0) return `ปิดรับใน ${days} วัน ${hours} ชม.`;
  if (hours > 0) return `ปิดรับใน ${hours} ชม. ${minutes} นาที`;
  return `ปิดรับใน ${Math.max(minutes, 1)} นาที`;
}

export default function SmartHomePanel({ round }: { round: RoundInfo }) {
  const router = useRouter();
  const [profile, setProfile] = useState<RememberedProfile | null>(null);
  const [latestOrder, setLatestOrder] = useState<LatestOrder | null>(null);
  const [memberAuthenticated, setMemberAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [favorites, setFavorites] = useState<SavedPreset[]>([]);
  const [showFavoriteForm, setShowFavoriteForm] = useState(false);
  const [favoriteName, setFavoriteName] = useState('');
  const [showPickupPass, setShowPickupPass] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<'unsupported' | NotificationPermission>('default');
  const [functionalConsent, setFunctionalConsent] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const updateConsent = (event?: Event) => {
      const selected = event
        ? (event as CustomEvent<{ functional: boolean }>).detail.functional
        : hasFunctionalStorageConsent();
      setFunctionalConsent(selected);
    };
    updateConsent();
    window.addEventListener('water-cookie-consent-changed', updateConsent);
    return () => window.removeEventListener('water-cookie-consent-changed', updateConsent);
  }, []);

  useEffect(() => {
    if (!functionalConsent) {
      setFavorites([]);
      setNotificationsEnabled(false);
      return;
    }
    try {
      const saved = JSON.parse(getFunctionalStorageItem(FAVORITES_KEY) || '[]');
      if (Array.isArray(saved)) setFavorites(saved.slice(0, 5));
      setNotificationsEnabled(
        'Notification' in window
        && Notification.permission === 'granted'
        && getFunctionalStorageItem(NOTIFICATION_KEY) === 'true',
      );
    } catch (error) {
      console.error('Failed to load browser preferences:', error);
    }
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    setNotificationPermission(Notification.permission);
  }, [functionalConsent]);

  useEffect(() => {
    async function loadRememberedUser() {
      if (!functionalConsent) {
        setLoading(false);
        return;
      }
      const groupId = Number(getFunctionalStorageItem('water_selectedGroupId'));
      const memberId = Number(getFunctionalStorageItem('water_selectedMemberId'));
      if (!groupId || !memberId) {
        setLoading(false);
        return;
      }

      try {
        const groups = await getGroups();
        const group = groups.find(item => item.id === groupId);
        const member = group?.members.find(item => item.id === memberId);
        if (!group || !member) throw new Error('ไม่พบข้อมูลผู้ใช้เดิม');

        setProfile({ groupId, memberId, groupName: group.name, memberName: member.name });
        const authenticatedMember = await getAuthenticatedMember();
        if (authenticatedMember?.id !== memberId) {
          setMemberAuthenticated(false);
          setLoading(false);
          return;
        }
        setMemberAuthenticated(true);
        const orders = await getMemberOrders(round?.id);
        setLatestOrder((orders[0] as LatestOrder | undefined) || null);
      } catch {
        removeBrowserStorageItem('water_selectedGroupId');
        removeBrowserStorageItem('water_selectedMemberId');
      } finally {
        setLoading(false);
      }
    }
    loadRememberedUser();
  }, [functionalConsent, round?.id]);

  useEffect(() => {
    if (!profile || !notificationsEnabled || notificationPermission !== 'granted') return;
    const refresh = async () => {
      if (!memberAuthenticated) return;
      const orders = await getMemberOrders(round?.id);
      const newest = (orders[0] as LatestOrder | undefined) || null;
      if (!newest) return;
      const statusKey = `water_last_order_status_${newest.id}`;
      const previousStatus = functionalConsent ? getFunctionalStorageItem(statusKey) : null;
      if (previousStatus && previousStatus !== newest.status) {
        const label = STATUS_STEPS[statusIndex(newest.status)]?.label || 'อัปเดตแล้ว';
        new Notification(`ออเดอร์ #${newest.id} ${label}`, {
          body: `สถานะล่าสุดของ ${profile.memberName}: ${label}`,
          icon: '/favicon.ico',
        });
      }
      if (functionalConsent) setFunctionalStorageItem(statusKey, newest.status);
      setLatestOrder(newest);
    };
    refresh().catch(() => undefined);
    const timer = window.setInterval(() => refresh().catch(() => undefined), 60_000);
    return () => window.clearInterval(timer);
  }, [functionalConsent, memberAuthenticated, notificationPermission, notificationsEnabled, profile, round?.id]);

  const countdown = useMemo(() => formatCountdown(round?.endDate || null, now), [round?.endDate, now]);
  const currentStatusIndex = latestOrder ? statusIndex(latestOrder.status) : 0;

  const openOrderDraft = useCallback((cart: Record<number, number>) => {
    if (!profile || !round?.isAcceptingOrders) return;
    if (functionalConsent) {
      setFunctionalStorageItem('water_order_draft_v1', JSON.stringify({
        step: 1,
        selectedGroupId: profile.groupId,
        selectedMemberId: profile.memberId,
        cart,
        uploadedSlips: [],
        savedAt: Date.now(),
      }), 'session');
    }
    router.push('/order');
  }, [functionalConsent, profile, round?.isAcceptingOrders, router]);

  const reorder = () => {
    if (!latestOrder) return;
    openOrderDraft(Object.fromEntries(latestOrder.items.map(item => [item.product.id, item.quantity])));
  };

  const persistFavorites = (next: SavedPreset[]) => {
    setFavorites(next);
    if (functionalConsent) setFunctionalStorageItem(FAVORITES_KEY, JSON.stringify(next));
  };

  const saveFavorite = () => {
    if (!latestOrder) return;
    const name = favoriteName.trim() || `ชุดโปรด ${favorites.length + 1}`;
    const preset: SavedPreset = {
      id: `${Date.now()}`,
      name,
      cart: Object.fromEntries(latestOrder.items.map(item => [item.product.id, item.quantity])),
      items: latestOrder.items.map(item => ({ productId: item.product.id, name: item.product.name, quantity: item.quantity })),
    };
    persistFavorites([preset, ...favorites].slice(0, 5));
    setFavoriteName('');
    setShowFavoriteForm(false);
  };

  const toggleNotifications = async () => {
    if (!('Notification' in window)) return;
    if (notificationsEnabled) {
      if (functionalConsent) setFunctionalStorageItem(NOTIFICATION_KEY, 'false');
      setNotificationsEnabled(false);
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    const enabled = permission === 'granted';
    setNotificationsEnabled(enabled);
    if (functionalConsent) setFunctionalStorageItem(NOTIFICATION_KEY, String(enabled));
    if (enabled) new Notification('เปิดการแจ้งเตือนแล้ว', { body: 'ระบบจะแจ้งเมื่อสถานะออเดอร์ของคุณเปลี่ยนแปลง', icon: '/favicon.ico' });
  };

  const forgetProfile = async () => {
    await logoutMember();
    removeBrowserStorageItem('water_selectedGroupId');
    removeBrowserStorageItem('water_selectedMemberId');
    removeBrowserStorageItem('water_order_draft_v1', 'session');
    setProfile(null);
    setLatestOrder(null);
    setMemberAuthenticated(false);
  };

  return (
    <>
      <section className="app-panel p-3 p-md-4 mb-3" aria-label="ข้อมูลส่วนตัวและออเดอร์ล่าสุด">
        {loading ? (
          <div className="py-3 text-center small" style={{ color: 'var(--w-ink-muted)' }} role="status">
            <span className="spinner-border spinner-border-sm me-2"></span>กำลังตรวจสอบข้อมูล...
          </div>
        ) : profile ? (
          <>
            <div className="d-flex align-items-center justify-content-between gap-2 pb-3 mb-3" style={{ borderBottom: '1px solid var(--w-border)' }}>
              <div className="d-flex align-items-center gap-2 min-w-0">
                <div
                  className="d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '9px',
                    background: 'var(--w-brand)',
                    color: '#fff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                  }}
                >
                  {profile.memberName.trim().charAt(0)}
                </div>
                <div className="min-w-0">
                  <div className="fw-bold text-truncate" style={{ fontSize: '0.9rem', color: 'var(--w-ink)' }}>{profile.memberName}</div>
                  <div className="text-truncate" style={{ fontSize: '0.73rem', color: 'var(--w-ink-muted)' }}>{profile.groupName}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={forgetProfile}
                className="btn btn-sm btn-link p-0 text-decoration-none flex-shrink-0"
                style={{ fontSize: '0.75rem', color: 'var(--w-accent)', fontWeight: 600 }}
              >
                เปลี่ยนชื่อ
              </button>
            </div>

            {round?.isAcceptingOrders && countdown && (
              <div className="d-flex align-items-center justify-content-between px-3 py-2 rounded-2 mb-3" style={{ background: 'var(--w-surface-subtle)', border: '1px solid var(--w-border)', fontSize: '0.78rem' }}>
                <span style={{ color: 'var(--w-ink-muted)' }}><i className="bi bi-clock me-1"></i>กำหนดปิดรอบ</span>
                <strong style={{ color: 'var(--w-ink)' }}>{countdown}</strong>
              </div>
            )}

            {!memberAuthenticated ? (
              <div className="text-center py-2">
                <p className="small mb-2" style={{ color: 'var(--w-ink-muted)' }}>
                  ยืนยันตัวตน เพื่อดูสถานะและประวัติออเดอร์ของ {profile.memberName}
                </p>
                <Link href="/my-orders" className="app-btn-outline w-100" style={{ padding: '0.42rem 0.7rem', fontSize: '0.8rem' }}>
                  ยืนยันตัวตน เพื่อดูออเดอร์
                </Link>
              </div>
            ) : latestOrder ? (
              <div>
                <div className="d-flex justify-content-between align-items-baseline mb-1">
                  <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--w-ink-muted)' }}>
                    ออเดอร์ล่าสุด #{latestOrder.id}
                  </span>
                  <span className="tabular-nums fw-bold" style={{ fontSize: '0.92rem', color: 'var(--w-ink)' }}>
                    ฿{latestOrder.total.toLocaleString()}
                  </span>
                </div>
                <div className="mb-3" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--w-ink)' }}>
                  {latestOrder.items.map(item => `${item.product.name} ×${item.quantity}`).join(', ')}
                </div>

                {/* Minimal Status Stepper */}
                <div className="d-flex justify-content-between align-items-center gap-1 mb-3 px-1">
                  {STATUS_STEPS.map((step, idx) => {
                    const active = idx <= currentStatusIndex;
                    return (
                      <div key={step.key} className="text-center flex-fill">
                        <div
                          style={{
                            height: '4px',
                            borderRadius: '2px',
                            background: active ? 'var(--w-accent)' : 'rgba(15, 23, 42, 0.08)',
                            marginBottom: '4px',
                          }}
                        />
                        <span style={{ fontSize: '0.68rem', fontWeight: active ? 600 : 400, color: active ? 'var(--w-ink)' : 'var(--w-ink-muted)' }}>
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="d-grid gap-2">
                  {round?.isAcceptingOrders && (
                    <button type="button" className="app-btn-ink w-100" style={{ padding: '0.48rem 0.85rem', fontSize: '0.82rem' }} onClick={reorder}>
                      <i className="bi bi-arrow-repeat"></i> สั่งเหมือนครั้งล่าสุด
                    </button>
                  )}
                  <div className="d-flex gap-2">
                    <Link href="/my-orders" className="app-btn-outline flex-fill" style={{ padding: '0.4rem 0.6rem', fontSize: '0.78rem' }}>
                      ดูประวัติ
                    </Link>
                    <button type="button" className="app-btn-outline flex-fill" style={{ padding: '0.4rem 0.6rem', fontSize: '0.78rem' }} onClick={() => setShowPickupPass(true)}>
                      <i className="bi bi-qr-code"></i> บัตรรับน้ำ
                    </button>
                  </div>
                </div>

                {/* Favorites & Alerts */}
                <div className="mt-3 pt-3 d-flex flex-wrap gap-2" style={{ borderTop: '1px solid var(--w-border)' }}>
                  {round?.isAcceptingOrders && (
                    <button
                      type="button"
                      className="btn btn-sm btn-light border"
                      style={{ fontSize: '0.73rem' }}
                      onClick={() => setShowFavoriteForm(v => !v)}
                    >
                      <i className="bi bi-bookmark me-1"></i>บันทึกชุดนี้
                    </button>
                  )}
                  {notificationPermission !== 'unsupported' && (
                    <button
                      type="button"
                      className={`btn btn-sm border ${notificationsEnabled ? 'btn-dark' : 'btn-light'}`}
                      style={{ fontSize: '0.73rem' }}
                      onClick={toggleNotifications}
                    >
                      <i className={`bi ${notificationsEnabled ? 'bi-bell-fill' : 'bi-bell'} me-1`}></i>
                      {notificationsEnabled ? 'เปิดแจ้งเตือนอยู่' : 'แจ้งเตือนสถานะ'}
                    </button>
                  )}
                </div>

                {showFavoriteForm && (
                  <div className="mt-2 d-flex gap-1">
                    <input
                      className="app-input flex-grow-1 py-1 px-2"
                      style={{ fontSize: '0.78rem' }}
                      value={favoriteName}
                      onChange={e => setFavoriteName(e.target.value)}
                      placeholder="ตั้งชื่อชุดโปรด..."
                      maxLength={40}
                      autoFocus
                    />
                    <button type="button" className="app-btn-ink py-1 px-2" style={{ fontSize: '0.76rem' }} onClick={saveFavorite}>
                      บันทึก
                    </button>
                  </div>
                )}

                {favorites.length > 0 && (
                  <div className="mt-2 d-flex flex-column gap-1">
                    {favorites.map(preset => (
                      <div key={preset.id} className="d-flex align-items-center justify-content-between px-2 py-1 rounded-2" style={{ background: 'var(--w-surface-subtle)', border: '1px solid var(--w-border)', fontSize: '0.75rem' }}>
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-start text-decoration-none flex-grow-1"
                          style={{ color: 'var(--w-ink)' }}
                          onClick={() => openOrderDraft(preset.cart)}
                          disabled={!round?.isAcceptingOrders}
                        >
                          <strong className="me-1">{preset.name}</strong>
                          <span style={{ color: 'var(--w-ink-muted)' }}>({preset.items.map(i => `${i.name}×${i.quantity}`).join(', ')})</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-muted ms-2"
                          onClick={() => persistFavorites(favorites.filter(i => i.id !== preset.id))}
                          aria-label={`ลบ ${preset.name}`}
                        >
                          <i className="bi bi-x"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="small mb-3" style={{ color: 'var(--w-ink-muted)' }}>
                  คุณยังไม่มีคำสั่งซื้อในรอบนี้
                </div>
                {round?.isAcceptingOrders && (
                  <Link href="/order" className="app-btn-ink w-100" style={{ padding: '0.48rem 0.9rem', fontSize: '0.84rem' }}>
                    สั่งน้ำดื่มรอบนี้
                  </Link>
                )}
              </div>
            )}
          </>
        ) : (
          <div>
            <div className="fw-bold mb-1" style={{ fontSize: '0.92rem', color: 'var(--w-ink)' }}>
              สั่งน้ำดื่มสวัสดิการ
            </div>
            <p className="mb-3" style={{ fontSize: '0.8rem', color: 'var(--w-ink-muted)' }}>
              เมื่อสั่งซื้อครั้งแรก ระบบจะจดจำชื่อและกลุ่มงานเพื่อแสดงสถานะและปุ่มสั่งซ้ำให้ทันที
            </p>
            {round?.isAcceptingOrders && (
              <Link href="/order" className="app-btn-ink w-100" style={{ padding: '0.5rem 0.9rem', fontSize: '0.84rem' }}>
                เริ่มสั่งซื้อ <i className="bi bi-arrow-right"></i>
              </Link>
            )}
          </div>
        )}
      </section>

      {showPickupPass && latestOrder && profile && (
        <PickupPassModal order={latestOrder} memberName={profile.memberName} groupName={profile.groupName} onClose={() => setShowPickupPass(false)} />
      )}
    </>
  );
}
