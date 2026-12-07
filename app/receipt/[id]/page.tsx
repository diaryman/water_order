import { getOrder } from '@/app/receipt/actions';
import { getTheme } from '@/app/admin/actions';
import ReceiptPrintButton from '@/app/receipt/components/ReceiptPrintButton';
import Link from 'next/link';
import { getMemberSession } from '@/lib/auth';

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const member = await getMemberSession();
    const [order, theme] = await Promise.all([
        member ? getOrder(Number(id)) : Promise.resolve(null),
        getTheme(),
    ]);

    if (!order) {
        return (
            <div data-theme={theme} className="theme-page">
                <div className="container py-5 text-center">
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>❌</div>
                    <h4 style={{ color: 'var(--t-heading)' }}>
                        {member ? 'ไม่พบคำสั่งซื้อหรือไม่มีสิทธิ์เข้าถึง' : 'กรุณายืนยันตัวตนสมาชิกก่อน'}
                    </h4>
                    <Link href="/" className="theme-btn d-inline-flex mt-3">กลับหน้าหลัก</Link>
                </div>
            </div>
        );
    }

    if (order.status !== 'PAID' && order.status !== 'COMPLETED') {
        return (
            <div data-theme={theme} className="theme-page">
                <div className="container py-5" style={{ maxWidth: '520px' }}>
                    <div className="theme-card p-4 text-center">
                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⏳</div>
                        <h5 style={{ color: 'var(--t-heading)', fontWeight: 700 }}>ยังออกใบเสร็จไม่ได้</h5>
                        <p style={{ color: 'var(--t-muted)', fontSize: '0.9rem' }}>
                            คำสั่งซื้อนี้ยังรอการยืนยันการชำระเงินจากเจ้าหน้าที่
                        </p>
                        <Link href="/" className="theme-btn d-inline-flex mt-2">กลับหน้าหลัก</Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div data-theme={theme} className="theme-page">
            <div className="container py-4 d-print-none" style={{ maxWidth: '800px' }}>
                <div className="d-flex justify-content-between align-items-center mb-3">
                    <Link href="/" style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        color: 'var(--t-muted)', textDecoration: 'none', fontSize: '0.88rem',
                        fontWeight: 600, padding: '0.4rem 1rem',
                        border: '1px solid var(--t-border)', borderRadius: '50px',
                        background: 'var(--t-surface)',
                    }}>
                        <i className="bi bi-arrow-left"></i> กลับหน้าหลัก
                    </Link>
                    <ReceiptPrintButton orderId={order.id} />
                </div>
            </div>

            {/* Receipt Paper */}
            <div className="container pb-5" style={{ maxWidth: '800px' }}>
                <div style={{
                    background: '#fff',
                    borderRadius: '16px',
                    boxShadow: '0 4px 24px rgba(0,0,0,0.10)',
                    overflow: 'hidden',
                }}>
                    {/* Top color bar */}
                    <div style={{ height: '6px', background: 'var(--t-hero-bg)' }}></div>

                    <div style={{ padding: '2.5rem 2.5rem 2rem' }}>
                        {/* Header */}
                        <div className="text-center mb-4">
                            <div style={{ fontSize: '2.8rem', marginBottom: '0.5rem' }}>💧</div>
                            <h2 style={{ fontWeight: 800, color: 'var(--t-heading)', marginBottom: '2px', letterSpacing: '-0.5px' }}>
                                ใบเสร็จรับเงิน
                            </h2>
                            <div style={{ color: '#94a3b8', fontSize: '0.78rem', fontWeight: 600, letterSpacing: '2px', marginBottom: '4px' }}>
                                OFFICIAL RECEIPT
                            </div>
                            <div style={{ color: '#64748b', fontSize: '0.82rem' }}>
                                สวัสดิการสำนักวิทยาการสารสนเทศ · สำนักงานศาลปกครอง
                            </div>
                        </div>

                        {/* Divider */}
                        <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #e2e8f0, transparent)', margin: '1.5rem 0' }}></div>

                        {/* Info Row */}
                        <div className="row mb-4">
                            <div className="col-6">
                                <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>
                                    ข้อมูลผู้สั่งซื้อ
                                </div>
                                <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>{order.member.name}</div>
                                <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '2px' }}>{order.member.group.name}</div>
                            </div>
                            <div className="col-6 text-end">
                                <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>
                                    เลขที่ใบเสร็จ
                                </div>
                                <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--t-primary)' }}>
                                    RC-{order.id.toString().padStart(6, '0')}
                                </div>
                                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                                    {new Date(order.createdAt).toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' })}
                                </div>
                                {order.round && (
                                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>
                                        รอบ: {order.round.roundName}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Items Table */}
                        <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid #e2e8f0', marginBottom: '1.5rem' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                                <thead>
                                    <tr style={{ background: 'var(--t-hero-bg)', color: '#fff' }}>
                                        <th style={{ padding: '10px 14px', fontWeight: 700, width: '8%', textAlign: 'center' }}>#</th>
                                        <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'left' }}>รายการ</th>
                                        <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'center', width: '12%' }}>จำนวน</th>
                                        <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'right', width: '18%' }}>ราคา/ชิ้น</th>
                                        <th style={{ padding: '10px 14px', fontWeight: 700, textAlign: 'right', width: '18%' }}>รวม</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {order.items.map((item, index) => (
                                        <tr key={index} style={{ borderTop: '1px solid #f1f5f9', background: index % 2 === 0 ? '#fff' : '#f8fafc' }}>
                                            <td style={{ padding: '10px 14px', textAlign: 'center', color: '#94a3b8' }}>{index + 1}</td>
                                            <td style={{ padding: '10px 14px', color: '#1e293b', fontWeight: 500 }}>{item.product.name}</td>
                                            <td style={{ padding: '10px 14px', textAlign: 'center', color: '#475569' }}>{item.quantity}</td>
                                            <td style={{ padding: '10px 14px', textAlign: 'right', color: '#475569' }}>฿{item.price.toLocaleString()}</td>
                                            <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600, color: '#1e293b' }}>฿{(item.quantity * item.price).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                    <tr style={{ borderTop: '2px solid #e2e8f0', background: '#f8fafc' }}>
                                        <td colSpan={4} style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, color: '#475569' }}>
                                            ยอดรวมสุทธิ
                                        </td>
                                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, fontSize: '1.15rem', color: 'var(--t-primary)' }}>
                                            ฿{order.total.toLocaleString()}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        {/* Paid stamp */}
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: '12px',
                            background: '#f0fdf4', border: '1px solid #86efac',
                            borderRadius: '10px', padding: '1rem 1.25rem', marginBottom: '2rem',
                        }}>
                            <div style={{ fontSize: '1.8rem' }}>✅</div>
                            <div>
                                <div style={{ fontWeight: 700, color: '#14532d', fontSize: '0.95rem' }}>ชำระเงินเรียบร้อยแล้ว</div>
                                <div style={{ fontSize: '0.78rem', color: '#16a34a' }}>ขอบคุณที่ใช้บริการระบบสั่งน้ำดื่ม</div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div style={{ textAlign: 'center', borderTop: '1px dashed #e2e8f0', paddingTop: '1.25rem', color: '#94a3b8', fontSize: '0.75rem' }}>
                            <p style={{ marginBottom: '4px' }}>เอกสารนี้เป็นหลักฐานการชำระเงินที่ออกโดยระบบอิเล็กทรอนิกส์</p>
                            <p style={{ margin: 0 }}>© {new Date().getFullYear()} ระบบสั่งน้ำดื่ม · สำนักงานศาลปกครอง</p>
                        </div>
                    </div>
                </div>
            </div>

            <style>{`
                @media print {
                    .d-print-none { display: none !important; }
                    body { background: white !important; }
                    [data-theme] { background: white !important; }
                    .theme-page { background: white !important; }
                }
            `}</style>
        </div>
    );
}
