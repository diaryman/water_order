'use client';

export default function DatabaseBackupPanel() {
    return (
        <div className="container py-4" style={{ maxWidth: 860 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-database-down me-2 text-primary"></i>สำรองฐานข้อมูล (Database Backup)
            </h2>
            <p className="text-muted small mb-4">
                ดาวน์โหลดไฟล์ฐานข้อมูล SQLite (`dev.db`) ทั้งหมดเก็บไว้เป็นสำเนาสำรองก่อนอัปเดตหรือปรับปรุงระบบ
            </p>

            <div className="card p-4 border rounded-3 shadow-sm bg-white">
                <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
                    <div>
                        <div className="fw-bold mb-1">สำเนาฐานข้อมูลล่าสุด (Snapshot)</div>
                        <div className="small text-muted">
                            ประกอบด้วยข้อมูลคำสั่งซื้อ รอบสั่งซื้อ สมาชิก สินค้า บัญชี และบันทึกกิจกรรมทั้งหมด (เฉพาะแอดมินที่เข้าสู่ระบบเท่านั้น)
                        </div>
                    </div>
                    <a href="/api/admin/backup" className="btn btn-primary fw-semibold flex-shrink-0">
                        <i className="bi bi-download me-2"></i>ดาวน์โหลดไฟล์ .db
                    </a>
                </div>
            </div>
        </div>
    );
}
