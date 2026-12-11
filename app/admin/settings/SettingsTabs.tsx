'use client';

import { useState } from 'react';
import PromptPaySettingsForm from './PromptPaySettings';
import AiSettingsForm from './AiSettings';
import ThemePicker from './ThemePicker';
import LayoutPicker from './LayoutPicker';
import OrgSettingsForm from './OrgSettingsForm';
import AdminAccountsPanel from './AdminAccountsPanel';
import DatabaseBackupPanel from './DatabaseBackupPanel';
import AnnouncementSettingsForm from './AnnouncementSettingsForm';
import PinAnnouncementSettingsForm from './PinAnnouncementSettingsForm';
import LegalPoliciesPanel from './LegalPoliciesPanel';
import type {
    AdminAiSettings,
    AnnouncementSettings,
    LegalPolicyAdminData,
    PinAnnouncementSettings,
    OrgSettings,
} from '@/app/admin/actions';

type TabKey = 'payment' | 'ai' | 'org' | 'announcement' | 'privacy' | 'admins' | 'appearance' | 'backup';

const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'payment', label: 'บัญชีรับเงิน PromptPay', icon: 'bi-qr-code-scan' },
    { key: 'ai', label: 'ระบบ AI ตรวจสลิป', icon: 'bi-cpu' },
    { key: 'org', label: 'ข้อมูลองค์กร/จุดรับ', icon: 'bi-building' },
    { key: 'announcement', label: 'ประกาศหน้าเว็บ', icon: 'bi-megaphone' },
    { key: 'privacy', label: 'ความเป็นส่วนตัว/คุกกี้', icon: 'bi-shield-check' },
    { key: 'admins', label: 'ผู้ดูแลระบบ', icon: 'bi-shield-lock' },
    { key: 'appearance', label: 'ธีมและเลย์เอาต์', icon: 'bi-palette' },
    { key: 'backup', label: 'สำรองข้อมูล', icon: 'bi-database-down' },
];

export default function SettingsTabs({
    currentTheme,
    currentLayout,
    aiSettings,
    promptpaySettings,
    orgSettings,
    announcementSettings,
    pinAnnouncementSettings,
    legalPolicyData,
    adminAccounts,
    currentAdminId,
}: {
    currentTheme: string;
    currentLayout: string;
    aiSettings: AdminAiSettings;
    promptpaySettings: { promptpayId: string; accountName: string };
    orgSettings: OrgSettings;
    announcementSettings: AnnouncementSettings;
    pinAnnouncementSettings: PinAnnouncementSettings;
    legalPolicyData: LegalPolicyAdminData;
    adminAccounts: { id: number; username: string; createdAt: Date | string }[];
    currentAdminId: number | null;
}) {
    const [activeTab, setActiveTab] = useState<TabKey>('payment');

    return (
        <div className="container-fluid px-3 px-lg-4 py-4" style={{ maxWidth: '1160px' }}>
            <div className="mb-4">
                <h1 className="h3 fw-bold mb-1">ตั้งค่าระบบ</h1>
                <p className="text-muted small mb-0">จัดการบัญชีรับเงิน AI ตรวจสลิป ข้อมูลหน่วยงาน สิทธิ์ผู้ดูแล และการสำรองข้อมูล</p>
            </div>

            <ul className="nav nav-pills gap-2 mb-4 flex-wrap">
                {TABS.map(tab => (
                    <li key={tab.key} className="nav-item">
                        <button
                            type="button"
                            onClick={() => setActiveTab(tab.key)}
                            className={`nav-link d-inline-flex align-items-center gap-2 ${activeTab === tab.key ? 'active' : 'bg-white border text-dark'}`}
                        >
                            <i className={`bi ${tab.icon}`}></i>
                            <span>{tab.label}</span>
                        </button>
                    </li>
                ))}
            </ul>

            <div className="bg-white border rounded-3 shadow-sm p-2">
                {activeTab === 'payment' && <PromptPaySettingsForm current={promptpaySettings} />}
                {activeTab === 'ai' && <AiSettingsForm current={aiSettings} />}
                {activeTab === 'org' && <OrgSettingsForm current={orgSettings} />}
                {activeTab === 'announcement' && (
                    <>
                        <AnnouncementSettingsForm current={announcementSettings} />
                        <hr className="my-2" />
                        <PinAnnouncementSettingsForm current={pinAnnouncementSettings} />
                    </>
                )}
                {activeTab === 'privacy' && <LegalPoliciesPanel initialData={legalPolicyData} />}
                {activeTab === 'admins' && <AdminAccountsPanel initialAdmins={adminAccounts} currentAdminId={currentAdminId} />}
                {activeTab === 'appearance' && (
                    <>
                        <ThemePicker currentTheme={currentTheme} />
                        <hr className="my-2" />
                        <LayoutPicker currentLayout={currentLayout} />
                    </>
                )}
                {activeTab === 'backup' && <DatabaseBackupPanel />}
            </div>
        </div>
    );
}
