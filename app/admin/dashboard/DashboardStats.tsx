'use client';

interface SummaryCounts {
  pendingCount: number;
  slipReviewCount: number;
  unpaidAmount: number;
  paidAmount: number;
  completedCount: number;
  completionRate: number;
}

export default function DashboardStats({ counts }: { counts: SummaryCounts }) {
  const totalWaiting = counts.pendingCount + counts.slipReviewCount;

  return (
    <div className="row g-3 mb-4">
      <div className="col-6 col-lg-3">
        <div className="card border shadow-sm h-100" style={{ borderRadius: '12px' }}>
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small fw-semibold text-muted">รอตรวจสลิป / รอชำระ</span>
              <span className="badge bg-warning bg-opacity-25 text-dark rounded-2">
                <i className="bi bi-hourglass-split"></i>
              </span>
            </div>
            <div className="fs-3 fw-bold tabular-nums text-dark">{totalWaiting.toLocaleString()}</div>
            <div className="small text-muted">
              รอตรวจสลิป {counts.slipReviewCount} · รอโอน {counts.pendingCount}
            </div>
          </div>
        </div>
      </div>

      <div className="col-6 col-lg-3">
        <div className="card border shadow-sm h-100" style={{ borderRadius: '12px' }}>
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small fw-semibold text-muted">ยอดค้างยืนยัน</span>
              <span className="badge bg-danger bg-opacity-10 text-danger rounded-2">
                <i className="bi bi-exclamation-circle"></i>
              </span>
            </div>
            <div className="fs-3 fw-bold tabular-nums text-danger">
              ฿{counts.unpaidAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
            <div className="small text-muted">รอตรวจสอบยอด</div>
          </div>
        </div>
      </div>

      <div className="col-6 col-lg-3">
        <div className="card border shadow-sm h-100" style={{ borderRadius: '12px' }}>
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small fw-semibold text-muted">ยอดรับชำระแล้ว</span>
              <span className="badge bg-success bg-opacity-10 text-success rounded-2">
                <i className="bi bi-check-circle"></i>
              </span>
            </div>
            <div className="fs-3 fw-bold tabular-nums text-success">
              ฿{counts.paidAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </div>
            <div className="small text-muted">รวมที่ส่งของแล้ว</div>
          </div>
        </div>
      </div>

      <div className="col-6 col-lg-3">
        <div className="card border shadow-sm h-100" style={{ borderRadius: '12px' }}>
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small fw-semibold text-muted">ส่งมอบสำเร็จ</span>
              <span className="badge bg-primary bg-opacity-10 text-primary rounded-2">
                <i className="bi bi-box-seam"></i>
              </span>
            </div>
            <div className="fs-3 fw-bold tabular-nums text-primary">{counts.completedCount.toLocaleString()}</div>
            <div className="small text-muted">อัตราสำเร็จ {counts.completionRate}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}
