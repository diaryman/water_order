'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Image from 'next/image';

type PickupPassModalProps = {
  order: {
    id: number;
    total: number;
    status: string;
    items: { quantity: number; product: { name: string } }[];
  };
  memberName: string;
  groupName: string;
  onClose: () => void;
};

export default function PickupPassModal({ order, memberName, groupName, onClose }: PickupPassModalProps) {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    QRCode.toDataURL(`WATER-ORDER:${order.id}`, {
      width: 320,
      margin: 2,
      color: { dark: '#0f3b66', light: '#ffffff' },
      errorCorrectionLevel: 'H',
    }).then(setQrUrl).catch(() => setQrUrl(''));
  }, [order.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="pickup-pass-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className="pickup-pass-modal" role="dialog" aria-modal="true" aria-labelledby="pickup-pass-title">
        <button type="button" className="pickup-pass-close" onClick={onClose} aria-label="ปิดบัตรรับสินค้า">
          <i className="bi bi-x-lg"></i>
        </button>
        <div className="pickup-pass-brand"><span>💧</span><small>ระบบสั่งน้ำดื่ม</small></div>
        <h2 id="pickup-pass-title">บัตรรับสินค้า</h2>
        <p>แสดง QR Code นี้ให้เจ้าหน้าที่เมื่อมารับสินค้า</p>

        <div className="pickup-pass-qr">
          {qrUrl ? <Image src={qrUrl} alt={`QR Code สำหรับออเดอร์ ${order.id}`} width={320} height={320} unoptimized /> : <span className="spinner-border text-primary" role="status"></span>}
        </div>
        <strong className="pickup-pass-number">ออเดอร์ #{order.id}</strong>

        <dl className="pickup-pass-details">
          <div><dt>ผู้สั่งซื้อ</dt><dd>{memberName}</dd></div>
          <div><dt>หน่วยงาน</dt><dd>{groupName}</dd></div>
          <div><dt>รายการ</dt><dd>{order.items.map(item => `${item.product.name} ×${item.quantity}`).join(', ')}</dd></div>
          <div><dt>ยอดรวม</dt><dd>฿{order.total.toLocaleString()}</dd></div>
        </dl>
        <div className="pickup-pass-note"><i className="bi bi-shield-check"></i> รหัสสำหรับตรวจรับ: WATER-ORDER:{order.id}</div>
      </section>
    </div>
  );
}
