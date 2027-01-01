import { connect, runMigrations, seed } from '@wanger/database';
import pg from 'pg';

export const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://wanger:wanger@localhost:5432/postgres';
export const TEMPLATE = 'wanger_test_template';
export const urlFor = (database: string) => Object.assign(new URL(ADMIN_URL), { pathname: `/${database}` }).toString();

/** Migrates and seeds one template; each test file then clones it in milliseconds. */
export default async function setup() {
  const admin = new pg.Client(ADMIN_URL);
  await admin.connect();
  const drop = async () => {
    const { rows } = await admin.query<{ datname: string }>(
      `select datname from pg_database where datname like 'wanger\\_test\\_%'`,
    );
    for (const r of rows) await admin.query(`drop database if exists "${r.datname}" with (force)`);
  };
  await drop();
  await admin.query(`create database ${TEMPLATE}`);
  const { db, pool } = connect(urlFor(TEMPLATE), { max: 1 });
  await runMigrations(db);
  await seed(db);
  await pool.end();
  return async () => {
    await drop();
    await admin.end();
  };
}
