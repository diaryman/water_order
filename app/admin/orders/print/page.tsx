'use client';

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { loadAllAdminOrders } from '@/app/admin/utils/loadAllAdminOrders';
import { getRounds } from '@/app/actions';

type PrintFields = {
    group: boolean;
    items: boolean;
    amount: boolean;
    status: boolean;
    signature: boolean;
    productSummary: boolean;
    grandTotal: boolean;
};

const ORDER_STATUS_LABEL: Record<string, string> = {
    PENDING: 'รอชำระ',
    SLIP_REVIEW: 'รอตรวจสลิป',
    PAID: 'ชำระแล้ว',
    COMPLETED: 'ส่งของแล้ว',
};

const TABLE_PRINT_FIELDS: { key: keyof PrintFields; label: string }[] = [
    { key: 'group', label: 'กลุ่มงาน' },
    { key: 'items', label: 'รายการสินค้าและจำนวน' },
    { key: 'status', label: 'สถานะการชำระ' },
    { key: 'amount', label: 'ยอดเงินรายออเดอร์' },
    { key: 'signature', label: 'ช่องลงชื่อรับสินค้า' },
];

const SUMMARY_PRINT_FIELDS: { key: keyof PrintFields; label: string }[] = [
    { key: 'productSummary', label: 'สรุปจำนวนสินค้า' },
    { key: 'grandTotal', label: 'ยอดเงินรวมทั้งสิ้น' },
];

function PrintContent() {
    const searchParams = useSearchParams();
    const roundId = searchParams.get('roundId');
    const [orders, setOrders] = useState<any[]>([]);
    const [rounds, setRounds] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [includeUnpaid, setIncludeUnpaid] = useState(true);
    const [fields, setFields] = useState<PrintFields>({
        group: true,
        items: true,
        amount: true,
        status: true,
        signature: true,
        productSummary: true,
        grandTotal: true,
    });

    useEffect(() => {
        async function load() {
            setLoading(true);
            try {
                const rID = roundId ? Number(roundId) : undefined;
                const [o, r] = await Promise.all([loadAllAdminOrders(rID), getRounds()]);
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
    const showPaymentColumn = fields.amount || fields.status;
    const visibleColumnCount = 2 + Number(fields.items) + Number(showPaymentColumn) + Number(fields.signature);

    const toggleField = (field: keyof PrintFields) => {
        setFields(current => ({ ...current, [field]: !current[field] }));
    };

    const showAllFields = () => {
        setFields({
            group: true,
            items: true,
            amount: true,
            status: true,
            signature: true,
            productSummary: true,
            grandTotal: true,
        });
    };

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
                <div className="d-flex align-items-center gap-3 flex-wrap">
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

            <section className="card shadow-sm mb-4 no-print" aria-labelledby="print-fields-title">
                <div className="card-body">
                    <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                        <h4 id="print-fields-title" className="h6 fw-bold mb-0">เลือกข้อมูลที่ต้องการแสดง</h4>
                        <button type="button" className="btn btn-link btn-sm p-0" onClick={showAllFields}>
                            แสดงทั้งหมด
                        </button>
                    </div>
                    <fieldset className="mb-3">
                        <legend className="small fw-semibold mb-2">ข้อมูลในตาราง</legend>
                        <div className="d-flex flex-wrap gap-3">
                            {TABLE_PRINT_FIELDS.map(field => (
                                <label key={field.key} className="form-check form-check-inline mb-0">
                                    <input
                                        type="checkbox"
                                        className="form-check-input"
                                        checked={fields[field.key]}
                                        onChange={() => toggleField(field.key)}
                                    />
                                    <span className="form-check-label small">{field.label}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <fieldset>
                        <legend className="small fw-semibold mb-2">ข้อมูลสรุปท้ายรายงาน</legend>
                        <div className="d-flex flex-wrap gap-3">
                            {SUMMARY_PRINT_FIELDS.map(field => (
                                <label key={field.key} className="form-check form-check-inline mb-0">
                                    <input
                                        type="checkbox"
                                        className="form-check-input"
                                        checked={fields[field.key]}
                                        onChange={() => toggleField(field.key)}
                                    />
                                    <span className="form-check-label small">{field.label}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                </div>
            </section>

            <div className="text-center mb-4">
                <h4 className="fw-bold mb-1">สรุปคำสั่งซื้อน้ำดื่ม · {roundName}</h4>
                <p className="small text-muted mb-0">พิมพ์เมื่อ: {new Date().toLocaleString('th-TH')} · จำนวน {displayOrders.length} รายการ (ไม่รวมยกเลิก)</p>
            </div>

            <table className="table table-bordered border-dark align-middle" style={{ fontSize: '0.88rem' }}>
                <thead className="table-light border-dark">
                    <tr className="text-center">
                        <th>ลำดับ</th>
                        <th>ชื่อ-นามสกุล{fields.group ? ' / กลุ่มงาน' : ''}</th>
                        {fields.items && <th>รายการที่สั่ง</th>}
                        {showPaymentColumn && (
                            <th>
                                {fields.amount && fields.status
                                    ? 'ยอดเงิน / สถานะ'
                                    : fields.amount
                                        ? 'ยอดเงิน'
                                        : 'สถานะการชำระ'}
                            </th>
                        )}
                        {fields.signature && <th>ลงชื่อรับของ</th>}
                    </tr>
                </thead>
                <tbody>
                    {displayOrders.map((order, index) => (
                        <tr key={order.id}>
                            <td className="text-center">{index + 1}</td>
                            <td>
                                <div className="fw-bold">{order.member.name}</div>
                                {fields.group && <div className="small text-muted">{order.member.group.name}</div>}
                            </td>
                            {fields.items && (
                                <td>
                                    {order.items.map((item: any) => (
                                        <div key={item.id}>
                                            - {item.product.name} ({item.quantity} แพ็ค)
                                        </div>
                                    ))}
                                </td>
                            )}
                            {showPaymentColumn && (
                                <td className="text-end">
                                    {fields.amount && (
                                        <div className="fw-bold">฿{(order.total || 0).toLocaleString()}</div>
                                    )}
                                    {fields.status && (
                                        <div className="small text-muted">
                                            {ORDER_STATUS_LABEL[order.status] || order.status}
                                        </div>
                                    )}
                                </td>
                            )}
                            {fields.signature && <td></td>}
                        </tr>
                    ))}
                    {displayOrders.length === 0 && (
                        <tr><td colSpan={visibleColumnCount} className="text-center py-4">ไม่พบข้อมูล</td></tr>
                    )}
                </tbody>
            </table>

            {displayOrders.length > 0 && (fields.productSummary || fields.grandTotal) && (
                <div className="mt-4 p-3 border border-dark rounded">
                    {fields.productSummary && productSummary.length > 0 && (
                        <>
                            <div className="fw-bold mb-2">สรุปยอดแพ็ครวมสำหรับสั่ง/ตรวจรับสินค้า</div>
                            <div className="row g-2 small">
                                {productSummary.map(([name, qty]) => (
                                    <div key={name} className="col-6 col-md-4">
                                        <span>{name}: </span><strong>{qty.toLocaleString()} แพ็ค</strong>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                    {fields.grandTotal && (
                        <div className={`fw-bold ${fields.productSummary && productSummary.length > 0 ? 'border-top pt-2 mt-2' : ''}`}>
                            ยอดเงินรวมทั้งสิ้น: ฿{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                    )}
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
