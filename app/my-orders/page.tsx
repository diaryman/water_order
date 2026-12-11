'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getGroups, getMemberOrders, getCurrentRound, cancelMemberOrder } from '../actions';
import { getAuthenticatedMember, logoutMember } from '@/app/member-auth-actions';
import { useToast } from '@/app/components/ToastProvider';
import {
    getFunctionalStorageItem,
    hasFunctionalStorageConsent,
    removeBrowserStorageItem,
    setFunctionalStorageItem,
} from '@/lib/browser-consent';
import { ConfirmModal } from '@/app/components/ConfirmModal';
import PickupPassModal from '@/app/components/PickupPassModal';
import MemberPinDialog from '@/app/components/MemberPinDialog';

type Member = { id: number; name: string; groupId: number };
type Group = { id: number; name: string; members: Member[] };
type Round = { id: number; roundName: string; isAcceptingOrders: boolean };
type Order = {
    id: number;
    createdAt: Date;
    total: number;
    status: string;
    items: {
        id: number;
        productId: number;
        quantity: number;
        price: number;
        product: { id: number; name: string; type: string };
    }[];
    round: { roundName: string } | null;
};

const STATUS_CONFIG: Record<string, { label: string; bg: string; color: string; icon: string }> = {
    PENDING:     { label: 'รอชำระ/รอตรวจ', bg: '#fef3c7', color: '#92400e', icon: 'bi-hourglass-split' },
    SLIP_REVIEW: { label: 'รอตรวจสลิป',   bg: '#ffedd5', color: '#9a3412', icon: 'bi-image' },
    PAID:        { label: 'ชำระแล้ว',     bg: '#dcfce7', color: '#14532d', icon: 'bi-check-circle' },
    COMPLETED:   { label: 'รับของแล้ว',   bg: '#eff6ff', color: '#1d4ed8', icon: 'bi-check2-all' },
    CANCELLED:   { label: 'ยกเลิก',       bg: '#fee2e2', color: '#991b1b', icon: 'bi-x-circle' },
};
const MEMBER_SEARCH_MIN_LENGTH = 2;
const MEMBER_SEARCH_RESULT_LIMIT = 10;

export default function MyOrdersPage() {
    const router = useRouter();
    const { success, error } = useToast();
    const [groups, setGroups] = useState<Group[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [selectedGroupId, setSelectedGroupId] = useState<number | ''>('');
    const [selectedMemberId, setSelectedMemberId] = useState<number | ''>('');
    const [memberSearch, setMemberSearch] = useState('');
    const [currentRound, setCurrentRound] = useState<Round | null>(null);
    const [showAllRounds, setShowAllRounds] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [cancelOrderId, setCancelOrderId] = useState<number | null>(null);
    const [pickupOrder, setPickupOrder] = useState<Order | null>(null);
    const [authenticatedMember, setAuthenticatedMember] = useState<{ id: number; name: string; groupId: number } | null>(null);
    const [memberAuthLoaded, setMemberAuthLoaded] = useState(false);
    const [showPinDialog, setShowPinDialog] = useState(false);

    useEffect(() => {
        Promise.all([getGroups(), getCurrentRound(), getAuthenticatedMember()])
            .then(([groupsData, round, member]) => {
                setGroups(groupsData as Group[]);
                setCurrentRound(round as Round | null);
                setAuthenticatedMember(member);
                const canUseFunctionalStorage = hasFunctionalStorageConsent();
                const savedGroupId = canUseFunctionalStorage ? getFunctionalStorageItem('water_selectedGroupId') : null;
                const savedMemberId = canUseFunctionalStorage ? getFunctionalStorageItem('water_selectedMemberId') : null;
                if (savedGroupId) setSelectedGroupId(Number(savedGroupId));
                if (savedMemberId) setSelectedMemberId(Number(savedMemberId));
            })
            .finally(() => setMemberAuthLoaded(true));
    }, []);

    useEffect(() => {
        if (!hasFunctionalStorageConsent()) return;
        if (selectedGroupId) setFunctionalStorageItem('water_selectedGroupId', String(selectedGroupId));
        if (selectedMemberId) setFunctionalStorageItem('water_selectedMemberId', String(selectedMemberId));
    }, [selectedGroupId, selectedMemberId]);

    const allMembers = useMemo(
        () => groups.flatMap(g => g.members.map(m => ({ ...m, groupName: g.name }))),
        [groups]
    );

    const memberSearchResults = useMemo(() => {
        const q = memberSearch.trim().toLowerCase();
        const matching = q.length < MEMBER_SEARCH_MIN_LENGTH ? [] : allMembers.filter(m => {
            if (selectedGroupId && m.groupId !== Number(selectedGroupId)) return false;
            return m.name.toLowerCase().includes(q) || m.groupName.toLowerCase().includes(q);
        });
        const options = matching.slice(0, MEMBER_SEARCH_RESULT_LIMIT);
        const selected = allMembers.find(m => m.id === Number(selectedMemberId));
        if (selected && !options.some(m => m.id === selected.id)) options.unshift(selected);
        return { matching, options };
    }, [allMembers, selectedGroupId, memberSearch, selectedMemberId]);

    const selectedMember = useMemo(
        () => allMembers.find(m => m.id === Number(selectedMemberId)),
        [allMembers, selectedMemberId]
    );

    const refreshOrders = async () => {
        if (!selectedMemberId || authenticatedMember?.id !== Number(selectedMemberId)) return;
        setIsLoading(true);
        const roundId = !showAllRounds && currentRound ? currentRound.id : undefined;
        try {
            const data = await getMemberOrders(roundId);
            setOrders(data as Order[]);
        } catch {
            setOrders([]);
            setAuthenticatedMember(null);
            setShowPinDialog(true);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (selectedMemberId && authenticatedMember?.id === Number(selectedMemberId)) {
            refreshOrders();
        } else {
            setOrders([]);
        }
    }, [selectedMemberId, showAllRounds, currentRound, authenticatedMember]);

    useEffect(() => {
        if (!selectedMemberId || authenticatedMember?.id !== Number(selectedMemberId)) return;

        const refreshVisibleOrders = async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const roundId = !showAllRounds && currentRound ? currentRound.id : undefined;
                const data = await getMemberOrders(roundId);
                setOrders(data as Order[]);
            } catch (error) {
                setOrders([]);
                setAuthenticatedMember(null);
                setShowPinDialog(true);
                console.error('[my-orders] Failed to refresh order statuses:', error);
            }
        };

        const interval = window.setInterval(refreshVisibleOrders, 60_000);
        document.addEventListener('visibilitychange', refreshVisibleOrders);
        return () => {
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', refreshVisibleOrders);
        };
    }, [selectedMemberId, authenticatedMember?.id, showAllRounds, currentRound?.id]);

    useEffect(() => {
        if (memberAuthLoaded && selectedMemberId && authenticatedMember?.id !== Number(selectedMemberId)) {
            setShowPinDialog(true);
        }
    }, [memberAuthLoaded, selectedMemberId, authenticatedMember]);

    const handleReorder = (order: Order) => {
        if (!currentRound || !currentRound.isAcceptingOrders) {
            error('ขออภัย ขณะนี้ปิดรับออเดอร์แล้ว');
            return;
        }
        const newCart: { [key: number]: number } = {};
        order.items.forEach(it => {
            const pId = it.productId || it.product?.id;
            if (pId) newCart[pId] = (newCart[pId] || 0) + it.quantity;
        });

        if (hasFunctionalStorageConsent()) {
            setFunctionalStorageItem(
                'water_order_draft_v1',
                JSON.stringify({
                    step: 1,
                    selectedGroupId: Number(selectedGroupId),
                    selectedMemberId: Number(selectedMemberId),
                    cart: newCart,
                    uploadedSlips: [],
                    savedAt: Date.now(),
                }),
                'session',
            );
        }
        router.push('/order');
    };

    const confirmCancelOrder = async () => {
        if (!cancelOrderId) return;
        try {
            await cancelMemberOrder(cancelOrderId);
            success('ยกเลิกคำสั่งซื้อเรียบร้อยแล้ว');
            setCancelOrderId(null);
            await refreshOrders();
        } catch (err: any) {
            error(err?.message || 'ไม่สามารถยกเลิกคำสั่งซื้อได้');
            setCancelOrderId(null);
        }
    };

    return (
        <div className="container py-4" style={{ maxWidth: '760px' }}>
            <div className="mb-4">
                <h1 style={{ fontWeight: 700, fontSize: '1.5rem', color: 'var(--t-heading)', marginBottom: '4px' }}>
                    รายการคำสั่งซื้อของฉัน
                </h1>
                <p style={{ color: 'var(--t-muted)', fontSize: '0.88rem', margin: 0 }}>
                    ตรวจสอบสถานะ ชำระเงินย้อนหลัง ดาวน์โหลดใบเสร็จ และสั่งซ้ำได้ทันที
                </p>
            </div>

            {/* Member Selector */}
            <div className="my-orders-filter-card">
                <div className="d-flex justify-content-between align-items-center mb-3">
                    <span className="fw-bold small" style={{ color: 'var(--t-heading)' }}>
                        <i className="bi bi-person-circle text-primary me-1"></i>ระบุตัวตนผู้สั่งซื้อ
                    </span>
                    {selectedMember && (
                        <button
                            type="button"
                            className="btn btn-sm btn-link p-0 text-decoration-none"
                            onClick={async () => {
                                await logoutMember();
                                setAuthenticatedMember(null);
                                setSelectedMemberId('');
                                setSelectedGroupId('');
                                removeBrowserStorageItem('water_selectedMemberId');
                                removeBrowserStorageItem('water_selectedGroupId');
                            }}
                        >
                            ออกและล้างการเลือก
                        </button>
                    )}
                </div>

                <div className="row g-2">
                    <div className="col-md-5">
                        <label htmlFor="myOrdersGroup" className="form-label small text-muted fw-semibold mb-1">กลุ่มงาน / สำนัก</label>
                        <select
                            id="myOrdersGroup"
                            className="form-select form-select-sm"
                            value={selectedGroupId}
                            onChange={(e) => {
                                setSelectedGroupId(e.target.value ? Number(e.target.value) : '');
                                setSelectedMemberId('');
                            }}
                        >
                            <option value="">ทุกกลุ่มงาน</option>
                            {groups.map(g => (
                                <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="col-md-7">
                        <label htmlFor="myOrdersMember" className="form-label small text-muted fw-semibold mb-1">ค้นหาหรือเลือกชื่อ</label>
                        <div className="d-flex flex-column flex-sm-row gap-2">
                            <input
                                type="search"
                                className="form-control form-control-sm"
                                placeholder="พิมพ์ชื่อ..."
                                value={memberSearch}
                                onChange={(e) => setMemberSearch(e.target.value)}
                                aria-label="ค้นหาชื่อสมาชิก"
                                aria-describedby="myOrdersMemberHelp"
                            />
                            <select
                                id="myOrdersMember"
                                className="form-select form-select-sm"
                                value={selectedMemberId}
                                disabled={memberSearch.trim().length < MEMBER_SEARCH_MIN_LENGTH}
                                onChange={(e) => {
                                    const mId = e.target.value ? Number(e.target.value) : '';
                                    setSelectedMemberId(mId);
                                    const m = allMembers.find(x => x.id === mId);
                                    if (m) setSelectedGroupId(m.groupId);
                                }}
                            >
                                <option value="">— เลือกชื่อ —</option>
                                {memberSearchResults.options.map(m => (
                                    <option key={m.id} value={m.id}>{m.name}</option>
                                ))}
                            </select>
                        </div>
                        <div id="myOrdersMemberHelp" className="form-text">
                            {memberSearch.trim().length < MEMBER_SEARCH_MIN_LENGTH
                                ? 'พิมพ์อย่างน้อย 2 ตัวอักษรเพื่อค้นหา'
                                : memberSearchResults.matching.length === 0
                                    ? 'ไม่พบรายชื่อที่ตรงกับคำค้นหา'
                                    : memberSearchResults.matching.length > MEMBER_SEARCH_RESULT_LIMIT
                                        ? `พบ ${memberSearchResults.matching.length} รายชื่อ — พิมพ์เพิ่มเพื่อกรองให้แคบลง`
                                        : `พบ ${memberSearchResults.matching.length} รายชื่อ`}
                        </div>
                    </div>
                </div>

                {selectedMember && (
                    <div className="mt-3 d-flex align-items-center justify-content-between flex-wrap gap-2 pt-3 border-top">
                        <div className="small fw-semibold" style={{ color: 'var(--w-ink)' }}>
                            <i className="bi bi-person-check me-1" style={{ color: 'var(--w-accent)' }}></i>
                            {selectedMember.name} <span style={{ color: 'var(--w-ink-muted)', fontWeight: 400 }}>({selectedMember.groupName})</span>
                        </div>
                        <div className="app-segmented" role="group">
                            <button
                                type="button"
                                onClick={() => setShowAllRounds(false)}
                                className={!showAllRounds ? 'is-active' : ''}
                            >
                                {currentRound ? currentRound.roundName : 'รอบปัจจุบัน'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowAllRounds(true)}
                                className={showAllRounds ? 'is-active' : ''}
                            >
                                ประวัติทั้งหมด
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Orders List */}
            {selectedMemberId ? (
                authenticatedMember?.id !== Number(selectedMemberId) ? (
                    <div className="text-center py-5">
                        <i className="bi bi-lock fs-1 text-muted d-block mb-2"></i>
                        <div className="small text-muted mb-3">ยืนยันตัวตน เพื่อดูประวัติของ {selectedMember?.name || 'สมาชิก'}</div>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowPinDialog(true)}>
                            ยืนยันตัวตน
                        </button>
                    </div>
                ) : isLoading ? (
                    <div className="text-center py-5">
                        <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                        <span className="small text-muted">กำลังโหลดข้อมูล...</span>
                    </div>
                ) : orders.length === 0 ? (
                    <div className="text-center py-5">
                        <i className="bi bi-inbox fs-1 text-muted d-block mb-2"></i>
                        <div className="text-muted">
                            {!showAllRounds && currentRound
                                ? `ยังไม่มีออเดอร์ในรอบ "${currentRound.roundName}"`
                                : 'ยังไม่มีประวัติการสั่งซื้อ'}
                        </div>
                        <div className="mt-3 d-flex justify-content-center gap-2">
                            {!showAllRounds && (
                                <button type="button" onClick={() => setShowAllRounds(true)} className="btn btn-sm btn-outline-primary">
                                    ดูประวัติทั้งหมด
                                </button>
                            )}
                            {currentRound?.isAcceptingOrders && (
                                <Link href="/order" className="btn btn-sm btn-primary">
                                    <i className="bi bi-cart-plus me-1"></i>สั่งซื้อทันที
                                </Link>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="d-flex flex-column gap-3">
                        {orders.map(order => {
                            const st = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING;
                            const canCancel = order.status === 'PENDING' || order.status === 'SLIP_REVIEW';
                            return (
                                <div key={order.id} className="my-order-card">
                                    <div className="my-order-header">
                                        <div className="d-flex align-items-center gap-2">
                                            <span className="fw-bold" style={{ fontSize: '0.9rem', color: 'var(--t-heading)' }}>
                                                ออเดอร์ #{order.id}
                                            </span>
                                            {order.round && (
                                                <span className="badge bg-light text-secondary border" style={{ fontSize: '0.7rem' }}>
                                                    {order.round.roundName}
                                                </span>
                                            )}
                                        </div>
                                        <span style={{
                                            background: st.bg, color: st.color,
                                            borderRadius: '6px', padding: '2px 8px',
                                            fontSize: '0.72rem', fontWeight: 600,
                                            display: 'inline-flex', alignItems: 'center', gap: '4px',
                                        }}>
                                            <i className={`bi ${st.icon}`}></i> {st.label}
                                        </span>
                                    </div>

                                    <div className="my-order-body">
                                        <div className="mb-3">
                                            {order.items.map(item => (
                                                <div key={item.id} className="d-flex justify-content-between py-1 border-bottom border-dashed small">
                                                    <span>{item.product.name} <span className="text-muted">×{item.quantity}</span></span>
                                                    <span className="tabular-nums fw-semibold">฿{(item.price * item.quantity).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                                            <span className="small text-muted">
                                                <i className="bi bi-clock me-1"></i>
                                                {new Date(order.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })} น.
                                            </span>
                                            <div className="d-flex align-items-center gap-2 flex-wrap">
                                                {canCancel && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-danger"
                                                        onClick={() => setCancelOrderId(order.id)}
                                                    >
                                                        ยกเลิก
                                                    </button>
                                                )}
                                                {(order.status === 'PENDING' || order.status === 'SLIP_REVIEW') && (
                                                    <Link href={`/order/${order.id}/pay`} className="app-btn-ink" style={{ padding: '0.32rem 0.72rem', fontSize: '0.78rem' }}>
                                                        <i className="bi bi-qr-code-scan"></i>
                                                        {order.status === 'PENDING' ? 'สแกนจ่าย / แนบสลิป' : 'ดูการชำระ'}
                                                    </Link>
                                                )}
                                                {(order.status === 'PAID' || order.status === 'COMPLETED') && (
                                                    <>
                                                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPickupOrder(order)}>
                                                            <i className="bi bi-qr-code me-1"></i>บัตรรับน้ำ
                                                        </button>
                                                        <Link href={`/receipt/${order.id}`} target="_blank" className="btn btn-sm btn-outline-primary">
                                                            <i className="bi bi-file-earmark-text me-1"></i>ใบเสร็จ
                                                        </Link>
                                                    </>
                                                )}
                                                {currentRound?.isAcceptingOrders && (
                                                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => handleReorder(order)}>
                                                        <i className="bi bi-arrow-repeat me-1"></i>สั่งซ้ำ
                                                    </button>
                                                )}
                                                <span className="tabular-nums fw-bold fs-5 text-primary ms-1">
                                                    ฿{order.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )
            ) : (
                <div className="text-center py-5 text-muted">
                    <i className="bi bi-person-badge fs-1 d-block mb-2" style={{ opacity: 0.45 }}></i>
                    <div className="small">กรุณาเลือกกลุ่มงานหรือค้นหาชื่อสมาชิกด้านบนเพื่อดูรายการสั่งซื้อ</div>
                </div>
            )}

            <ConfirmModal
                isOpen={cancelOrderId !== null}
                title="ยืนยันการยกเลิกคำสั่งซื้อ"
                message={`คุณต้องการยกเลิกคำสั่งซื้อ #${cancelOrderId} ใช่หรือไม่?`}
                confirmText="ยกเลิกคำสั่งซื้อ"
                cancelText="กลับ"
                isDangerous={true}
                onConfirm={confirmCancelOrder}
                onCancel={() => setCancelOrderId(null)}
            />

            {pickupOrder && selectedMember && (
                <PickupPassModal
                    order={pickupOrder}
                    memberName={selectedMember.name}
                    groupName={selectedMember.groupName}
                    onClose={() => setPickupOrder(null)}
                />
            )}
            {showPinDialog && selectedMember && authenticatedMember?.id !== selectedMember.id && (
                <MemberPinDialog
                    memberId={selectedMember.id}
                    memberName={selectedMember.name}
                    onAuthenticated={(member) => {
                        setAuthenticatedMember(member);
                        setShowPinDialog(false);
                    }}
                    onClose={() => setShowPinDialog(false)}
                />
            )}
        </div>
    );
}
