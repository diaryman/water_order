import assert from 'node:assert/strict';
import test from 'node:test';
import { canTransitionOrderStatus, getAllowedOrderStatuses } from './order-status-policy';

test('allows only forward order progress and cancellation from open states', () => {
    assert.equal(canTransitionOrderStatus('PENDING', 'SLIP_REVIEW'), true);
    assert.equal(canTransitionOrderStatus('PENDING', 'PAID'), true);
    assert.equal(canTransitionOrderStatus('SLIP_REVIEW', 'CANCELLED'), true);
    assert.equal(canTransitionOrderStatus('PAID', 'COMPLETED'), true);
});

test('rejects reopening terminal orders and skipping required fulfillment steps', () => {
    assert.equal(canTransitionOrderStatus('COMPLETED', 'PAID'), false);
    assert.equal(canTransitionOrderStatus('CANCELLED', 'PENDING'), false);
    assert.equal(canTransitionOrderStatus('PENDING', 'COMPLETED'), false);
    assert.equal(canTransitionOrderStatus('UNKNOWN', 'PAID'), false);
});

test('returns no available actions for terminal or unknown statuses', () => {
    assert.deepEqual(getAllowedOrderStatuses('COMPLETED'), []);
    assert.deepEqual(getAllowedOrderStatuses('UNKNOWN'), []);
});
