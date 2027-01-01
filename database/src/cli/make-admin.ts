import { sql } from 'drizzle-orm';
import { connect, schema } from '../index.ts';
import { databaseUrl } from './env.ts';

/** The first administrator can only be created from the server, never through the API. */
const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: pnpm db:make-admin <email>');
  process.exit(1);
}
const { db, pool } = connect(databaseUrl(), { max: 1 });
const [user] = await db
  .update(schema.users)
  .set({ role: 'admin' })
  .where(sql`lower(${schema.users.email}) = ${email}`)
  .returning();
if (user) await db.insert(schema.auditLogs).values({ action: 'role.bootstrap-admin', target: user.id });
await pool.end();
console.log(user ? `${email} is now an administrator.` : `No account uses ${email}.`);
process.exit(user ? 0 : 1);
