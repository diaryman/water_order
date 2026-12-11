'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { chatbotVerifySlip } from '@/app/chatbot-actions';
import { useToast } from '@/app/components/ToastProvider';

const QR_EXPIRE_SECONDS = 15 * 60; // 15 minutes

type OrderItem = {
    id: number;
    quantity: number;
    price: number;
    product: { name: string; type: string };
};

type Order = {
    id: number;
    total: number;
    status: string;
    items: OrderItem[];
    member: { name: string; group: { name: string } };
    round: { roundName: string } | null;
};

type PromptPayConfig = {
    promptpayId: string;
    accountName: string;
};

type PaymentMethod = {
    id: number;
    bankName: string;
    accountName: string;
    accountNumber: string;
};

export default function PaymentClient({
    order,
    theme,
    promptPayConfig,
    paymentMethods,
}: {
    order: Order;
    theme: string;
    promptPayConfig: PromptPayConfig;
    paymentMethods: PaymentMethod[];
}) {
    const promptpayIdFormatted = promptPayConfig.promptpayId.length === 13
        ? `${promptPayConfig.promptpayId.slice(0, 1)}-${promptPayConfig.promptpayId.slice(1, 5)}-${promptPayConfig.promptpayId.slice(5, 10)}-${promptPayConfig.promptpayId.slice(10, 12)}-${promptPayConfig.promptpayId.slice(12)}`
        : promptPayConfig.promptpayId;
    const hasPaymentChannel = Boolean(promptPayConfig.promptpayId) || paymentMethods.length > 0;
    const { error: showError } = useToast();
    const [countdown, setCountdown] = useState(QR_EXPIRE_SECONDS);
    const [qrExpired, setQrExpired] = useState(false);
    const [copied, setCopied] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [analyzing, setAnalyzing] = useState(false);
    const [uploadedSlip, setUploadedSlip] = useState<string | null>(null);
    const [slipAnalysis, setSlipAnalysis] = useState<any>(null);
    const [verifyToken, setVerifyToken] = useState<string | undefined>(undefined);
    const [submitDone, setSubmitDone] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const fileRef = useRef<HTMLInputElement>(null);

    // Timer countdown
    useEffect(() => {
        const interval = setInterval(() => {
            setCountdown(prev => {
                if (prev <= 1) {
                    setQrExpired(true);
                    clearInterval(interval);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    const formatTime = (secs: number) => {
        const m = Math.floor(secs / 60).toString().padStart(2, '0');
        const s = (secs % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(order.total.toFixed(2));
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleRefreshQR = () => {
        setCountdown(QR_EXPIRE_SECONDS);
        setQrExpired(false);
        setRefreshKey(k => k + 1);
    };

    const handleUploadSlip = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!hasPaymentChannel) {
            showError('ยังไม่มีช่องทางชำระเงินที่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
            return;
        }

        setUploading(true);
        setAnalyzing(true);
        setSlipAnalysis(null);
        setVerifyToken(undefined);
        try {
            const verifyFormData = new FormData();
            verifyFormData.append('file', file);
            const result = await chatbotVerifySlip(verifyFormData, order.total);
            if (!result?.slipUrl) {
                throw new Error(result?.error || 'อัปโหลดสลิปไม่สำเร็จ');
            }
            setUploadedSlip(result.slipUrl);
            if (result.analysis) {
                setSlipAnalysis(result.analysis);
            }
            if (result.verifyToken) {
                setVerifyToken(result.verifyToken);
            }
        } catch (err: any) {
            showError(err?.message || 'อัปโหลดสลิปไม่สำเร็จ กรุณาลองใหม่');
        } finally {
            setAnalyzing(false);
            setUploading(false);
        }
    };

    const [autoApproved, setAutoApproved] = useState(false);

    const handleSubmitSlip = async () => {
        if (!uploadedSlip) return;
        setUploading(true);
        try {
            const res = await fetch('/api/orders/submit-slip', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderId: order.id,
                    slipUrl: uploadedSlip,
                    amount: slipAnalysis?.amount,
                    bank: slipAnalysis?.bank,
                    date: slipAnalysis?.date,
                    time: slipAnalysis?.time,
                    verifyToken,
                    transRef: slipAnalysis?.transRef || null,
                    qrHash: slipAnalysis?.qrHash || null,
                }),
            });
            const data = await res.json();
            if (res.ok) {
                setAutoApproved(Boolean(data.isAutoApproved));
                setSubmitDone(true);
            } else {
                showError(data?.error || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
            }
        } catch {
            showError('เกิดข้อผิดพลาด กรุณาลองใหม่');
        } finally {
            setUploading(false);
        }
    };

    if (submitDone) {
        return (
            <div className="container py-5" style={{ maxWidth: '480px' }}>
                <div style={{ background: 'white', borderRadius: '20px', padding: '2.5rem', textAlign: 'center', boxShadow: '0 4px 24px rgba(0,0,0,0.1)' }}>
                    <div style={{ fontSize: '3.5rem', marginBottom: '1rem' }}>{autoApproved ? '✅' : '🎉'}</div>
                    <h4 style={{ fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
                        {autoApproved ? 'ชำระเงินเรียบร้อยแล้ว!' : 'ส่งสลิปเรียบร้อย!'}
                    </h4>
                    <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                        {autoApproved
                            ? 'ระบบ AI ตรวจสอบยอดเงินและข้อมูลผู้รับถูกต้อง อนุมัติสถานะชำระเงินแล้วทันที'
                            : 'รอแอดมินตรวจสอบสลิปและยืนยันการชำระเงิน ระบบจะอัพเดทสถานะอัตโนมัติ'}
                    </p>
                    <div className="d-flex justify-content-center gap-2">
                        {autoApproved && (
                            <Link href={`/receipt/${order.id}`} style={{
                                display: 'inline-flex', alignItems: 'center', gap: '6px',
                                background: '#f1f5f9', border: '1px solid #cbd5e1',
                                color: '#1e293b', textDecoration: 'none',
                                borderRadius: '12px', padding: '12px 20px',
                                fontWeight: 700, fontSize: '0.9rem',
                            }}>
                                <i className="bi bi-file-earmark-text"></i> ดูใบเสร็จ
                            </Link>
                        )}
                        <Link href="/my-orders" style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            background: 'linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)',
                            color: 'white', textDecoration: 'none',
                            borderRadius: '12px', padding: '12px 24px',
                            fontWeight: 700, fontSize: '0.9rem',
                        }}>
                            ← กลับรายการออเดอร์
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="container py-4" style={{ maxWidth: '480px' }}>

            {/* Back + Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                <Link href="/my-orders" style={{
                    width: '36px', height: '36px',
                    background: 'var(--t-surface)',
                    border: '1px solid var(--t-border)',
                    borderRadius: '10px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'var(--t-muted)', textDecoration: 'none', fontSize: '14px',
                    flexShrink: 0,
                }}>←</Link>
                <div>
                    <h1 style={{ fontWeight: 800, fontSize: '1.25rem', color: 'var(--t-heading)', margin: 0, letterSpacing: '-0.3px' }}>
                        ชำระเงิน
                    </h1>
                    <div style={{ fontSize: '0.78rem', color: 'var(--t-muted)', marginTop: '1px' }}>
                        ออเดอร์ #{order.id} · {order.member.name}
                    </div>
                </div>
                <div style={{
                    marginLeft: 'auto',
                    background: 'var(--t-surface)',
                    border: '1px solid var(--t-border)',
                    borderRadius: '8px', padding: '3px 10px',
                    fontSize: '10px', fontWeight: 700, color: 'var(--t-muted)',
                    letterSpacing: '0.05em',
                }}>
                    #{order.id.toString().padStart(6, '0')}
                </div>
            </div>

            {/* Order Summary Card */}
            <div style={{
                background: 'white',
                borderRadius: '16px',
                boxShadow: '0 2px 8px rgba(15,23,42,0.07)',
                marginBottom: '14px',
                overflow: 'hidden',
            }}>
                {/* Card Header */}
                <div style={{
                    padding: '10px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    display: 'flex', alignItems: 'center', gap: '8px',
                }}>
                    <div style={{
                        width: '26px', height: '26px', borderRadius: '7px',
                        background: '#eff6ff', color: '#1d4ed8',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '12px',
                    }}>🛒</div>
                    <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b' }}>
                        สรุปรายการสั่งซื้อ
                    </span>
                    {order.round && (
                        <span style={{ marginLeft: 'auto', fontSize: '10px', color: '#94a3b8', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '5px', padding: '1px 7px' }}>
                            {order.round.roundName}
                        </span>
                    )}
                </div>

                {/* Items */}
                <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {order.items.map((item) => (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: item.product.type === 'SMALL' ? '#2563eb' : '#059669', flexShrink: 0 }} />
                                <span style={{ fontSize: '13px', color: '#334155', fontWeight: 500 }}>{item.product.name}</span>
                                <span style={{ fontSize: '11px', color: '#94a3b8', background: '#f1f5f9', borderRadius: '5px', padding: '1px 6px' }}>×{item.quantity}</span>
                            </div>
                            <span style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>
                                ฿{(item.price * item.quantity).toFixed(2)}
                            </span>
                        </div>
                    ))}
                </div>

                {/* Total row */}
                <div style={{
                    margin: '4px 16px 14px',
                    background: 'linear-gradient(135deg, #eff6ff, #dbeafe)',
                    borderRadius: '12px', padding: '12px 16px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    border: '1px solid #bfdbfe',
                }}>
                    <div>
                        <div style={{ fontSize: '12px', color: '#3b82f6', fontWeight: 600 }}>💰 ยอดที่ต้องชำระ</div>
                        <div style={{ fontSize: '10px', color: '#93c5fd', marginTop: '2px' }}>กรุณาโอนตามยอดนี้เท่านั้น</div>
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#1d4ed8', letterSpacing: '-0.5px', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ fontSize: '14px', fontWeight: 600 }}>฿</span>{order.total.toFixed(2)}
                    </div>
                </div>
            </div>

            {!promptPayConfig.promptpayId && (
                <div style={{
                    background: '#fff7ed',
                    border: '1px solid #fed7aa',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    marginBottom: '14px',
                    color: '#9a3412',
                    fontSize: '13px',
                }} role="status">
                    ยังไม่ได้ตั้งค่าบัญชี PromptPay กรุณาใช้บัญชีโอนเงินด้านล่าง หรือสอบถามผู้ดูแลระบบก่อนชำระเงิน
                </div>
            )}

            {promptPayConfig.promptpayId && (
            <div style={{
                background: 'white',
                borderRadius: '16px',
                boxShadow: '0 2px 8px rgba(15,23,42,0.07)',
                marginBottom: '14px',
                overflow: 'hidden',
            }}>
                {/* Krungthai Header */}
                <div style={{
                    background: 'linear-gradient(135deg, #003087 0%, #1a4fa0 100%)',
                    padding: '10px 16px',
                    display: 'flex', alignItems: 'center', gap: '10px',
                }}>
                    <div style={{
                        width: '32px', height: '32px', background: 'white',
                        borderRadius: '50%', display: 'flex', alignItems: 'center',
                        justifyContent: 'center', fontSize: '14px', flexShrink: 0,
                        boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
                    }}>🏦</div>
                    <div>
                        <div style={{ color: 'white', fontSize: '13px', fontWeight: 700, letterSpacing: '0.02em' }}>Krungthai กรุงไทย</div>
                        <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: '10px', fontWeight: 500 }}>ธนาคารกรุงไทย</div>
                    </div>
                    <div style={{
                        marginLeft: 'auto', background: 'white',
                        borderRadius: '8px', padding: '3px 8px',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.1,
                    }}>
                        <div style={{ fontSize: '7px', fontWeight: 800, color: '#003087', letterSpacing: '0.08em' }}>THAI QR</div>
                        <div style={{ fontSize: '9px', fontWeight: 800, color: '#003087', letterSpacing: '0.04em' }}>PAYMENT</div>
                    </div>
                </div>

                {/* QR Body */}
                <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>

                    {/* PromptPay logo bar */}
                    <div style={{
                        border: '1.5px solid #003087', borderRadius: '8px',
                        padding: '5px 16px', display: 'flex', alignItems: 'center', gap: '6px',
                    }}>
                        <div style={{
                            background: '#003087', borderRadius: '4px', padding: '2px 6px',
                            color: 'white', fontSize: '9px', fontWeight: 800, letterSpacing: '0.05em',
                        }}>Prompt</div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#003087', lineHeight: 1.1 }}>
                            <span style={{ fontSize: '11px' }}>พร้อมเพย์</span>
                            <br />
                            <span style={{ fontSize: '16px', fontWeight: 900 }}>Pay</span>
                        </div>
                    </div>

                    {/* QR Code Image — Gen จาก API */}
                    <div style={{
                        padding: '10px', background: 'white',
                        border: '1px solid #e2e8f0', borderRadius: '4px',
                        position: 'relative',
                    }}>
                        {qrExpired ? (
                            <div style={{
                                width: '200px', height: '200px',
                                display: 'flex', flexDirection: 'column',
                                alignItems: 'center', justifyContent: 'center',
                                background: '#f8fafc', gap: '8px',
                            }}>
                                <div style={{ fontSize: '2rem' }}>⏰</div>
                                <div style={{ fontSize: '12px', color: '#64748b', textAlign: 'center', fontWeight: 600 }}>
                                    QR หมดอายุแล้ว<br />กดรีเฟรชเพื่อรับ QR ใหม่
                                </div>
                                <button
                                    onClick={handleRefreshQR}
                                    style={{
                                        background: '#003087', color: 'white', border: 'none',
                                        borderRadius: '8px', padding: '6px 16px',
                                        fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                                    }}
                                >
                                    🔄 รีเฟรช QR
                                </button>
                            </div>
                        ) : (
                            <Image
                                src={`/api/payment/qr?orderId=${order.id}${refreshKey > 0 ? `&v=${refreshKey}` : ''}`}
                                alt="PromptPay QR Code"
                                width={200}
                                height={200}
                                unoptimized
                                style={{ display: 'block', imageRendering: 'pixelated' }}
                            />
                        )}
                    </div>

                    {/* Amount label */}
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '22px', fontWeight: 800, color: '#003087', letterSpacing: '-0.5px', fontVariantNumeric: 'tabular-nums' }}>
                            ฿{order.total.toFixed(2)}
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '1px' }}>
                            ยอดที่ต้องชำระ · ระบุยอดอัตโนมัติ
                        </div>
                    </div>

                    {/* Timer */}
                    <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: '5px',
                        background: qrExpired ? '#fee2e2' : '#fff7ed',
                        border: `1px solid ${qrExpired ? '#fca5a5' : '#fed7aa'}`,
                        borderRadius: '20px', padding: '5px 14px',
                        color: qrExpired ? '#991b1b' : '#c2410c',
                        fontSize: '11px', fontWeight: 600,
                    }}>
                        <div style={{
                            width: '6px', height: '6px', borderRadius: '50%',
                            background: qrExpired ? '#ef4444' : '#f97316',
                            animation: qrExpired ? 'none' : 'qr-blink 1s infinite',
                        }} />
                        {qrExpired ? 'QR หมดอายุแล้ว' : `QR หมดอายุใน ${formatTime(countdown)}`}
                    </div>

                </div>

                {/* Footer: account info */}
                <div style={{
                    background: '#f8fafc', borderTop: '1px solid #e2e8f0',
                    padding: '10px 16px',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                    <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>ชื่อบัญชี</span>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>{promptPayConfig.accountName}</div>
                        <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '1px' }}>พร้อมเพย์: {promptpayIdFormatted}</div>
                    </div>
                </div>
            </div>
            )}

            {paymentMethods.length > 0 && (
                <div style={{
                    background: 'white',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '14px 16px',
                    marginBottom: '14px',
                }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                        ช่องทางโอนเงิน
                    </div>
                    {paymentMethods.map(method => (
                        <div key={method.id} style={{ padding: '8px 0', borderTop: '1px solid #f1f5f9' }}>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#1d4ed8' }}>{method.bankName}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                                <span style={{ fontSize: '12px', color: '#334155' }}>
                                    {method.accountName} · {method.accountNumber}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => navigator.clipboard.writeText(method.accountNumber)}
                                    style={{ border: 0, background: 'transparent', color: '#1d4ed8', fontSize: '12px', whiteSpace: 'nowrap' }}
                                >
                                    คัดลอกเลขบัญชี
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                {/* Copy amount */}
                <button
                    onClick={handleCopy}
                    style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                        background: copied ? '#f0fdf4' : 'white',
                        border: `1.5px solid ${copied ? '#86efac' : '#bfdbfe'}`,
                        borderRadius: '12px', padding: '11px 16px',
                        color: copied ? '#15803d' : '#1d4ed8',
                        fontSize: '13px', fontWeight: 600, cursor: 'pointer',
                        fontFamily: 'inherit', transition: 'all 0.2s',
                    }}
                >
                    {copied ? '✅ คัดลอกแล้ว!' : '📋 คัดลอกยอดเงิน'} {!copied && `(฿${order.total.toFixed(2)})`}
                </button>

                {/* Upload slip section */}
                {!uploadedSlip ? (
                    <>
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={handleUploadSlip}
                        />
                        <button
                            onClick={() => fileRef.current?.click()}
                            disabled={uploading || !hasPaymentChannel}
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                background: uploading ? '#93c5fd' : 'linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)',
                                border: 'none', borderRadius: '14px', padding: '15px 16px',
                                color: 'white', fontSize: '14px', fontWeight: 700, cursor: uploading ? 'not-allowed' : 'pointer',
                                fontFamily: 'inherit',
                                boxShadow: '0 4px 14px rgba(29,78,216,0.4)',
                            }}
                        >
                            {uploading ? '⏳ กำลังอัพโหลด...' : hasPaymentChannel ? '📎 แนบสลิปการโอน' : 'ไม่มีช่องทางชำระเงิน'}
                        </button>
                    </>
                ) : (
                    <div>
                        {/* Slip preview */}
                        <div style={{
                            background: '#f8fafc', border: '1px solid #e2e8f0',
                            borderRadius: '12px', padding: '12px', marginBottom: '10px',
                        }}>
                            <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600, marginBottom: '8px' }}>สลิปที่แนบ</div>
                            <Image
                                src={uploadedSlip}
                                alt="slip"
                                width={600}
                                height={360}
                                unoptimized
                                style={{ width: '100%', maxHeight: '180px', objectFit: 'contain', borderRadius: '8px', marginBottom: '8px' }}
                            />
                            {analyzing && (
                                <div style={{ textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
                                    🤖 กำลังวิเคราะห์สลิป...
                                </div>
                            )}
                            {slipAnalysis && !analyzing && (
                                <div style={{
                                    background: slipAnalysis.isCorrectAmount ? '#f0fdf4' : '#fff7ed',
                                    border: `1px solid ${slipAnalysis.isCorrectAmount ? '#86efac' : '#fed7aa'}`,
                                    borderRadius: '8px', padding: '8px 12px',
                                    fontSize: '12px',
                                    color: slipAnalysis.isCorrectAmount ? '#15803d' : '#c2410c',
                                }}>
                                    {slipAnalysis.isCorrectAmount
                                        ? `✅ ยอดโอนถูกต้อง ฿${slipAnalysis.amount}`
                                        : `⚠️ ตรวจสอบยอดอีกครั้ง (พบ ฿${slipAnalysis.amount || '?'})`
                                    }
                                </div>
                            )}
                        </div>

                        <button
                            onClick={handleSubmitSlip}
                            disabled={uploading || analyzing}
                            style={{
                                width: '100%',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                                background: (uploading || analyzing) ? '#93c5fd' : 'linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)',
                                border: 'none', borderRadius: '14px', padding: '15px 16px',
                                color: 'white', fontSize: '14px', fontWeight: 700,
                                cursor: (uploading || analyzing) ? 'not-allowed' : 'pointer',
                                fontFamily: 'inherit',
                                boxShadow: '0 4px 14px rgba(29,78,216,0.4)',
                            }}
                        >
                            {uploading ? '⏳ กำลังส่ง...' : '✅ ยืนยันส่งสลิป'}
                        </button>

                        <button
                            onClick={() => { setUploadedSlip(null); setSlipAnalysis(null); }}
                            style={{
                                width: '100%', marginTop: '8px',
                                background: 'transparent', border: 'none',
                                color: '#94a3b8', fontSize: '12px', cursor: 'pointer',
                                fontFamily: 'inherit', padding: '6px',
                            }}
                        >
                            เปลี่ยนสลิป
                        </button>
                    </div>
                )}
            </div>

            {/* Footer note */}
            <div style={{
                display: 'flex', alignItems: 'flex-start', gap: '6px',
                background: '#f0fdf4', border: '1px solid #86efac',
                borderRadius: '10px', padding: '10px 12px', marginBottom: '24px',
            }}>
                <span style={{ fontSize: '13px', marginTop: '1px', flexShrink: 0 }}>✅</span>
                <div style={{ fontSize: '10.5px', color: '#15803d', lineHeight: 1.5, fontWeight: 500 }}>
                    ระบบจะอัพเดทสถานะอัตโนมัติหลังแอดมินตรวจสอบสลิป · กรุณาอย่าปิดหน้านี้จนกว่าจะแนบสลิปเรียบร้อย
                </div>
            </div>

            <style>{`
                @keyframes qr-blink {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.2; }
                }
            `}</style>
        </div>
    );
}
