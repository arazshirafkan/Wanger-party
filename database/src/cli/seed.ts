import { connect, seed } from '../index.ts';
import { databaseUrl } from './env.ts';

const { db, pool } = connect(databaseUrl(), { max: 1 });
await seed(db);
await pool.end();
console.log('Seed data is up to date.');
