'use client';

import { useState } from 'react';
import Link from 'next/link';
import NotificationPreferences from '@/app/admin/components/NotificationPreferences';
import { getCurrentAdminId } from '@/app/admin/actions';
import { useEffect } from 'react';

export default function NotificationSettingsPage() {
  const [adminId, setAdminId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadAdminId() {
      const id = await getCurrentAdminId();
      setAdminId(id);
      setLoading(false);
    }
    loadAdminId();
  }, []);

  return (
    <div className="container py-4">
      {/* Header */}
      <div className="mb-4">
        <Link href="/admin/dashboard" className="btn btn-sm btn-outline-secondary mb-3">
          <i className="bi bi-chevron-left me-1"></i>
          กลับหน้าภาพรวม
        </Link>

        <h1 className="fw-bold mb-1">
          <i className="bi bi-bell-fill text-primary me-2"></i>
          ตั้งค่าการแจ้งเตือน
        </h1>
        <p className="text-muted">กำหนดช่องทางและประเภทการแจ้งเตือนที่ต้องการรับ</p>
      </div>

      {/* Settings Grid */}
      <div className="row g-4">
        {/* Main Settings */}
        <div className="col-lg-8">
          {loading ? (
            <div className="card border-0 shadow-sm p-4 text-center">
              <div className="spinner-border text-primary mb-3"></div>
              <p className="text-muted">กำลังโหลด...</p>
            </div>
          ) : (
            <NotificationPreferences adminId={adminId} />
          )}
        </div>

        {/* Quick Tips */}
        <div className="col-lg-4">
          <div className="card border-0 shadow-sm bg-light">
            <div className="card-body">
              <h6 className="fw-bold mb-3">
                <i className="bi bi-lightbulb me-2 text-warning"></i>
                คำแนะนำ
              </h6>

              <div className="mb-3">
                <small className="fw-bold d-block mb-1">🔊 เสียงแจ้งเตือน</small>
                <small className="text-muted">
                  ช่วยให้ทราบเหตุการณ์สำคัญโดยไม่ต้องเปิดดูหน้าจอตลอดเวลา
                </small>
              </div>

              <div className="mb-3">
                <small className="fw-bold d-block mb-1">🖥️ การแจ้งเตือนบนเดสก์ท็อป</small>
                <small className="text-muted">
                  แสดงได้แม้อยู่แท็บอื่น โดยต้องอนุญาตการแจ้งเตือนในเบราว์เซอร์ก่อน
                </small>
              </div>

              <div className="mb-3">
                <small className="fw-bold d-block mb-1">⚡ ความถี่ในการตรวจสอบ</small>
                <small className="text-muted">
                  ค่าน้อยตรวจบ่อยขึ้นแต่ใช้ทรัพยากรมากขึ้น แนะนำ 30 วินาทีสำหรับการใช้งานทั่วไป
                </small>
              </div>

              <div className="mb-3">
                <small className="fw-bold d-block mb-1">📧 การแจ้งเตือนทางอีเมล</small>
                <small className="text-muted">
                  ยังไม่เปิดใช้งาน และจะเพิ่มในรุ่นถัดไป
                </small>
              </div>

              <hr className="my-3" />

              <small className="text-muted d-block">
                <i className="bi bi-info-circle me-1"></i>
                การตั้งค่านี้บันทึกเฉพาะในเบราว์เซอร์เครื่องปัจจุบัน
              </small>
            </div>
          </div>

          {/* Statistics Card */}
          <div className="card border-0 shadow-sm mt-3">
            <div className="card-body">
              <h6 className="fw-bold mb-3">
                <i className="bi bi-graph-up me-2 text-success"></i>
                สถานะระบบแจ้งเตือน
              </h6>

              <div className="row g-3">
                <div className="col-6">
                  <div className="text-center">
                    <div className="h4 fw-bold text-primary mb-0">30s</div>
                    <small className="text-muted">เวลาหน่วงเฉลี่ย</small>
                  </div>
                </div>
                <div className="col-6">
                  <div className="text-center">
                    <div className="h4 fw-bold text-success mb-0">99%</div>
                    <small className="text-muted">พร้อมใช้งาน</small>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
