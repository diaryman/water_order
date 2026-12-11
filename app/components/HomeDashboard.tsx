'use client';

import { useState, useEffect, useMemo } from 'react';
import { getSummary } from '@/app/actions';
import { OrderRound } from '@prisma/client';

type SummaryData = {
    orderCount: number;
    activeOrderCount: number;
    pendingOrdersCount: number;
    slipReviewOrdersCount: number;
    paidOrdersCount: number;
    completedOrdersCount: number;
    cancelledOrdersCount: number;
    totalUnpaid: number;
    totalPaid: number;
    totalSmall: number;
    totalLarge: number;
    totalPrice: number;
    orders: {
        id: number;
        status: string;
        createdAt: Date;
        member: { name: string; groupName: string };
        items: { quantity: number; product: { name: string; type: string } }[];
    }[];
    topBuyers: {
        memberId: number;
        name: string;
        groupName: string;
        totalQuantity: number;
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

const statusConfig: Record<string, { label: string; color: string; background: string }> = {
    PENDING: { label: 'รอชำระ', color: '#92400e', background: '#fffbeb' },
    SLIP_REVIEW: { label: 'รอตรวจสลิป', color: '#9a3412', background: '#fff7ed' },
    PAID: { label: 'ชำระแล้ว', color: '#166534', background: '#f0fdf4' },
    COMPLETED: { label: 'รับของแล้ว', color: '#075985', background: '#f0f9ff' },
    CANCELLED: { label: 'ยกเลิก', color: '#991b1b', background: '#fef2f2' },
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

    const currentRound = rounds.find(r => r.id.toString() === selectedRound);

    useEffect(() => {
        let isCurrent = true;
        if (selectedRound === defaultRoundId.toString()) {
            setSummary(initialSummary);
            setLoading(false);
            return () => {
                isCurrent = false;
            };
        }

        async function fetchData() {
            setLoading(true);
            try {
                const data = await getSummary(Number(selectedRound));
                if (isCurrent) setSummary(data);
            } catch (e) {
                console.error(e);
            } finally {
                if (isCurrent) setLoading(false);
            }
        }
        fetchData();
        return () => {
            isCurrent = false;
        };
    }, [selectedRound, defaultRoundId, initialSummary]);

    const filteredOrders = useMemo(() => {
        const query = searchQuery.trim().toLocaleLowerCase();
        if (!query) return summary.orders;
        const orderIdQuery = query.replace(/^#/, '');

        return summary.orders.filter(order =>
            order.member.name.toLocaleLowerCase().includes(query) ||
            order.member.groupName.toLocaleLowerCase().includes(query) ||
            order.items.some(item => item.product.name.toLocaleLowerCase().includes(query)) ||
            String(order.id).includes(orderIdQuery)
        );
    }, [summary.orders, searchQuery]);

    const topBuyerMax = Math.max(1, ...summary.topBuyers.map(buyer => buyer.totalQuantity));

    const mainSection = (
        <div>
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div className="d-flex align-items-center gap-2">
                    <h2 className="h6 fw-bold mb-0" style={{ color: 'var(--w-ink)' }}>
                        ภาพรวมรอบ{currentRound ? `: ${currentRound.roundName}` : ''}
                    </h2>
                    {!loading && (
                        <span style={{ fontSize: '0.76rem', color: 'var(--w-ink-muted)' }}>
                            ({summary.activeOrderCount} ออเดอร์)
                        </span>
                    )}
                </div>
                <select
                    aria-label="เลือกรอบสรุปยอด"
                    className="app-input py-1 px-2"
                    style={{ fontSize: '0.82rem', cursor: 'pointer' }}
                    value={selectedRound}
                    onChange={e => {
                        setSelectedRound(e.target.value);
                        setSearchQuery('');
                    }}
                >
                    {rounds.map(r => (
                        <option key={r.id} value={r.id}>
                            {r.roundName}{r.isAcceptingOrders ? ' (เปิดรับ)' : ''}
                        </option>
                    ))}
                </select>
            </div>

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

            <section className="app-panel p-3 p-md-4" aria-labelledby="order-summary-title">
                <div className="d-flex justify-content-between align-items-baseline gap-2 mb-3">
                    <h3 id="order-summary-title" className="h6 fw-bold mb-0" style={{ color: 'var(--w-ink)' }}>
                        สรุปสถานะออเดอร์
                    </h3>
                    <span style={{ fontSize: '0.72rem', color: 'var(--w-ink-muted)' }}>
                        รอบที่เลือก
                    </span>
                </div>
                {loading ? (
                    <div className="py-3 text-center small" style={{ color: 'var(--w-ink-muted)' }}>
                        <span className="spinner-border spinner-border-sm me-2"></span>กำลังโหลดสรุป...
                    </div>
                ) : summary.activeOrderCount === 0 ? (
                    <div className="py-3 text-center small" style={{ color: 'var(--w-ink-muted)' }}>
                        ไม่มีรายการที่กำลังดำเนินการในรอบนี้
                    </div>
                ) : (
                    <div className="row g-2">
                        {[
                            { label: 'รอชำระ', count: summary.pendingOrdersCount, color: '#92400e', bg: '#fffbeb' },
                            { label: 'รอตรวจสลิป', count: summary.slipReviewOrdersCount, color: '#9a3412', bg: '#fff7ed' },
                            { label: 'ชำระแล้ว', count: summary.paidOrdersCount, color: '#166534', bg: '#f0fdf4' },
                            { label: 'รับของแล้ว', count: summary.completedOrdersCount, color: '#075985', bg: '#f0f9ff' },
                        ].map(status => (
                            <div className="col-6 col-md-3" key={status.label}>
                                <div className="rounded-3 px-3 py-2 h-100" style={{ background: status.bg, color: status.color }}>
                                    <div className="small">{status.label}</div>
                                    <div className="fw-bold fs-5 tabular-nums">{status.count}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );

    const topBuyersPanel = (
        <section className="app-panel p-3 p-md-4" aria-labelledby="top-buyers-title">
            <div className="d-flex justify-content-between align-items-baseline gap-2 mb-3">
                <h3 id="top-buyers-title" className="h6 fw-bold mb-0" style={{ color: 'var(--w-ink)' }}>
                    5 อันดับผู้สั่งซื้อมากที่สุด
                </h3>
                <span className="small text-muted">ตามจำนวนแพ็ค</span>
            </div>
            {loading ? (
                <div className="py-3 text-center small text-muted">กำลังคำนวณ...</div>
            ) : summary.topBuyers.length === 0 ? (
                <div className="py-3 text-center small text-muted">ยังไม่มีข้อมูลในรอบนี้</div>
            ) : (
                <ol className="list-unstyled d-flex flex-column gap-3 mb-0">
                    {summary.topBuyers.map((buyer, index) => (
                        <li key={buyer.memberId}>
                            <div className="d-flex justify-content-between align-items-baseline gap-2">
                                <div className="min-w-0">
                                    <span className="badge rounded-pill bg-light text-secondary me-2">{index + 1}</span>
                                    <span className="fw-semibold" style={{ color: 'var(--w-ink)' }}>{buyer.name}</span>
                                    <span className="d-block small text-muted ms-4">{buyer.groupName}</span>
                                </div>
                                <span className="tabular-nums fw-bold text-nowrap" style={{ color: 'var(--w-ink)' }}>
                                    {buyer.totalQuantity.toLocaleString()} แพ็ค
                                </span>
                            </div>
                            <div
                                role="meter"
                                aria-label={`${buyer.name}: ${buyer.totalQuantity} แพ็ค`}
                                aria-valuemin={0}
                                aria-valuemax={topBuyerMax}
                                aria-valuenow={buyer.totalQuantity}
                                className="mt-2 overflow-hidden rounded-pill"
                                style={{ height: '8px', background: 'var(--w-surface-subtle)' }}
                            >
                                <div
                                    className="h-100 rounded-pill"
                                    style={{
                                        width: `${(buyer.totalQuantity / topBuyerMax) * 100}%`,
                                        background: index === 0 ? 'var(--w-brand)' : 'var(--w-accent)',
                                    }}
                                />
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );

    const ordersPanel = (
        <section className="app-panel overflow-hidden" aria-labelledby="round-orders-title">
            <div className="p-3 p-md-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2" style={{ borderBottom: '1px solid var(--w-border)' }}>
                <div>
                    <h3 id="round-orders-title" className="h6 fw-bold mb-1" style={{ color: 'var(--w-ink)' }}>
                        คำสั่งซื้อในรอบนี้
                    </h3>
                    <span className="small text-muted">{filteredOrders.length} จาก {summary.orderCount} รายการ</span>
                </div>
                <input
                    type="search"
                    className="app-input"
                    style={{ width: '100%', maxWidth: '320px', fontSize: '0.84rem' }}
                    placeholder="ค้นหาชื่อ กลุ่ม สินค้า หรือเลขออเดอร์"
                    value={searchQuery}
                    onChange={event => setSearchQuery(event.target.value)}
                    aria-label="ค้นหาคำสั่งซื้อในรอบนี้"
                />
            </div>
            {loading ? (
                <div className="p-5 text-center small text-muted">
                    <span className="spinner-border spinner-border-sm me-2"></span>กำลังโหลดรายการ...
                </div>
            ) : filteredOrders.length === 0 ? (
                <div className="p-5 text-center small text-muted">
                    {searchQuery ? 'ไม่พบรายการที่ตรงกับคำค้นหา' : 'ยังไม่มีคำสั่งซื้อในรอบนี้'}
                </div>
            ) : (
                <div>
                    {filteredOrders.map(order => {
                        const status = statusConfig[order.status] || statusConfig.PENDING;
                        const totalQuantity = order.items.reduce((quantity, item) => quantity + item.quantity, 0);
                        return (
                            <article key={order.id} className="p-3 p-md-4" style={{ borderBottom: '1px solid var(--w-border)' }}>
                                <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-start gap-2">
                                    <div className="min-w-0">
                                        <div className="d-flex align-items-center flex-wrap gap-2">
                                            <span className="fw-bold" style={{ color: 'var(--w-ink)' }}>{order.member.name}</span>
                                            <span className="badge rounded-pill" style={{ background: status.background, color: status.color }}>
                                                {status.label}
                                            </span>
                                            <span className="small text-muted">#{order.id}</span>
                                        </div>
                                        <div className="small text-muted mt-1">{order.member.groupName}</div>
                                        <div className="d-flex flex-column gap-1 mt-2">
                                            {order.items.map((item, index) => (
                                                <div key={`${order.id}-${index}`} className="d-flex justify-content-between gap-3 small">
                                                    <span style={{ color: 'var(--w-ink-secondary)' }}>{item.product.name}</span>
                                                    <span className="tabular-nums fw-semibold text-nowrap" style={{ color: 'var(--w-ink)' }}>× {item.quantity}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="small text-muted mt-2">
                                            {new Date(order.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}
                                        </div>
                                    </div>
                                    <span className="badge rounded-pill bg-light text-secondary text-nowrap">
                                        รวม {totalQuantity} แพ็ค
                                    </span>
                                </div>
                            </article>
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
                <div className="row g-4 mt-1 align-items-start">
                    <div className="col-lg-8">{ordersPanel}</div>
                    <aside className="col-lg-4">{topBuyersPanel}</aside>
                </div>
            </div>
        );
    }

    return (
        <div className="row g-4 align-items-start">
            <div className="col-lg-8">
                {mainSection}
                <div className="mt-4">{ordersPanel}</div>
            </div>
            <div className="col-lg-4">
                {rightRailTop}
                <div className="my-4">{topBuyersPanel}</div>
                {rightRailMiddle}
            </div>
        </div>
    );
}
