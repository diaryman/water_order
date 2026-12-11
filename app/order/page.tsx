'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getGroups, getProducts, getPaymentMethods, getPromptPayConfig } from '../actions';
import { chatbotUploadSlipAndCreateOrder, chatbotVerifySlip } from '@/app/chatbot-actions';
import { getAuthenticatedMember } from '@/app/member-auth-actions';
import { useToast } from '@/app/components/ToastProvider';
import PickupPassModal from '@/app/components/PickupPassModal';
import MemberPinDialog from '@/app/components/MemberPinDialog';
import {
    getFunctionalStorageItem,
    hasFunctionalStorageConsent,
    removeBrowserStorageItem,
    setFunctionalStorageItem,
} from '@/lib/browser-consent';

type Member = { id: number; name: string; groupId: number };
type Group = { id: number; name: string; members: Member[] };
type Product = { id: number; name: string; price: number; type: string; image?: string | null };
type PaymentMethod = { id: number; bankName: string; accountName: string; accountNumber: string; qrCodeUrl: string | null };
type UploadedSlip = {
    url: string;
    amount: number;
    bank: string;
    date: string;
    time: string;
    name: string;
    isCorrectRecipient: boolean | null;
    isCorrectAmount: boolean | null;
    expectedTotal: number | null;
    recipientName: string;
    recipientAccount: string;
    verifyToken?: string;
    transRef?: string | null;
    qrHash?: string | null;
};

const STEPS = ['เลือกผู้รับและสินค้า', 'ชำระเงินและแนบสลิป', 'เสร็จสมบูรณ์'];
const ORDER_DRAFT_KEY = 'water_order_draft_v1';
const MEMBER_SEARCH_MIN_LENGTH = 2;
const MEMBER_SEARCH_RESULT_LIMIT = 8;

const StepNavigator = ({ step }: { step: number }) => (
    <div style={{ background: 'var(--w-surface)', borderBottom: '1px solid var(--w-border)', padding: '0.65rem 0' }} role="navigation" aria-label="ขั้นตอนการสั่งซื้อ">
        <div className="container" style={{ maxWidth: '1160px' }}>
            <div className="d-flex align-items-center justify-content-start gap-3 flex-wrap">
                {STEPS.map((label, i) => {
                    const num = i + 1;
                    const isDone = step > num;
                    const isActive = step === num;
                    return (
                        <div key={label} className="d-flex align-items-center gap-2">
                            <span
                                style={{
                                    width: '22px',
                                    height: '22px',
                                    borderRadius: '6px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    background: isDone ? '#15803d' : isActive ? 'var(--w-brand)' : 'var(--w-surface-subtle)',
                                    border: isDone || isActive ? 'none' : '1px solid var(--w-border-strong)',
                                    color: isDone || isActive ? '#ffffff' : 'var(--w-ink-muted)',
                                }}
                            >
                                {isDone ? <i className="bi bi-check"></i> : num}
                            </span>
                            <span style={{
                                fontSize: '0.82rem',
                                fontWeight: isActive ? 600 : 500,
                                color: isActive ? 'var(--w-ink)' : 'var(--w-ink-muted)',
                            }}>
                                {label}
                            </span>
                            {i < STEPS.length - 1 && (
                                <span className="d-none d-sm-inline" style={{ color: 'var(--w-border-strong)', marginLeft: '4px' }}>/</span>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    </div>
);

export default function OrderPage() {
    const { success, error } = useToast();
    const [step, setStep] = useState(1);
    const [groups, setGroups] = useState<Group[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
    const [promptPayConfig, setPromptPayConfig] = useState({ promptpayId: '', accountName: '' });

    // Selection State
    const [selectedGroupId, setSelectedGroupId] = useState<number | ''>('');
    const [selectedMemberId, setSelectedMemberId] = useState<number | ''>('');
    const [memberQuery, setMemberQuery] = useState('');
    const [showMemberPicker, setShowMemberPicker] = useState(false);
    const [cart, setCart] = useState<{ [key: number]: number }>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [createdOrder, setCreatedOrder] = useState<any>(null);
    const [uploadingSlip, setUploadingSlip] = useState(false);
    const [slipProgress, setSlipProgress] = useState('');
    const [uploadedSlips, setUploadedSlips] = useState<UploadedSlip[]>([]);
    const [draftHydrated, setDraftHydrated] = useState(false);
    const [draftRestored, setDraftRestored] = useState(false);
    const [showCreatedPickupPass, setShowCreatedPickupPass] = useState(false);
    const [showQrModal, setShowQrModal] = useState(false);
    const [authenticatedMember, setAuthenticatedMember] = useState<{ id: number; name: string; groupId: number } | null>(null);
    const [showPinDialog, setShowPinDialog] = useState(false);

    useEffect(() => {
        Promise.all([getGroups(), getProducts(), getPromptPayConfig(), getPaymentMethods(), getAuthenticatedMember()]).then(
            ([g, p, pp, pm, member]) => {
                setGroups(g as Group[]);
                setProducts(p as Product[]);
                setPromptPayConfig(pp);
                setPaymentMethods(pm as PaymentMethod[]);
                setAuthenticatedMember(member);
            }
        );

        try {
            const canUseFunctionalStorage = hasFunctionalStorageConsent();
            const savedDraft = canUseFunctionalStorage ? getFunctionalStorageItem(ORDER_DRAFT_KEY, 'session') : null;
            if (savedDraft) {
                const draft = JSON.parse(savedDraft);
                if (draft.selectedGroupId) setSelectedGroupId(Number(draft.selectedGroupId));
                if (draft.selectedMemberId) setSelectedMemberId(Number(draft.selectedMemberId));
                if (draft.cart && typeof draft.cart === 'object') setCart(draft.cart);
                if (Array.isArray(draft.uploadedSlips)) setUploadedSlips(draft.uploadedSlips);
                if (draft.step === 3) setStep(2); // map legacy step 3 to unified step 2
                else if (draft.step === 2 || draft.step === 1) setStep(1);
                setDraftRestored(Boolean(Object.values(draft.cart || {}).some((q: any) => Number(q) > 0)));
            } else {
                const savedGroupId = canUseFunctionalStorage ? getFunctionalStorageItem('water_selectedGroupId') : null;
                const savedMemberId = canUseFunctionalStorage ? getFunctionalStorageItem('water_selectedMemberId') : null;
                if (savedGroupId) setSelectedGroupId(Number(savedGroupId));
                if (savedMemberId) setSelectedMemberId(Number(savedMemberId));
                if (!savedMemberId) setShowMemberPicker(true);
            }
        } catch {
            removeBrowserStorageItem(ORDER_DRAFT_KEY, 'session');
        } finally {
            setDraftHydrated(true);
        }
    }, []);

    useEffect(() => {
        if (!hasFunctionalStorageConsent()) return;
        if (selectedGroupId) setFunctionalStorageItem('water_selectedGroupId', String(selectedGroupId));
        if (selectedMemberId) setFunctionalStorageItem('water_selectedMemberId', String(selectedMemberId));
    }, [selectedGroupId, selectedMemberId]);

    useEffect(() => {
        if (!draftHydrated || step === 3 || !hasFunctionalStorageConsent()) return;
        setFunctionalStorageItem(
            ORDER_DRAFT_KEY,
            JSON.stringify({
                step,
                selectedGroupId,
                selectedMemberId,
                cart,
                uploadedSlips,
                savedAt: Date.now(),
            }),
            'session',
        );
    }, [draftHydrated, step, selectedGroupId, selectedMemberId, cart, uploadedSlips]);

    const allMembersWithGroup = useMemo(() => {
        return groups.flatMap(g => g.members.map(m => ({ ...m, groupName: g.name })));
    }, [groups]);

    const selectedMember = useMemo(
        () => allMembersWithGroup.find(m => m.id === Number(selectedMemberId)),
        [allMembersWithGroup, selectedMemberId]
    );

    const matchingMembers = useMemo(() => {
        const q = memberQuery.trim().toLowerCase();
        if (q.length < MEMBER_SEARCH_MIN_LENGTH) return [];

        return allMembersWithGroup.filter(m => {
            if (selectedGroupId && m.groupId !== Number(selectedGroupId)) return false;
            return m.name.toLowerCase().includes(q) || m.groupName.toLowerCase().includes(q);
        });
    }, [allMembersWithGroup, selectedGroupId, memberQuery]);
    const filteredMembers = matchingMembers.slice(0, MEMBER_SEARCH_RESULT_LIMIT);

    const handleQuantityChange = (productId: number, change: number) => {
        setCart(prev => {
            const current = prev[productId] || 0;
            const next = Math.max(0, Math.min(100, current + change));
            return { ...prev, [productId]: next };
        });
    };

    const calculateTotal = () => products.reduce((total, p) => total + p.price * (cart[p.id] || 0), 0);
    const totalItems = Object.values(cart).reduce((a, b) => a + b, 0);

    const clearOrderDraft = () => {
        removeBrowserStorageItem(ORDER_DRAFT_KEY, 'session');
        setCart({});
        setUploadedSlips([]);
        setDraftRestored(false);
        setStep(1);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            error('รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP เท่านั้น');
            e.target.value = '';
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            error('ไฟล์มีขนาดเกิน 5 MB กรุณาเลือกภาพที่เล็กลง');
            e.target.value = '';
            return;
        }

        setUploadingSlip(true);
        setSlipProgress('กำลังเตรียมไฟล์สลิป...');
        try {
            const formData = new FormData();
            formData.append('file', file);
            setSlipProgress('กำลังอ่านข้อมูลจากสลิป...');

            const verifyResult = await chatbotVerifySlip(formData, calculateTotal());
            setSlipProgress('กำลังตรวจสอบยอดเงินและผู้รับ...');

            if (verifyResult.success) {
                const newSlip: UploadedSlip = {
                    url: verifyResult.slipUrl as string,
                    amount: Number(verifyResult.analysis.amount),
                    bank: (verifyResult.analysis.bank as string) || 'โอนผ่านธนาคาร',
                    date: (verifyResult.analysis.date as string) || '',
                    time: (verifyResult.analysis.time as string) || '',
                    name: file.name,
                    isCorrectRecipient: (verifyResult.analysis.isCorrectRecipient ?? null) as boolean | null,
                    isCorrectAmount: (verifyResult.analysis.isCorrectAmount ?? null) as boolean | null,
                    expectedTotal: (verifyResult.analysis.expectedTotal ?? null) as number | null,
                    recipientName: (verifyResult.analysis.recipientName as string) || '',
                    recipientAccount: (verifyResult.analysis.recipientAccount as string) || '',
                    verifyToken: (verifyResult as any).verifyToken,
                    transRef: (verifyResult.analysis as any).transRef || null,
                    qrHash: (verifyResult.analysis as any).qrHash || null,
                };

                setUploadedSlips(prev => [...prev, newSlip]);

                const amountOk = verifyResult.analysis.isCorrectAmount === true;
                const recipientOk = verifyResult.analysis.isCorrectRecipient === true;

                if (amountOk && recipientOk) {
                    success('ตรวจสลิปผ่าน — ยอดเงินและบัญชีผู้รับถูกต้อง ระบบจะยืนยันอัตโนมัติเมื่อกดสั่งซื้อ');
                } else if (!amountOk && !recipientOk) {
                    error(`ยอดโอน (${verifyResult.analysis.amount} ฿) และผู้รับไม่ตรง — สามารถส่งให้แอดมินตรวจสอบได้`);
                } else if (!amountOk) {
                    error(`ยอดโอนในสลิป (${verifyResult.analysis.amount} ฿) ไม่ตรงกับยอดสั่งซื้อ (${verifyResult.analysis.expectedTotal} ฿)`);
                } else {
                    error(`ชื่อ/เลขบัญชีผู้รับในสลิปไม่ตรง (${verifyResult.analysis.recipientName || verifyResult.analysis.recipientAccount}) — ส่งให้แอดมินตรวจสอบได้`);
                }
            } else if ((verifyResult as any).needsManualReview && (verifyResult as any).slipUrl) {
                const fallbackSlip: UploadedSlip = {
                    url: (verifyResult as any).slipUrl as string,
                    amount: calculateTotal(),
                    bank: 'รอแอดมินตรวจสอบ',
                    date: '',
                    time: '',
                    name: file.name,
                    isCorrectRecipient: null,
                    isCorrectAmount: null,
                    expectedTotal: null,
                    recipientName: '',
                    recipientAccount: '',
                };
                setUploadedSlips(prev => [...prev, fallbackSlip]);
                error('บันทึกสลิปแล้ว — ระบบ AI วิเคราะห์ไม่ได้ในขณะนี้ แอดมินจะตรวจสอบให้ภายหลัง');
            } else {
                error(verifyResult.error || 'อัปโหลดและตรวจสอบสลิปไม่สำเร็จ');
            }
        } catch (err: any) {
            error('เกิดข้อผิดพลาด: ' + err.message);
        } finally {
            if (e.target) e.target.value = '';
            setUploadingSlip(false);
            setSlipProgress('');
        }
    };

    const handleFinalSubmit = async () => {
        if (!selectedMemberId || totalItems === 0) return;
        if (uploadedSlips.length === 0) {
            error('กรุณาแนบสลิปการโอนเงินก่อนยืนยัน');
            return;
        }

        setIsSubmitting(true);
        try {
            const items = Object.entries(cart)
                .filter(([, qty]) => qty > 0)
                .map(([pId, qty]) => {
                    const product = products.find(p => p.id === Number(pId));
                    return {
                        productId: Number(pId),
                        quantity: qty,
                        price: product!.price,
                    };
                });

            const result = await chatbotUploadSlipAndCreateOrder(
                uploadedSlips.map(s => ({
                    url: s.url,
                    amount: s.amount,
                    bank: s.bank,
                    date: s.date,
                    time: s.time,
                    isCorrectRecipient: s.isCorrectRecipient,
                    isCorrectAmount: s.isCorrectAmount,
                    verifyToken: s.verifyToken,
                    transRef: s.transRef || null,
                    qrHash: s.qrHash || null,
                })),
                {
                    memberId: Number(selectedMemberId),
                    items,
                    total: calculateTotal(),
                }
            );

            if (result.success) {
                setCreatedOrder({
                    id: result.orderId,
                    total: calculateTotal(),
                    status: (result as any).status || 'SLIP_REVIEW',
                    items: products
                        .filter(product => (cart[product.id] || 0) > 0)
                        .map(product => ({
                            quantity: cart[product.id],
                            product: { name: product.name },
                        })),
                });
                removeBrowserStorageItem(ORDER_DRAFT_KEY, 'session');
                setDraftRestored(false);
                setStep(3);
                success('บันทึกคำสั่งซื้อเรียบร้อยแล้ว');
            } else {
                throw new Error(result.error);
            }
        } catch (err: any) {
            error(err.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
        } finally {
            setIsSubmitting(false);
        }
    };

    const formattedPromptPayId =
        promptPayConfig.promptpayId.length === 13
            ? `${promptPayConfig.promptpayId.slice(0, 1)}-${promptPayConfig.promptpayId.slice(1, 5)}-${promptPayConfig.promptpayId.slice(5, 10)}-${promptPayConfig.promptpayId.slice(10, 12)}-${promptPayConfig.promptpayId.slice(12)}`
            : promptPayConfig.promptpayId;

    // Step 1: Identify Member + Select Products
    if (step === 1) {
        return (
            <>
                <StepNavigator step={1} />
                <div className="container py-4" style={{ maxWidth: '1040px', paddingBottom: '100px' }}>
                    {draftRestored && (
                        <div className="alert alert-info d-flex align-items-center justify-content-between gap-3 py-2 mb-3" role="status">
                            <span className="small"><i className="bi bi-clock-history me-2"></i>กู้คืนรายการที่เลือกค้างไว้ให้แล้ว</span>
                            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={clearOrderDraft}>เริ่มใหม่</button>
                        </div>
                    )}

                    <div className="row g-4">
                        {/* Left Column: Member & Products */}
                        <div className="col-lg-8">
                            {/* Member Card */}
                            <div className="p-4 mb-4" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '14px', boxShadow: 'var(--t-shadow)' }}>
                                <div className="d-flex justify-content-between align-items-center mb-3">
                                    <h2 className="h6 fw-bold mb-0" style={{ color: 'var(--t-heading)' }}>
                                        <i className="bi bi-person-badge text-primary me-2"></i>1. ผู้สั่งซื้อ / ผู้รับน้ำ
                                    </h2>
                                    {selectedMember && !showMemberPicker && (
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-secondary"
                                            onClick={() => setShowMemberPicker(true)}
                                        >
                                            <i className="bi bi-arrow-left-right me-1"></i>เปลี่ยนผู้รับ
                                        </button>
                                    )}
                                </div>

                                {selectedMember && !showMemberPicker ? (
                                    <div className="d-flex align-items-center gap-3 p-3 rounded-3" style={{ background: 'var(--t-primary-light)', border: '1px solid rgba(29,78,216,0.18)' }}>
                                        <div style={{
                                            width: '40px', height: '40px', borderRadius: '10px',
                                            background: 'var(--t-primary)', color: '#fff',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700,
                                        }}>
                                            {selectedMember.name.charAt(0)}
                                        </div>
                                        <div>
                                            <div className="fw-bold" style={{ color: 'var(--t-heading)' }}>{selectedMember.name}</div>
                                            <div className="small" style={{ color: 'var(--t-muted)' }}>{selectedMember.groupName}</div>
                                        </div>
                                        <span className="badge bg-success ms-auto">เลือกแล้ว</span>
                                    </div>
                                ) : (
                                    <div className="row g-2">
                                        <div className="col-md-5">
                                            <label className="form-label small fw-semibold text-muted">กรองตามกลุ่มงาน</label>
                                            <select
                                                className="form-select"
                                                value={selectedGroupId}
                                                onChange={(e) => {
                                                    const val = e.target.value ? Number(e.target.value) : '';
                                                    setSelectedGroupId(val);
                                                }}
                                                aria-label="กรองตามกลุ่มงาน"
                                            >
                                                <option value="">ทุกกลุ่มงาน ({allMembersWithGroup.length} คน)</option>
                                                {groups.map(g => (
                                                    <option key={g.id} value={g.id}>{g.name} ({g.members.length})</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="col-md-7">
                                            <label className="form-label small fw-semibold text-muted">ค้นหาและเลือกชื่อสมาชิก</label>
                                            <input
                                                type="search"
                                                className="form-control mb-2"
                                                placeholder="พิมพ์ชื่อ-สกุล หรือชื่อกลุ่มงาน..."
                                                value={memberQuery}
                                                onChange={(e) => setMemberQuery(e.target.value)}
                                                aria-label="ค้นหาชื่อสมาชิก"
                                            />
                                            <div className="border rounded-3 overflow-auto" style={{ maxHeight: '210px', background: 'var(--t-bg)' }}>
                                                {memberQuery.trim().length < MEMBER_SEARCH_MIN_LENGTH ? (
                                                    <div className="p-3 text-center small text-muted">พิมพ์อย่างน้อย 2 ตัวอักษรเพื่อค้นหา</div>
                                                ) : matchingMembers.length === 0 ? (
                                                    <div className="p-3 text-center small text-muted">ไม่พบรายชื่อที่ค้นหา</div>
                                                ) : (
                                                    <>
                                                        {filteredMembers.map(m => {
                                                            const active = Number(selectedMemberId) === m.id;
                                                            return (
                                                                <button
                                                                    key={m.id}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setSelectedGroupId(m.groupId);
                                                                        setSelectedMemberId(m.id);
                                                                        setShowMemberPicker(false);
                                                                    }}
                                                                    className={`w-100 text-start btn btn-sm border-0 rounded-0 px-3 py-2 d-flex justify-content-between align-items-center ${active ? 'bg-primary text-white' : 'bg-transparent'}`}
                                                                    style={{ borderBottom: '1px solid var(--t-border)' }}
                                                                >
                                                                    <span>
                                                                        <strong className="d-block" style={{ fontSize: '0.86rem' }}>{m.name}</strong>
                                                                        <small style={{ opacity: active ? 0.85 : 0.65 }}>{m.groupName}</small>
                                                                    </span>
                                                                    {active && <i className="bi bi-check-circle-fill"></i>}
                                                                </button>
                                                            );
                                                        })}
                                                        {matchingMembers.length > MEMBER_SEARCH_RESULT_LIMIT && (
                                                            <div className="p-2 text-center small text-muted">
                                                                พบ {matchingMembers.length} รายชื่อ — พิมพ์เพิ่มเพื่อกรองให้แคบลง
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Products Card */}
                            <div className="p-4" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '14px', boxShadow: 'var(--t-shadow)' }}>
                                <h2 className="h6 fw-bold mb-3" style={{ color: 'var(--t-heading)' }}>
                                    <i className="bi bi-droplet text-primary me-2"></i>2. เลือกน้ำดื่มและจำนวนแพ็ค
                                </h2>

                                <div className="row g-3">
                                    {products.map((product) => {
                                        const qty = cart[product.id] || 0;
                                        return (
                                            <div key={product.id} className="col-sm-6">
                                                <div
                                                    className="p-3 h-100 d-flex flex-column justify-content-between"
                                                    style={{
                                                        borderRadius: '12px',
                                                        border: qty > 0 ? '2px solid var(--t-primary)' : '1px solid var(--t-border)',
                                                        background: qty > 0 ? 'var(--t-primary-light)' : 'var(--t-surface)',
                                                        transition: 'border-color 0.15s ease',
                                                    }}
                                                >
                                                    <div className="d-flex align-items-center gap-3 mb-3">
                                                        {product.image ? (
                                                            <Image
                                                                src={product.image}
                                                                alt={product.name}
                                                                style={{ width: '52px', height: '52px', objectFit: 'cover', borderRadius: '10px', border: '1px solid var(--t-border)' }}
                                                            />
                                                        ) : (
                                                            <div style={{
                                                                width: '52px', height: '52px', borderRadius: '10px', flexShrink: 0,
                                                                background: product.type === 'SMALL' ? 'rgba(37,99,235,0.1)' : 'rgba(5,150,105,0.1)',
                                                                color: product.type === 'SMALL' ? '#2563eb' : '#059669',
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem',
                                                            }}>
                                                                <i className={`bi ${product.type === 'SMALL' ? 'bi-droplet-half' : 'bi-box-seam'}`}></i>
                                                            </div>
                                                        )}
                                                        <div>
                                                            <div className="fw-bold" style={{ color: 'var(--t-heading)' }}>{product.name}</div>
                                                            <div className="tabular-nums fw-bold text-primary">
                                                                ฿{product.price.toLocaleString()} <span className="small fw-normal text-muted">/ แพ็ค</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div>
                                                        <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-secondary btn-sm rounded-circle"
                                                                style={{ width: 34, height: 34 }}
                                                                onClick={() => handleQuantityChange(product.id, -1)}
                                                                disabled={qty === 0}
                                                                aria-label={`ลดจำนวน ${product.name}`}
                                                            >
                                                                <i className="bi bi-dash"></i>
                                                            </button>
                                                            <span className="fs-4 fw-bold tabular-nums" style={{ color: 'var(--t-heading)' }}>{qty}</span>
                                                            <button
                                                                type="button"
                                                                className="btn btn-primary btn-sm rounded-circle"
                                                                style={{ width: 34, height: 34 }}
                                                                onClick={() => handleQuantityChange(product.id, 1)}
                                                                aria-label={`เพิ่มจำนวน ${product.name}`}
                                                            >
                                                                <i className="bi bi-plus"></i>
                                                            </button>
                                                        </div>
                                                        <div className="d-flex justify-content-center gap-1">
                                                            {[2, 5, 10].map(add => (
                                                                <button
                                                                    key={add}
                                                                    type="button"
                                                                    className="btn btn-sm btn-light border py-0 px-2"
                                                                    style={{ fontSize: '0.72rem' }}
                                                                    onClick={() => handleQuantityChange(product.id, add)}
                                                                >
                                                                    +{add}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Live Order Summary */}
                        <div className="col-lg-4">
                            <div className="p-4 sticky-top order-summary-panel" style={{ top: '76px', background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '14px', boxShadow: 'var(--t-shadow)' }}>
                                <h3 className="h6 fw-bold mb-3" style={{ color: 'var(--t-heading)' }}>
                                    <i className="bi bi-receipt text-primary me-2"></i>สรุปคำสั่งซื้อ
                                </h3>

                                <div className="mb-3 pb-3 border-bottom small">
                                    <div className="text-muted">ผู้รับสินค้า</div>
                                    {selectedMember ? (
                                        <div className="fw-semibold" style={{ color: 'var(--t-heading)' }}>
                                            {selectedMember.name} <span className="text-muted fw-normal">({selectedMember.groupName})</span>
                                        </div>
                                    ) : (
                                        <div className="text-danger">ยังไม่ได้เลือกผู้รับ</div>
                                    )}
                                </div>

                                <div className="mb-3">
                                    {totalItems === 0 ? (
                                        <div className="text-muted small py-3 text-center">ยังไม่มีสินค้าในรายการ</div>
                                    ) : (
                                        products.filter(p => (cart[p.id] || 0) > 0).map(p => (
                                            <div key={p.id} className="d-flex justify-content-between align-items-center mb-2 small">
                                                <span>{p.name} ×{cart[p.id]}</span>
                                                <span className="fw-semibold tabular-nums">฿{(p.price * cart[p.id]).toLocaleString()}</span>
                                            </div>
                                        ))
                                    )}
                                </div>

                                <div className="d-flex justify-content-between align-items-center pt-3 border-top mb-3">
                                    <span className="fw-semibold">ยอดรวมสุทธิ ({totalItems} แพ็ค)</span>
                                    <span className="fs-4 fw-bold tabular-nums text-primary">฿{calculateTotal().toLocaleString()}</span>
                                </div>

                                <button
                                    type="button"
                                    className="app-btn-ink w-100 py-2"
                                    disabled={!selectedMemberId || totalItems === 0}
                                    onClick={() => {
                                        if (!promptPayConfig.promptpayId && paymentMethods.length === 0) {
                                            error('ยังไม่มีช่องทางชำระเงินที่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
                                            return;
                                        }
                                        if (authenticatedMember?.id === Number(selectedMemberId)) {
                                            setStep(2);
                                        } else {
                                            setShowPinDialog(true);
                                        }
                                    }}
                                >
                                    {authenticatedMember?.id === Number(selectedMemberId) ? 'ไปหน้าชำระเงิน' : 'ยืนยันตัวตน และไปชำระเงิน'} <i className="bi bi-arrow-right"></i>
                                </button>
                                {(!selectedMemberId || totalItems === 0) && (
                                    <div className="text-muted text-center small mt-2">
                                        {!selectedMemberId ? 'กรุณาเลือกผู้สั่งซื้อก่อน' : 'กรุณาเลือกสินค้าอย่างน้อย 1 แพ็ค'}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
                {showPinDialog && selectedMember && (
                    <MemberPinDialog
                        memberId={selectedMember.id}
                        memberName={selectedMember.name}
                        onAuthenticated={(member) => {
                            setAuthenticatedMember(member);
                            setStep(2);
                        }}
                        onClose={() => setShowPinDialog(false)}
                    />
                )}
            </>
        );
    }

    // Step 2: Payment & Slip Upload
    if (step === 2) {
        const totalPaid = uploadedSlips.reduce((sum, s) => sum + s.amount, 0);
        const remaining = calculateTotal() - totalPaid;

        return (
            <>
                <StepNavigator step={2} />
                <div className="container py-4" style={{ maxWidth: '960px' }}>
                    <div className="row g-4">
                        <div className="col-lg-5">
                            <div className="p-4 mb-3" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '14px', boxShadow: 'var(--t-shadow)' }}>
                                <div className="d-flex justify-content-between align-items-center mb-3">
                                    <h3 className="h6 fw-bold mb-0">สรุปรายการ</h3>
                                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setStep(1)} disabled={isSubmitting}>
                                        <i className="bi bi-pencil me-1"></i>แก้ไข
                                    </button>
                                </div>
                                <div className="small mb-3 pb-2 border-bottom">
                                    <div className="text-muted">ผู้สั่งซื้อ</div>
                                    <div className="fw-bold">{selectedMember?.name}</div>
                                    <div className="text-muted">{selectedMember?.groupName}</div>
                                </div>
                                {products.filter(p => (cart[p.id] || 0) > 0).map(p => (
                                    <div key={p.id} className="d-flex justify-content-between small mb-2">
                                        <span>{p.name} ×{cart[p.id]}</span>
                                        <span className="fw-semibold tabular-nums">฿{(p.price * cart[p.id]).toLocaleString()}</span>
                                    </div>
                                ))}
                                <div className="d-flex justify-content-between align-items-center pt-2 mt-2 border-top fw-bold fs-5 text-primary">
                                    <span>ยอดที่ต้องชำระ</span>
                                    <span className="tabular-nums">฿{calculateTotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                </div>
                            </div>

                            {paymentMethods.length > 0 && (
                                <div className="p-3" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '14px' }}>
                                    <div className="small fw-bold text-muted mb-2"><i className="bi bi-bank me-1"></i>ช่องทางโอนเงินเพิ่มเติม</div>
                                    {paymentMethods.map(m => (
                                        <div key={m.id} className="p-2 rounded bg-light border mb-2 small">
                                            <div className="d-flex justify-content-between align-items-center">
                                                <strong className="text-primary">{m.bankName}</strong>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-link p-0 text-decoration-none"
                                                    onClick={() => {
                                                        navigator.clipboard.writeText(m.accountNumber);
                                                        success(`คัดลอกเลขบัญชี ${m.accountNumber} แล้ว`);
                                                    }}
                                                >
                                                    <span className="fw-bold text-dark me-1">{m.accountNumber}</span>
                                                    <i className="bi bi-clipboard"></i>
                                                </button>
                                            </div>
                                            <div className="text-muted">ชื่อบัญชี: {m.accountName}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="col-lg-7">
                            <div className="p-4" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '14px', boxShadow: 'var(--t-shadow)' }}>
                                {/* Clean Institutional Thai QR Card */}
                                {promptPayConfig.promptpayId ? (
                                <div className="border rounded-3 overflow-hidden mb-4">
                                    <div style={{ background: '#0f294a', color: '#fff', padding: '10px 16px' }} className="d-flex justify-content-between align-items-center">
                                        <div>
                                            <div className="fw-bold small">THAI QR PAYMENT · พร้อมเพย์</div>
                                            <div style={{ fontSize: '0.72rem', opacity: 0.78 }}>สแกนชำระได้ทุกธนาคาร ระบบกรอกยอดให้อัตโนมัติ</div>
                                        </div>
                                        <span className="badge bg-white text-dark">PromptPay</span>
                                    </div>
                                    <div className="p-3 text-center bg-white">
                                        <Image
                                            src={`/api/payment/qr?amount=${calculateTotal()}`}
                                            alt="PromptPay QR Code"
                                            width={190}
                                            height={190}
                                            style={{ cursor: 'pointer', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '6px' }}
                                            onClick={() => setShowQrModal(true)}
                                            title="คลิกเพื่อขยาย QR Code"
                                        />
                                        <div className="mt-2">
                                            <div className="fs-4 fw-bold tabular-nums text-primary">
                                                ฿{calculateTotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                            </div>
                                            <div className="small text-muted">
                                                {promptPayConfig.accountName} ({formattedPromptPayId})
                                            </div>
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-secondary mt-2"
                                                onClick={() => {
                                                    navigator.clipboard.writeText(calculateTotal().toFixed(2));
                                                    success('คัดลอกยอดเงินแล้ว');
                                                }}
                                            >
                                                <i className="bi bi-clipboard me-1"></i>คัดลอกยอดเงิน
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                    ) : (
                                        <div className="alert alert-warning small mb-4" role="status">
                                            ยังไม่ได้ตั้งค่าบัญชี PromptPay — กรุณาใช้ช่องทางโอนเงินอื่นที่แสดงไว้ หรือสอบถามผู้ดูแลระบบ
                                        </div>
                                    )}

                                {/* Slip Upload Area */}
                                <div className="mb-3">
                                    <label htmlFor="slipUploadInput" className="form-label fw-bold small">
                                        <i className="bi bi-image me-1 text-primary"></i>แนบสลิปโอนเงิน <span className="text-danger">*</span>
                                    </label>
                                    <input
                                        id="slipUploadInput"
                                        type="file"
                                        className="form-control"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={handleFileChange}
                                        disabled={uploadingSlip || isSubmitting}
                                    />
                                    <div className="form-text small">รองรับไฟล์ JPG, PNG, WebP ขนาดไม่เกิน 5 MB (แนบได้มากกว่า 1 ใบกรณีโอนแยก)</div>
                                </div>

                                {uploadingSlip && (
                                    <div className="alert alert-light border d-flex align-items-center gap-2 py-2 small" role="status" aria-live="polite">
                                        <div className="spinner-border spinner-border-sm text-primary"></div>
                                        <div>
                                            <div>{slipProgress || 'กำลังตรวจสอบสลิป...'}</div>
                                            <div className="text-muted" style={{ fontSize: '0.75rem' }}>อาจใช้เวลาสักครู่ กรุณาอย่าปิดหน้านี้</div>
                                        </div>
                                    </div>
                                )}

                                {uploadedSlips.map((slip, idx) => (
                                    <div key={idx} role="status" aria-live="polite" className={`alert py-2 px-3 small mb-2 ${slip.isCorrectRecipient === false || slip.isCorrectAmount === false ? 'alert-warning' : slip.isCorrectRecipient === null && slip.isCorrectAmount === null ? 'alert-secondary' : 'alert-success'}`}>
                                        <div className="d-flex justify-content-between align-items-center">
                                            <strong><i className={`bi ${slip.isCorrectRecipient === false || slip.isCorrectAmount === false ? 'bi-exclamation-triangle' : slip.isCorrectRecipient === null && slip.isCorrectAmount === null ? 'bi-hourglass-split' : 'bi-file-earmark-check'} me-1`}></i>สลิปที่ {idx + 1} · {slip.bank}</strong>
                                            <span className="fw-bold tabular-nums">฿{slip.amount.toLocaleString()}</span>
                                        </div>
                                        <div className="text-muted mt-1" style={{ fontSize: '0.78rem' }}>
                                            <div className="fw-semibold">{slip.isCorrectRecipient === false || slip.isCorrectAmount === false ? 'ข้อมูลบางส่วนไม่ตรง กรุณาตรวจสอบ' : slip.isCorrectRecipient === null && slip.isCorrectAmount === null ? 'รอแอดมินตรวจสอบและยืนยันยอด' : 'ตรวจสอบเบื้องต้นผ่าน'}</div>
                                            ผู้รับ: {slip.isCorrectRecipient === true ? 'ถูกต้อง' : slip.isCorrectRecipient === false ? `ไม่ตรง (${slip.recipientName || slip.recipientAccount})` : 'รอแอดมินตรวจสอบ'}
                                            {slip.date ? ` · ${slip.date} ${slip.time}` : ''}
                                        </div>
                                    </div>
                                ))}

                                {uploadedSlips.length > 0 && (
                                    <div className="d-flex justify-content-between align-items-center mb-3 small">
                                        <span>
                                            ยอดสลิปรวม: <strong className="tabular-nums">฿{totalPaid.toLocaleString()}</strong>
                                            {remaining > 0.01 && <span className="text-danger ms-2">(ยังขาด ฿{remaining.toFixed(2)})</span>}
                                        </span>
                                        <button type="button" className="btn btn-sm btn-link text-danger p-0" onClick={() => setUploadedSlips([])}>
                                            ล้างสลิป
                                        </button>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    className="app-btn-ink w-100 py-2"
                                    onClick={handleFinalSubmit}
                                    disabled={isSubmitting || uploadingSlip || uploadedSlips.length === 0}
                                >
                                    {isSubmitting ? (
                                        <><span className="spinner-border spinner-border-sm me-2"></span>กำลังบันทึกคำสั่งซื้อ...</>
                                    ) : 'ยืนยันคำสั่งซื้อ'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {showQrModal && promptPayConfig.promptpayId && (
                    <div className="modal fade show d-block" style={{ background: 'rgba(0,0,0,0.75)' }} onClick={() => setShowQrModal(false)}>
                        <div className="modal-dialog modal-dialog-centered" onClick={e => e.stopPropagation()}>
                            <div className="modal-content">
                                <div className="modal-header">
                                    <h5 className="modal-title fw-bold">QR Code ชำระเงิน</h5>
                                    <button type="button" className="btn-close" onClick={() => setShowQrModal(false)}></button>
                                </div>
                                <div className="modal-body text-center p-4">
                                    <Image src={`/api/payment/qr?amount=${calculateTotal()}`} alt="PromptPay QR" width={320} height={320} unoptimized className="img-fluid" style={{ maxWidth: '320px', height: 'auto' }} />
                                    <div className="fw-bold fs-4 text-primary mt-3">฿{calculateTotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                                    <div className="small text-muted">{promptPayConfig.accountName}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </>
        );
    }

    // Step 3: Completion
    const isAutoPaid = createdOrder?.status === 'PAID';
    return (
        <>
            <StepNavigator step={3} />
            <div className="container py-5" style={{ maxWidth: '560px' }}>
                <div className="p-4 p-md-5 text-center" style={{ background: 'var(--t-surface)', border: '1px solid var(--t-border)', borderRadius: '16px', boxShadow: 'var(--t-shadow)' }}>
                    <div
                        className="mx-auto mb-3 d-flex align-items-center justify-content-center"
                        style={{
                            width: '64px', height: '64px', borderRadius: '50%',
                            background: isAutoPaid ? '#dcfce7' : '#fef3c7',
                            color: isAutoPaid ? '#16a34a' : '#d97706',
                            fontSize: '2rem',
                        }}
                    >
                        <i className={`bi ${isAutoPaid ? 'bi-check-lg' : 'bi-hourglass-split'}`}></i>
                    </div>
                    <h2 className="fw-bold mb-1">
                        {isAutoPaid ? 'สั่งซื้อและชำระเงินเรียบร้อย' : 'บันทึกคำสั่งซื้อเรียบร้อย'}
                    </h2>
                    <p className="text-muted small mb-4">
                        {isAutoPaid
                            ? 'ระบบตรวจสอบสลิปและอนุมัติการชำระเงินเรียบร้อยแล้ว'
                            : 'ระบบได้รับสลิปแล้ว ขณะนี้อยู่ระหว่างรอแอดมินตรวจสอบและยืนยันยอด'}
                    </p>

                    {createdOrder && (
                        <div className="text-start p-3 rounded-3 mb-4" style={{ background: 'var(--t-surface-2)', border: '1px solid var(--t-border)' }}>
                            <div className="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                                <strong>คำสั่งซื้อ #{createdOrder.id}</strong>
                                <span className={`badge ${isAutoPaid ? 'bg-success' : 'bg-warning text-dark'}`}>
                                    {isAutoPaid ? 'ชำระแล้ว' : 'รอตรวจสลิป'}
                                </span>
                            </div>
                            <div className="small mb-1"><strong>ผู้รับน้ำ:</strong> {selectedMember?.name} ({selectedMember?.groupName})</div>
                            <div className="small mb-1">
                                <strong>รายการ:</strong> {createdOrder.items.map((it: any) => `${it.product.name} ×${it.quantity}`).join(', ')}
                            </div>
                            <div className="small mb-0"><strong>ยอดรวม:</strong> <span className="fw-bold text-primary">฿{createdOrder.total.toLocaleString()}</span></div>
                        </div>
                    )}

                    <div className="d-grid gap-2">
                        {isAutoPaid && createdOrder && (
                            <Link href={`/receipt/${createdOrder.id}`} className="btn btn-success fw-semibold">
                                <i className="bi bi-file-earmark-text me-2"></i>ดูใบเสร็จรับเงิน / ดาวน์โหลด PDF
                            </Link>
                        )}
                        {createdOrder && (
                            <button type="button" className="btn btn-outline-primary" onClick={() => setShowCreatedPickupPass(true)}>
                                <i className="bi bi-qr-code me-2"></i>เปิดบัตรรับสินค้า
                            </button>
                        )}
                        <div className="d-flex gap-2">
                            <Link href="/my-orders" className="btn btn-outline-secondary flex-fill">ดูออเดอร์ของฉัน</Link>
                            <Link href="/" className="btn btn-primary flex-fill">กลับหน้าหลัก</Link>
                        </div>
                    </div>
                </div>
            </div>

            {showCreatedPickupPass && createdOrder && (
                <PickupPassModal
                    order={createdOrder}
                    memberName={selectedMember?.name || 'ผู้สั่งซื้อ'}
                    groupName={selectedMember?.groupName || 'หน่วยงาน'}
                    onClose={() => setShowCreatedPickupPass(false)}
                />
            )}
        </>
    );
}
