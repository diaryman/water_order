'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import {
    getAdminProducts,
    toggleProductAvailability,
    createProduct,
    updateProduct,
    deleteProduct,
    uploadFile,
} from '../actions';
import { ConfirmModal } from '@/app/components/ConfirmModal';
import { useToast } from '@/app/components/ToastProvider';

type ProductFormState = {
    id?: number;
    name: string;
    price: number;
    type: 'SMALL' | 'LARGE';
    image: string | null;
    isAvailable: boolean;
};

export default function AdminProductsPage() {
    const { success, error } = useToast();
    const [products, setProducts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [formModal, setFormModal] = useState<ProductFormState | null>(null);
    const [uploadingImg, setUploadingImg] = useState(false);
    const [saving, setSaving] = useState(false);
    const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; id?: number; name?: string }>({ isOpen: false });

    async function loadProducts() {
        setLoading(true);
        const data = await getAdminProducts();
        setProducts(data);
        setLoading(false);
    }

    useEffect(() => {
        loadProducts();
    }, []);

    async function handleToggle(id: number, current: boolean) {
        await toggleProductAvailability(id, !current);
        success(current ? 'ระงับการขายชั่วคราวแล้ว' : 'เปิดขายสินค้าแล้ว');
        loadProducts();
    }

    async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file || !formModal) return;
        setUploadingImg(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const url = await uploadFile(fd);
            if (url) {
                setFormModal({ ...formModal, image: url });
                success('อัปโหลดรูปสินค้าสำเร็จ');
            }
        } catch (err: any) {
            error(err?.message || 'อัปโหลดรูปไม่สำเร็จ');
        } finally {
            setUploadingImg(false);
        }
    }

    async function handleSaveForm(e: React.FormEvent) {
        e.preventDefault();
        if (!formModal) return;
        if (!formModal.name.trim() || formModal.price <= 0) {
            error('กรุณากรอกชื่อสินค้าและราคาที่มากกว่า 0 บาท');
            return;
        }
        setSaving(true);
        try {
            if (formModal.id) {
                const res = await updateProduct(formModal.id, {
                    name: formModal.name.trim(),
                    price: Number(formModal.price),
                    type: formModal.type,
                    image: formModal.image,
                    isAvailable: formModal.isAvailable,
                });
                if (res.error) throw new Error(res.error);
                success('อัปเดตข้อมูลสินค้าสำเร็จ');
            } else {
                const res = await createProduct(formModal.name.trim(), Number(formModal.price), formModal.type, formModal.image);
                if (res.error) throw new Error(res.error);
                success(`เพิ่มสินค้า "${formModal.name}" สำเร็จ`);
            }
            setFormModal(null);
            loadProducts();
        } catch (err: any) {
            error(err?.message || 'เกิดข้อผิดพลาด');
        } finally {
            setSaving(false);
        }
    }

    async function confirmDelete() {
        if (!confirmModal.id) return;
        const res = await deleteProduct(confirmModal.id);
        if (res.error) {
            error(res.error);
        } else {
            success('ลบสินค้าสำเร็จ');
            loadProducts();
        }
        setConfirmModal({ isOpen: false });
    }

    return (
        <div className="container py-4 text-dark" style={{ maxWidth: '1040px' }}>
            <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
                <div>
                    <h1 className="h3 fw-bold mb-1">จัดการสินค้า</h1>
                    <p className="text-muted small mb-0">เพิ่ม แก้ไขชื่อ ราคา รูปภาพ และเปิด-ปิดการจำหน่ายสินค้า</p>
                </div>
                <button
                    className="btn btn-primary fw-semibold"
                    onClick={() => setFormModal({ name: '', price: 0, type: 'SMALL', image: null, isAvailable: true })}
                >
                    <i className="bi bi-plus-lg me-1"></i>เพิ่มสินค้าใหม่
                </button>
            </div>

            <div className="card border shadow-sm bg-white" style={{ borderRadius: '12px', overflow: 'hidden' }}>
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0 small">
                        <thead className="table-light">
                            <tr>
                                <th className="ps-4">สินค้า</th>
                                <th>ประเภท</th>
                                <th className="text-end">ราคา (บาท)</th>
                                <th className="text-center">สถานะ</th>
                                <th className="text-end pe-4">จัดการ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={5} className="text-center py-5 text-muted">กำลังโหลด...</td></tr>
                            ) : products.length === 0 ? (
                                <tr><td colSpan={5} className="text-center py-5 text-muted">ยังไม่มีสินค้า</td></tr>
                            ) : (
                                products.map(product => (
                                    <tr key={product.id}>
                                        <td className="ps-4">
                                            <div className="d-flex align-items-center gap-3">
                                                {product.image ? (
                                                    <Image src={product.image} alt={product.name} width={44} height={44} unoptimized style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 10, border: '1px solid #e2e8f0' }} />
                                                ) : (
                                                    <div className="rounded-3 bg-light border d-flex align-items-center justify-content-center" style={{ width: 44, height: 44 }}>
                                                        <i className={`bi ${product.type === 'SMALL' ? 'bi-droplet-fill text-info' : 'bi-box-seam text-primary'} fs-5`}></i>
                                                    </div>
                                                )}
                                                <div className="fw-bold">{product.name}</div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="badge bg-light text-dark border">
                                                {product.type === 'SMALL' ? 'แพ็คเล็ก (600 ml)' : 'แพ็คใหญ่ (1500 ml)'}
                                            </span>
                                        </td>
                                        <td className="text-end fw-bold tabular-nums text-primary fs-6">
                                            ฿{product.price.toLocaleString()}
                                        </td>
                                        <td className="text-center">
                                            <div className="form-check form-switch d-inline-flex align-items-center gap-2">
                                                <input
                                                    className="form-check-input"
                                                    type="checkbox"
                                                    role="switch"
                                                    checked={product.isAvailable}
                                                    onChange={() => handleToggle(product.id, product.isAvailable)}
                                                    aria-label={`สลับสถานะ ${product.name}`}
                                                />
                                                <span className={product.isAvailable ? 'text-success fw-semibold' : 'text-muted'}>
                                                    {product.isAvailable ? 'พร้อมขาย' : 'ระงับ'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="text-end pe-4 text-nowrap">
                                            <button
                                                className="btn btn-sm btn-outline-primary me-1"
                                                onClick={() => setFormModal({
                                                    id: product.id,
                                                    name: product.name,
                                                    price: product.price,
                                                    type: product.type,
                                                    image: product.image || null,
                                                    isAvailable: product.isAvailable,
                                                })}
                                            >
                                                <i className="bi bi-pencil me-1"></i>แก้ไข
                                            </button>
                                            <button
                                                className="btn btn-sm btn-outline-danger"
                                                onClick={() => setConfirmModal({ isOpen: true, id: product.id, name: product.name })}
                                            >
                                                <i className="bi bi-trash"></i>
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Add/Edit Modal */}
            {formModal && (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-dark bg-opacity-50" style={{ zIndex: 1050 }} onClick={() => setFormModal(null)}>
                    <div className="bg-white rounded-3 shadow p-4" style={{ width: '480px', maxWidth: '95%' }} onClick={e => e.stopPropagation()}>
                        <h5 className="fw-bold mb-3">{formModal.id ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่'}</h5>
                        <form onSubmit={handleSaveForm}>
                            <div className="mb-3">
                                <label className="form-label small fw-semibold">ชื่อสินค้า</label>
                                <input
                                    type="text"
                                    className="form-control"
                                    value={formModal.name}
                                    onChange={e => setFormModal({ ...formModal, name: e.target.value })}
                                    placeholder="เช่น น้ำดื่มตราศาล ขนาด 600 มล."
                                    required
                                />
                            </div>
                            <div className="row g-2 mb-3">
                                <div className="col-6">
                                    <label className="form-label small fw-semibold">ราคาต่อแพ็ค (บาท)</label>
                                    <input
                                        type="number"
                                        min={1}
                                        step="0.5"
                                        className="form-control"
                                        value={formModal.price || ''}
                                        onChange={e => setFormModal({ ...formModal, price: Number(e.target.value) })}
                                        required
                                    />
                                </div>
                                <div className="col-6">
                                    <label className="form-label small fw-semibold">ประเภท (สำหรับสรุปยอด)</label>
                                    <select
                                        className="form-select"
                                        value={formModal.type}
                                        onChange={e => setFormModal({ ...formModal, type: e.target.value as 'SMALL' | 'LARGE' })}
                                    >
                                        <option value="SMALL">แพ็คเล็ก (600 ml)</option>
                                        <option value="LARGE">แพ็คใหญ่ (1500 ml)</option>
                                    </select>
                                </div>
                            </div>
                            <div className="mb-3">
                                <label className="form-label small fw-semibold">รูปภาพสินค้า (ไม่บังคับ)</label>
                                <div className="d-flex align-items-center gap-3">
                                    {formModal.image && (
                                        <Image src={formModal.image} alt="Preview" width={56} height={56} unoptimized style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8, border: '1px solid #e2e8f0' }} />
                                    )}
                                    <div className="flex-grow-1">
                                        <input type="file" className="form-control form-control-sm" accept="image/*" onChange={handleImageUpload} disabled={uploadingImg} />
                                        {formModal.image && (
                                            <button type="button" className="btn btn-sm btn-link text-danger p-0 mt-1" onClick={() => setFormModal({ ...formModal, image: null })}>
                                                ลบรูปภาพ
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="form-check form-switch mb-4">
                                <input
                                    className="form-check-input"
                                    type="checkbox"
                                    id="prodAvail"
                                    checked={formModal.isAvailable}
                                    onChange={e => setFormModal({ ...formModal, isAvailable: e.target.checked })}
                                />
                                <label className="form-check-label small" htmlFor="prodAvail">เปิดจำหน่ายสินค้านี้</label>
                            </div>
                            <div className="d-flex gap-2">
                                <button type="button" className="btn btn-secondary flex-fill" onClick={() => setFormModal(null)}>ยกเลิก</button>
                                <button type="submit" className="btn btn-primary flex-fill fw-bold" disabled={saving || uploadingImg}>
                                    {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={confirmModal.isOpen}
                title="ลบสินค้า"
                message="หากสินค้านี้มีประวัติการสั่งซื้อแล้ว จะไม่สามารถลบได้ (แนะนำให้ปิดการขายแทน)"
                itemName={confirmModal.name}
                confirmText="ลบ"
                cancelText="ยกเลิก"
                isDangerous={true}
                onConfirm={confirmDelete}
                onCancel={() => setConfirmModal({ isOpen: false })}
            />
        </div>
    );
}
