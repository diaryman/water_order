import path from 'path';

export function resolveSqliteDatabasePath(databaseUrl: string | undefined, cwd: string) {
    const url = databaseUrl?.trim() || 'file:./dev.db';
    if (!url.startsWith('file:')) {
        throw new Error('Database backup supports SQLite file URLs only');
    }

    const encodedPath = url.slice('file:'.length).split('?')[0];
    const databasePath = decodeURIComponent(encodedPath);
    if (!databasePath || databasePath === ':memory:' || databasePath === '/:memory:') {
        throw new Error('Database URL does not point to a SQLite file');
    }

    return path.isAbsolute(databasePath)
        ? path.normalize(databasePath)
        : path.resolve(cwd, 'prisma', databasePath);
}
