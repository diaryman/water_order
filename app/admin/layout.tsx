import { getSessionAdmin } from '@/lib/auth';
import prisma from '@/lib/prisma';
import AdminShellClient from './components/AdminShellClient';
import { getTheme } from './actions';
import { Prompt } from 'next/font/google';

const prompt = Prompt({
    weight: ['300', '400', '500', '700'],
    subsets: ['latin', 'thai'],
    variable: '--font-prompt',
});

export default async function AdminLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const [session, theme] = await Promise.all([getSessionAdmin(), getTheme()]);
    let pendingOrderCount = 0;
    if (session) {
        pendingOrderCount = await prisma.order.count({
            where: { status: { in: ['PENDING', 'SLIP_REVIEW'] } },
        });
    }

    return (
        <div
            data-theme={theme}
            className={`${prompt.variable} font-sans min-vh-100 admin-shell`}
        >
            <AdminShellClient
                adminId={session?.id ?? null}
                adminUsername={session?.username ?? null}
                pendingOrderCount={pendingOrderCount}
            >
                {children}
            </AdminShellClient>
        </div>
    );
}
