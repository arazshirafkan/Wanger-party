/** Serves the production build against a fresh database. Started by playwright.config.ts. */
import { fileURLToPath } from 'node:url';
import { connect, runMigrations, seed } from '@wanger/database';
import pg from 'pg';
import { ADMIN_URL, urlFor } from '../integration/global-setup.ts';

const port = process.env.E2E_PORT ?? '4100';
// One database per port, so two halves of the suite can run side by side.
const DATABASE = `wanger_e2e_${Number(port)}`;
const admin = new pg.Client(ADMIN_URL);
await admin.connect();
await admin.query(`drop database if exists ${DATABASE} with (force)`);
await admin.query(`create database ${DATABASE}`);
await admin.end();
const { db, pool } = connect(urlFor(DATABASE), { max: 1 });
await runMigrations(db);
await seed(db);
await pool.end();

Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: port,
  HOST: '127.0.0.1',
  PUBLIC_URL: `http://localhost:${port}`,
  DATABASE_URL: urlFor(DATABASE),
  WEB_DIST: fileURLToPath(new URL('../../apps/web/dist', import.meta.url)),
  // Every browser in the suite shares one address.
  RATE_LIMIT_SCALE: '100',
  LOG_LEVEL: 'warn',
});
await import(new URL('../../apps/api/dist/server.js', import.meta.url).href);
