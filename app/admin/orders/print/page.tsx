'use client';

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { getAdminOrders } from '../../actions';
import { getRounds } from '@/app/actions';

function PrintContent() {
    const searchParams = useSearchParams();
    const roundId = searchParams.get('roundId');
    const [orders, setOrders] = useState<any[]>([]);
    const [rounds, setRounds] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [includeUnpaid, setIncludeUnpaid] = useState(true);

    useEffect(() => {
        async function load() {
            setLoading(true);
            try {
                const rID = roundId ? Number(roundId) : undefined;
                const [o, r] = await Promise.all([getAdminOrders(rID), getRounds()]);
                setOrders(o);
                setRounds(r);
            } catch (error) {
                console.error('Failed to load print data', error);
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [roundId]);

    const displayOrders = useMemo(() => {
        return orders.filter(o => {
            if (o.status === 'CANCELLED') return false;
            if (!includeUnpaid && o.status !== 'PAID' && o.status !== 'COMPLETED') return false;
            return true;
        });
    }, [orders, includeUnpaid]);

    const productSummary = useMemo(() => {
        const map = new Map<string, number>();
        displayOrders.forEach(order => {
            order.items?.forEach((item: any) => {
                map.set(item.product.name, (map.get(item.product.name) || 0) + item.quantity);
            });
        });
        return Array.from(map.entries());
    }, [displayOrders]);

    const grandTotal = useMemo(
        () => displayOrders.reduce((sum, o) => sum + (o.total || 0), 0),
        [displayOrders]
    );

    if (loading) return <div className="text-center py-5">กำลังโหลดข้อมูล...</div>;

    let roundName = 'ทุกรอบ';
    if (roundId && roundId !== '0') {
        const r = rounds.find(x => x.id === Number(roundId));
        if (r) roundName = r.roundName;
    }

    return (
        <>
            <div className="d-flex justify-content-between align-items-center mb-4 no-print flex-wrap gap-2">
                <h3 className="fw-bold mb-0">ตัวอย่างใบสรุปรายการสั่งซื้อและเซ็นรับสินค้า</h3>
                <div className="d-flex align-items-center gap-3">
                    <label className="form-check-label small d-flex align-items-center gap-1">
                        <input
                            type="checkbox"
                            className="form-check-input"
                            checked={includeUnpaid}
                            onChange={e => setIncludeUnpaid(e.target.checked)}
                        />
                        รวมรายการที่ยังไม่ชำระเงิน
                    </label>
                    <button className="btn btn-secondary btn-sm" onClick={() => window.close()}>ปิด</button>
                    <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
                        <i className="bi bi-printer me-1"></i>พิมพ์รายงาน
                    </button>
                </div>
            </div>

            <div className="text-center mb-4">
                <h4 className="fw-bold mb-1">สรุปคำสั่งซื้อน้ำดื่ม · {roundName}</h4>
                <p className="small text-muted mb-0">พิมพ์เมื่อ: {new Date().toLocaleString('th-TH')} · จำนวน {displayOrders.length} รายการ (ไม่รวมยกเลิก)</p>
            </div>

            <table className="table table-bordered border-dark align-middle" style={{ fontSize: '0.88rem' }}>
                <thead className="table-light border-dark">
                    <tr className="text-center">
                        <th style={{ width: '6%' }}>ลำดับ</th>
                        <th style={{ width: '28%' }}>ชื่อ-นามสกุล / กลุ่มงาน</th>
                        <th style={{ width: '38%' }}>รายการที่สั่ง</th>
                        <th style={{ width: '12%' }}>ยอดเงิน / สถานะ</th>
                        <th style={{ width: '16%' }}>ลงชื่อรับของ</th>
                    </tr>
                </thead>
                <tbody>
                    {displayOrders.map((order, index) => (
                        <tr key={order.id}>
                            <td className="text-center">{index + 1}</td>
                            <td>
                                <div className="fw-bold">{order.member.name}</div>
                                <div className="small text-muted">{order.member.group.name}</div>
                            </td>
                            <td>
                                {order.items.map((item: any) => (
                                    <div key={item.id}>
                                        - {item.product.name} ({item.quantity} แพ็ค)
                                    </div>
                                ))}
                            </td>
                            <td className="text-end">
                                <div className="fw-bold">฿{(order.total || 0).toLocaleString()}</div>
                                <div className="small text-muted">
                                    {order.status === 'PAID' || order.status === 'COMPLETED' ? 'ชำระแล้ว' : 'รอชำระ'}
                                </div>
                            </td>
                            <td></td>
                        </tr>
                    ))}
                    {displayOrders.length === 0 && (
                        <tr><td colSpan={5} className="text-center py-4">ไม่พบข้อมูล</td></tr>
                    )}
                </tbody>
            </table>

            {/* Supplier / Factory Summary Footer */}
            {productSummary.length > 0 && (
                <div className="mt-4 p-3 border border-dark rounded">
                    <div className="fw-bold mb-2">สรุปยอดแพ็ครวมสำหรับสั่ง/ตรวจรับสินค้า</div>
                    <div className="row g-2 small">
                        {productSummary.map(([name, qty]) => (
                            <div key={name} className="col-6 col-md-4">
                                <span>{name}: </span><strong>{qty.toLocaleString()} แพ็ค</strong>
                            </div>
                        ))}
                        <div className="col-12 border-top pt-2 mt-2 fw-bold">
                            ยอดเงินรวมทั้งสิ้น: ฿{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

export default function PrintOrdersPage() {
    return (
        <div className="container-fluid py-4" style={{ fontFamily: 'var(--font-prompt)', maxWidth: '1000px' }}>
            <style>{`
                @media print {
                    .no-print { display: none !important; }
                    body { -webkit-print-color-adjust: exact; background: #fff !important; }
                }
            `}</style>
            <Suspense fallback={<div>กำลังโหลด...</div>}>
                <PrintContent />
            </Suspense>
        </div>
    );
}
