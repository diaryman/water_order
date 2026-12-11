'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
    getAdminOrdersFiltered,
    updateOrderStatus,
    bulkUpdateOrderStatus,
    deleteOrder,
    updateOrder,
    createOrderAsAdmin,
    getGroups,
    getAdminProducts,
} from '../actions';
import { getRounds } from '@/app/actions';
import { ConfirmModal } from '@/app/components/ConfirmModal';
import { useToast } from '@/app/components/ToastProvider';
import { exportOrdersToExcel } from '@/app/admin/utils/excelExport';
import { loadAllAdminOrders } from '@/app/admin/utils/loadAllAdminOrders';
import { canTransitionOrderStatus } from '@/lib/order-status-policy';

type EditItem = { productId: number; name: string; price: number; quantity: number };
type EditState = { orderId: number; memberId: number; groupId: number; items: EditItem[] } | null;

type SlipPreview = {
    slips: { url: string; bank?: string | null; amount?: number | null; date?: string | null; time?: string | null }[];
    index: number;
};

const STATUS_META: Record<string, { label: string; badgeCls: string }> = {
    PENDING:     { label: 'รอตรวจสอบ',  badgeCls: 'bg-warning text-dark' },
    SLIP_REVIEW: { label: 'รอตรวจสลิป', badgeCls: 'bg-danger bg-opacity-75 text-white' },
    PAID:        { label: 'ชำระแล้ว',   badgeCls: 'bg-primary text-white' },
    COMPLETED:   { label: 'เสร็จสิ้น',  badgeCls: 'bg-success text-white' },
    CANCELLED:   { label: 'ยกเลิก',     badgeCls: 'bg-secondary text-white' },
};

function AdminOrdersContent() {
    const searchParams = useSearchParams();
    const { success, error } = useToast();

    const [orders, setOrders] = useState<any[]>([]);
    const [rounds, setRounds] = useState<any[]>([]);
    const [allGroups, setAllGroups] = useState<any[]>([]);
    const [allProducts, setAllProducts] = useState<any[]>([]);

    const [selectedRound, setSelectedRound] = useState<string>(searchParams.get('roundId') || '0');
    const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'ALL');
    const [groupFilter, setGroupFilter] = useState<string>('0');
    const [searchText, setSearchText] = useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = useState<string>('');
    const [page, setPage] = useState<number>(1);
    const [totalPages, setTotalPages] = useState<number>(1);
    const [totalCount, setTotalCount] = useState<number>(0);
    const [counts, setCounts] = useState({ pendingCount: 0, slipReviewCount: 0, paidCount: 0, completedCount: 0 });

    const [previewSlip, setPreviewSlip] = useState<SlipPreview | null>(null);
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [confirmData, setConfirmData] = useState<{
        isOpen: boolean;
        type: 'status' | 'delete';
        id?: number;
        newStatus?: string;
    }>({ isOpen: false, type: 'delete' });

    const [editState, setEditState] = useState<EditState>(null);
    const [editSaving, setEditSaving] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [bulkSaving, setBulkSaving] = useState(false);

    // Create Order Modal State
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [createForm, setCreateForm] = useState<{
        groupId: number;
        memberId: number;
        roundId: number;
        status: string;
        note: string;
        cart: Record<number, number>;
    }>({ groupId: 0, memberId: 0, roundId: 0, status: 'PAID', note: '', cart: {} });
    const [creatingOrder, setCreatingOrder] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchText);
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchText]);

    useEffect(() => {
        Promise.all([getRounds(), getGroups(), getAdminProducts()]).then(([r, g, p]) => {
            setRounds(r);
            setAllGroups(g);
            setAllProducts(p);
            const activeRound = r.find((x: any) => x.isActive) || r[0];
            if (activeRound) {
                setCreateForm(prev => ({ ...prev, roundId: activeRound.id }));
            }
        });
    }, []);

    const loadOrders = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getAdminOrdersFiltered({
                roundId: Number(selectedRound) || undefined,
                status: statusFilter,
                groupId: Number(groupFilter) || undefined,
                search: debouncedSearch || undefined,
                page,
                pageSize: 25,
            });
            setOrders(res.orders);
            setTotalPages(res.totalPages);
            setTotalCount(res.totalCount);
            setCounts(res.counts);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [selectedRound, statusFilter, groupFilter, debouncedSearch, page]);

    useEffect(() => {
        loadOrders();
    }, [loadOrders]);

    function toggleSelect(id: number) {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }

    function toggleSelectAll() {
        if (selectedIds.size === orders.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(orders.map((o: any) => o.id)));
        }
    }

    async function handleBulkStatus(status: string) {
        if (selectedIds.size === 0) return;
        setBulkSaving(true);
        try {
            await bulkUpdateOrderStatus(Array.from(selectedIds), status);
            success(`เปลี่ยนสถานะ ${selectedIds.size} รายการสำเร็จ`);
            setSelectedIds(new Set());
            loadOrders();
        } catch (e: any) {
            error(e.message || 'เกิดข้อผิดพลาด');
        } finally {
            setBulkSaving(false);
        }
    }

    async function handleExportExcel() {
        setExporting(true);
        try {
            const fullOrders = await loadAllAdminOrders(Number(selectedRound));
            const roundObj = rounds.find(r => r.id === Number(selectedRound));
            await exportOrdersToExcel(fullOrders, roundObj ? `orders_${roundObj.roundName}` : 'orders_all');
            success(`ส่งออก Excel (${fullOrders.length} รายการ) สำเร็จ`);
        } catch {
            error('ไม่สามารถส่งออกไฟล์ได้');
        } finally {
            setExporting(false);
        }
    }

    async function openEditModal(order: any) {
        setEditState({
            orderId: order.id,
            memberId: order.member.id,
            groupId: order.member.groupId,
            items: order.items.map((i: any) => ({
                productId: i.product.id,
                name: i.product.name,
                price: i.price,
                quantity: i.quantity,
            })),
        });
    }

    async function saveEdit() {
        if (!editState) return;
        setEditSaving(true);
        try {
            const total = editState.items.reduce((s, i) => s + i.price * i.quantity, 0);
            await updateOrder(editState.orderId, {
                memberId: editState.memberId,
                items: editState.items.map(i => ({ productId: i.productId, quantity: i.quantity, price: i.price })),
                total,
            });
            success('แก้ไขออเดอร์สำเร็จ');
            setEditState(null);
            loadOrders();
        } catch (e: any) {
            error(e.message || 'เกิดข้อผิดพลาด');
        } finally {
            setEditSaving(false);
        }
    }

    function editSetQty(productId: number, qty: number) {
        if (!editState) return;
        if (qty <= 0) {
            setEditState({ ...editState, items: editState.items.filter(i => i.productId !== productId) });
        } else {
            setEditState({ ...editState, items: editState.items.map(i => i.productId === productId ? { ...i, quantity: qty } : i) });
        }
    }

    function editAddProduct(product: any) {
        if (!editState || editState.items.find(i => i.productId === product.id)) return;
        setEditState({ ...editState, items: [...editState.items, { productId: product.id, name: product.name, price: product.price, quantity: 1 }] });
    }

    const selectedOrders = orders.filter(order => selectedIds.has(order.id));
    const allSelectedOrdersLoaded = selectedOrders.length === selectedIds.size;
    const bulkStatusOptions = allSelectedOrdersLoaded && selectedOrders.length > 0
        ? ['PENDING', 'SLIP_REVIEW', 'PAID', 'COMPLETED', 'CANCELLED'].filter(status =>
            selectedOrders.every(order => canTransitionOrderStatus(order.status, status))
        )
        : [];

    async function confirmAction() {
        try {
            if (confirmData.type === 'status' && confirmData.id && confirmData.newStatus) {
                await updateOrderStatus(confirmData.id, confirmData.newStatus);
                success(`เปลี่ยนสถานะออเดอร์ #${confirmData.id} สำเร็จ`);
            } else if (confirmData.type === 'delete' && confirmData.id) {
                await deleteOrder(confirmData.id);
                success(`ลบออเดอร์ #${confirmData.id} สำเร็จ`);
            }
            loadOrders();
        } catch (err: any) {
            error(err?.message || 'เกิดข้อผิดพลาด');
        } finally {
            setConfirmData({ isOpen: false, type: 'delete' });
        }
    }

    async function handleCreateOrderAsAdmin(e: React.FormEvent) {
        e.preventDefault();
        const items = Object.entries(createForm.cart)
            .filter(([, q]) => q > 0)
            .map(([productId, quantity]) => ({ productId: Number(productId), quantity }));
        if (!createForm.memberId || !createForm.roundId || items.length === 0) {
            error('กรุณาเลือกรอบ ผู้สั่งซื้อ และสินค้าอย่างน้อย 1 รายการ');
            return;
        }
        setCreatingOrder(true);
        try {
            const res = await createOrderAsAdmin({
                memberId: createForm.memberId,
                roundId: createForm.roundId,
                items,
                status: createForm.status,
                note: createForm.note,
            });
            if (res.error) {
                error(res.error);
            } else {
                success(`สร้างออเดอร์ #${res.orderId} เรียบร้อยแล้ว`);
                setShowCreateModal(false);
                setCreateForm(prev => ({ ...prev, memberId: 0, note: '', cart: {} }));
                loadOrders();
            }
        } catch (err: any) {
            error(err?.message || 'ไม่สามารถสร้างออเดอร์ได้');
        } finally {
            setCreatingOrder(false);
        }
    }

    return (
        <div className="container-fluid px-3 px-lg-4 py-4 text-dark" style={{ maxWidth: '1360px' }}>
            {/* Top Bar */}
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div>
                    <h1 className="h3 fw-bold m-0">จัดการคำสั่งซื้อ</h1>
                    <p className="text-muted small mb-0">พบทั้งหมด {totalCount.toLocaleString()} รายการ</p>
                </div>

                <div className="d-flex flex-wrap gap-2">
                    <button
                        type="button"
                        className="btn btn-sm btn-primary d-inline-flex align-items-center gap-1"
                        onClick={() => setShowCreateModal(true)}
                    >
                        <i className="bi bi-plus-lg"></i>
                        <span>สร้างออเดอร์แทนสมาชิก</span>
                    </button>
                    <button
                        type="button"
                        className="btn btn-sm btn-success d-inline-flex align-items-center gap-1"
                        onClick={handleExportExcel}
                        disabled={exporting}
                    >
                        <i className="bi bi-file-earmark-excel"></i>
                        <span>{exporting ? 'กำลังส่งออก...' : 'Export Excel'}</span>
                    </button>
                    <a
                        href={`/admin/orders/print?roundId=${selectedRound}`}
                        target="_blank"
                        className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                    >
                        <i className="bi bi-printer"></i>
                        <span>พิมพ์รายงาน</span>
                    </a>
                </div>
            </div>

            {/* Filter Card */}
            <div className="card border shadow-sm mb-3" style={{ borderRadius: '12px' }}>
                <div className="card-body p-3">
                    <div className="row g-2 align-items-center mb-3">
                        <div className="col-md-4">
                            <div className="input-group input-group-sm">
                                <span className="input-group-text bg-white"><i className="bi bi-search text-muted"></i></span>
                                <input
                                    type="search"
                                    className="form-control"
                                    placeholder="ค้นหาชื่อผู้สั่ง, กลุ่มงาน, เลขที่ออเดอร์..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-6 col-md-4">
                            <select
                                className="form-select form-select-sm"
                                value={selectedRound}
                                onChange={(e) => { setSelectedRound(e.target.value); setPage(1); }}
                                aria-label="กรองตามรอบ"
                            >
                                <option value="0">ทุกรอบการสั่งซื้อ</option>
                                {rounds.map(r => (
                                    <option key={r.id} value={r.id}>
                                        {r.roundName} {r.isAcceptingOrders ? '(เปิดรับ)' : ''}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="col-6 col-md-4">
                            <select
                                className="form-select form-select-sm"
                                value={groupFilter}
                                onChange={(e) => { setGroupFilter(e.target.value); setPage(1); }}
                                aria-label="กรองตามกลุ่มงาน"
                            >
                                <option value="0">ทุกกลุ่มงาน</option>
                                {allGroups.map((g: any) => (
                                    <option key={g.id} value={g.id}>{g.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Status Tabs */}
                    <div className="d-flex flex-wrap gap-1">
                        {[
                            { id: 'ALL', label: 'ทั้งหมด' },
                            { id: 'SLIP_REVIEW', label: `รอตรวจสลิป (${counts.slipReviewCount})` },
                            { id: 'PENDING', label: `รอตรวจสอบ (${counts.pendingCount})` },
                            { id: 'PAID', label: `ชำระแล้ว (${counts.paidCount})` },
                            { id: 'COMPLETED', label: `เสร็จสิ้น (${counts.completedCount})` },
                            { id: 'CANCELLED', label: 'ยกเลิก' },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => { setStatusFilter(tab.id); setPage(1); setSelectedIds(new Set()); }}
                                className={`btn btn-sm ${statusFilter === tab.id ? 'btn-primary' : 'btn-light border'}`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Bulk Action Bar */}
            {selectedIds.size > 0 && (
                <div className="d-flex align-items-center gap-2 mb-3 p-3 rounded-3 border bg-white shadow-sm flex-wrap">
                    <span className="fw-bold text-primary me-2">เลือก {selectedIds.size} รายการ</span>
                    {bulkStatusOptions.map(status => {
                        const label: Record<string, string> = {
                            PENDING: 'รอตรวจสอบ',
                            SLIP_REVIEW: 'รอตรวจสลิป',
                            PAID: 'ชำระแล้ว',
                            COMPLETED: 'ส่งของแล้ว',
                            CANCELLED: 'ยกเลิก',
                        };
                        const buttonClass = status === 'COMPLETED'
                            ? 'btn-success'
                            : status === 'CANCELLED'
                                ? 'btn-outline-danger'
                                : status === 'PENDING'
                                    ? 'btn-outline-warning text-dark'
                                    : 'btn-outline-primary';
                        return (
                            <button
                                key={status}
                                className={`btn btn-sm ${buttonClass}`}
                                disabled={bulkSaving}
                                onClick={() => handleBulkStatus(status)}
                            >
                                {label[status]}
                            </button>
                        );
                    })}
                    {!allSelectedOrdersLoaded && (
                        <span className="small text-warning">มีรายการที่เลือกอยู่นอกหน้าปัจจุบัน กรุณาล้างการเลือกก่อน</span>
                    )}
                    {allSelectedOrdersLoaded && bulkStatusOptions.length === 0 && (
                        <span className="small text-muted">ไม่มีสถานะถัดไปที่ทำได้สำหรับรายการที่เลือก</span>
                    )}
                    <button className="btn btn-sm btn-outline-secondary ms-auto" onClick={() => setSelectedIds(new Set())}>ล้างเลือก</button>
                </div>
            )}

            {/* Desktop Table */}
            <div className="card border shadow-sm bg-white d-none d-md-block" style={{ borderRadius: '12px', overflow: 'hidden' }}>
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0 small">
                        <thead className="table-light">
                            <tr>
                                <th className="ps-3" style={{ width: 38 }}>
                                    <input
                                        type="checkbox"
                                        className="form-check-input"
                                        checked={orders.length > 0 && selectedIds.size === orders.length}
                                        onChange={toggleSelectAll}
                                        aria-label="เลือกทั้งหมด"
                                    />
                                </th>
                                <th>เลขที่ / เวลา</th>
                                <th>รอบ</th>
                                <th>ผู้สั่งซื้อ / กลุ่มงาน</th>
                                <th>รายการสินค้า</th>
                                <th className="text-end">ยอดรวม</th>
                                <th className="text-center">สลิป</th>
                                <th className="text-center">สถานะ</th>
                                <th className="text-end pe-3">จัดการ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={9} className="text-center py-5 text-muted">กำลังโหลด...</td></tr>
                            ) : orders.length === 0 ? (
                                <tr><td colSpan={9} className="text-center py-5 text-muted">ไม่พบรายการคำสั่งซื้อ</td></tr>
                            ) : (
                                orders.map(order => {
                                    const meta = STATUS_META[order.status] || { label: order.status, badgeCls: 'bg-secondary text-white' };
                                    return (
                                        <tr key={order.id} className={selectedIds.has(order.id) ? 'table-primary' : ''}>
                                            <td className="ps-3">
                                                <input
                                                    type="checkbox"
                                                    className="form-check-input"
                                                    checked={selectedIds.has(order.id)}
                                                    onChange={() => toggleSelect(order.id)}
                                                    aria-label={`เลือกออเดอร์ ${order.id}`}
                                                />
                                            </td>
                                            <td>
                                                <div className="fw-bold">#{order.id}</div>
                                                <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                                                    {new Date(order.createdAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}
                                                </div>
                                            </td>
                                            <td>
                                                <span className="badge bg-light text-dark border">{order.round?.roundName || '-'}</span>
                                            </td>
                                            <td>
                                                <div className="fw-bold">{order.member.name}</div>
                                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>{order.member.group.name}</div>
                                            </td>
                                            <td>
                                                {order.items.map((item: any) => (
                                                    <div key={item.id} className="d-flex justify-content-between gap-2">
                                                        <span>{item.product.name}</span>
                                                        <span className="fw-bold">×{item.quantity}</span>
                                                    </div>
                                                ))}
                                            </td>
                                            <td className="text-end fw-bold tabular-nums text-primary">
                                                ฿{order.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                            </td>
                                            <td className="text-center">
                                                {order.slips?.length > 0 ? (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-success py-0 px-2"
                                                        onClick={() => setPreviewSlip({ slips: order.slips, index: 0 })}
                                                    >
                                                        <i className="bi bi-image me-1"></i>{order.slips.length}
                                                    </button>
                                                ) : order.slipUrl ? (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-primary py-0 px-2"
                                                        onClick={() => setPreviewSlip({ slips: [{ url: order.slipUrl }], index: 0 })}
                                                    >
                                                        <i className="bi bi-image"></i>
                                                    </button>
                                                ) : <span className="text-muted">-</span>}
                                            </td>
                                            <td className="text-center">
                                                <span className={`badge ${meta.badgeCls}`}>{meta.label}</span>
                                            </td>
                                            <td className="text-end pe-3 text-nowrap">
                                                <div className="d-inline-flex gap-1">
                                                    {canTransitionOrderStatus(order.status, 'PAID') && (
                                                        <button
                                                            className="btn btn-sm btn-success"
                                                            onClick={() => setConfirmData({ isOpen: true, type: 'status', id: order.id, newStatus: 'PAID' })}
                                                        >
                                                            อนุมัติ
                                                        </button>
                                                    )}
                                                    {canTransitionOrderStatus(order.status, 'COMPLETED') && (
                                                        <button
                                                            className="btn btn-sm btn-primary"
                                                            onClick={() => setConfirmData({ isOpen: true, type: 'status', id: order.id, newStatus: 'COMPLETED' })}
                                                        >
                                                            ส่งของ
                                                        </button>
                                                    )}
                                                    <Link href={`/admin/orders/${order.id}/timeline`} className="btn btn-sm btn-outline-secondary" title="ไทม์ไลน์">
                                                        <i className="bi bi-clock-history"></i>
                                                    </Link>
                                                    <button className="btn btn-sm btn-outline-primary" onClick={() => openEditModal(order)} title="แก้ไขออเดอร์">
                                                        <i className="bi bi-pencil"></i>
                                                    </button>
                                                    <a href={`/admin/orders/${order.id}/print`} target="_blank" className="btn btn-sm btn-outline-secondary" title="พิมพ์">
                                                        <i className="bi bi-printer"></i>
                                                    </a>
                                                    <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirmData({ isOpen: true, type: 'delete', id: order.id })} title="ลบ">
                                                        <i className="bi bi-trash"></i>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Mobile Cards */}
            <div className="d-md-none d-grid gap-3">
                {orders.map(order => {
                    const meta = STATUS_META[order.status] || { label: order.status, badgeCls: 'bg-secondary text-white' };
                    return (
                        <article key={order.id} className="card border shadow-sm">
                            <div className="card-body p-3">
                                <div className="d-flex justify-content-between align-items-start mb-2">
                                    <div>
                                        <div className="fw-bold">#{order.id} · {order.member.name}</div>
                                        <div className="small text-muted">{order.member.group.name}</div>
                                    </div>
                                    <span className={`badge ${meta.badgeCls}`}>{meta.label}</span>
                                </div>
                                <div className="small bg-light rounded p-2 mb-2">
                                    {order.items.map((item: any) => (
                                        <div key={item.id} className="d-flex justify-content-between">
                                            <span>{item.product.name}</span>
                                            <strong>×{item.quantity}</strong>
                                        </div>
                                    ))}
                                    <div className="d-flex justify-content-between border-top mt-1 pt-1 fw-bold text-primary">
                                        <span>รวม</span>
                                        <span>฿{order.total.toLocaleString()}</span>
                                    </div>
                                </div>
                                <div className="d-flex flex-wrap gap-2">
                                    {(order.slips?.length > 0 || order.slipUrl) && (
                                        <button type="button" className="btn btn-sm btn-outline-success" onClick={() => setPreviewSlip({ slips: order.slips?.length ? order.slips : [{ url: order.slipUrl }], index: 0 })}>
                                            ดูสลิป
                                        </button>
                                    )}
                                    {(order.status === 'PENDING' || order.status === 'SLIP_REVIEW') && (
                                        <button className="btn btn-sm btn-success" onClick={() => setConfirmData({ isOpen: true, type: 'status', id: order.id, newStatus: 'PAID' })}>อนุมัติ</button>
                                    )}
                                    {order.status === 'PAID' && (
                                        <button className="btn btn-sm btn-primary" onClick={() => setConfirmData({ isOpen: true, type: 'status', id: order.id, newStatus: 'COMPLETED' })}>ส่งของ</button>
                                    )}
                                    <button className="btn btn-sm btn-outline-primary ms-auto" onClick={() => openEditModal(order)}><i className="bi bi-pencil"></i></button>
                                    <button className="btn btn-sm btn-outline-danger" onClick={() => setConfirmData({ isOpen: true, type: 'delete', id: order.id })}><i className="bi bi-trash"></i></button>
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="d-flex justify-content-between align-items-center mt-3">
                    <span className="small text-muted">หน้า {page} จาก {totalPages}</span>
                    <div className="btn-group btn-group-sm">
                        <button className="btn btn-outline-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>ก่อนหน้า</button>
                        <button className="btn btn-outline-secondary" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>ถัดไป</button>
                    </div>
                </div>
            )}

            {/* Create Order As Admin Modal */}
            {showCreateModal && (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-75" style={{ zIndex: 1060 }} onClick={() => setShowCreateModal(false)}>
                    <div className="bg-white rounded-4 shadow-lg" style={{ width: '540px', maxWidth: '95%', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                        <div className="d-flex align-items-center justify-content-between px-4 py-3 border-bottom">
                            <h6 className="fw-bold mb-0"><i className="bi bi-plus-circle me-2 text-primary"></i>สร้างออเดอร์แทนสมาชิก</h6>
                            <button className="btn-close" onClick={() => setShowCreateModal(false)}></button>
                        </div>
                        <form onSubmit={handleCreateOrderAsAdmin} className="p-4">
                            <div className="row g-2 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label small fw-semibold">รอบการสั่งซื้อ</label>
                                    <select className="form-select form-select-sm" value={createForm.roundId} onChange={e => setCreateForm({ ...createForm, roundId: Number(e.target.value) })} required>
                                        {rounds.map(r => <option key={r.id} value={r.id}>{r.roundName}</option>)}
                                    </select>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label small fw-semibold">สถานะเริ่มต้น</label>
                                    <select className="form-select form-select-sm" value={createForm.status} onChange={e => setCreateForm({ ...createForm, status: e.target.value })}>
                                        <option value="PAID">ชำระแล้ว (เงินสด/โอนแล้ว)</option>
                                        <option value="PENDING">รอชำระเงิน</option>
                                        <option value="COMPLETED">ส่งของเรียบร้อยแล้ว</option>
                                    </select>
                                </div>
                            </div>
                            <div className="row g-2 mb-3">
                                <div className="col-md-6">
                                    <label className="form-label small fw-semibold">กลุ่มงาน</label>
                                    <select className="form-select form-select-sm" value={createForm.groupId} onChange={e => setCreateForm({ ...createForm, groupId: Number(e.target.value), memberId: 0 })}>
                                        <option value={0}>-- เลือกกลุ่มงาน --</option>
                                        {allGroups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
                                    </select>
                                </div>
                                <div className="col-md-6">
                                    <label className="form-label small fw-semibold">ผู้สั่งซื้อ</label>
                                    <select className="form-select form-select-sm" value={createForm.memberId} onChange={e => setCreateForm({ ...createForm, memberId: Number(e.target.value) })} required>
                                        <option value={0}>-- เลือกสมาชิก --</option>
                                        {allGroups.find((g: any) => g.id === createForm.groupId)?.members?.map((m: any) => (
                                            <option key={m.id} value={m.id}>{m.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="mb-3">
                                <label className="form-label small fw-semibold">เลือกจำนวนสินค้า</label>
                                {allProducts.filter((p: any) => p.isAvailable).map((p: any) => (
                                    <div key={p.id} className="d-flex justify-content-between align-items-center p-2 bg-light rounded mb-2 small">
                                        <span>{p.name} (฿{p.price})</span>
                                        <input
                                            type="number"
                                            min={0}
                                            max={100}
                                            className="form-control form-control-sm text-center"
                                            style={{ width: '80px' }}
                                            value={createForm.cart[p.id] || 0}
                                            onChange={e => setCreateForm({ ...createForm, cart: { ...createForm.cart, [p.id]: Math.max(0, Number(e.target.value)) } })}
                                        />
                                    </div>
                                ))}
                            </div>
                            <div className="mb-3">
                                <label className="form-label small fw-semibold">หมายเหตุ</label>
                                <input className="form-control form-control-sm" placeholder="เช่น จ่ายเงินสด / ฝากสั่งทางไลน์" value={createForm.note} onChange={e => setCreateForm({ ...createForm, note: e.target.value })} />
                            </div>
                            <div className="d-flex gap-2">
                                <button type="button" className="btn btn-secondary flex-fill" onClick={() => setShowCreateModal(false)}>ยกเลิก</button>
                                <button type="submit" className="btn btn-primary flex-fill fw-bold" disabled={creatingOrder}>
                                    {creatingOrder ? 'กำลังบันทึก...' : 'สร้างคำสั่งซื้อ'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Slip Preview Modal */}
            {previewSlip && (() => {
                const current = previewSlip.slips[previewSlip.index];
                const total = previewSlip.slips.length;
                return (
                    <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-75" style={{ zIndex: 1050 }} onClick={() => setPreviewSlip(null)}>
                        <div className="bg-white rounded shadow-lg d-flex flex-column" onClick={e => e.stopPropagation()} style={{ maxWidth: '95%', maxHeight: '92vh', width: '480px' }}>
                            <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
                                <span className="fw-bold small">หลักฐานการโอนเงิน {total > 1 ? `(${previewSlip.index + 1}/${total})` : ''}</span>
                                <button className="btn-close btn-sm" onClick={() => setPreviewSlip(null)}></button>
                            </div>
                            <div className="overflow-auto flex-grow-1 p-2 text-center">
                                <Image src={current.url} alt="Slip" width={900} height={1200} unoptimized className="img-fluid rounded border" style={{ maxHeight: '65vh', width: 'auto', objectFit: 'contain' }} />
                            </div>
                            {(current.bank || current.amount || current.date) && (
                                <div className="d-flex flex-wrap gap-2 justify-content-center px-3 py-2 border-top bg-light small text-muted">
                                    {current.bank && <span>{current.bank}</span>}
                                    {current.amount && <span>฿{current.amount.toLocaleString()}</span>}
                                    {current.date && <span>{current.date} {current.time || ''}</span>}
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}

            {/* Edit Order Modal */}
            {editState && (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-75" style={{ zIndex: 1060 }} onClick={() => setEditState(null)}>
                    <div className="bg-white rounded-4 shadow-lg" style={{ width: '560px', maxWidth: '95%', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
                        <div className="d-flex align-items-center justify-content-between px-4 py-3 border-bottom">
                            <h6 className="fw-bold mb-0">แก้ไขออเดอร์ #{editState.orderId}</h6>
                            <button className="btn-close" onClick={() => setEditState(null)}></button>
                        </div>
                        <div className="p-4">
                            <div className="mb-3">
                                <label className="form-label fw-semibold small">กลุ่มงาน</label>
                                <select className="form-select form-select-sm mb-2" value={editState.groupId} onChange={e => setEditState({ ...editState, groupId: Number(e.target.value), memberId: 0 })}>
                                    <option value={0}>-- เลือกกลุ่ม --</option>
                                    {allGroups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
                                </select>
                                <label className="form-label fw-semibold small">ผู้สั่งซื้อ</label>
                                <select className="form-select form-select-sm" value={editState.memberId} onChange={e => setEditState({ ...editState, memberId: Number(e.target.value) })}>
                                    <option value={0}>-- เลือกสมาชิก --</option>
                                    {allGroups.find((g: any) => g.id === editState.groupId)?.members?.map((m: any) => (
                                        <option key={m.id} value={m.id}>{m.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="mb-3">
                                <label className="form-label fw-semibold small">รายการสินค้า</label>
                                {editState.items.map(item => (
                                    <div key={item.productId} className="d-flex align-items-center justify-content-between gap-2 mb-2 p-2 bg-light rounded">
                                        <span className="small flex-grow-1">{item.name} ({item.price.toLocaleString()} ฿)</span>
                                        <div className="d-flex align-items-center gap-1">
                                            <button className="btn btn-sm btn-outline-secondary px-2 py-0" onClick={() => editSetQty(item.productId, item.quantity - 1)}>−</button>
                                            <span className="fw-bold small" style={{ minWidth: 24, textAlign: 'center' }}>{item.quantity}</span>
                                            <button className="btn btn-sm btn-outline-secondary px-2 py-0" onClick={() => editSetQty(item.productId, item.quantity + 1)}>+</button>
                                        </div>
                                    </div>
                                ))}
                                <select className="form-select form-select-sm mt-2" defaultValue="" onChange={e => {
                                    const p = allProducts.find((x: any) => x.id === Number(e.target.value));
                                    if (p) editAddProduct(p);
                                    e.target.value = '';
                                }}>
                                    <option value="">+ เพิ่มสินค้า...</option>
                                    {allProducts.filter((p: any) => !editState.items.find(i => i.productId === p.id)).map((p: any) => (
                                        <option key={p.id} value={p.id}>{p.name} — {p.price} ฿</option>
                                    ))}
                                </select>
                            </div>
                            <div className="d-flex gap-2">
                                <button className="btn btn-secondary flex-fill" onClick={() => setEditState(null)}>ยกเลิก</button>
                                <button className="btn btn-primary flex-fill fw-bold" onClick={saveEdit} disabled={editSaving || editState.memberId === 0 || editState.items.length === 0}>
                                    {editSaving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={confirmData.isOpen}
                title={confirmData.type === 'status' ? 'เปลี่ยนสถานะรายการ' : 'ลบรายการสั่งซื้อ'}
                message={confirmData.type === 'status'
                    ? `ต้องการเปลี่ยนสถานะเป็น ${STATUS_META[confirmData.newStatus || '']?.label || confirmData.newStatus} ใช่ไหม?`
                    : 'คุณแน่ใจว่าต้องการลบรายการนี้หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้'
                }
                confirmText={confirmData.type === 'status' ? 'ยืนยัน' : 'ลบ'}
                cancelText="ยกเลิก"
                isDangerous={confirmData.type === 'delete'}
                onConfirm={confirmAction}
                onCancel={() => setConfirmData({ isOpen: false, type: 'delete' })}
            />
        </div>
    );
}

export default function AdminOrdersPage() {
    return (
        <Suspense fallback={<div className="container py-5 text-center text-muted">กำลังโหลด...</div>}>
            <AdminOrdersContent />
        </Suspense>
    );
}
