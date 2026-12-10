import { getDb } from '../src/db/index.ts';

const db = getDb();

async function listUsers() {
  console.log('Fetching users from Neon Auth...');
  const result = await db.execute(
    `SELECT id, email, name, role, banned FROM neon_auth."user" ORDER BY email`
  );
  console.log('\n=== ALL USERS ===\n');
  for (const row of result) {
    console.log(`Email: ${row.email}`);
    console.log(`  ID: ${row.id}`);
    console.log(`  Name: ${row.name || '(no name)'}`);
    console.log(`  Role: ${row.role || '(no role)'}`);
    console.log(`  Banned: ${row.banned ? 'YES' : 'NO'}`);
    console.log('');
  }
  console.log(`Total: ${result.length} users`);
}

listUsers().catch(console.error);
