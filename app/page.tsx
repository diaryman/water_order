import { getSummary, getCurrentRound, getRounds, getPaymentMethods, getPromptPayConfig } from '@/app/actions'
import {
  getTheme,
  getSiteLayout,
  getOrgSettings,
  getAnnouncementSettings,
  getPinAnnouncementSettings,
} from '@/app/admin/actions'
import Link from 'next/link'
import HomeDashboard from '@/app/components/HomeDashboard'
import FrontNav from '@/app/components/FrontNav'
import { AppDockHomeLayout, BentoHomeLayout, PortalHomeLayout, SplitHomeLayout } from '@/app/components/HomeAlternateLayouts'
import SmartHomePanel from '@/app/components/SmartHomePanel'
import PublicAnnouncementBanner from '@/app/components/PublicAnnouncementBanner'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const [round, rounds, theme, siteLayout, org, paymentMethods, promptPay, announcement, pinAnnouncement] = await Promise.all([
    getCurrentRound(),
    getRounds(),
    getTheme(),
    getSiteLayout(),
    getOrgSettings(),
    getPaymentMethods(),
    getPromptPayConfig(),
    getAnnouncementSettings(),
    getPinAnnouncementSettings(),
  ])
  const summary = await getSummary(round?.id)

  if (siteLayout === 'portal') {
    return <PortalHomeLayout theme={theme} siteLayout={siteLayout} round={round} rounds={rounds} summary={summary} org={org} announcement={announcement} pinAnnouncement={pinAnnouncement} />
  }

  if (siteLayout === 'split') {
    return <SplitHomeLayout theme={theme} siteLayout={siteLayout} round={round} rounds={rounds} summary={summary} org={org} announcement={announcement} pinAnnouncement={pinAnnouncement} />
  }

  if (siteLayout === 'bento') {
    return <BentoHomeLayout theme={theme} siteLayout={siteLayout} round={round} rounds={rounds} summary={summary} org={org} announcement={announcement} pinAnnouncement={pinAnnouncement} />
  }

  if (siteLayout === 'app-dock') {
    return <AppDockHomeLayout theme={theme} siteLayout={siteLayout} round={round} rounds={rounds} summary={summary} org={org} announcement={announcement} pinAnnouncement={pinAnnouncement} />
  }

  const paymentCard = (
    <section className="app-panel p-3 p-md-4 mb-3" aria-label="ช่องทางชำระเงินและจุดรับน้ำ">
      <h2 className="h6 fw-bold mb-3" style={{ color: 'var(--w-ink)' }}>
        ข้อมูลการชำระเงินและรับสินค้า
      </h2>

      <div className="d-flex flex-column gap-2" style={{ fontSize: '0.82rem' }}>
        <div className="p-2 rounded-2" style={{ background: 'var(--w-surface-subtle)', border: '1px solid var(--w-border)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--w-ink-muted)' }}>พร้อมเพย์ (PromptPay QR)</div>
          <div className="fw-semibold" style={{ color: 'var(--w-ink)' }}>{promptPay.accountName}</div>
          <div className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--w-ink-secondary)' }}>{promptPay.promptpayId}</div>
        </div>

        {paymentMethods.map((m) => (
          <div key={m.id} className="p-2 rounded-2" style={{ background: 'var(--w-surface-subtle)', border: '1px solid var(--w-border)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--w-ink-muted)' }}>{m.bankName}</div>
            <div className="fw-semibold tabular-nums" style={{ color: 'var(--w-ink)' }}>{m.accountNumber}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--w-ink-secondary)' }}>{m.accountName}</div>
          </div>
        ))}

        <div className="pt-2 mt-1" style={{ borderTop: '1px solid var(--w-border)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--w-ink-muted)' }}>จุดรับสินค้า</div>
          <div className="fw-medium" style={{ color: 'var(--w-ink)' }}>{org.pickupLocation}</div>
          {org.pickupNote && (
            <div style={{ fontSize: '0.75rem', color: 'var(--w-ink-muted)', marginTop: '2px' }}>{org.pickupNote}</div>
          )}
        </div>
      </div>
    </section>
  )

  return (
    <div data-theme={theme} data-layout={siteLayout} className="app-shell">
      <FrontNav isOpen={!!round?.isAcceptingOrders} orgName={org.orgName} />
      <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />

      <main className="container py-4 py-md-5" style={{ maxWidth: '1160px' }}>
        {/* Open Typographic Page Header */}
        <header className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 pb-4 mb-4" style={{ borderBottom: '1px solid var(--w-border)' }}>
          <div>
            <div className="d-flex align-items-center gap-2 flex-wrap mb-2" style={{ fontSize: '0.78rem' }}>
              <span
                className="d-inline-flex align-items-center gap-1 fw-semibold"
                style={{ color: round?.isAcceptingOrders ? '#15803d' : 'var(--w-ink-muted)' }}
              >
                <span
                  className="app-status-dot"
                  style={{ background: round?.isAcceptingOrders ? '#16a34a' : '#9ca3af' }}
                ></span>
                {round?.isAcceptingOrders ? 'กำลังเปิดรับออเดอร์' : 'ปิดรับออเดอร์'}
              </span>
              <span style={{ color: 'var(--w-border-strong)' }}>|</span>
              <span style={{ color: 'var(--w-ink-muted)' }}>
                {org.orgName}{org.orgSubtitle ? ` · ${org.orgSubtitle}` : ''}
              </span>
            </div>

            <h1 style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.15rem)', fontWeight: 700, color: 'var(--w-ink)', marginBottom: '4px', lineHeight: 1.2 }}>
              {round ? round.roundName : 'ระบบสั่งซื้อน้ำดื่มสวัสดิการ'}
            </h1>

            <p className="mb-0" style={{ fontSize: '0.86rem', color: 'var(--w-ink-muted)' }}>
              {round?.endDate && round.isAcceptingOrders
                ? `ปิดรับออเดอร์วันที่ ${new Date(round.endDate).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })} น.`
                : 'เลือกน้ำดื่ม ชำระเงินผ่านพร้อมเพย์ และตรวจสอบสถานะออเดอร์ได้ในที่เดียว'}
            </p>
          </div>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            {round?.isAcceptingOrders ? (
              <Link href="/order" className="app-btn-ink">
                สั่งซื้อน้ำดื่ม <i className="bi bi-arrow-right"></i>
              </Link>
            ) : (
              <span className="app-btn-outline" style={{ opacity: 0.55, cursor: 'not-allowed' }}>
                <i className="bi bi-lock"></i> ปิดรับออเดอร์
              </span>
            )}
            <Link href="/my-orders" className="app-btn-outline">
              ตรวจสอบออเดอร์
            </Link>
          </div>
        </header>

        <section className="app-panel p-3 p-md-4 mb-4" aria-labelledby="quick-start-title">
          <div className="d-flex flex-column flex-md-row justify-content-between gap-3 align-items-md-center">
            <div>
              <div className="text-uppercase fw-semibold" style={{ fontSize: '0.68rem', letterSpacing: '0.08em', color: 'var(--w-accent)' }}>เริ่มต้นใน 3 ขั้นตอน</div>
              <h2 id="quick-start-title" className="h6 fw-bold mb-1 mt-1" style={{ color: 'var(--w-ink)' }}>สั่งน้ำดื่มได้ในไม่กี่นาที</h2>
              <p className="mb-0" style={{ fontSize: '0.8rem', color: 'var(--w-ink-muted)' }}>เลือกสินค้า ชำระผ่าน QR และติดตามผลการตรวจสอบสลิปได้จากหน้าออเดอร์</p>
            </div>
            <div className="d-flex flex-wrap gap-2" aria-label="ขั้นตอนการสั่งซื้อ">
              {['เลือกสินค้า', 'สแกน QR ชำระเงิน', 'แนบสลิป'].map((step, index) => (
                <span key={step} className="d-inline-flex align-items-center gap-2 px-2 py-1 rounded-2" style={{ fontSize: '0.76rem', color: 'var(--w-ink-secondary)', background: 'var(--w-surface-subtle)', border: '1px solid var(--w-border)' }}>
                  <span className="fw-bold" style={{ color: 'var(--w-accent)' }}>{index + 1}</span>{step}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Asymmetric 8/4 Workspace */}
        <HomeDashboard
          initialSummary={summary}
          rounds={rounds}
          defaultRoundId={round ? round.id : (rounds.length > 0 ? rounds[0].id : 0)}
          theme={theme}
          splitLayout={true}
          rightRailTop={<SmartHomePanel round={round} />}
          rightRailMiddle={paymentCard}
        />

        {/* Minimal Footer */}
        <footer className="mt-5 pt-3 d-flex justify-content-between align-items-center flex-wrap gap-2" style={{ borderTop: '1px solid var(--w-border)', fontSize: '0.78rem', color: 'var(--w-ink-muted)' }}>
          <span>{org.orgName}{org.orgSubtitle ? ` · ${org.orgSubtitle}` : ''}</span>
          <Link href="/admin/login" style={{ color: 'var(--w-ink-muted)', textDecoration: 'none' }}>
            <i className="bi bi-shield-lock me-1"></i>ผู้ดูแลระบบ
          </Link>
        </footer>
      </main>
    </div>
  )
}
