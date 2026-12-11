'use client';

import { useEffect, useState, Suspense, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { getDashboardStats } from '@/app/admin/actions';
import { loadAllAdminOrders } from '@/app/admin/utils/loadAllAdminOrders';
import { getRounds } from '@/app/actions';
import SearchFilter from '@/app/admin/components/SearchFilter';
import DashboardStats from './DashboardStats';
import PendingApprovals from './PendingApprovals';
import { exportOrdersToExcel } from '@/app/admin/utils/excelExport';
import { useToast } from '@/app/components/ToastProvider';

type DashboardData = {
    totalMembers: number;
    totalOrders: number;
    totalRevenue: number;
    totalSmall: number;
    totalLarge: number;
    recentOrders: any[];
    pendingQueue: any[];
    pendingQueueTotal: number;
    summaryCounts: {
        pendingCount: number;
        slipReviewCount: number;
        unpaidAmount: number;
        paidAmount: number;
        completedCount: number;
        completionRate: number;
    };
    topGroups: { name: string; total: number }[];
    topBuyers: { name: string; groupName: string; total: number; orderCount: number }[];
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
    PENDING:     { label: 'รอตรวจสอบ',  cls: 'bg-warning text-dark' },
    SLIP_REVIEW: { label: 'รอตรวจสลิป', cls: 'bg-danger bg-opacity-75 text-white' },
    PAID:        { label: 'ชำระแล้ว',   cls: 'bg-success text-white' },
    COMPLETED:   { label: 'ส่งของแล้ว', cls: 'bg-primary text-white' },
    CANCELLED:   { label: 'ยกเลิก',     cls: 'bg-secondary text-white' },
};

const DashboardContent = () => {
    const { success, error } = useToast();
    const [data, setData] = useState<DashboardData | null>(null);
    const [rounds, setRounds] = useState<any[]>([]);
    const [selectedRound, setSelectedRound] = useState<string>('0');
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [previewImage, setPreviewImage] = useState<string | null>(null);

    const searchParams = useSearchParams();
    const search = searchParams.get('search') || undefined;
    const status = searchParams.get('status') || undefined;

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        try {
            const rID = Number(selectedRound);
            const [stats, roundsData] = await Promise.all([
                getDashboardStats(rID, search, status),
                getRounds(),
            ]);
            setData(stats as DashboardData);
            setRounds(roundsData);
        } catch (err) {
            console.error('Failed to load dashboard data:', err);
        } finally {
            setLoading(false);
        }
    }, [selectedRound, search, status]);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const handleExport = async () => {
        setExporting(true);
        try {
            const allRoundOrders = await loadAllAdminOrders(Number(selectedRound));
            const roundObj = rounds.find(r => r.id === Number(selectedRound));
            const name = roundObj ? `orders_${roundObj.roundName}` : 'orders_all_rounds';
            await exportOrdersToExcel(allRoundOrders, name);
            success(`ส่งออกข้อมูล ${allRoundOrders.length} รายการ (3 ชีต) สำเร็จ`);
        } catch {
            error('ไม่สามารถส่งออกไฟล์ Excel ได้');
        } finally {
            setExporting(false);
        }
    };

    if (loading) {
        return (
            <div className="container py-5 text-center">
                <div className="spinner-border text-primary" role="status"></div>
                <p className="mt-2 text-muted small">กำลังโหลดภาพรวมระบบ...</p>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="container py-5 text-center text-danger">
                <p>ไม่สามารถโหลดข้อมูลได้</p>
            </div>
        );
    }

    return (
        <div className="container-fluid px-3 px-lg-4 py-4" style={{ maxWidth: '1320px' }}>
            {/* Header */}
            <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
                <div>
                    <h1 className="h3 fw-bold mb-1 text-dark">ภาพรวมระบบ (Dashboard)</h1>
                    <p className="text-muted small mb-0">ติดตามยอดสั่งซื้อ สถานะการชำระเงิน และคิวงานรออนุมัติ</p>
                </div>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                    <select
                        className="form-select form-select-sm w-auto"
                        value={selectedRound}
                        onChange={(e) => setSelectedRound(e.target.value)}
                        aria-label="เลือกรอบการสั่งซื้อ"
                    >
                        <option value="0">ทุกรอบการสั่งซื้อ</option>
                        {rounds.map(r => (
                            <option key={r.id} value={r.id}>
                                {r.roundName} {r.isAcceptingOrders ? '(เปิดรับ)' : ''}
                            </option>
                        ))}
                    </select>
                    <button className="btn btn-sm btn-success d-inline-flex align-items-center gap-1" onClick={handleExport} disabled={exporting}>
                        <i className="bi bi-file-earmark-excel"></i>
                        <span>{exporting ? 'กำลังส่งออก...' : 'ส่งออก Excel'}</span>
                    </button>
                    <a
                        href={`/admin/orders/print?roundId=${selectedRound}`}
                        target="_blank"
                        className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                    >
                        <i className="bi bi-printer"></i>
                        <span>พิมพ์ใบสรุป</span>
                    </a>
                </div>
            </div>

            {/* Primary KPI Row */}
            <div className="row g-3 mb-3">
                <div className="col-6 col-lg-3">
                    <div className="card border shadow-sm h-100" style={{ borderRadius: '12px', borderLeft: '4px solid #1d4ed8' }}>
                        <div className="card-body">
                            <div className="small text-muted fw-semibold mb-1">ยอดสั่งซื้อรวม</div>
                            <div className="fs-3 fw-bold tabular-nums text-primary">฿{data.totalRevenue.toLocaleString()}</div>
                            <div className="small text-muted">{data.totalOrders} ออเดอร์ (ไม่รวมยกเลิก)</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-lg-3">
                    <div className="card border shadow-sm h-100" style={{ borderRadius: '12px', borderLeft: '4px solid #16a34a' }}>
                        <div className="card-body">
                            <div className="small text-muted fw-semibold mb-1">สมาชิกทั้งหมด</div>
                            <div className="fs-3 fw-bold tabular-nums text-dark">{data.totalMembers.toLocaleString()}</div>
                            <div className="small text-muted">บุคลากรในระบบ</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-lg-3">
                    <div className="card border shadow-sm h-100" style={{ borderRadius: '12px', borderLeft: '4px solid #0284c7' }}>
                        <div className="card-body">
                            <div className="small text-muted fw-semibold mb-1">น้ำแพ็คเล็ก (600 ml)</div>
                            <div className="fs-3 fw-bold tabular-nums text-dark">{data.totalSmall.toLocaleString()}</div>
                            <div className="small text-muted">แพ็ค</div>
                        </div>
                    </div>
                </div>
                <div className="col-6 col-lg-3">
                    <div className="card border shadow-sm h-100" style={{ borderRadius: '12px', borderLeft: '4px solid #ea580c' }}>
                        <div className="card-body">
                            <div className="small text-muted fw-semibold mb-1">น้ำแพ็คใหญ่ (1500 ml)</div>
                            <div className="fs-3 fw-bold tabular-nums text-dark">{data.totalLarge.toLocaleString()}</div>
                            <div className="small text-muted">แพ็ค</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Operational Breakdown Stats */}
            <DashboardStats counts={data.summaryCounts} />

            {/* Pending Approvals Queue */}
            <div className="mb-4">
                <PendingApprovals
                    orders={data.pendingQueue}
                    totalCount={data.pendingQueueTotal}
                    onStatusChange={loadDashboard}
                    onPreviewSlip={(url) => setPreviewImage(url)}
                />
            </div>

            <SearchFilter showStatus={true} placeholder="ค้นหาชื่อผู้สั่ง, เลขออเดอร์..." />

            <div className="row g-4">
                {/* Recent Orders */}
                <div className="col-lg-8">
                    <div className="card border shadow-sm" style={{ borderRadius: '12px', overflow: 'hidden' }}>
                        <div className="card-header bg-white py-3 border-bottom d-flex justify-content-between align-items-center">
                            <h5 className="mb-0 fw-bold fs-6">
                                <i className="bi bi-clock-history me-2 text-primary"></i>
                                รายการสั่งซื้อล่าสุด
                            </h5>
                            <Link href="/admin/orders" className="btn btn-sm btn-outline-primary">
                                ดูทั้งหมด
                            </Link>
                        </div>
                        <div className="table-responsive">
                            <table className="table table-hover align-middle mb-0 small">
                                <thead className="table-light">
                                    <tr>
                                        <th className="ps-3">#</th>
                                        <th>ผู้สั่ง</th>
                                        <th className="text-end">ยอดเงิน</th>
                                        <th className="text-center">สลิป</th>
                                        <th className="text-center">สถานะ</th>
                                        <th>เวลา</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.recentOrders.length > 0 ? (
                                        data.recentOrders.map((order) => {
                                            const badge = STATUS_BADGE[order.status] || { label: order.status, cls: 'bg-secondary text-white' };
                                            const slipUrl = order.slips?.[0]?.url || order.slipUrl;
                                            return (
                                                <tr key={order.id}>
                                                    <td className="ps-3 fw-semibold">#{order.id}</td>
                                                    <td>
                                                        <div className="fw-semibold text-dark">{order.member.name}</div>
                                                        <small className="text-muted">{order.member.group.name}</small>
                                                    </td>
                                                    <td className="text-end fw-bold tabular-nums">฿{order.total.toLocaleString()}</td>
                                                    <td className="text-center">
                                                        {slipUrl ? (
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-secondary py-0 px-2"
                                                                onClick={() => setPreviewImage(slipUrl)}
                                                                aria-label={`ดูสลิปออเดอร์ ${order.id}`}
                                                            >
                                                                <i className="bi bi-image"></i>
                                                            </button>
                                                        ) : <span className="text-muted">-</span>}
                                                    </td>
                                                    <td className="text-center">
                                                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                                                    </td>
                                                    <td className="text-secondary text-nowrap">
                                                        {new Date(order.createdAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan={6} className="text-center py-4 text-muted">
                                                ยังไม่มีรายการสั่งซื้อ
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Top Groups & Buyers */}
                <div className="col-lg-4">
                    <div className="card border shadow-sm mb-4" style={{ borderRadius: '12px' }}>
                        <div className="card-header bg-white py-3 border-bottom">
                            <h5 className="mb-0 fw-bold fs-6">
                                <i className="bi bi-building me-2 text-primary"></i>
                                5 อันดับกลุ่มงานยอดนิยม
                            </h5>
                        </div>
                        <div className="card-body py-2">
                            {data.topGroups.length > 0 ? (
                                <ul className="list-group list-group-flush">
                                    {data.topGroups.map((group, index) => (
                                        <li key={index} className="list-group-item d-flex justify-content-between align-items-center px-0 py-2">
                                            <div className="d-flex align-items-center min-w-0">
                                                <span className="badge bg-light text-dark border me-2">{index + 1}</span>
                                                <span className="small fw-medium text-truncate" title={group.name}>{group.name}</span>
                                            </div>
                                            <span className="fw-bold text-primary small tabular-nums ms-2">฿{group.total.toLocaleString()}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-center text-muted py-4 small mb-0">ยังไม่มีข้อมูล</p>
                            )}
                        </div>
                    </div>

                    <div className="card border shadow-sm" style={{ borderRadius: '12px' }}>
                        <div className="card-header bg-white py-3 border-bottom">
                            <h5 className="mb-0 fw-bold fs-6">
                                <i className="bi bi-trophy me-2 text-warning"></i>
                                5 อันดับผู้ซื้อสูงสุด
                            </h5>
                        </div>
                        <div className="card-body py-2">
                            {data.topBuyers.length > 0 ? (
                                <ul className="list-group list-group-flush">
                                    {data.topBuyers.map((buyer, index) => (
                                        <li key={`${buyer.name}-${buyer.groupName}`} className="list-group-item d-flex justify-content-between align-items-center px-0 py-2">
                                            <div className="d-flex align-items-center min-w-0">
                                                <span className="badge bg-light text-dark border me-2">{index + 1}</span>
                                                <div className="min-w-0">
                                                    <div className="small fw-medium text-truncate" title={buyer.name}>{buyer.name}</div>
                                                    <div className="text-muted text-truncate" style={{ fontSize: '0.72rem' }}>
                                                        {buyer.groupName} · {buyer.orderCount} ออเดอร์
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="fw-bold text-primary small tabular-nums ms-2">฿{buyer.total.toLocaleString()}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-center text-muted py-4 small mb-0">ยังไม่มีข้อมูล</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {previewImage && (
                <div
                    className="position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-center align-items-center"
                    style={{ backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 1050 }}
                    onClick={() => setPreviewImage(null)}
                >
                    <div className="position-relative" style={{ maxWidth: '90%', maxHeight: '90%' }} onClick={e => e.stopPropagation()}>
                        <button
                            className="btn btn-close btn-close-white position-absolute top-0 end-0 m-2"
                            onClick={() => setPreviewImage(null)}
                            aria-label="ปิดรูปสลิป"
                        ></button>
                        <Image
                            src={previewImage}
                            alt="Slip Preview"
                            width={1000}
                            height={1400}
                            unoptimized
                            className="img-fluid rounded shadow"
                            style={{ maxHeight: '85vh', width: 'auto', objectFit: 'contain' }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default function AdminDashboard() {
    return (
        <Suspense fallback={
            <div className="d-flex justify-content-center align-items-center min-vh-100">
                <div className="spinner-border text-primary" role="status"></div>
            </div>
        }>
            <DashboardContent />
        </Suspense>
    );
}
