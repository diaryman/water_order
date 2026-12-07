'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import {
    getGroups,
    importMembersCSV,
    createMember,
    updateMember,
    deleteMember,
    createGroup,
    updateGroup,
    deleteGroup,
    moveMembersToGroup,
} from '../actions';
import {
    issueAllMemberPinSetupCodes,
    issueMemberPinSetupCode,
    issueMemberPinSetupCodes,
    resetAllMemberPinsToDefault,
} from '@/app/member-auth-actions';
import { ConfirmModal } from '@/app/components/ConfirmModal';
import { useToast } from '@/app/components/ToastProvider';
import { MAX_MEMBER_PIN_SETUP_BATCH_SIZE } from '@/lib/member-auth-policy';

type PinSetupCodeEntry = { memberName: string; code: string };
type PinResetTarget = { kind: 'all' } | { kind: 'selected'; memberIds: number[] };

export default function MembersPage() {
    const { success, error } = useToast();
    const [groups, setGroups] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterGroupId, setFilterGroupId] = useState<string>('0');
    const [selectedMemberIds, setSelectedMemberIds] = useState<Set<number>>(new Set());
    const [bulkTargetGroupId, setBulkTargetGroupId] = useState<string>('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [showImportConfirm, setShowImportConfirm] = useState(false);
    const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
    const [modalMode, setModalMode] = useState<'member' | 'group'>('member');
    const [showFormModal, setShowFormModal] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [itemName, setItemName] = useState('');
    const [memberGroupId, setMemberGroupId] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [showImportResultModal, setShowImportResultModal] = useState(false);
    const [importResult, setImportResult] = useState<{ count: number; skipped: number; errors: string[] } | null>(null);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteItem, setDeleteItem] = useState<{ id: number; type: 'member' | 'group'; name: string } | null>(null);
    const [pinSetupCodes, setPinSetupCodes] = useState<PinSetupCodeEntry[] | null>(null);
    const [pinSetupExpiresAt, setPinSetupExpiresAt] = useState<Date | null>(null);
    const [codeCopied, setCodeCopied] = useState(false);
    const [showBulkPinConfirm, setShowBulkPinConfirm] = useState(false);
    const [pinResetTarget, setPinResetTarget] = useState<PinResetTarget | null>(null);
    const [showSharedPinModal, setShowSharedPinModal] = useState(false);
    const [sharedInitialPin, setSharedInitialPin] = useState('123456');
    const [sharedPinRiskAccepted, setSharedPinRiskAccepted] = useState(false);

    async function loadData() {
        setLoading(true);
        const data = await getGroups();
        setGroups(data);
        setLoading(false);
    }

    useEffect(() => {
        loadData();
    }, []);

    const filteredGroups = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return groups
            .filter(g => filterGroupId === '0' || g.id === Number(filterGroupId))
            .map(g => {
                if (!q) return g;
                const groupMatch = g.name.toLowerCase().includes(q);
                const matchingMembers = g.members.filter((m: any) => m.name.toLowerCase().includes(q));
                if (groupMatch) return g;
                if (matchingMembers.length > 0) return { ...g, members: matchingMembers };
                return null;
            })
            .filter(Boolean);
    }, [groups, filterGroupId, searchQuery]);

    const totalMembersCount = useMemo(
        () => groups.reduce((sum, g) => sum + (g.members?.length || 0), 0),
        [groups]
    );

    const visibleMemberIds = useMemo(
        () => filteredGroups.flatMap((group: any) => group.members.map((member: any) => member.id)),
        [filteredGroups]
    );
    const allVisibleMembersSelected = visibleMemberIds.length > 0
        && visibleMemberIds.every((id: number) => selectedMemberIds.has(id));

    function handleExportCSV() {
        const rows = ['ชื่อ-สกุล,กลุ่มงาน'];
        groups.forEach(g => {
            g.members.forEach((m: any) => {
                const safeName = `"${String(m.name).replace(/"/g, '""')}"`;
                const safeGroup = `"${String(g.name).replace(/"/g, '""')}"`;
                rows.push(`${safeName},${safeGroup}`);
            });
        });
        const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `members_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    async function handleBulkMove() {
        if (!bulkTargetGroupId || selectedMemberIds.size === 0) return;
        const res = await moveMembersToGroup(Array.from(selectedMemberIds), Number(bulkTargetGroupId));
        if (res.error) {
            error(res.error);
        } else {
            success(`ย้ายสมาชิก ${selectedMemberIds.size} คนสำเร็จ`);
            setSelectedMemberIds(new Set());
            setBulkTargetGroupId('');
            loadData();
        }
    }

    function toggleSelectMember(id: number) {
        setSelectedMemberIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }

    function toggleSelectVisibleMembers() {
        setSelectedMemberIds(prev => {
            const next = new Set(prev);
            if (visibleMemberIds.every((id: number) => next.has(id))) {
                visibleMemberIds.forEach((id: number) => next.delete(id));
            } else {
                visibleMemberIds.forEach((id: number) => next.add(id));
            }
            return next;
        });
    }

    async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setPendingImportFile(file);
        setShowImportConfirm(true);
    }

    async function confirmImport() {
        if (!pendingImportFile) return;
        const text = await pendingImportFile.text();
        try {
            const result = await importMembersCSV(text);
            if (result.success) {
                success(`นำเข้าสำเร็จ: ${result.count} รายการ (ข้าม ${result.skipped || 0})`);
                setImportResult({ count: result.count, skipped: result.skipped || 0, errors: result.errors || [] });
                setShowImportResultModal(true);
                loadData();
                if (fileInputRef.current) fileInputRef.current.value = '';
            }
        } catch {
            error('นำเข้าไม่สำเร็จ กรุณาตรวจสอบไฟล์ CSV');
        } finally {
            setShowImportConfirm(false);
            setPendingImportFile(null);
        }
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        try {
            let result;
            if (modalMode === 'member') {
                if (!itemName || !memberGroupId) return;
                result = isEditing && editingId
                    ? await updateMember(editingId, itemName, parseInt(memberGroupId))
                    : await createMember(itemName, parseInt(memberGroupId));
            } else {
                if (!itemName) return;
                result = isEditing && editingId
                    ? await updateGroup(editingId, itemName)
                    : await createGroup(itemName);
            }

            if (result.error) {
                error(result.error);
            } else {
                success(`${isEditing ? 'อัปเดต' : 'เพิ่ม'}สำเร็จ`);
                setShowFormModal(false);
                setItemName('');
                setMemberGroupId('');
                loadData();
            }
        } catch {
            error('เกิดข้อผิดพลาด กรุณาลองใหม่');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDeleteConfirmed() {
        if (!deleteItem) return;
        setSubmitting(true);
        try {
            const result = deleteItem.type === 'member'
                ? await deleteMember(deleteItem.id)
                : await deleteGroup(deleteItem.id);
            if (result.error) {
                error(result.error);
            } else {
                success('ลบสำเร็จ');
                loadData();
                setShowDeleteModal(false);
                setDeleteItem(null);
            }
        } catch {
            error('ลบไม่สำเร็จ กรุณาลองใหม่');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleIssuePinCode(memberId: number) {
        setSubmitting(true);
        try {
            const result = await issueMemberPinSetupCode(memberId);
            if (!result.success || !result.code || !result.memberName || !result.expiresAt) {
                error(result.error || 'ออก PIN ตั้งต้นไม่สำเร็จ');
                return;
            }
            setPinSetupCodes([{
                memberName: result.memberName,
                code: result.code,
            }]);
            setPinSetupExpiresAt(new Date(result.expiresAt));
            setCodeCopied(false);
        } catch {
            error('ออก PIN ตั้งต้นไม่สำเร็จ กรุณาลองใหม่');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleBulkIssuePinSetupCodes() {
        if (!pinResetTarget) return;
        setShowBulkPinConfirm(false);
        setSubmitting(true);
        try {
            const result = pinResetTarget.kind === 'all'
                ? await issueAllMemberPinSetupCodes()
                : await issueMemberPinSetupCodes(pinResetTarget.memberIds);
            if (!result.success) {
                error('error' in result && result.error ? result.error : 'ออก PIN ตั้งต้นไม่สำเร็จ');
                return;
            }
            if (!('entries' in result) || !result.entries || !('expiresAt' in result) || !result.expiresAt) {
                error('error' in result && result.error ? result.error : 'ออก PIN ตั้งต้นไม่สำเร็จ');
                return;
            }
            setPinSetupCodes(result.entries);
            setPinSetupExpiresAt(new Date(result.expiresAt));
            setCodeCopied(false);
            if (pinResetTarget.kind === 'selected') {
                setSelectedMemberIds((selected) => {
                    const next = new Set(selected);
                    pinResetTarget.memberIds.forEach((id) => next.delete(id));
                    return next;
                });
            }
            success(`ออกรหัสตั้งต้นสำเร็จ ${result.entries.length} คน`);
            await loadData();
        } catch {
            error('ออก PIN ตั้งต้นไม่สำเร็จ กรุณาลองใหม่');
        } finally {
            setSubmitting(false);
            setPinResetTarget(null);
        }
    }

    async function handleResetAllToSharedPin(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const result = await resetAllMemberPinsToDefault(sharedInitialPin);
            if (!result.success) {
                error('error' in result && result.error ? result.error : 'ตั้ง PIN เริ่มต้นไม่สำเร็จ');
                return;
            }
            success(`ตั้ง PIN เริ่มต้นให้สมาชิก ${result.count} คนแล้ว ทุกคนต้องเปลี่ยน PIN ก่อนใช้งาน`);
            setShowSharedPinModal(false);
            setSharedPinRiskAccepted(false);
            await loadData();
        } catch {
            error('ตั้ง PIN เริ่มต้นไม่สำเร็จ กรุณาลองใหม่');
        } finally {
            setSubmitting(false);
        }
    }

    function requestPinResetForSelectedMembers() {
        const memberIds = Array.from(selectedMemberIds);
        if (memberIds.length === 0 || memberIds.length > MAX_MEMBER_PIN_SETUP_BATCH_SIZE) return;
        setPinResetTarget({ kind: 'selected', memberIds });
        setShowBulkPinConfirm(true);
    }

    function requestPinResetForAllMembers() {
        if (totalMembersCount === 0 || totalMembersCount > MAX_MEMBER_PIN_SETUP_BATCH_SIZE) return;
        setPinResetTarget({ kind: 'all' });
        setShowBulkPinConfirm(true);
    }

    async function copyPinSetupCodes() {
        if (!pinSetupCodes) return;
        try {
            const list = pinSetupCodes.map(({ memberName, code }) => `${memberName}\t${code}`).join('\n');
            await navigator.clipboard.writeText(list);
            setCodeCopied(true);
        } catch {
            error('คัดลอกรหัสไม่ได้ กรุณาเลือกคัดลอกรหัสที่แสดง');
        }
    }

    return (
        <div className="container py-4" style={{ maxWidth: '1240px' }}>
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div>
                    <h1 className="h3 fw-bold mb-1">จัดการรายชื่อสมาชิกและกลุ่มงาน</h1>
                    <p className="text-muted small mb-0">{groups.length} กลุ่มงาน · {totalMembersCount} สมาชิก</p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <input type="file" accept=".csv" className="d-none" ref={fileInputRef} onChange={handleFileUpload} />
                    <button className="btn btn-sm btn-outline-secondary" onClick={handleExportCSV}>
                        <i className="bi bi-download me-1"></i>ส่งออก CSV
                    </button>
                    <button className="btn btn-sm btn-success" onClick={() => fileInputRef.current?.click()}>
                        <i className="bi bi-file-earmark-spreadsheet me-1"></i>นำเข้า CSV
                    </button>
                    <button className="btn btn-sm btn-outline-primary" onClick={() => { setModalMode('group'); setIsEditing(false); setEditingId(null); setItemName(''); setShowFormModal(true); }}>
                        <i className="bi bi-folder-plus me-1"></i>เพิ่มกลุ่มงาน
                    </button>
                    <button
                        className="btn btn-sm btn-outline-danger"
                        disabled={loading || submitting || totalMembersCount === 0 || totalMembersCount > MAX_MEMBER_PIN_SETUP_BATCH_SIZE}
                        onClick={requestPinResetForAllMembers}
                        title={`รีเซ็ต PIN ทุกคน (${totalMembersCount} คน)`}
                    >
                        <i className="bi bi-key-fill me-1"></i>รีเซ็ต PIN ทุกคน
                    </button>
                    <button
                        className="btn btn-sm btn-warning"
                        disabled={loading || submitting || totalMembersCount === 0}
                        onClick={() => { setSharedPinRiskAccepted(false); setShowSharedPinModal(true); }}
                    >
                        <i className="bi bi-exclamation-triangle me-1"></i>ตั้ง PIN เริ่มต้นร่วมกัน
                    </button>
                    <button className="btn btn-sm btn-primary" onClick={() => { setModalMode('member'); setIsEditing(false); setEditingId(null); setItemName(''); setMemberGroupId(''); setShowFormModal(true); }}>
                        <i className="bi bi-person-plus me-1"></i>เพิ่มสมาชิก
                    </button>
                </div>
            </div>
            {totalMembersCount > MAX_MEMBER_PIN_SETUP_BATCH_SIZE && (
                <div className="alert alert-warning py-2 small">
                    รีเซ็ตพร้อมกันได้ไม่เกิน {MAX_MEMBER_PIN_SETUP_BATCH_SIZE} คน ระบบมีสมาชิก {totalMembersCount} คน
                </div>
            )}

            {/* Search & Filter */}
            <div className="card border shadow-sm p-3 mb-3" style={{ borderRadius: '12px' }}>
                <div className="row g-2 align-items-center">
                    <div className="col-md-6">
                        <div className="input-group input-group-sm">
                            <span className="input-group-text bg-white"><i className="bi bi-search text-muted"></i></span>
                            <input
                                type="search"
                                className="form-control"
                                placeholder="ค้นหาชื่อสมาชิก หรือกลุ่มงาน..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="col-md-4">
                        <select className="form-select form-select-sm" value={filterGroupId} onChange={(e) => setFilterGroupId(e.target.value)}>
                            <option value="0">แสดงทุกกลุ่มงาน</option>
                            {groups.map(g => <option key={g.id} value={g.id}>{g.name} ({g.members.length})</option>)}
                        </select>
                    </div>
                    <div className="col-md-2 text-md-end">
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={toggleSelectVisibleMembers}
                            disabled={loading || visibleMemberIds.length === 0}
                        >
                            {allVisibleMembersSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกที่แสดงทั้งหมด'}
                        </button>
                    </div>
                </div>
                <div className="small text-muted mt-2">CSV: ชื่อ-สกุล, กลุ่มงาน</div>
            </div>

            {/* Bulk actions */}
            {selectedMemberIds.size > 0 && (
                <div className="d-flex align-items-center gap-2 mb-3 p-3 bg-white border rounded-3 shadow-sm flex-wrap">
                    <span className="fw-bold small text-primary">เลือก {selectedMemberIds.size} คน</span>
                    <select className="form-select form-select-sm w-auto" value={bulkTargetGroupId} onChange={e => setBulkTargetGroupId(e.target.value)}>
                        <option value="">-- ย้ายไปยังกลุ่มงาน --</option>
                        {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                    <button className="btn btn-sm btn-primary" disabled={!bulkTargetGroupId} onClick={handleBulkMove}>ย้ายกลุ่ม</button>
                    <button
                        className="btn btn-sm btn-outline-warning"
                        disabled={submitting || selectedMemberIds.size > MAX_MEMBER_PIN_SETUP_BATCH_SIZE}
                        onClick={requestPinResetForSelectedMembers}
                    >
                        <i className="bi bi-key me-1"></i>
                        {submitting ? 'กำลังออกรหัส...' : 'ออกรหัส PIN ตั้งต้น'}
                    </button>
                    {selectedMemberIds.size > MAX_MEMBER_PIN_SETUP_BATCH_SIZE && (
                        <span className="small text-danger">เลือกได้ไม่เกิน {MAX_MEMBER_PIN_SETUP_BATCH_SIZE} คนต่อครั้ง</span>
                    )}
                    <button className="btn btn-sm btn-outline-secondary ms-auto" onClick={() => setSelectedMemberIds(new Set())}>ยกเลิกเลือก</button>
                </div>
            )}

            {loading ? (
                <div className="text-center py-5"><div className="spinner-border text-primary"></div></div>
            ) : filteredGroups.length === 0 ? (
                <div className="text-center py-5 text-muted">ไม่พบข้อมูลที่ค้นหา</div>
            ) : (
                <div className="row g-3">
                    {filteredGroups.map((group: any) => (
                        <div key={group.id} className="col-md-6 col-lg-4">
                            <div className="card h-100 border shadow-sm" style={{ borderRadius: '12px' }}>
                                <div className="card-header bg-white fw-bold d-flex justify-content-between align-items-center py-3">
                                    <div className="text-truncate flex-grow-1" title={group.name}>{group.name}</div>
                                    <div className="d-flex align-items-center gap-2">
                                        <span className="badge bg-light text-dark border rounded-pill">{group.members.length}</span>
                                        <div className="dropdown">
                                            <button className="btn btn-link btn-sm text-secondary p-0" type="button" data-bs-toggle="dropdown">
                                                <i className="bi bi-three-dots-vertical"></i>
                                            </button>
                                            <ul className="dropdown-menu dropdown-menu-end">
                                                <li><button className="dropdown-item" onClick={() => { setModalMode('group'); setIsEditing(true); setEditingId(group.id); setItemName(group.name); setShowFormModal(true); }}>แก้ไขชื่อกลุ่ม</button></li>
                                                <li><hr className="dropdown-divider" /></li>
                                                <li><button className="dropdown-item text-danger" onClick={() => { setDeleteItem({ id: group.id, type: 'group', name: group.name }); setShowDeleteModal(true); }}>ลบกลุ่มงาน</button></li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                                <div className="card-body p-0" style={{ maxHeight: '340px', overflowY: 'auto' }}>
                                    <ul className="list-group list-group-flush">
                                        {group.members.map((m: any) => (
                                            <li key={m.id} className="list-group-item small d-flex justify-content-between align-items-center">
                                                <label className="d-flex align-items-center gap-2 mb-0 cursor-pointer flex-grow-1">
                                                    <input
                                                        type="checkbox"
                                                        className="form-check-input mt-0"
                                                        checked={selectedMemberIds.has(m.id)}
                                                        onChange={() => toggleSelectMember(m.id)}
                                                    />
                                                    <span>{m.name}</span>
                                                    {m.pinMustChange && (
                                                        <span className="badge bg-warning text-dark">ต้องเปลี่ยน PIN</span>
                                                    )}
                                                </label>
                                                <div className="d-flex gap-2">
                                                    <button
                                                        className="btn btn-link btn-sm text-secondary p-0"
                                                        onClick={() => handleIssuePinCode(m.id)}
                                                        disabled={submitting}
                                                        aria-label={`${m.hasPin ? 'รีเซ็ต' : 'ออก'} PIN สำหรับ ${m.name}`}
                                                        title={m.hasPin ? 'รีเซ็ต PIN' : 'ออก PIN ตั้งต้น'}
                                                    >
                                                        <i className={`bi ${m.hasPin ? 'bi-key-fill' : 'bi-key'}`}></i>
                                                    </button>
                                                    <button
                                                        className="btn btn-link btn-sm text-primary p-0"
                                                        onClick={() => { setModalMode('member'); setIsEditing(true); setEditingId(m.id); setItemName(m.name); setMemberGroupId(String(group.id)); setShowFormModal(true); }}
                                                        aria-label={`แก้ไข ${m.name}`}
                                                    >
                                                        <i className="bi bi-pencil-square"></i>
                                                    </button>
                                                    <button
                                                        className="btn btn-link btn-sm text-danger p-0"
                                                        onClick={() => { setDeleteItem({ id: m.id, type: 'member', name: m.name }); setShowDeleteModal(true); }}
                                                        aria-label={`ลบ ${m.name}`}
                                                    >
                                                        <i className="bi bi-trash"></i>
                                                    </button>
                                                </div>
                                            </li>
                                        ))}
                                        {group.members.length === 0 && (
                                            <li className="list-group-item text-center text-muted small py-4">- ไม่มีสมาชิก -</li>
                                        )}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Add/Edit Modal */}
            {showFormModal && (
                <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">
                                    {isEditing ? 'แก้ไข' : 'เพิ่ม'}{modalMode === 'member' ? 'ข้อมูลสมาชิก' : 'ข้อมูลกลุ่มงาน'}
                                </h5>
                                <button type="button" className="btn-close" onClick={() => setShowFormModal(false)}></button>
                            </div>
                            <form onSubmit={handleSubmit}>
                                <div className="modal-body">
                                    <div className="mb-3">
                                        <label className="form-label small fw-semibold">{modalMode === 'member' ? 'ชื่อ-นามสกุล' : 'ชื่อกลุ่มงาน'}</label>
                                        <input type="text" className="form-control" required value={itemName} onChange={e => setItemName(e.target.value)} />
                                    </div>
                                    {modalMode === 'member' && (
                                        <div className="mb-3">
                                            <label className="form-label small fw-semibold">กลุ่มงาน</label>
                                            <select className="form-select" required value={memberGroupId} onChange={e => setMemberGroupId(e.target.value)}>
                                                <option value="">-- เลือกกลุ่มงาน --</option>
                                                {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                                            </select>
                                        </div>
                                    )}
                                </div>
                                <div className="modal-footer">
                                    <button type="button" className="btn btn-secondary" onClick={() => setShowFormModal(false)}>ยกเลิก</button>
                                    <button type="submit" className="btn btn-primary" disabled={submitting}>
                                        {submitting ? 'กำลังบันทึก...' : 'บันทึก'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={showImportConfirm}
                title="ยืนยันการนำเข้า CSV"
                message={`คุณต้องการนำเข้าข้อมูลจากไฟล์ "${pendingImportFile?.name}" หรือไม่?`}
                confirmText="นำเข้าข้อมูล"
                cancelText="ยกเลิก"
                onConfirm={confirmImport}
                onCancel={() => { setShowImportConfirm(false); setPendingImportFile(null); }}
            />

            {showImportResultModal && importResult && (
                <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">ผลการนำเข้าข้อมูล CSV</h5>
                                <button type="button" className="btn-close" onClick={() => setShowImportResultModal(false)}></button>
                            </div>
                            <div className="modal-body">
                                <div className="alert alert-success">เพิ่มสมาชิกใหม่สำเร็จ: <strong>{importResult.count}</strong> คน</div>
                                {importResult.skipped > 0 && <div className="alert alert-warning">ข้ามรายการซ้ำ/ไม่สมบูรณ์: <strong>{importResult.skipped}</strong> รายการ</div>}
                            </div>
                            <div className="modal-footer">
                                <button type="button" className="btn btn-primary" onClick={() => setShowImportResultModal(false)}>ปิด</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {pinSetupCodes && pinSetupExpiresAt && (
                <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="pinSetupTitle" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 id="pinSetupTitle" className="modal-title fw-bold">
                                    รหัสตั้งต้น PIN{pinSetupCodes.length > 1 ? ` (${pinSetupCodes.length} คน)` : ''}
                                </h5>
                                <button type="button" className="btn-close" onClick={() => setPinSetupCodes(null)} aria-label="ปิด"></button>
                            </div>
                            <div className="modal-body">
                                <div className="alert alert-warning small">
                                    ส่งรหัสให้ตรงกับชื่อสมาชิก รหัสใช้ได้ครั้งเดียวและหมดอายุใน 24 ชั่วโมง
                                    เมื่อปิดหน้าต่างนี้แล้ว ระบบจะไม่แสดงรหัสอีก
                                </div>
                                <div className="d-flex justify-content-end mb-2">
                                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={copyPinSetupCodes}>
                                        <i className={`bi ${codeCopied ? 'bi-check2' : 'bi-clipboard'} me-1`}></i>
                                        {codeCopied ? 'คัดลอกทั้งหมดแล้ว' : 'คัดลอกรหัสทั้งหมด'}
                                    </button>
                                </div>
                                <div className="table-responsive" style={{ maxHeight: '50vh' }}>
                                    <table className="table table-sm table-bordered align-middle mb-0">
                                        <thead className="table-light">
                                            <tr><th>สมาชิก</th><th className="text-center">รหัสตั้งต้น</th></tr>
                                        </thead>
                                        <tbody>
                                            {pinSetupCodes.map((entry, index) => (
                                                <tr key={`${entry.memberName}-${index}`}>
                                                    <td>{entry.memberName}</td>
                                                    <td className="text-center"><code className="fs-5 user-select-all">{entry.code}</code></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="small text-muted mt-2">
                                    หมดอายุ: {pinSetupExpiresAt.toLocaleString('th-TH')}
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button type="button" className="btn btn-primary" onClick={() => setPinSetupCodes(null)}>ปิด</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showSharedPinModal && (
                <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="sharedPinTitle" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content">
                            <div className="modal-header bg-warning bg-opacity-25">
                                <h5 id="sharedPinTitle" className="modal-title fw-bold">ตั้ง PIN เริ่มต้นให้ทุกคน</h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setShowSharedPinModal(false)}
                                    aria-label="ปิด"
                                ></button>
                            </div>
                            <form onSubmit={handleResetAllToSharedPin}>
                                <div className="modal-body">
                                    <div className="alert alert-danger small">
                                        PIN นี้จะใช้เหมือนกันทุกบัญชี สมาชิกที่รู้ PIN สามารถเลือกชื่อคนอื่นและเปลี่ยน PIN แทนได้
                                        แม้ระบบจะบังคับเปลี่ยน PIN ก่อนเข้าใช้งานก็ตาม ใช้เฉพาะเครือข่ายภายในที่จำกัดผู้ใช้ และแจ้งให้ทุกคนเปลี่ยนทันที
                                    </div>
                                    <label htmlFor="sharedInitialPin" className="form-label fw-semibold">PIN เริ่มต้นร่วมกัน (6 หลัก)</label>
                                    <input
                                        id="sharedInitialPin"
                                        className="form-control form-control-lg text-center"
                                        type="password"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        pattern="[0-9]{6}"
                                        maxLength={6}
                                        value={sharedInitialPin}
                                        onChange={(event) => setSharedInitialPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                        required
                                    />
                                    <div className="form-text mb-3">ค่าเริ่มต้นคือ 123456 สามารถแก้ไขก่อนยืนยันได้</div>
                                    <div className="form-check">
                                        <input
                                            id="sharedPinRiskAccepted"
                                            type="checkbox"
                                            className="form-check-input"
                                            checked={sharedPinRiskAccepted}
                                            onChange={(event) => setSharedPinRiskAccepted(event.target.checked)}
                                            required
                                        />
                                        <label className="form-check-label small" htmlFor="sharedPinRiskAccepted">
                                            รับทราบความเสี่ยงและยืนยันให้รีเซ็ต PIN ของสมาชิก {totalMembersCount} คน
                                        </label>
                                    </div>
                                </div>
                                <div className="modal-footer">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary"
                                        onClick={() => setShowSharedPinModal(false)}
                                    >
                                        ยกเลิก
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn btn-warning"
                                        disabled={submitting || !sharedPinRiskAccepted}
                                    >
                                        {submitting ? 'กำลังรีเซ็ต...' : 'รีเซ็ต PIN ทุกคน'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={showBulkPinConfirm}
                title={pinResetTarget?.kind === 'all' ? 'รีเซ็ต PIN สมาชิกทุกคน' : 'รีเซ็ต PIN สมาชิกที่เลือก'}
                message={`ออกและแสดงรหัสตั้งต้นแบบไม่ซ้ำให้สมาชิก ${pinResetTarget?.kind === 'all' ? totalMembersCount : pinResetTarget?.memberIds.length ?? 0} คน? PIN และ session ปัจจุบันของ${pinResetTarget?.kind === 'all' ? 'สมาชิกทุกคน' : 'สมาชิกที่เลือก'}จะถูกยกเลิกทันที`}
                confirmText="ออกรหัสตั้งต้น"
                cancelText="ยกเลิก"
                onConfirm={handleBulkIssuePinSetupCodes}
                onCancel={() => { setShowBulkPinConfirm(false); setPinResetTarget(null); }}
            />

            <ConfirmModal
                isOpen={showDeleteModal}
                title={deleteItem?.type === 'group' ? 'ลบกลุ่มงาน' : 'ลบสมาชิก'}
                message="หากมีประวัติการสั่งซื้อจะไม่สามารถลบได้ ยืนยันการลบหรือไม่?"
                itemName={deleteItem?.name}
                confirmText="ลบ"
                cancelText="ยกเลิก"
                isDangerous={true}
                onConfirm={handleDeleteConfirmed}
                onCancel={() => setShowDeleteModal(false)}
            />
        </div>
    );
}
