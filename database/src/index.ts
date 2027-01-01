import { fileURLToPath } from 'node:url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema.ts';

export * as schema from './schema.ts';
export { seed } from './seed.ts';
export type Db = NodePgDatabase<typeof schema>;
/** Accepted by functions that may run inside a transaction. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0] | Db;

export function connect(url: string, opts: { max?: number } = {}) {
  const pool = new pg.Pool({
    connectionString: url,
    max: opts.max ?? 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 10_000,
  });
  // Without a handler, an idle connection dropped by the server would crash the process.
  pool.on('error', () => {});
  return { pool, db: drizzle(pool, { schema, casing: 'snake_case' }) as Db };
}
export const migrationsFolder = (): string =>
  process.env.WANGER_MIGRATIONS_DIR ?? fileURLToPath(new URL('../migrations', import.meta.url));
export const runMigrations = (db: Db): Promise<void> => migrate(db, { migrationsFolder: migrationsFolder() });
