import type { AnnouncementSettings, PinAnnouncementSettings } from '@/app/admin/actions';

export default function PublicAnnouncementBanner({
    announcement,
    pinAnnouncement,
}: {
    announcement: AnnouncementSettings;
    pinAnnouncement?: PinAnnouncementSettings;
}) {
    const showAnnouncement = announcement.enabled && announcement.message.trim();
    const showPinAnnouncement = pinAnnouncement?.enabled && pinAnnouncement.message.trim();
    if (!showAnnouncement && !showPinAnnouncement) return null;

    return (
        <div className="container pt-3" style={{ maxWidth: '1160px' }}>
            <div className="d-grid gap-2">
                {showAnnouncement && (
                    <section className="alert alert-info d-flex align-items-start gap-3 mb-0" role="status" aria-live="polite">
                        <i className="bi bi-megaphone-fill fs-5 mt-1" aria-hidden="true"></i>
                        <div>
                            <h2 className="h6 fw-bold mb-1">{announcement.title}</h2>
                            <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>{announcement.message}</p>
                        </div>
                    </section>
                )}
                {showPinAnnouncement && (
                    <section className="alert alert-warning d-flex align-items-start gap-3 mb-0" role="status" aria-live="polite">
                        <i className="bi bi-key-fill fs-5 mt-1" aria-hidden="true"></i>
                        <div>
                            <h2 className="h6 fw-bold mb-1">{pinAnnouncement.title}</h2>
                            <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>{pinAnnouncement.message}</p>
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}
