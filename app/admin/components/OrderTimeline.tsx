'use client';

interface StatusHistoryEntry {
  id: number;
  orderId: number;
  fromStatus: string;
  toStatus: string;
  changedBy?: number;
  changedByAdmin?: {
    id: number;
    username: string;
  };
  reason?: string;
  createdAt: string;
}

interface OrderTimelineProps {
  history: StatusHistoryEntry[];
  orderId: number;
  currentStatus: string;
}

const STATUS_COLORS: { [key: string]: { bg: string; text: string; icon: string } } = {
  'PENDING': { bg: 'bg-warning', text: 'text-dark', icon: 'hourglass-split' },
  'SLIP_REVIEW': { bg: 'bg-warning', text: 'text-dark', icon: 'image' },
  'PAID': { bg: 'bg-info', text: 'text-white', icon: 'credit-card' },
  'COMPLETED': { bg: 'bg-success', text: 'text-white', icon: 'check-circle' },
  'CANCELLED': { bg: 'bg-danger', text: 'text-white', icon: 'x-circle' }
};

const STATUS_LABELS: { [key: string]: string } = {
  'PENDING': 'รอตรวจสอบ',
  'SLIP_REVIEW': 'รอตรวจสลิป',
  'PAID': 'จ่ายแล้ว',
  'COMPLETED': 'สำเร็จ',
  'CANCELLED': 'ยกเลิก'
};

export default function OrderTimeline({ history, orderId, currentStatus }: OrderTimelineProps) {
  if (history.length === 0) {
    return (
      <div className="text-center py-5 text-muted">
        <i className="bi bi-inbox" style={{ fontSize: '2rem', opacity: 0.3 }}></i>
        <p className="mt-3">No status changes recorded</p>
      </div>
    );
  }

  return (
    <div className="timeline">
      {/* Current Status Badge */}
      <div className="mb-4">
        <div className="d-inline-block">
          <span className={`badge ${STATUS_COLORS[currentStatus]?.bg || 'bg-secondary'} ${STATUS_COLORS[currentStatus]?.text || 'text-white'} p-2`}>
            <i className={`bi bi-${STATUS_COLORS[currentStatus]?.icon || 'info-circle'} me-2`}></i>
            Current Status: {STATUS_LABELS[currentStatus] || currentStatus}
          </span>
        </div>
      </div>

      {/* Timeline */}
      <div className="position-relative">
        {/* Timeline Line */}
        <div
          className="position-absolute start-50 translate-middle-x"
          style={{
            width: '2px',
            height: '100%',
            backgroundColor: '#dee2e6',
            top: 0,
            left: '50%',
            transform: 'translateX(-50%)'
          }}
        ></div>

        {/* Timeline Items */}
        <div className="position-relative">
          {history.map((entry, index) => {
            const toStatusColor = STATUS_COLORS[entry.toStatus] || { bg: 'bg-secondary', text: 'text-white', icon: 'info-circle' };

            return (
              <div key={entry.id} className="mb-4 position-relative">
                {/* Timeline Item */}
                <div className="row">
                  {index % 2 === 0 ? (
                    <>
                      {/* Left side (content) */}
                      <div className="col-md-6 pe-md-5">
                        <div className="card border-0 shadow-sm bg-light">
                          <div className="card-body">
                            <div className="d-flex align-items-start gap-3">
                              <div>
                                <h6 className="card-title mb-2">
                                  {STATUS_LABELS[entry.fromStatus] || entry.fromStatus}
                                  <i className="bi bi-arrow-right mx-2"></i>
                                  {STATUS_LABELS[entry.toStatus] || entry.toStatus}
                                </h6>

                                {entry.reason && (
                                  <p className="mb-2 small text-muted">
                                    <strong>Reason:</strong> {entry.reason}
                                  </p>
                                )}

                                <div className="d-flex gap-3 flex-wrap">
                                  <small className="text-muted">
                                    <i className="bi bi-calendar me-1"></i>
                                    {new Date(entry.createdAt).toLocaleDateString('th-TH')}
                                  </small>
                                  <small className="text-muted">
                                    <i className="bi bi-clock me-1"></i>
                                    {new Date(entry.createdAt).toLocaleTimeString('th-TH')}
                                  </small>
                                  {entry.changedByAdmin && (
                                    <small className="text-muted">
                                      <i className="bi bi-person me-1"></i>
                                      {entry.changedByAdmin.username}
                                    </small>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Center (dot) */}
                      <div className="col-md-auto d-flex justify-content-center">
                        <div
                          className={`rounded-circle ${toStatusColor.bg} ${toStatusColor.text}`}
                          style={{
                            width: '40px',
                            height: '40px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1,
                            marginTop: '10px'
                          }}
                        >
                          <i className={`bi bi-${toStatusColor.icon}`}></i>
                        </div>
                      </div>

                      {/* Right side (empty) */}
                      <div className="col-md-6 ps-md-5"></div>
                    </>
                  ) : (
                    <>
                      {/* Left side (empty) */}
                      <div className="col-md-6 pe-md-5"></div>

                      {/* Center (dot) */}
                      <div className="col-md-auto d-flex justify-content-center">
                        <div
                          className={`rounded-circle ${toStatusColor.bg} ${toStatusColor.text}`}
                          style={{
                            width: '40px',
                            height: '40px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 1,
                            marginTop: '10px'
                          }}
                        >
                          <i className={`bi bi-${toStatusColor.icon}`}></i>
                        </div>
                      </div>

                      {/* Right side (content) */}
                      <div className="col-md-6 ps-md-5">
                        <div className="card border-0 shadow-sm bg-light">
                          <div className="card-body">
                            <div className="d-flex align-items-start gap-3">
                              <div>
                                <h6 className="card-title mb-2">
                                  {STATUS_LABELS[entry.fromStatus] || entry.fromStatus}
                                  <i className="bi bi-arrow-right mx-2"></i>
                                  {STATUS_LABELS[entry.toStatus] || entry.toStatus}
                                </h6>

                                {entry.reason && (
                                  <p className="mb-2 small text-muted">
                                    <strong>Reason:</strong> {entry.reason}
                                  </p>
                                )}

                                <div className="d-flex gap-3 flex-wrap">
                                  <small className="text-muted">
                                    <i className="bi bi-calendar me-1"></i>
                                    {new Date(entry.createdAt).toLocaleDateString('th-TH')}
                                  </small>
                                  <small className="text-muted">
                                    <i className="bi bi-clock me-1"></i>
                                    {new Date(entry.createdAt).toLocaleTimeString('th-TH')}
                                  </small>
                                  {entry.changedByAdmin && (
                                    <small className="text-muted">
                                      <i className="bi bi-person me-1"></i>
                                      {entry.changedByAdmin.username}
                                    </small>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
