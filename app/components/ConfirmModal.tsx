'use client';

import React from 'react';

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    itemName?: string;
    confirmText?: string;
    cancelText?: string;
    isDangerous?: boolean; // For delete operations
    onConfirm: () => void;
    onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
    isOpen,
    title,
    message,
    itemName,
    confirmText = 'ยืนยัน',
    cancelText = 'ยกเลิก',
    isDangerous = false,
    onConfirm,
    onCancel,
}) => {
    if (!isOpen) return null;

    return (
        <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            role="dialog"
            aria-labelledby="confirmModalTitle"
            aria-modal="true"
        >
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content border-0 shadow-lg">
                    <div className={`modal-header border-0 ${isDangerous ? 'bg-danger bg-opacity-10' : 'bg-light'}`}>
                        <h5 className="modal-title fw-bold" id="confirmModalTitle">
                            {isDangerous && <i className="bi bi-exclamation-triangle-fill text-danger me-2"></i>}
                            {title}
                        </h5>
                        <button
                            type="button"
                            className="btn-close"
                            onClick={onCancel}
                            aria-label="ปิดหน้าต่างยืนยัน"
                        ></button>
                    </div>

                    <div className="modal-body">
                        <p className="mb-2">{message}</p>
                        {itemName && (
                            <div className="alert alert-info mb-0">
                                <small>
                                    <i className="bi bi-info-circle me-2"></i>
                                    <strong>รายการ:</strong> {itemName}
                                </small>
                            </div>
                        )}
                    </div>

                    <div className="modal-footer border-0 gap-2">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={onCancel}
                            autoFocus={isDangerous}
                        >
                            {cancelText}
                        </button>
                        <button
                            type="button"
                            className={`btn ${isDangerous ? 'btn-danger' : 'btn-primary'}`}
                            onClick={onConfirm}
                            autoFocus={!isDangerous}
                        >
                            {confirmText}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
