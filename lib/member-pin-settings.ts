import prisma from '@/lib/prisma';

export async function getMemberPinSettings() {
    const setting = await prisma.siteSetting.findUnique({ where: { key: 'member_pin_enabled' } });
    return { enabled: setting?.value !== 'false' };
}
