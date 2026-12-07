'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';

interface AdvancedSearchFilterProps {
  showAdvanced?: boolean;
  placeholder?: string;
}

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'รอตรวจสอบ' },
  { value: 'PAID', label: 'จ่ายแล้ว' },
  { value: 'COMPLETED', label: 'สำเร็จ' },
  { value: 'CANCELLED', label: 'ยกเลิก' }
];

export default function AdvancedSearchFilter({
  showAdvanced = true,
  placeholder = "ค้นหาชื่อสมาชิก, เลขออเดอร์..."
}: AdvancedSearchFilterProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // State from URL
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(
    searchParams.get('status')?.split(',').filter(Boolean) || []
  );
  const [dateFrom, setDateFrom] = useState(searchParams.get('dateFrom') || '');
  const [dateTo, setDateTo] = useState(searchParams.get('dateTo') || '');
  const [amountMin, setAmountMin] = useState(searchParams.get('amountMin') || '');
  const [amountMax, setAmountMax] = useState(searchParams.get('amountMax') || '');
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);

  // Update URL helper
  const updateUrl = () => {
    const params = new URLSearchParams();

    if (search) params.set('search', search);
    if (selectedStatuses.length > 0) params.set('status', selectedStatuses.join(','));
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (amountMin) params.set('amountMin', amountMin);
    if (amountMax) params.set('amountMax', amountMax);

    router.replace(`${pathname}?${params.toString()}`);
  };

  // Debounce search input
  useEffect(() => {
    const timeout = setTimeout(() => {
      updateUrl();
    }, 500);
    return () => clearTimeout(timeout);
  }, [search, selectedStatuses, dateFrom, dateTo, amountMin, amountMax]);

  const handleStatusChange = (status: string) => {
    setSelectedStatuses(prev =>
      prev.includes(status)
        ? prev.filter(s => s !== status)
        : [...prev, status]
    );
  };

  const handleReset = () => {
    setSearch('');
    setSelectedStatuses([]);
    setDateFrom('');
    setDateTo('');
    setAmountMin('');
    setAmountMax('');
    router.replace(pathname);
  };

  const hasActiveFilters =
    search ||
    selectedStatuses.length > 0 ||
    dateFrom ||
    dateTo ||
    amountMin ||
    amountMax;

  return (
    <div className="card shadow-sm mb-4 border-0">
      <div className="card-body p-3">
        {/* Basic Search */}
        <div className="row g-3 mb-3">
          <div className="col-md">
            <div className="input-group">
              <span className="input-group-text bg-light border-end-0">
                <i className="bi bi-search text-muted"></i>
              </span>
              <input
                type="text"
                className="form-control border-start-0 ps-0 bg-light"
                placeholder={placeholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Status Filter */}
          <div className="col-md-auto d-flex gap-2 align-items-center flex-wrap">
            {STATUS_OPTIONS.map(status => (
              <div key={status.value} className="form-check">
                <input
                  className="form-check-input cursor-pointer"
                  type="checkbox"
                  id={`status-${status.value}`}
                  checked={selectedStatuses.includes(status.value)}
                  onChange={() => handleStatusChange(status.value)}
                />
                <label className="form-check-label cursor-pointer small" htmlFor={`status-${status.value}`}>
                  {status.label}
                </label>
              </div>
            ))}
          </div>

          {/* Toggle Advanced Options */}
          {showAdvanced && (
            <div className="col-md-auto">
              <button
                className="btn btn-sm btn-outline-secondary"
                onClick={() => setShowAdvancedOptions(!showAdvancedOptions)}
              >
                <i className={`bi bi-chevron-${showAdvancedOptions ? 'up' : 'down'} me-1`}></i>
                Advanced
              </button>
            </div>
          )}

          {/* Reset Button */}
          {hasActiveFilters && (
            <div className="col-md-auto">
              <button className="btn btn-sm btn-outline-danger w-100" onClick={handleReset}>
                <i className="bi bi-x-circle me-1"></i>
                Clear All
              </button>
            </div>
          )}
        </div>

        {/* Advanced Options */}
        {showAdvanced && showAdvancedOptions && (
          <div className="row g-3 pt-3 border-top">
            {/* Date Range */}
            <div className="col-md-3">
              <label className="form-label small fw-bold">From Date</label>
              <input
                type="date"
                className="form-control form-control-sm"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-bold">To Date</label>
              <input
                type="date"
                className="form-control form-control-sm"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            {/* Amount Range */}
            <div className="col-md-3">
              <label className="form-label small fw-bold">Min Amount (฿)</label>
              <input
                type="number"
                className="form-control form-control-sm"
                placeholder="0"
                value={amountMin}
                onChange={(e) => setAmountMin(e.target.value)}
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-bold">Max Amount (฿)</label>
              <input
                type="number"
                className="form-control form-control-sm"
                placeholder="999999"
                value={amountMax}
                onChange={(e) => setAmountMax(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
