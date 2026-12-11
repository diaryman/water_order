import assert from 'node:assert/strict';
import test from 'node:test';
import {
    isCurrentMemberSession,
    isValidMemberPin,
    isValidMemberSetupCode,
} from './member-auth-policy';

test('member PIN accepts six ASCII digits, including leading zeroes', () => {
    assert.equal(isValidMemberPin('001234'), true);
    assert.equal(isValidMemberPin('12345'), false);
    assert.equal(isValidMemberPin('1234567'), false);
    assert.equal(isValidMemberPin('１２３４５６'), false);
});

test('member setup code must contain eight ASCII digits', () => {
    assert.equal(isValidMemberSetupCode('00123456'), true);
    assert.equal(isValidMemberSetupCode('1234567'), false);
    assert.equal(isValidMemberSetupCode('123456789'), false);
});

test('member session is invalidated when its PIN changes', () => {
    const changedAt = new Date('2026-12-07T10:00:00.000Z');
    const member = { id: 12, pinHash: 'hash', pinChangedAt: changedAt, pinMustChange: false };

    assert.equal(isCurrentMemberSession({
        type: 'member',
        id: 12,
        pinChangedAt: changedAt.getTime(),
    }, member), true);
    assert.equal(isCurrentMemberSession({
        type: 'admin',
        id: 12,
        pinChangedAt: changedAt.getTime(),
    }, member), false);
    assert.equal(isCurrentMemberSession({
        type: 'member',
        id: 12,
        pinChangedAt: changedAt.getTime() - 1,
    }, member), false);
    assert.equal(isCurrentMemberSession({
        type: 'member',
        id: 12,
        pinChangedAt: changedAt.getTime(),
    }, { ...member, pinMustChange: true }), false);
});

test('member reset invalidates the session until a new PIN is set', () => {
    const changedAt = new Date('2026-12-07T10:00:00.000Z');
    const payload = { type: 'member', id: 12, pinChangedAt: changedAt.getTime() };

    assert.equal(isCurrentMemberSession(payload, {
        id: 12,
        pinHash: null,
        pinChangedAt: null,
        pinMustChange: true,
    }), false);
});


test('PIN-free sessions work only while PIN is disabled', () => {
    const member = { id: 12, pinHash: null, pinChangedAt: null, pinMustChange: true };
    const payload = { type: 'member', id: 12, withoutPin: true, pinChangedAt: 0 };
    assert.equal(isCurrentMemberSession(payload, member, false), true);
    assert.equal(isCurrentMemberSession(payload, member, true), false);
    assert.equal(isCurrentMemberSession(payload, member), false);
    assert.equal(isCurrentMemberSession({ ...payload, type: 'admin' }, member, false), false);
    assert.equal(isCurrentMemberSession({ ...payload, id: 13 }, member, false), false);
});

test('disabling PIN does not accept stale PIN-authenticated sessions', () => {
    const member = { id: 12, pinHash: 'hash', pinChangedAt: new Date(1000), pinMustChange: false };
    assert.equal(isCurrentMemberSession({ type: 'member', id: 12, pinChangedAt: 1000 }, member, false), true);
    assert.equal(isCurrentMemberSession({ type: 'member', id: 12, pinChangedAt: 0 }, member, false), false);
});


test('reset revokes PIN-free sessions including members without an existing PIN', () => {
    const payload = { type: 'member', id: 12, withoutPin: true, pinChangedAt: 0 };
    const member = { id: 12, pinHash: null, pinChangedAt: null, pinMustChange: true };
    assert.equal(isCurrentMemberSession(payload, member, false), true);
    assert.equal(isCurrentMemberSession(payload, { ...member, pinChangedAt: new Date(1000) }, false), false);
    assert.equal(isCurrentMemberSession({ ...payload, pinChangedAt: undefined }, member, false), false);
});
