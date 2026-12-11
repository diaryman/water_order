'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    publishLegalPolicy,
    saveLegalPolicyDraft,
    type LegalPolicyAdminData,
} from '@/app/admin/actions';
import { useToast } from '@/app/components/ToastProvider';

type PolicyKind = 'PRIVACY' | 'COOKIE';

const POLICY_LABELS: Record<PolicyKind, string> = {
    PRIVACY: 'ประกาศความเป็นส่วนตัว',
    COOKIE: 'นโยบายคุกกี้',
};

function consentDecisionLabel(decision: string) {
    if (decision === 'ACCEPT_ALL') return 'ยอมรับทั้งหมด';
    if (decision === 'NECESSARY_ONLY') return 'ปฏิเสธส่วนที่ไม่จำเป็น';
    return 'บันทึกการตั้งค่า';
}

export default function LegalPoliciesPanel({ initialData }: { initialData: LegalPolicyAdminData }) {
    const router = useRouter();
    const { success, error } = useToast();
    const [activeKind, setActiveKind] = useState<PolicyKind>('PRIVACY');
    const [drafts, setDrafts] = useState(initialData.drafts);
    const [requiresReconsent, setRequiresReconsent] = useState(true);
    const [isPending, startTransition] = useTransition();
    const draft = drafts[activeKind];
    const currentPolicy = initialData.currentPolicies.find((policy) => policy.kind === activeKind);

    useEffect(() => {
        setDrafts(initialData.drafts);
    }, [initialData.drafts]);

    function updateDraft(field: 'title' | 'content', value: string) {
        setDrafts((current) => ({
            ...current,
            [activeKind]: { ...current[activeKind], [field]: value },
        }));
    }

    function saveDraft() {
        startTransition(async () => {
            try {
                const result = await saveLegalPolicyDraft(activeKind, draft);
                if (result?.error) error(result.error);
                else success('บันทึกฉบับร่างแล้ว');
            } catch {
                error('บันทึกฉบับร่างไม่สำเร็จ กรุณาลองใหม่');
            }
        });
    }

    function publish() {
        startTransition(async () => {
            try {
                const result = await publishLegalPolicy(
                    activeKind,
                    draft,
                    activeKind === 'COOKIE' && requiresReconsent,
                );
                if (result?.error) {
                    error(result.error);
                    return;
                }
                success(`เผยแพร่${POLICY_LABELS[activeKind]}ฉบับที่ ${result.version} แล้ว`);
                router.refresh();
            } catch {
                error('เผยแพร่ไม่สำเร็จ กรุณาลองใหม่');
            }
        });
    }

    return (
        <div className="container py-4" style={{ maxWidth: 1000 }}>
            <h2 className="fw-bold mb-1">
                <i className="bi bi-shield-check me-2 text-primary"></i>ความเป็นส่วนตัวและคุกกี้
            </h2>
            <p className="text-muted small mb-4">
                แก้ไขฉบับร่างและเผยแพร่เป็นเวอร์ชันใหม่ ระบบจะเก็บฉบับเก่าและบันทึกประวัติการเลือกคุกกี้ไว้ตรวจสอบย้อนหลัง
            </p>

            <div className="alert alert-warning small">
                ข้อความตั้งต้นเป็นร่าง กรุณาระบุช่องทางติดต่อและระยะเวลาเก็บข้อมูลของหน่วยงาน
                และให้ผู้รับผิดชอบด้านข้อมูลส่วนบุคคลตรวจทานก่อนเผยแพร่
            </div>

            <div className="btn-group mb-3" role="group" aria-label="เลือกนโยบาย">
                {(['PRIVACY', 'COOKIE'] as const).map((kind) => (
                    <button
                        key={kind}
                        type="button"
                        className={`btn ${activeKind === kind ? 'btn-primary' : 'btn-outline-primary'}`}
                        onClick={() => setActiveKind(kind)}
                    >
                        {POLICY_LABELS[kind]}
                    </button>
                ))}
            </div>

            <section className="card border rounded-3 shadow-sm mb-4">
                <div className="card-body p-3 p-md-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <div>
                            <h3 className="h5 fw-bold mb-1">แก้ไขฉบับร่าง</h3>
                            <div className="small text-muted">
                                ฉบับที่เผยแพร่อยู่: {currentPolicy ? `v${currentPolicy.version}` : 'ยังไม่มี'}
                            </div>
                        </div>
                        <Link className="btn btn-sm btn-outline-secondary" href={activeKind === 'PRIVACY' ? '/privacy' : '/cookies'} target="_blank">
                            ดูหน้าสาธารณะ <i className="bi bi-box-arrow-up-right ms-1"></i>
                        </Link>
                    </div>

                    <label className="form-label fw-semibold" htmlFor="legalPolicyTitle">หัวข้อ</label>
                    <input
                        id="legalPolicyTitle"
                        className="form-control mb-3"
                        maxLength={120}
                        value={draft.title}
                        onChange={(event) => updateDraft('title', event.target.value)}
                    />
                    <label className="form-label fw-semibold" htmlFor="legalPolicyContent">เนื้อหา</label>
                    <textarea
                        id="legalPolicyContent"
                        className="form-control font-monospace"
                        rows={16}
                        maxLength={20000}
                        value={draft.content}
                        onChange={(event) => updateDraft('content', event.target.value)}
                    />
                    <div className="form-text text-end mb-3">{draft.content.length.toLocaleString()}/20,000 ตัวอักษร</div>

                    {activeKind === 'COOKIE' && (
                        <div className="form-check form-switch mb-3">
                            <input
                                id="requireCookieReconsent"
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                checked={requiresReconsent}
                                onChange={(event) => setRequiresReconsent(event.target.checked)}
                            />
                            <label className="form-check-label fw-semibold" htmlFor="requireCookieReconsent">
                                ขอให้ผู้ใช้ยืนยันการตั้งค่าคุกกี้ใหม่เมื่อเผยแพร่
                            </label>
                            <div className="form-text">
                                เปิดเมื่อมีการเปลี่ยนประเภทหรือวัตถุประสงค์การจัดเก็บ ไม่จำเป็นสำหรับการแก้คำผิดเล็กน้อย
                            </div>
                        </div>
                    )}

                    <div className="d-flex flex-wrap justify-content-end gap-2">
                        <button type="button" className="btn btn-outline-primary" disabled={isPending} onClick={saveDraft}>
                            บันทึกฉบับร่าง
                        </button>
                        <button type="button" className="btn btn-primary" disabled={isPending} onClick={publish}>
                            {isPending ? 'กำลังบันทึก...' : 'เผยแพร่เวอร์ชันใหม่'}
                        </button>
                    </div>
                </div>
            </section>

            <section className="card border rounded-3 shadow-sm mb-4">
                <div className="card-body">
                    <h3 className="h5 fw-bold">ประวัติเวอร์ชันนโยบาย</h3>
                    <div className="table-responsive">
                        <table className="table table-sm align-middle mb-0">
                            <thead><tr><th>เอกสาร</th><th>เวอร์ชัน</th><th>สถานะ</th><th>เผยแพร่เมื่อ</th><th>ผู้เผยแพร่</th></tr></thead>
                            <tbody>
                                {initialData.versions.map((version) => (
                                    <tr key={version.id}>
                                        <td>{POLICY_LABELS[version.kind as PolicyKind] || version.kind}</td>
                                        <td>v{version.version}</td>
                                        <td>{version.isCurrent ? <span className="badge text-bg-success">ปัจจุบัน</span> : 'เก่า'}
                                            {version.requiresReconsent && <span className="badge text-bg-warning ms-1">ขอความยินยอมใหม่</span>}
                                        </td>
                                        <td>{new Date(version.publishedAt).toLocaleString('th-TH')}</td>
                                        <td>{version.publishedByName || 'ระบบ'}</td>
                                    </tr>
                                ))}
                                {initialData.versions.length === 0 && <tr><td colSpan={5} className="text-center text-muted">ยังไม่มีประวัติ</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>

            <section className="card border rounded-3 shadow-sm">
                <div className="card-body">
                    <h3 className="h5 fw-bold">ประวัติการตั้งค่าคุกกี้</h3>
                    <p className="small text-muted">แสดง 100 รายการล่าสุด ไม่เก็บ IP หรือข้อมูลอุปกรณ์ในประวัติการยินยอม</p>
                    <div className="table-responsive">
                        <table className="table table-sm align-middle mb-0">
                            <thead><tr><th>เวลา</th><th>สมาชิก</th><th>การเลือก</th><th>พื้นที่จัดเก็บเพิ่มเติม</th><th>นโยบาย</th></tr></thead>
                            <tbody>
                                {initialData.consents.map((consent) => (
                                    <tr key={consent.id}>
                                        <td>{new Date(consent.createdAt).toLocaleString('th-TH')}</td>
                                        <td>{consent.memberName || 'ผู้ใช้ทั่วไป'}</td>
                                        <td>{consentDecisionLabel(consent.decision)}</td>
                                        <td>{consent.functional ? 'ยินยอม' : 'ไม่ยินยอม'}</td>
                                        <td>v{consent.policyVersion}</td>
                                    </tr>
                                ))}
                                {initialData.consents.length === 0 && <tr><td colSpan={5} className="text-center text-muted">ยังไม่มีประวัติการเลือก</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>
        </div>
    );
}
