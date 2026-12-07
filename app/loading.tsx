export default function Loading() {
  return (
    <main className="container py-5" aria-live="polite" aria-busy="true">
      <div className="card border-0 shadow-sm mx-auto" style={{ maxWidth: 560 }}>
        <div className="card-body p-5 text-center">
          <div className="spinner-border text-primary mb-3" role="status" aria-hidden="true"></div>
          <p className="mb-0 text-muted">กำลังโหลดข้อมูล กรุณารอสักครู่...</p>
        </div>
      </div>
    </main>
  );
}
