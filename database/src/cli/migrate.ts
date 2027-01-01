import { connect, runMigrations } from '../index.ts';
import { databaseUrl } from './env.ts';

const { db, pool } = connect(databaseUrl(), { max: 1 });
await runMigrations(db);
await pool.end();
console.log('Migrations applied.');
