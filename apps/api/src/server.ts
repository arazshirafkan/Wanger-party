import { connect, runMigrations, seed } from '@wanger/database';
import { buildApp } from './app.ts';
import { loadEnv } from './config/env.ts';
import { MAINTENANCE_INTERVAL, runMaintenance } from './maintenance.ts';

const env = loadEnv();
const { db, pool } = connect(env.DATABASE_URL, { max: env.DATABASE_POOL });

if (process.argv.includes('--migrate')) {
  await runMigrations(db);
  await seed(db);
  if (process.argv.includes('--exit')) {
    await pool.end();
    process.exit(0);
  }
}

const app = await buildApp(env, db);
const maintain = () => runMaintenance(db).catch((err: unknown) => app.log.error({ err }, 'maintenance failed'));
void maintain();
setInterval(() => void maintain(), MAINTENANCE_INTERVAL).unref();

let stopping = false;
async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  app.log.info({ signal }, 'shutting down');
  // A stuck connection must not hold up a deploy forever.
  setTimeout(() => process.exit(1), 10_000).unref();
  await app.close();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', () => void stop('SIGTERM'));
process.on('SIGINT', () => void stop('SIGINT'));

await app.listen({ port: env.PORT, host: env.HOST });
