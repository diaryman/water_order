'use client';

import { useState, useEffect, useMemo } from 'react';
import { getSummary } from '@/app/actions';
import { OrderRound } from '@prisma/client';
import Link from 'next/link';

type SummaryData = {
    totalSmall: number;
    totalLarge: number;
    totalPrice: number;
    orders: any[];
    topBuyers: {
        memberId: number;
        name: string;
        groupName: string;
        totalQuantity: number;
        totalAmount: number;
        orderCount: number;
    }[];
};

interface HomeDashboardProps {
    initialSummary: SummaryData;
    rounds: OrderRound[];
    defaultRoundId: number;
    theme?: string;
    showStats?: boolean;
    rightRailTop?: React.ReactNode;
    rightRailMiddle?: React.ReactNode;
    splitLayout?: boolean;
}

const statusConfig: Record<string, { label: string; dot: string; bg: string; color: string }> = {
    PENDING:     { label: 'รอชำระ/ตรวจ', dot: '#d97706', bg: '#fffbeb', color: '#92400e' },
    SLIP_REVIEW: { label: 'รอตรวจสลิป', dot: '#ea580c', bg: '#fff7ed', color: '#9a3412' },
    PAID:        { label: 'ชำระแล้ว',   dot: '#16a34a', bg: '#f0fdf4', color: '#166534' },
    COMPLETED:   { label: 'รับของแล้ว', dot: '#0369a1', bg: '#f0f9ff', color: '#075985' },
    CANCELLED:   { label: 'ยกเลิก',     dot: '#dc2626', bg: '#fef2f2', color: '#991b1b' },
};

export default function HomeDashboard({
    initialSummary,
    rounds,
    defaultRoundId,
    showStats = true,
    rightRailTop,
    rightRailMiddle,
    splitLayout = false,
}: HomeDashboardProps) {
    const [selectedRound, setSelectedRound] = useState<string>(defaultRoundId.toString());
    const [summary, setSummary] = useState<SummaryData>(initialSummary);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');

    const currentRound = rounds.find(r => r.id.toString() === selectedRound);
    const topBuyers = summary.topBuyers || [];
    const topBuyerMax = Math.max(1, ...topBuyers.map(buyer => buyer.totalQuantity));

    useEffect(() => {
        if (selectedRound === defaultRoundId.toString()) return;
        async function fetchData() {
            setLoading(true);
            try {
                const data = await getSummary(Number(selectedRound));
                setSummary(data);
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        }
        fetchData();
    }, [selectedRound, defaultRoundId]);

    const activeOrdersCount = useMemo(
        () => summary.orders.filter(o => o.status !== 'CANCELLED').length,
        [summary.orders]
    );

    const filteredOrders = useMemo(() => {
        return summary.orders.filter(order => {
            if (statusFilter === 'ALL' && order.status === 'CANCELLED') return false;
            if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const nameMatch = order.member?.name?.toLowerCase().includes(q);
                const groupMatch = order.member?.group?.name?.toLowerCase().includes(q);
                const idMatch = String(order.id) === q.replace('#', '');
                return Boolean(nameMatch || groupMatch || idMatch);
            }
            return true;
        });
    }, [summary.orders, statusFilter, searchQuery]);

    const mainSection = (
        <div>
            {/* Round Selector + Heading */}
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div className="d-flex align-items-center gap-2">
                    <h2 className="h6 fw-bold mb-0" style={{ color: 'var(--w-ink)' }}>
                        ภาพรวมรอบ{currentRound ? `: ${currentRound.roundName}` : ''}
                    </h2>
                    {!loading && (
                        <span style={{ fontSize: '0.76rem', color: 'var(--w-ink-muted)' }}>
                            ({activeOrdersCount} ออเดอร์)
                        </span>
                    )}
                </div>
                <select
                    aria-label="เลือกรอบสรุปยอด"
                    className="app-input py-1 px-2"
                    style={{ fontSize: '0.82rem', cursor: 'pointer' }}
                    value={selectedRound}
                    onChange={e => setSelectedRound(e.target.value)}
                >
                    {rounds.map(r => (
                        <option key={r.id} value={r.id}>
                            {r.roundName}{r.isAcceptingOrders ? ' (เปิดรับ)' : ''}
                        </option>
                    ))}
                </select>
            </div>

            {/* Unified Metric Strip */}
            {showStats && (
                <div className="app-metric-strip mb-4">
                    <div className="app-metric-cell">
                        <div style={{ fontSize: '0.76rem', color: 'var(--w-ink-muted)', fontWeight: 500 }}>น้ำแพ็คเล็ก (600 ml)</div>
                        <div className="tabular-nums fw-bold mt-1" style={{ fontSize: '1.65rem', color: 'var(--w-ink)', lineHeight: 1.1 }}>
                            {loading ? '—' : summary.totalSmall.toLocaleString()}
                            <span className="ms-1 fw-normal" style={{ fontSize: '0.8rem', color: 'var(--w-ink-muted)' }}>แพ็ค</span>
                        </div>
                    </div>
                    <div className="app-metric-cell">
                        <div style={{ fontSize: '0.76rem', color: 'var(--w-ink-muted)', fontWeight: 500 }}>น้ำแพ็คใหญ่ (1500 ml)</div>
                        <div className="tabular-nums fw-bold mt-1" style={{ fontSize: '1.65rem', color: 'var(--w-ink)', lineHeight: 1.1 }}>
                            {loading ? '—' : summary.totalLarge.toLocaleString()}
                            <span className="ms-1 fw-normal" style={{ fontSize: '0.8rem', color: 'var(--w-ink-muted)' }}>แพ็ค</span>
                        </div>
                    </div>
                    <div className="app-metric-cell">
                        <div style={{ fontSize: '0.76rem', color: 'var(--w-ink-muted)', fontWeight: 500 }}>ยอดรวมสุทธิ</div>
                        <div className="tabular-nums fw-bold mt-1" style={{ fontSize: '1.65rem', color: 'var(--w-accent)', lineHeight: 1.1 }}>
                            ฿{loading ? '—' : summary.totalPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                    </div>
                </div>
            )}

            {/* Order Directory */}
            <div className="app-panel overflow-hidden">
                <div className="p-3 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2" style={{ borderBottom: '1px solid var(--w-border)' }}>
                    <div className="app-segmented" role="tablist" aria-label="กรองตามสถานะ">
                        {[
                            { id: 'ALL', label: 'ทั้งหมด' },
                            { id: 'PAID', label: 'ชำระแล้ว' },
                            { id: 'SLIP_REVIEW', label: 'รอตรวจสลิป' },
                            { id: 'PENDING', label: 'รอชำระ' },
                            { id: 'COMPLETED', label: 'รับของแล้ว' },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={statusFilter === tab.id}
                                className={statusFilter === tab.id ? 'is-active' : ''}
                                onClick={() => setStatusFilter(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="position-relative" style={{ minWidth: '210px' }}>
                        <i className="bi bi-search position-absolute" style={{ left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.8rem', color: 'var(--w-ink-muted)' }}></i>
                        <input
                            type="search"
                            className="app-input w-100 py-1"
                            style={{ paddingLeft: '30px', fontSize: '0.82rem' }}
                            placeholder="ค้นหาชื่อ, กลุ่ม, #เลข..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            aria-label="ค้นหาชื่อผู้สั่งซื้อ"
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="p-5 text-center small" style={{ color: 'var(--w-ink-muted)' }}>
                        <span className="spinner-border spinner-border-sm me-2"></span>กำลังโหลดรายการ...
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="p-5 text-center" style={{ color: 'var(--w-ink-muted)' }}>
                        <div className="fw-medium mb-1">ไม่พบรายการคำสั่งซื้อ</div>
                        <div style={{ fontSize: '0.8rem' }}>
                            {searchQuery || statusFilter !== 'ALL' ? 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหา' : 'ยังไม่มีผู้สั่งซื้อในรอบนี้'}
                        </div>
                    </div>
                ) : (
                    <div>
                        {filteredOrders.map((order) => {
                            const st = statusConfig[order.status] || statusConfig.PENDING;
                            const itemsText = order.items.map((it: any) => `${it.product.name} ×${it.quantity}`).join(', ');
                            return (
                                <div key={order.id} className="app-order-row">
                                    <div className="min-w-0 flex-grow-1">
                                        <div className="d-flex align-items-baseline gap-2 flex-wrap">
                                            <span className="tabular-nums" style={{ fontSize: '0.74rem', color: 'var(--w-ink-muted)', fontWeight: 600 }}>
                                                #{order.id}
                                            </span>
                                            <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--w-ink)' }}>
                                                {order.member.name}
                                            </span>
                                            <span style={{ fontSize: '0.76rem', color: 'var(--w-ink-muted)' }}>
                                                {order.member.group?.name}
                                            </span>
                                        </div>
                                        <div className="text-truncate mt-1" style={{ fontSize: '0.8rem', color: 'var(--w-ink-secondary)' }}>
                                            {itemsText}
                                        </div>
                                    </div>

                                    <div className="d-flex align-items-center gap-3 flex-shrink-0">
                                        <div className="text-end">
                                            <div className="tabular-nums fw-bold" style={{ fontSize: '0.9rem', color: 'var(--w-ink)' }}>
                                                ฿{order.total.toLocaleString()}
                                            </div>
                                            <div style={{ fontSize: '0.7rem', color: 'var(--w-ink-muted)' }}>
                                                {new Date(order.createdAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                                            </div>
                                        </div>

                                        <div className="d-flex flex-column align-items-end gap-1" style={{ minWidth: '88px' }}>
                                            <span
                                                className="d-inline-flex align-items-center gap-1"
                                                style={{
                                                    background: st.bg,
                                                    color: st.color,
                                                    padding: '2px 8px',
                                                    borderRadius: '6px',
                                                    fontSize: '0.72rem',
                                                    fontWeight: 600,
                                                }}
                                            >
                                                <span className="app-status-dot" style={{ background: st.dot }}></span>
                                                {st.label}
                                            </span>
                                            {(order.status === 'PAID' || order.status === 'COMPLETED') ? (
                                                <Link href={`/receipt/${order.id}`} target="_blank" style={{ fontSize: '0.72rem', color: 'var(--w-accent)', textDecoration: 'none', fontWeight: 600 }}>
                                                    ใบเสร็จ <i className="bi bi-arrow-up-right"></i>
                                                </Link>
                                            ) : order.status === 'PENDING' ? (
                                                <Link href={`/order/${order.id}/pay`} style={{ fontSize: '0.72rem', color: '#b45309', textDecoration: 'none', fontWeight: 600 }}>
                                                    แนบสลิป <i className="bi bi-arrow-right"></i>
                                                </Link>
                                            ) : null}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );

    const topBuyersPanel = (
        <section className="app-panel p-3 p-md-4" aria-labelledby="top-buyers-title">
            <div className="d-flex justify-content-between align-items-baseline mb-3">
                <h2 id="top-buyers-title" className="h6 fw-bold mb-0" style={{ color: 'var(--w-ink)' }}>
                    สั่งซื้อสะสมสูงสุด 5 อันดับ
                </h2>
                <span style={{ fontSize: '0.72rem', color: 'var(--w-ink-muted)' }}>รวมทุกรอบ</span>
            </div>

            {loading ? (
                <div className="py-3 text-center small" style={{ color: 'var(--w-ink-muted)' }}>กำลังคำนวณ...</div>
            ) : topBuyers.length === 0 ? (
                <div className="py-3 text-center small" style={{ color: 'var(--w-ink-muted)' }}>ยังไม่มีข้อมูล</div>
            ) : (
                <div className="d-flex flex-column gap-3">
                    {topBuyers.map((buyer, index) => {
                        const pct = Math.max(8, (buyer.totalQuantity / topBuyerMax) * 100);
                        return (
                            <div key={buyer.memberId}>
                                <div className="d-flex justify-content-between align-items-baseline gap-2 mb-1">
                                    <div className="min-w-0 d-flex align-items-baseline gap-2">
                                        <span className="tabular-nums" style={{ fontSize: '0.74rem', color: 'var(--w-ink-muted)', fontWeight: 600 }}>
                                            0{index + 1}
                                        </span>
                                        <span className="text-truncate fw-semibold" style={{ fontSize: '0.84rem', color: 'var(--w-ink)' }} title={buyer.name}>
                                            {buyer.name}
                                        </span>
                                    </div>
                                    <span className="tabular-nums flex-shrink-0 fw-bold" style={{ fontSize: '0.82rem', color: 'var(--w-ink)' }}>
                                        {buyer.totalQuantity.toLocaleString()} แพ็ค
                                    </span>
                                </div>
                                <div style={{ height: '4px', borderRadius: '2px', background: 'rgba(15, 23, 42, 0.06)', overflow: 'hidden' }}>
                                    <div style={{ width: `${pct}%`, height: '100%', background: index === 0 ? 'var(--w-brand)' : 'var(--w-accent)', borderRadius: '2px' }} />
                                </div>
                                <div className="d-flex justify-content-between mt-1" style={{ fontSize: '0.71rem', color: 'var(--w-ink-muted)' }}>
                                    <span className="text-truncate">{buyer.groupName}</span>
                                    <span className="tabular-nums">{buyer.orderCount} ครั้ง · ฿{buyer.totalAmount.toLocaleString()}</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );

    if (!splitLayout) {
        return (
            <div>
                {mainSection}
                <div className="mt-4">{topBuyersPanel}</div>
            </div>
        );
    }

    return (
        <div className="row g-4 align-items-start">
            <div className="col-lg-8">{mainSection}</div>
            <div className="col-lg-4">
                {rightRailTop}
                {rightRailMiddle}
                {topBuyersPanel}
            </div>
        </div>
    );
}
