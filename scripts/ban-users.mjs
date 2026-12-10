import { sql } from 'drizzle-orm';
import { getDb } from '../src/db/index.ts';

// Default allowed users (can be overridden via args)
const DEFAULT_ALLOWED_USERS = [
  'lubna@jballp.com',      // Lubna - ADMIN
  'pranita@jballp.com',    // Pranita - CHECKER
  'lisa@jballp.com',       // Lisa - CHECKER
  'aditya@jballp.com',     // Aditya - CHECKER
  'roshan@jballp.com',     // Roshan - CHECKER
  'swapnali@jballp.com',   // Swapnali - CHECKER
  'bhavin@jballp.com',     // Bhavin - MAKER
  'akshata@jballp.com',    // Akshata - MAKER
  'akshita@jballp.com',    // Akshita - MAKER
  'nandini@jballp.com',    // Nandini - MAKER
  'supriya@jballp.com',    // Supriya - MAKER
  'heet@jballp.com',       // Heet - MAKER
  'akash@jballp.com',      // Akash - SITE_ENGINEER
  'aniket@jballp.com',     // Aniket - SITE_ENGINEER
  'omprakash@jballp.com',  // Omprakash - SITE_ENGINEER
  'pradeep@jballp.com',    // Pradeep - SITE_ENGINEER
  'ankur@jballp.com',      // Super Admin
  'jasmin@jballp.com',     // Super Admin
];

async function main() {
  const args = process.argv.slice(2);
  const allowedEmails = args.length > 0 ? args : DEFAULT_ALLOWED_USERS;
  
  const db = getDb();
  
  console.log('=== USER BAN MANAGER ===\n');
  
  // Step 1: Unban all first (reset)
  console.log('Step 1: Unbanning all users...');
  await db.execute(sql`UPDATE neon_auth."user" SET banned = false`);
  
  // Step 2: Get all emails from DB
  console.log('Step 2: Fetching users from DB...');
  const result = await db.execute(sql`SELECT email FROM neon_auth."user"`);
  const allEmails = result.map((row) => row.email);
  
  // Step 3: Find emails to ban
  const emailsToBan = allEmails.filter((e) => !allowedEmails.includes(e));
  
  console.log('\nAllowed (unbanned): ' + allowedEmails.length + ' users');
  console.log('To ban: ' + emailsToBan.length + ' users\n');
  
  // Step 4: Ban each user not in allowed list
  for (const email of emailsToBan) {
    await db.execute(sql`UPDATE neon_auth."user" SET banned = true WHERE email = ${email}`);
  }
  
  console.log('\nDone!\n');
  console.log('--- Summary ---');
  console.log('Allowed:');
  allowedEmails.forEach(e => console.log('  ' + e));
  console.log('\nBanned: ' + emailsToBan.length + ' users');
}

main().catch(console.error);
