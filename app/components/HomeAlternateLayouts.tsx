import type { OrderRound } from '@prisma/client';
import Link from 'next/link';
import FrontNav from './FrontNav';
import HomeDashboard from './HomeDashboard';
import SmartHomePanel from './SmartHomePanel';
import PublicAnnouncementBanner from './PublicAnnouncementBanner';

type Summary = {
  orderCount: number;
  activeOrderCount: number;
  pendingOrdersCount: number;
  slipReviewOrdersCount: number;
  paidOrdersCount: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  totalUnpaid: number;
  totalPaid: number;
  totalSmall: number;
  totalLarge: number;
  totalPrice: number;
  orders: {
    id: number;
    status: string;
    createdAt: Date;
    member: { name: string; groupName: string };
    items: { quantity: number; product: { name: string; type: string } }[];
  }[];
  topBuyers: {
    memberId: number;
    name: string;
    groupName: string;
    totalQuantity: number;
    orderCount: number;
  }[];
};

import type { AnnouncementSettings, OrgSettings, PinAnnouncementSettings } from '@/app/admin/actions';

type HomeLayoutProps = {
  theme: string;
  siteLayout: string;
  round: OrderRound | null;
  rounds: OrderRound[];
  summary: Summary;
  org?: OrgSettings;
  announcement: AnnouncementSettings;
  pinAnnouncement: PinAnnouncementSettings;
};

const defaultRoundId = (round: OrderRound | null, rounds: OrderRound[]) => round?.id || rounds[0]?.id || 0;
const activeOrderCount = (summary: Summary) => summary.activeOrderCount;

function StatusPill({ round }: { round: OrderRound | null }) {
  return (
    <div className={`alt-status-pill ${round?.isAcceptingOrders ? 'is-open' : ''}`}>
      <span className="alt-status-dot"></span>
      {round ? `${round.roundName} · ${round.isAcceptingOrders ? 'กำลังเปิดรับออเดอร์' : 'ปิดรับออเดอร์แล้ว'}` : 'ขณะนี้ยังไม่มีการเปิดรอบสั่งซื้อ'}
    </div>
  );
}

function AdminFooter() {
  return (
    <div className="alt-admin-footer">
      <Link href="/admin/login"><i className="bi bi-shield-lock me-1"></i>ผู้ดูแลระบบ</Link>
    </div>
  );
}

export function PortalHomeLayout({ theme, siteLayout, round, rounds, summary, org, announcement, pinAnnouncement }: HomeLayoutProps) {
  const open = Boolean(round?.isAcceptingOrders);
  const orgName = org?.orgName || 'สวัสดิการสำนักวิทยาการสารสนเทศ';
  const orgSubtitle = org?.orgSubtitle || 'สำนักงานศาลปกครอง';
  return (
    <div data-theme={theme} data-layout={siteLayout} className="theme-page home-template-portal">
      <FrontNav isOpen={open} orgName={orgName} />
      <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />
      <main className="container py-4 py-lg-5">
        <div className="portal-heading mb-4">
          <div>
            <span className="portal-kicker">{orgName}</span>
            <h1>ระบบสั่งน้ำดื่ม</h1>
            <p>{orgName}{orgSubtitle ? ` · ${orgSubtitle}` : ''}</p>
          </div>
          <StatusPill round={round} />
        </div>

        <div className="mb-4"><SmartHomePanel round={round} /></div>

        <div className="row g-4 align-items-stretch">
          <div className="col-lg-4">
            <aside className="portal-command h-100">
              <div className="portal-drop"><i className="bi bi-droplet-half"></i></div>
              <p className="portal-command-label">ระบบสั่งน้ำดื่ม</p>
              <h2>สั่งน้ำดื่ม</h2>
              <div className="d-grid gap-2 mt-4">
                {open ? (
                  <Link href="/order" className="portal-action primary"><i className="bi bi-cart-plus"></i><span><strong>สั่งน้ำดื่ม</strong><small>สั่งซื้อสินค้า</small></span><i className="bi bi-arrow-right ms-auto"></i></Link>
                ) : (
                  <span className="portal-action disabled"><i className="bi bi-lock"></i><span><strong>สั่งน้ำดื่ม</strong><small>ปิดรับออเดอร์</small></span></span>
                )}
                <Link href="/my-orders" className="portal-action"><i className="bi bi-receipt"></i><span><strong>ออเดอร์ของฉัน</strong><small>ตรวจสอบสถานะ</small></span><i className="bi bi-arrow-right ms-auto"></i></Link>
              </div>
              <div className="portal-round-note mt-auto">
                <i className="bi bi-calendar3"></i>
                <div><small>{round?.isAcceptingOrders ? 'กำลังเปิดรับออเดอร์' : 'ปิดรับออเดอร์แล้ว'}</small><strong>{round?.roundName || 'ขณะนี้ยังไม่มีการเปิดรอบสั่งซื้อ'}</strong></div>
              </div>
            </aside>
          </div>

          <div className="col-lg-8">
            <section className="portal-workspace h-100">
              <div className="portal-stats-grid">
                <div className="portal-stat"><span><i className="bi bi-droplet"></i></span><small>น้ำแพ็คเล็ก (แพ็ค)</small><strong>{summary.totalSmall}</strong><em>แพ็ค</em></div>
                <div className="portal-stat"><span><i className="bi bi-box-seam"></i></span><small>น้ำแพ็คใหญ่ (แพ็ค)</small><strong>{summary.totalLarge}</strong><em>แพ็ค</em></div>
                <div className="portal-stat featured"><span><i className="bi bi-wallet2"></i></span><small>ยอดเงินรวมทั้งหมด</small><strong>฿{summary.totalPrice.toLocaleString()}</strong><em>{activeOrderCount(summary)} ออเดอร์</em></div>
              </div>
              <div className="portal-latest mt-4">
                <HomeDashboard initialSummary={summary} rounds={rounds} defaultRoundId={defaultRoundId(round, rounds)} showStats={false} />
              </div>
            </section>
          </div>
        </div>
        <AdminFooter />
      </main>
    </div>
  );
}

export function SplitHomeLayout({ theme, siteLayout, round, rounds, summary, announcement, pinAnnouncement }: HomeLayoutProps) {
  const open = Boolean(round?.isAcceptingOrders);
  return (
    <div data-theme={theme} data-layout={siteLayout} className="theme-page home-template-split">
      <FrontNav isOpen={open} />
      <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />
      <section className="split-home-hero">
        <div className="container">
          <div className="row g-5 align-items-center">
            <div className="col-lg-7">
              <StatusPill round={round} />
              <div className="split-eyebrow mt-4">สวัสดิการสำนักวิทยาการสารสนเทศ · สำนักงานศาลปกครอง</div>
              <h1>ระบบ<br /><span>สั่งน้ำดื่ม</span></h1>
              <p>สวัสดิการสำนักวิทยาการสารสนเทศ · สำนักงานศาลปกครอง</p>
              <div className="d-flex gap-3 flex-wrap mt-4">
                {open ? <Link href="/order" className="split-primary">สั่งซื้อน้ำดื่ม <i className="bi bi-arrow-up-right"></i></Link> : <span className="split-disabled"><i className="bi bi-lock me-2"></i>ปิดรับออเดอร์</span>}
                <Link href="/my-orders" className="split-secondary">ตรวจสอบออเดอร์</Link>
              </div>
            </div>
            <div className="col-lg-5">
              <div className="split-summary-card">
                <div className="split-summary-head"><span>สรุปยอด</span><strong>{round?.roundName || 'ขณะนี้ยังไม่มีการเปิดรอบสั่งซื้อ'}</strong></div>
                <div className="split-metric"><span><i className="bi bi-droplet"></i> น้ำแพ็คเล็ก (แพ็ค)</span><strong>{summary.totalSmall} <small>แพ็ค</small></strong></div>
                <div className="split-metric"><span><i className="bi bi-bucket"></i> น้ำแพ็คใหญ่ (แพ็ค)</span><strong>{summary.totalLarge} <small>แพ็ค</small></strong></div>
                <div className="split-total"><span>ยอดเงินรวมทั้งหมด</span><strong>฿{summary.totalPrice.toLocaleString()}</strong><small>{summary.orderCount} ออเดอร์</small></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="container split-home-main py-5">
        <div className="mb-5"><SmartHomePanel round={round} /></div>
        <div className="split-service-row mb-5">
          {[['01', 'สั่งน้ำดื่ม', open ? 'สั่งซื้อสินค้า' : 'ปิดรับออเดอร์'], ['02', 'ออเดอร์ของฉัน', 'ตรวจสอบสถานะ'], ['03', 'โอนชำระเงิน', 'แนบสลิปขณะสั่ง'], ['04', 'รับของ', 'ตามรอบที่กำหนด']].map(item => (
            <div key={item[0]} className="split-service"><span>{item[0]}</span><div><strong>{item[1]}</strong><small>{item[2]}</small></div></div>
          ))}
        </div>
        <HomeDashboard initialSummary={summary} rounds={rounds} defaultRoundId={defaultRoundId(round, rounds)} showStats={false} />
        <AdminFooter />
      </main>
    </div>
  );
}

export function BentoHomeLayout({ theme, siteLayout, round, rounds, summary, announcement, pinAnnouncement }: HomeLayoutProps) {
  const open = Boolean(round?.isAcceptingOrders);
  return (
    <div data-theme={theme} data-layout={siteLayout} className="theme-page home-template-bento">
      <FrontNav isOpen={open} />
      <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />
      <main className="container bento-home-main py-4 py-lg-5">
        <header className="bento-page-head">
          <div>
            <span>สวัสดิการสำนักวิทยาการสารสนเทศ</span>
            <h1>ระบบสั่งน้ำดื่ม</h1>
            <p>สวัสดิการสำนักวิทยาการสารสนเทศ · สำนักงานศาลปกครอง</p>
          </div>
          <StatusPill round={round} />
        </header>

        <section className="bento-grid" aria-label="ภาพรวมระบบสั่งน้ำดื่ม">
          <article className="bento-tile bento-action-tile">
            <div className="bento-water-mark" aria-hidden="true"><i className="bi bi-droplet-half"></i></div>
            <span className="bento-kicker">บริการสวัสดิการ</span>
            <h2>สั่งน้ำดื่ม<br />ได้ง่ายกว่าเดิม</h2>
            <p>{open ? 'เลือกรายการ แนบสลิป และติดตามสถานะได้ในที่เดียว' : 'ขณะนี้ปิดรับออเดอร์ กรุณาตรวจสอบรอบถัดไป'}</p>
            <div className="bento-actions">
              {open ? <Link href="/order" className="bento-primary"><i className="bi bi-cart-plus"></i>สั่งซื้อน้ำดื่ม</Link> : <span className="bento-disabled"><i className="bi bi-lock"></i>ปิดรับออเดอร์</span>}
              <Link href="/my-orders" className="bento-secondary">ตรวจสอบออเดอร์ <i className="bi bi-arrow-up-right"></i></Link>
            </div>
          </article>

          <article className={`bento-tile bento-round-tile ${open ? 'is-open' : ''}`}>
            <div className="bento-tile-icon"><i className="bi bi-calendar3"></i></div>
            <small>รอบปัจจุบัน</small>
            <h3>{round?.roundName || 'ขณะนี้ยังไม่มีการเปิดรอบสั่งซื้อ'}</h3>
            <span>{open ? <><i className="live-dot"></i> กำลังเปิดรับออเดอร์</> : 'ปิดรับออเดอร์แล้ว'}</span>
          </article>

          <article className="bento-tile bento-metric-tile metric-small">
            <span><i className="bi bi-droplet"></i></span><div><small>น้ำแพ็คเล็ก (แพ็ค)</small><strong>{summary.totalSmall}</strong><em>แพ็ค</em></div>
          </article>
          <article className="bento-tile bento-metric-tile metric-large">
            <span><i className="bi bi-box-seam"></i></span><div><small>น้ำแพ็คใหญ่ (แพ็ค)</small><strong>{summary.totalLarge}</strong><em>แพ็ค</em></div>
          </article>
          <article className="bento-tile bento-money-tile">
            <div className="bento-tile-icon"><i className="bi bi-wallet2"></i></div>
            <small>ยอดเงินรวมทั้งหมด</small><strong>฿{summary.totalPrice.toLocaleString()}</strong><span>{summary.orderCount} ออเดอร์</span>
          </article>

          <div className="bento-smart" id="current-order"><SmartHomePanel round={round} /></div>

          <nav className="bento-services" aria-label="บริการด่วน">
            {[
              [open ? '/order' : '', 'bi-cart-plus', 'สั่งน้ำดื่ม', open ? 'สั่งซื้อสินค้า' : 'ปิดรับออเดอร์'],
              ['/my-orders', 'bi-receipt', 'ออเดอร์ของฉัน', 'ตรวจสอบสถานะ'],
              ['', 'bi-credit-card', 'โอนชำระเงิน', 'แนบสลิปขณะสั่ง'],
              ['#current-order', 'bi-box-seam', 'รับของ', 'ตามรอบที่กำหนด'],
            ].map(([href, icon, label, sub]) => href ? (
              <Link key={label} href={href} className="bento-service"><i className={`bi ${icon}`}></i><span><strong>{label}</strong><small>{sub}</small></span><i className="bi bi-arrow-right ms-auto"></i></Link>
            ) : (
              <div key={label} className="bento-service is-static"><i className={`bi ${icon}`}></i><span><strong>{label}</strong><small>{sub}</small></span></div>
            ))}
          </nav>

          <section className="bento-latest">
            <HomeDashboard initialSummary={summary} rounds={rounds} defaultRoundId={defaultRoundId(round, rounds)} showStats={false} />
          </section>
        </section>
        <AdminFooter />
      </main>
    </div>
  );
}

export function AppDockHomeLayout({ theme, siteLayout, round, rounds, summary, announcement, pinAnnouncement }: HomeLayoutProps) {
  const open = Boolean(round?.isAcceptingOrders);
  return (
    <div data-theme={theme} data-layout={siteLayout} className="theme-page home-template-dock">
      <header className="dock-topbar">
        <div className="container dock-topbar-inner">
          <Link href="/" className="dock-brand" aria-label="หน้าหลักระบบสั่งน้ำดื่ม"><span><i className="bi bi-droplet-half"></i></span><div><strong>ระบบสั่งน้ำดื่ม</strong><small>สำนักวิทยาการสารสนเทศ</small></div></Link>
          <StatusPill round={round} />
        </div>
      </header>
      <PublicAnnouncementBanner announcement={announcement} pinAnnouncement={pinAnnouncement} />

      <main className="container dock-main">
        <section className="dock-welcome">
          <div className="dock-welcome-copy">
            <span className="dock-eyebrow">สวัสดิการสำนักวิทยาการสารสนเทศ</span>
            <h1>ระบบสั่งน้ำดื่ม</h1>
            <p>สวัสดิการสำนักวิทยาการสารสนเทศ · สำนักงานศาลปกครอง</p>
            <div className="dock-welcome-actions">
              {open ? <Link href="/order" className="dock-primary"><i className="bi bi-cart-plus"></i> สั่งซื้อน้ำดื่ม</Link> : <span className="dock-disabled"><i className="bi bi-lock"></i> ปิดรับออเดอร์</span>}
              <Link href="/my-orders" className="dock-ghost"><i className="bi bi-receipt"></i> ตรวจสอบออเดอร์</Link>
            </div>
          </div>
          <div className="dock-orbit" aria-hidden="true"><span><i className="bi bi-droplet"></i></span><i className="bi bi-stars"></i></div>
        </section>

        <section className="dock-snapshot" aria-label="สรุปยอดปัจจุบัน">
          <article><span className="dock-snapshot-icon"><i className="bi bi-droplet"></i></span><div><small>น้ำแพ็คเล็ก (แพ็ค)</small><strong>{summary.totalSmall} <em>แพ็ค</em></strong></div></article>
          <article><span className="dock-snapshot-icon"><i className="bi bi-box-seam"></i></span><div><small>น้ำแพ็คใหญ่ (แพ็ค)</small><strong>{summary.totalLarge} <em>แพ็ค</em></strong></div></article>
          <article><span className="dock-snapshot-icon"><i className="bi bi-wallet2"></i></span><div><small>ยอดเงินรวมทั้งหมด</small><strong>฿{summary.totalPrice.toLocaleString()}</strong></div><span className="dock-order-count">{summary.orderCount} ออเดอร์</span></article>
        </section>

        <section id="dock-current-order" className="dock-section">
          <div className="dock-section-head"><div><span>สำหรับคุณ</span><h2>ออเดอร์และทางลัด</h2></div><Link href="/my-orders">ดูทั้งหมด <i className="bi bi-arrow-right"></i></Link></div>
          <SmartHomePanel round={round} />
        </section>

        <section className="dock-section dock-quick-section">
          <div className="dock-section-head"><div><span>บริการ</span><h2>ทำรายการได้ทันที</h2></div></div>
          <div className="dock-quick-grid">
            {[
              [open ? '/order' : '', 'bi-cart-plus', 'สั่งน้ำดื่ม', open ? 'สั่งซื้อสินค้า' : 'ปิดรับออเดอร์'],
              ['/my-orders', 'bi-receipt', 'ออเดอร์ของฉัน', 'ตรวจสอบสถานะ'],
              ['', 'bi-credit-card', 'โอนชำระเงิน', 'แนบสลิปขณะสั่ง'],
              ['#dock-current-order', 'bi-box-seam', 'รับของ', 'ตามรอบที่กำหนด'],
            ].map(([href, icon, label, sub]) => href ? (
              <Link key={label} href={href} className="dock-quick-card"><i className={`bi ${icon}`}></i><span><strong>{label}</strong><small>{sub}</small></span></Link>
            ) : (
              <div key={label} className="dock-quick-card is-static"><i className={`bi ${icon}`}></i><span><strong>{label}</strong><small>{sub}</small></span></div>
            ))}
          </div>
        </section>

        <section className="dock-section dock-feed">
          <div className="dock-section-head"><div><span>ภาพรวม</span><h2>รายการสั่งซื้อล่าสุด</h2></div></div>
          <HomeDashboard initialSummary={summary} rounds={rounds} defaultRoundId={defaultRoundId(round, rounds)} showStats={false} />
        </section>
        <AdminFooter />
      </main>

      <nav className="dock-navigation" aria-label="เมนูหลัก">
        <Link href="/" className="active"><i className="bi bi-house-door-fill"></i><span>หน้าหลัก</span></Link>
        {open ? <Link href="/order" className="dock-nav-order"><i className="bi bi-plus-lg"></i><span>สั่งซื้อ</span></Link> : <span className="dock-nav-order disabled"><i className="bi bi-lock"></i><span>ปิดรับ</span></span>}
        <Link href="/my-orders"><i className="bi bi-receipt"></i><span>ออเดอร์</span></Link>
        <Link href="#dock-current-order"><i className="bi bi-person"></i><span>ของฉัน</span></Link>
      </nav>
    </div>
  );
}
