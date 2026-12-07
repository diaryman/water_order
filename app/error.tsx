'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="container py-5">
      <div className="card border-0 shadow-sm mx-auto" style={{ maxWidth: 620 }} role="alert">
        <div className="card-body p-5 text-center">
          <i className="bi bi-exclamation-triangle text-danger d-block mb-3" style={{ fontSize: '3rem' }}></i>
          <h1 className="h4 fw-bold">ไม่สามารถแสดงหน้านี้ได้</h1>
          <p className="text-muted">เกิดข้อผิดพลาดชั่วคราว ข้อมูลที่บันทึกไว้จะไม่หาย กรุณาลองอีกครั้ง</p>
          <button type="button" className="btn btn-primary" onClick={reset}>ลองอีกครั้ง</button>
        </div>
      </div>
    </main>
  );
}
