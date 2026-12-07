'use client';

import { useEffect, useState } from 'react';
import { getOrderStatusHistory } from '@/app/admin/actions/notifications';
import OrderTimeline from '@/app/admin/components/OrderTimeline';
import Link from 'next/link';

interface TimelinePageProps {
  params: Promise<{ id: string }>;
}

export default function OrderTimelinePage({ params }: TimelinePageProps) {
  const [paramsData, setParamsData] = useState<{ id: string } | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Resolve params
  useEffect(() => {
    params.then(setParamsData);
  }, [params]);

  // Fetch timeline data
  useEffect(() => {
    if (!paramsData) return;

    loadTimeline();
  }, [paramsData]);

  const loadTimeline = async () => {
    if (!paramsData) return;

    setLoading(true);
    setError(null);

    try {
      const orderId = Number(paramsData.id);

      // Fetch status history
      const historyResult = await getOrderStatusHistory(orderId);
      if (historyResult.success) {
        setHistory(historyResult.data);
      } else {
        setError(historyResult.error || 'Failed to load timeline');
        setHistory([]);
      }

      // TODO: Fetch order details to display current status
      // For now, we'll just show the timeline
    } catch (err) {
      console.error('Error loading timeline:', err);
      setError('Failed to load timeline');
    } finally {
      setLoading(false);
    }
  };

  if (!paramsData) {
    return <div>Loading...</div>;
  }

  return (
    <div className="container py-4">
      {/* Header */}
      <div className="mb-4">
        <Link href={`/admin/orders`} className="btn btn-sm btn-outline-secondary mb-3">
          <i className="bi bi-chevron-left me-1"></i>Back to Orders
        </Link>

        <div>
          <h2 className="fw-bold mb-1">
            <i className="bi bi-clock-history text-primary me-2"></i>
            Order Timeline #{paramsData.id}
          </h2>
          <p className="text-muted small">View the complete history of status changes for this order</p>
        </div>
      </div>

      {/* Content */}
      <div className="card border-0 shadow-sm">
        <div className="card-body p-4">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-3"></div>
              <p className="text-muted">Loading timeline...</p>
            </div>
          ) : error ? (
            <div className="alert alert-danger" role="alert">
              <i className="bi bi-exclamation-triangle me-2"></i>
              {error}
            </div>
          ) : (
            <OrderTimeline
              history={history}
              orderId={Number(paramsData.id)}
              currentStatus="COMPLETED" // TODO: Get from order details
            />
          )}
        </div>
      </div>
    </div>
  );
}
