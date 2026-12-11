import { getPublishedPolicy } from '@/lib/privacy-policies';

export const dynamic = 'force-dynamic';

export default async function PrivacyPolicyPage() {
    const policy = await getPublishedPolicy('PRIVACY');

    return (
        <main className="container py-4 py-md-5" style={{ maxWidth: 900 }}>
            <article className="card border-0 shadow-sm rounded-4 p-3 p-md-5">
                <div className="small text-muted mb-2">ฉบับที่ {policy.version} · ปรับปรุงล่าสุด {policy.publishedAt.toLocaleDateString('th-TH')}</div>
                <h1 className="h3 fw-bold mb-4">{policy.title}</h1>
                <div className="lh-lg" style={{ whiteSpace: 'pre-wrap' }}>{policy.content}</div>
            </article>
        </main>
    );
}
