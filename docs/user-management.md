# User Management Guide

## Quick Commands

### Ban all users except specific ones
```powershell
cd e:\codefiles\va2
$env:DATABASE_URL="postgresql://neondb_owner:npg_vwXj8iRJLd1n@ep-muddy-math-b3on57py-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?channel_binding=require&sslmode=require"
npx tsx scripts/ban-users.mjs
```

### Unban all users
```powershell
cd e:\codefiles\va2
$env:DATABASE_URL="postgresql://neondb_owner:npg_vwXj8iRJLd1n@ep-muddy-math-b3on57py-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?channel_binding=require&sslmode=require"
npx tsx -e "import('./src/db/index.ts').then(m => { const db = m.getDb(); db.execute(require('drizzle-orm').sql\`UPDATE neon_auth.\\"user\\" SET banned = false\`); });"
```

### View all users
```powershell
cd e:\codefiles\va2
$env:DATABASE_URL="postgresql://neondb_owner:npg_vwXj8iRJLd1n@ep-muddy-math-b3on57py-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?channel_binding=require&sslmode=require"
npx tsx scripts/list-users.mjs
```

## SQL Direct Commands

### Ban a specific user
```sql
UPDATE neon_auth."user" SET banned = true WHERE email = 'user@example.com';
```

### Unban a specific user
```sql
UPDATE neon_auth."user" SET banned = false WHERE email = 'user@example.com';
```

### Ban all users
```sql
UPDATE neon_auth."user" SET banned = true;
```

### Unban all users
```sql
UPDATE neon_auth."user" SET banned = false;
```

### View all users with banned status
```sql
SELECT email, name, role, banned FROM neon_auth."user" ORDER BY email;
```

## Scripts Location

- `scripts/list-users.mjs` - List all users
- `scripts/ban-users.mjs` - Ban all except allowed list (configurable)

## Allowed Users (Currently Unbanned)

1. lubna@jballp.com (ADMIN)
2. pranita@jballp.com (CHECKER)
3. lisa@jballp.com (CHECKER)
4. aditya@jballp.com (CHECKER)
5. roshan@jballp.com (CHECKER)
6. swapnali@jballp.com (CHECKER)
7. bhavin@jballp.com (MAKER)
8. akshata@jballp.com (MAKER)
9. akshita@jballp.com (MAKER)
10. nandini@jballp.com (MAKER)
11. supriya@jballp.com (MAKER)
12. heet@jballp.com (MAKER)
13. akash@jballp.com (SITE_ENGINEER)
14. aniket@jballp.com (SITE_ENGINEER)
15. omprakash@jballp.com (SITE_ENGINEER)
16. pradeep@jballp.com (SITE_ENGINEER)
17. ankur@jballp.com (SUPER_ADMIN)
18. jasmin@jballp.com (SUPER_ADMIN)

## Connection Details

**Neon DB:** `ep-muddy-math-b3on57py`
**Database:** `neondb`
**Schema:** `neon_auth`
**Table:** `"user"`
