'use client';

export default function DatabaseBackupPanel() {
    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-database-down me-2 text-primary"></i>สำรองฐานข้อมูล (Database Backup)
            </h2>
            <p className="text-muted small mb-4">
                ดาวน์โหลดไฟล์สำรองชุดเดียวที่รวม snapshot ฐานข้อมูลและไฟล์อัปโหลดไว้ด้วยกัน
            </p>

            <div className="card p-4 border rounded-3 shadow-sm bg-white">
                <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
                    <div>
                        <div className="fw-bold mb-1">สำเนาฐานข้อมูลล่าสุด (Snapshot)</div>
                        <div className="small text-muted">
                            รวมข้อมูลใน SQLite และ `public/uploads/` (รูปสลิปและไฟล์อัปโหลด) ดาวน์โหลดได้เฉพาะแอดมินที่เข้าสู่ระบบ
                        </div>
                    </div>
                    <a href="/api/admin/backup" className="btn btn-primary fw-semibold flex-shrink-0">
                        <i className="bi bi-download me-2"></i>ดาวน์โหลดไฟล์ .tar.gz
                    </a>
                </div>
            </div>
        </div>
    );
}
