import { getRoundSummaries } from '@/app/actions'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function AdminHistoryPage() {
    const rounds = await getRoundSummaries()

    const totalRevenue = rounds.reduce((s, r) => s + r.revenue, 0)
    const totalOrders = rounds.reduce((s, r) => s + r.orderCount, 0)
    const totalSmall = rounds.reduce((s, r) => s + r.totalSmall, 0)
    const totalLarge = rounds.reduce((s, r) => s + r.totalLarge, 0)

    return (
        <div className="container py-4">
            <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
                <div>
                    <h2 className="fw-bold mb-1">
                        <i className="bi bi-clock-history text-primary me-2"></i>
                        ประวัติการสั่งซื้อ
                    </h2>
                    <p className="text-muted small mb-0">สรุปยอดรายรอบทั้งหมด ({rounds.length} รอบ)</p>
                </div>
                <Link href="/admin/dashboard" className="btn btn-outline-secondary btn-sm">
                    <i className="bi bi-arrow-left me-1"></i>กลับแดชบอร์ด
                </Link>
            </div>

            {/* Overall Summary */}
            <div className="row g-3 mb-4">
                {[
                    { label: 'ยอดขายรวมทุกรอบ', value: `฿${totalRevenue.toLocaleString()}`, sub: `${totalOrders} ออเดอร์`, icon: 'bi-graph-up-arrow', bg: 'linear-gradient(135deg,#3b82f6,#1d4ed8)' },
                    { label: 'จำนวนรอบทั้งหมด',  value: rounds.length.toString(),             sub: 'รอบ',                  icon: 'bi-calendar-range', bg: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' },
                    { label: 'น้ำแพ็คเล็กรวม',    value: totalSmall.toLocaleString(),          sub: 'แพ็ค',                 icon: 'bi-droplet',        bg: 'linear-gradient(135deg,#06b6d4,#0284c7)' },
                    { label: 'น้ำแพ็คใหญ่รวม',    value: totalLarge.toLocaleString(),          sub: 'แพ็ค',                 icon: 'bi-bucket-fill',    bg: 'linear-gradient(135deg,#f97316,#c2410c)' },
                ].map((card, i) => (
                    <div key={i} className="col-6 col-md-3">
                        <div className="card border-0 shadow-sm h-100 overflow-hidden" style={{ background: card.bg }}>
                            <div className="card-body position-relative">
                                <div className="position-absolute end-0 top-0 p-3" style={{ opacity: 0.2, fontSize: '2.5rem' }}>
                                    <i className={`bi ${card.icon}`}></i>
                                </div>
                                <p className="mb-1 small fw-semibold" style={{ color: 'rgba(255,255,255,0.85)' }}>{card.label}</p>
                                <h3 className="fw-bold mb-0" style={{ color: '#fff', letterSpacing: '-0.5px' }}>{card.value}</h3>
                                <small style={{ color: 'rgba(255,255,255,0.75)' }}>{card.sub}</small>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Rounds Table */}
            <div className="card shadow-sm border-0">
                <div className="card-header bg-white py-3 border-0">
                    <h5 className="mb-0 fw-bold">
                        <i className="bi bi-table me-2 text-primary"></i>
                        สรุปยอดรายรอบ
                    </h5>
                </div>
                <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0 small">
                        <thead className="table-light">
                            <tr>
                                <th className="ps-4">รอบสั่งซื้อ</th>
                                <th>วันที่สร้าง</th>
                                <th className="text-center">สถานะ</th>
                                <th className="text-center">ออเดอร์</th>
                                <th className="text-center">ชำระแล้ว</th>
                                <th className="text-center">รอตรวจ</th>
                                <th className="text-center">แพ็คเล็ก</th>
                                <th className="text-center">แพ็คใหญ่</th>
                                <th className="text-end pe-4">ยอดรวม</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rounds.length === 0 ? (
                                <tr>
                                    <td colSpan={10} className="text-center py-5 text-muted">ยังไม่มีรอบการสั่งซื้อ</td>
                                </tr>
                            ) : rounds.map(round => (
                                <tr key={round.id}>
                                    <td className="ps-4">
                                        <div className="fw-bold" style={{ color: '#212529' }}>{round.roundName}</div>
                                    </td>
                                    <td className="text-muted">
                                        {new Date(round.createdAt).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </td>
                                    <td className="text-center">
                                        {round.isAcceptingOrders ? (
                                            <span className="badge bg-success">เปิดรับ</span>
                                        ) : (
                                            <span className="badge bg-secondary">ปิดแล้ว</span>
                                        )}
                                    </td>
                                    <td className="text-center fw-semibold">{round.orderCount}</td>
                                    <td className="text-center">
                                        <span className="badge bg-success bg-opacity-10 text-success fw-semibold">
                                            {round.paidCount + round.completedCount}
                                        </span>
                                    </td>
                                    <td className="text-center">
                                        {round.pendingCount > 0 ? (
                                            <span className="badge bg-warning bg-opacity-10 text-warning fw-semibold">
                                                {round.pendingCount}
                                            </span>
                                        ) : (
                                            <span className="text-muted">—</span>
                                        )}
                                    </td>
                                    <td className="text-center">{round.totalSmall > 0 ? round.totalSmall : '—'}</td>
                                    <td className="text-center">{round.totalLarge > 0 ? round.totalLarge : '—'}</td>
                                    <td className="text-end pe-4 fw-bold" style={{ color: '#0d6efd' }}>
                                        ฿{round.revenue.toLocaleString()}
                                    </td>
                                    <td>
                                        <Link
                                            href={`/admin/orders?roundId=${round.id}`}
                                            className="btn btn-sm btn-outline-primary"
                                            title="ดูรายการออเดอร์"
                                        >
                                            <i className="bi bi-eye"></i>
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        {rounds.length > 0 && (
                            <tfoot className="table-light">
                                <tr>
                                    <td colSpan={3} className="ps-4 fw-bold">รวมทั้งหมด</td>
                                    <td className="text-center fw-bold">{totalOrders}</td>
                                    <td className="text-center fw-bold text-success">
                                        {rounds.reduce((s, r) => s + r.paidCount + r.completedCount, 0)}
                                    </td>
                                    <td className="text-center fw-bold text-warning">
                                        {rounds.reduce((s, r) => s + r.pendingCount, 0)}
                                    </td>
                                    <td className="text-center fw-bold">{totalSmall}</td>
                                    <td className="text-center fw-bold">{totalLarge}</td>
                                    <td className="text-end pe-4 fw-bold fs-6" style={{ color: '#0d6efd' }}>
                                        ฿{totalRevenue.toLocaleString()}
                                    </td>
                                    <td></td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </div>
        </div>
    )
}
