export const ORDER_STATUSES = [
    'PENDING',
    'SLIP_REVIEW',
    'PAID',
    'COMPLETED',
    'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
    PENDING: ['SLIP_REVIEW', 'PAID', 'CANCELLED'],
    SLIP_REVIEW: ['PENDING', 'PAID', 'CANCELLED'],
    PAID: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: [],
};

export function getAllowedOrderStatuses(status: string): OrderStatus[] {
    if (!ORDER_STATUSES.includes(status as OrderStatus)) return [];
    return [...ALLOWED_TRANSITIONS[status as OrderStatus]];
}

export function canTransitionOrderStatus(from: string, to: string): boolean {
    return getAllowedOrderStatuses(from).includes(to as OrderStatus);
}
