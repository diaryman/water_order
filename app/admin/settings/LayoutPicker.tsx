'use client';

import { useState, useTransition } from 'react';
import { setSiteLayout } from '@/app/admin/actions';

const layouts = [
  {
    id: 'classic',
    name: 'มาตรฐานเดิม',
    desc: 'เลย์เอาต์เดิมที่ใช้งานอยู่ สมดุลและคุ้นเคย',
    icon: 'bi-layout-text-window-reverse',
  },
  {
    id: 'compact',
    name: 'กระชับ',
    desc: 'ลดระยะห่าง เห็นข้อมูลได้มากขึ้นในหนึ่งหน้าจอ',
    icon: 'bi-arrows-collapse',
  },
  {
    id: 'wide',
    name: 'กว้างโปร่ง',
    desc: 'ใช้พื้นที่จอกว้าง เหมาะกับจอเดสก์ท็อปและตารางข้อมูล',
    icon: 'bi-arrows-fullscreen',
  },
  {
    id: 'focus',
    name: 'กรอบโฟกัส',
    desc: 'จัด Hero และเนื้อหาเป็นกรอบ เห็นลำดับข้อมูลชัดเจน',
    icon: 'bi-bounding-box-circles',
  },
  {
    id: 'portal',
    name: 'พอร์ทัลบริการ',
    desc: 'โครงใหม่แบบศูนย์บริการ มีเมนูด้านข้างและข้อมูลรวมในพื้นที่ทำงาน',
    icon: 'bi-grid-1x2-fill',
  },
  {
    id: 'split',
    name: 'แบ่งสองฝั่ง',
    desc: 'โครงใหม่แบบ Hero สองคอลัมน์ พร้อมสรุปรอบเด่นด้านขวา',
    icon: 'bi-layout-split',
  },
  {
    id: 'bento',
    name: 'Bento Flow',
    desc: 'การ์ดหลายขนาดตามความสำคัญ เห็นสิ่งที่ต้องทำและข้อมูลสำคัญในหน้าเดียว',
    icon: 'bi-grid-fill',
  },
  {
    id: 'app-dock',
    name: 'App Dock',
    desc: 'ประสบการณ์เหมือนแอป มีแถบนำทางด้านล่างและพื้นที่เนื้อหาแบบ Feed',
    icon: 'bi-phone-fill',
  },
];

export default function LayoutPicker({ currentLayout }: { currentLayout: string }) {
  const [active, setActive] = useState(currentLayout);
  const [message, setMessage] = useState('');
  const [isPending, startTransition] = useTransition();

  const selectLayout = (layout: string) => {
    if (isPending || layout === active) return;
    const previous = active;
    setActive(layout);
    setMessage('');
    startTransition(async () => {
      const result = await setSiteLayout(layout);
      if (result?.error) {
        setActive(previous);
        setMessage(`❌ ${result.error}`);
      } else {
        setMessage('✅ เปลี่ยนเลย์เอาต์เรียบร้อยแล้ว');
      }
    });
  };

  return (
    <section className="container py-4" style={{ maxWidth: 1020 }} aria-labelledby="layoutPickerTitle">
      <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-2">
        <div>
          <h2 id="layoutPickerTitle" className="fw-bold mb-1">
            <i className="bi bi-window-stack me-2 text-primary"></i>รูปแบบเลย์เอาต์
          </h2>
          <p className="text-muted small mb-0">เลือกโครงหน้าเว็บแยกจากชุดสี ธีมเดิมยังคงใช้งานได้ทุกแบบ</p>
        </div>
        <a href="/" target="_blank" className="btn btn-sm btn-outline-primary rounded-pill px-3">
          <i className="bi bi-eye me-1"></i>ดูหน้าบ้าน
        </a>
      </div>

      {message && (
        <div className={`alert py-2 px-3 border-0 small mt-3 mb-0 ${message.startsWith('✅') ? 'alert-success' : 'alert-danger'}`} role="status">
          {message}
        </div>
      )}

      <div className="row g-3 mt-1">
        {layouts.map(layout => {
          const selected = active === layout.id;
          return (
            <div key={layout.id} className="col-12 col-sm-6 col-lg-4">
              <button
                type="button"
                className={`layout-option w-100 h-100 text-start ${selected ? 'active' : ''}`}
                onClick={() => selectLayout(layout.id)}
                disabled={isPending}
                aria-pressed={selected}
              >
                <div className={`layout-miniature layout-miniature-${layout.id}`} aria-hidden="true">
                  <span className="layout-mini-nav"></span>
                  <span className="layout-mini-hero"></span>
                  <span className="layout-mini-card c1"></span>
                  <span className="layout-mini-card c2"></span>
                  <span className="layout-mini-content"></span>
                </div>
                <div className="d-flex align-items-center gap-2 mt-3">
                  <i className={`bi ${layout.icon} text-primary`}></i>
                  <strong>{layout.name}</strong>
                  {selected && <span className="badge bg-primary rounded-pill ms-auto">ใช้อยู่</span>}
                </div>
                <p className="text-muted small mb-0 mt-2">{layout.desc}</p>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
