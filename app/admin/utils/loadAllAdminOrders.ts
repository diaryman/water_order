import { getAdminOrders } from '@/app/admin/actions';

const EXPORT_PAGE_SIZE = 100;

export async function loadAllAdminOrders(roundId?: number) {
    const orders = [];

    for (let page = 1; ; page += 1) {
        const batch = await getAdminOrders(roundId, page, EXPORT_PAGE_SIZE);
        orders.push(...batch);
        if (batch.length < EXPORT_PAGE_SIZE) return orders;
    }
}
