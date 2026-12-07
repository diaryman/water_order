'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getFilterPresets, saveFilter, deleteFilter, setDefaultFilter } from '@/app/admin/actions/filters';
import type { FilterConfig } from '@/app/admin/actions/filters';

interface FilterPreset {
  id: number;
  name: string;
  filters: FilterConfig;
  isDefault: boolean;
  createdAt: Date;
}

interface FilterPresetsProps {
  adminId: number | null;
  currentFilters: FilterConfig;
}

export default function FilterPresets({ adminId, currentFilters }: FilterPresetsProps) {
  const [presets, setPresets] = useState<FilterPreset[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const modalRef = useRef<HTMLDivElement>(null);

  // Load presets on mount
  useEffect(() => {
    if (!adminId) return;
    loadPresets();
  }, [adminId]);

  const loadPresets = async () => {
    if (!adminId) return;
    setLoading(true);
    try {
      const result = await getFilterPresets(adminId);
      if (result.success) {
        setPresets(result.data);
      }
    } catch (error) {
      console.error('Error loading presets:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePreset = async () => {
    if (!adminId || !newPresetName.trim()) {
      alert('Please enter a name for this filter');
      return;
    }

    setSavingPreset(true);
    try {
      const result = await saveFilter(adminId, newPresetName, currentFilters);
      if (result.success) {
        setNewPresetName('');
        setShowSaveModal(false);
        await loadPresets();
        alert('Filter saved successfully!');
      } else {
        alert('Error: ' + result.error);
      }
    } catch (error) {
      alert('Error saving filter');
    } finally {
      setSavingPreset(false);
    }
  };

  const handleLoadPreset = (preset: FilterPreset) => {
    const params = new URLSearchParams();

    if (preset.filters.memberName) {
      params.set('search', preset.filters.memberName);
    }
    if (preset.filters.statuses?.length) {
      params.set('status', preset.filters.statuses.join(','));
    }
    if (preset.filters.dateFrom) {
      params.set('dateFrom', preset.filters.dateFrom);
    }
    if (preset.filters.dateTo) {
      params.set('dateTo', preset.filters.dateTo);
    }
    if (preset.filters.amountMin) {
      params.set('amountMin', preset.filters.amountMin.toString());
    }
    if (preset.filters.amountMax) {
      params.set('amountMax', preset.filters.amountMax.toString());
    }

    router.push(`?${params.toString()}`);
  };

  const handleDeletePreset = async (id: number) => {
    if (!confirm('Delete this filter preset?')) return;

    try {
      const result = await deleteFilter(id);
      if (result.success) {
        await loadPresets();
      } else {
        alert('Error: ' + result.error);
      }
    } catch (error) {
      alert('Error deleting filter');
    }
  };

  const handleSetDefault = async (id: number) => {
    if (!adminId) return;

    try {
      const result = await setDefaultFilter(adminId, id);
      if (result.success) {
        await loadPresets();
      } else {
        alert('Error: ' + result.error);
      }
    } catch (error) {
      alert('Error setting default filter');
    }
  };

  return (
    <div className="position-relative">
      {/* Filter Presets Dropdown Button */}
      <div className="d-flex gap-2">
        <div className="dropdown">
          <button
            className="btn btn-sm btn-outline-primary dropdown-toggle"
            type="button"
            data-bs-toggle="dropdown"
            aria-expanded="false"
            disabled={presets.length === 0}
          >
            <i className="bi bi-bookmark me-1"></i>
            Saved Filters ({presets.length})
          </button>
          <ul className="dropdown-menu">
            {presets.length === 0 ? (
              <li className="dropdown-item disabled text-muted">
                <small>No saved filters</small>
              </li>
            ) : (
              <>
                {presets.map((preset) => (
                  <li key={preset.id} className="dropdown-item p-0">
                    <div className="d-flex align-items-center justify-content-between p-2 gap-2">
                      <button
                        className="btn btn-sm btn-ghost flex-grow-1 text-start"
                        onClick={() => handleLoadPreset(preset)}
                        title="Load this filter"
                      >
                        {preset.isDefault && (
                          <i className="bi bi-check-circle text-primary me-1"></i>
                        )}
                        <span className="small">
                          {preset.name}
                        </span>
                      </button>
                      <div className="btn-group btn-group-sm">
                        {!preset.isDefault && (
                          <button
                            className="btn btn-outline-secondary"
                            onClick={() => handleSetDefault(preset.id)}
                            title="Set as default"
                          >
                            <i className="bi bi-star"></i>
                          </button>
                        )}
                        <button
                          className="btn btn-outline-danger"
                          onClick={() => handleDeletePreset(preset.id)}
                          title="Delete"
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </>
            )}
          </ul>
        </div>

        {/* Save Current Filter Button */}
        <button
          className="btn btn-sm btn-outline-success"
          onClick={() => setShowSaveModal(true)}
          title="Save current filter"
        >
          <i className="bi bi-bookmark-plus me-1"></i>
          Save Filter
        </button>
      </div>

      {/* Save Filter Modal */}
      {showSaveModal && (
        <div className="modal d-block" ref={modalRef} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-sm modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header border-0">
                <h5 className="modal-title">Save Current Filter</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowSaveModal(false)}
                ></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label">Filter Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g., Pending Orders Jan 2024"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSavePreset()}
                  />
                </div>
              </div>
              <div className="modal-footer border-0">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowSaveModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSavePreset}
                  disabled={savingPreset || !newPresetName.trim()}
                >
                  {savingPreset ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2"></span>
                      Saving...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check-circle me-1"></i>
                      Save
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
