import type { AnnouncementSettings } from '@/app/admin/actions';

export default function PublicAnnouncementBanner({
    announcement,
}: {
    announcement: AnnouncementSettings;
}) {
    if (!announcement.enabled || !announcement.message.trim()) return null;

    return (
        <div className="container pt-3" style={{ maxWidth: '1160px' }}>
            <section className="alert alert-info d-flex align-items-start gap-3 mb-0" role="status" aria-live="polite">
                <i className="bi bi-megaphone-fill fs-5 mt-1" aria-hidden="true"></i>
                <div>
                    <h2 className="h6 fw-bold mb-1">{announcement.title}</h2>
                    <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>{announcement.message}</p>
                </div>
            </section>
        </div>
    );
}
