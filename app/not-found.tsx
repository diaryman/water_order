import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="container py-5">
      <div className="card border-0 shadow-sm mx-auto" style={{ maxWidth: 620 }}>
        <div className="card-body p-5 text-center">
          <div className="display-3 fw-bold text-primary">404</div>
          <h1 className="h4 fw-bold">ไม่พบหน้าที่ต้องการ</h1>
          <p className="text-muted">ลิงก์อาจไม่ถูกต้องหรือหน้านี้ถูกย้ายแล้ว</p>
          <Link href="/" className="btn btn-primary"><i className="bi bi-house me-2"></i>กลับหน้าหลัก</Link>
        </div>
      </div>
    </main>
  );
}
