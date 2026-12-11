import { getOrder } from '@/app/receipt/actions';
import { getTheme } from '@/app/admin/actions';
import { getPaymentMethods, getPromptPayConfig } from '@/app/actions';
import Link from 'next/link';
import PaymentClient from './PaymentClient';
import { getMemberSession } from '@/lib/auth';

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const member = await getMemberSession();
    const [order, theme, promptPayConfig, paymentMethods] = await Promise.all([
        member ? getOrder(Number(id)) : Promise.resolve(null),
        getTheme(),
        getPromptPayConfig(),
        getPaymentMethods(),
    ]);

    if (!order) {
        return (
            <div data-theme={theme} className="theme-page">
                <div className="container py-5 text-center" style={{ maxWidth: '500px' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>❌</div>
                    <h4 style={{ color: 'var(--t-heading)' }}>
                        {member ? 'ไม่พบคำสั่งซื้อหรือไม่มีสิทธิ์เข้าถึง' : 'กรุณายืนยันตัวตนสมาชิกก่อน'}
                    </h4>
                    <Link href="/my-orders" className="theme-btn d-inline-flex mt-3">กลับรายการออเดอร์</Link>
                </div>
            </div>
        );
    }

    if (order.status === 'PAID' || order.status === 'COMPLETED') {
        return (
            <div data-theme={theme} className="theme-page">
                <div className="container py-5" style={{ maxWidth: '500px' }}>
                    <div className="theme-card p-4 text-center">
                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✅</div>
                        <h5 style={{ color: 'var(--t-heading)', fontWeight: 700 }}>ชำระเงินเรียบร้อยแล้ว</h5>
                        <p style={{ color: 'var(--t-muted)', fontSize: '0.9rem' }}>
                            ออเดอร์นี้ได้รับการยืนยันการชำระเงินแล้ว
                        </p>
                        <Link href={`/receipt/${order.id}`} className="theme-btn d-inline-flex mt-2 me-2">
                            ดูใบเสร็จ
                        </Link>
                        <Link href="/my-orders" className="btn btn-outline-secondary btn-sm mt-2">
                            รายการออเดอร์
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    if (order.status === 'CANCELLED') {
        return (
            <div data-theme={theme} className="theme-page">
                <div className="container py-5" style={{ maxWidth: '500px' }}>
                    <div className="theme-card p-4 text-center">
                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🚫</div>
                        <h5 style={{ color: 'var(--t-heading)', fontWeight: 700 }}>ออเดอร์ถูกยกเลิก</h5>
                        <Link href="/my-orders" className="theme-btn d-inline-flex mt-3">กลับรายการออเดอร์</Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div data-theme={theme} className="theme-page">
            <PaymentClient order={order} theme={theme} promptPayConfig={promptPayConfig} paymentMethods={paymentMethods} />
        </div>
    );
}
