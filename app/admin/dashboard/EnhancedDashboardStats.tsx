'use client';

import { useMemo } from 'react';

interface Order {
  id: number;
  status: string;
  total: number;
  createdAt: string;
  member: {
    name: string;
  };
}

interface EnhancedDashboardStatsProps {
  orders: Order[];
  previousPeriodOrders?: Order[];
}

interface StatCard {
  title: string;
  value: number | string;
  icon: string;
  bgGradient: string;
  trend?: number;
  unit?: string;
  color?: string;
}

export default function EnhancedDashboardStats({
  orders,
  previousPeriodOrders = []
}: EnhancedDashboardStatsProps) {
  const stats = useMemo(() => {
    // Current period
    const pending = orders.filter(o => o.status === 'PENDING');
    const paid = orders.filter(o => o.status === 'PAID');
    const completed = orders.filter(o => o.status === 'COMPLETED');

    const pendingCount = pending.length;
    const unpaidAmount = pending.reduce((sum, o) => sum + o.total, 0);
    const paidAmount = paid.reduce((sum, o) => sum + o.total, 0);
    const completionRate = orders.length > 0 ? Math.round((completed.length / orders.length) * 100) : 0;

    // Previous period for trend calculation
    const prevPending = previousPeriodOrders.filter(o => o.status === 'PENDING');
    const prevCompleted = previousPeriodOrders.filter(o => o.status === 'COMPLETED');

    const pendingTrend = previousPeriodOrders.length > 0
      ? Math.round(((pendingCount - prevPending.length) / Math.max(prevPending.length, 1)) * 100)
      : undefined;

    const completionTrend = previousPeriodOrders.length > 0
      ? Math.round(((completionRate - (prevCompleted.length > 0 ? Math.round((prevCompleted.length / previousPeriodOrders.length) * 100) : 0)) / 100) * 100)
      : undefined;

    return {
      pendingCount,
      unpaidAmount,
      paidAmount,
      completionRate,
      pendingTrend,
      completionTrend
    };
  }, [orders, previousPeriodOrders]);

  const statCards: StatCard[] = [
    {
      title: 'รอตรวจสอบ',
      value: stats.pendingCount,
      icon: 'hourglass-split',
      bgGradient: 'linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%)',
      trend: stats.pendingTrend,
      color: 'text-white'
    },
    {
      title: 'ยังไม่จ่าย',
      value: stats.unpaidAmount.toLocaleString('th-TH', { maximumFractionDigits: 0 }),
      icon: 'exclamation-circle',
      bgGradient: 'linear-gradient(135deg, #ffa502 0%, #ff8c42 100%)',
      unit: '฿',
      color: 'text-white'
    },
    {
      title: 'รายได้',
      value: stats.paidAmount.toLocaleString('th-TH', { maximumFractionDigits: 0 }),
      icon: 'check-circle',
      bgGradient: 'linear-gradient(135deg, #51cf66 0%, #37b24d 100%)',
      unit: '฿',
      color: 'text-white'
    },
    {
      title: 'อัตราสำเร็จ',
      value: stats.completionRate,
      icon: 'graph-up',
      bgGradient: 'linear-gradient(135deg, #4ecdc4 0%, #44a08d 100%)',
      trend: stats.completionTrend,
      unit: '%',
      color: 'text-white'
    }
  ];

  return (
    <div className="row g-3 mb-4">
      {statCards.map((stat, index) => (
        <div key={index} className="col-md-6 col-lg-3">
          <div
            className={`card border-0 shadow-sm h-100 overflow-hidden ${stat.color}`}
            style={{
              background: stat.bgGradient,
              position: 'relative',
              transition: 'transform 0.3s ease, box-shadow 0.3s ease',
              cursor: 'pointer'
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget;
              el.style.transform = 'translateY(-8px)';
              el.style.boxShadow = '0 20px 40px rgba(0,0,0,0.2)';
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget;
              el.style.transform = 'translateY(0)';
              el.style.boxShadow = '';
            }}
          >
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-start">
                <div>
                  <p className="card-text small mb-2" style={{ color: 'rgba(255,255,255,0.85)' }}>{stat.title}</p>
                  <h3 className="card-title mb-2" style={{ color: '#ffffff' }}>
                    {stat.value}
                    {stat.unit && <span className="ms-1" style={{ fontSize: '0.6em' }}>{stat.unit}</span>}
                  </h3>

                  {/* Trend Indicator */}
                  {stat.trend !== undefined && (
                    <small style={{ color: 'rgba(255,255,255,0.85)' }}>
                      {stat.trend > 0 ? (
                        <>
                          <i className="bi bi-arrow-up-short"></i>
                          {stat.trend}% ↑
                        </>
                      ) : stat.trend < 0 ? (
                        <>
                          <i className="bi bi-arrow-down-short"></i>
                          {Math.abs(stat.trend)}% ↓
                        </>
                      ) : (
                        <>
                          <i className="bi bi-dash"></i> No change
                        </>
                      )}
                    </small>
                  )}
                </div>
                <i
                  className={`bi bi-${stat.icon}`}
                  style={{
                    fontSize: '2rem',
                    opacity: 0.3,
                    transition: 'transform 0.3s ease'
                  }}
                ></i>
              </div>
            </div>

            {/* Animated background decoration */}
            <div
              style={{
                position: 'absolute',
                width: '100px',
                height: '100px',
                borderRadius: '50%',
                opacity: 0.1,
                bottom: '-30px',
                right: '-30px'
              }}
            ></div>
          </div>
        </div>
      ))}
    </div>
  );
}
