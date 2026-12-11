import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { resolveSqliteDatabasePath } from './database-backup';

test('resolves a relative SQLite URL from the Prisma schema directory', () => {
    assert.equal(
        resolveSqliteDatabasePath('file:./dev.db', '/app'),
        path.resolve('/app/prisma/dev.db'),
    );
});

test('resolves an absolute SQLite URL and ignores connection parameters', () => {
    assert.equal(
        resolveSqliteDatabasePath('file:/data/water.db?connection_limit=1', '/app'),
        '/data/water.db',
    );
});

test('rejects non-file and in-memory database URLs', () => {
    assert.throws(() => resolveSqliteDatabasePath('postgresql://localhost/db', '/app'));
    assert.throws(() => resolveSqliteDatabasePath('file::memory:', '/app'));
});
