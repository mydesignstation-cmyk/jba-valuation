# Database Migrations — SQL-Only Generation

**MANDATORY: Generate SQL files only. Never run migrations automatically.**

---

## The Rule: Manual Migration Execution Only

**NEVER run or generate migration scripts automatically. Always:**

1. Generate SQL migration files only
2. Review SQL manually
3. Apply migrations manually via `npx tsx src/db/migrate.ts`

---

## Migration Generation Workflow

### Step 1: Generate SQL Only

**Command:**
```powershell
npx drizzle-kit generate
```

**What happens:**
- Creates SQL file in `src/db/migrations/`
- Does NOT apply migration
- Does NOT create execution script

### Step 2: Review SQL File

**Always inspect generated SQL before applying:**
- Check column types match schema
- Verify default values
- Confirm constraints are correct
- Look for any unintended changes

**Example SQL file location:**
```
src/db/migrations/20261213153047_add_remarks_field.sql
```

### Step 3: Apply Migration Manually

**Command:**
```powershell
npx tsx src/db/migrate.ts
```

**What happens:**
- Reads `drizzle.config.ts` connection string from `.env.local`
- Connects to `ep-muddy-math-b3on57py` Neon endpoint
- Executes SQL migration
- Updates `_drizzle_migrations` table

---

## CRITICAL: What NOT to Do

### ❌ NEVER DO THESE:

```powershell
# Running migration automatically (create script)
npx tsx src/db/migrate.ts --auto-apply

# Generating and running together
npx drizzle-kit generate --execute

# Creating custom migration scripts
# (use drizzle-kit generate only)

# Modifying .env.local connection strings for migrations
# (always use .env.local as-is)

# Running migrations in CI/CD
# (migrations are local dev only)
```

---

## Why This Rule Exists

**Safety first:**
- SQL generation is reversible (edit the file if wrong)
- Manual review catches schema mismatches
- Manual apply ensures correct endpoint
- No risk of running migrations on wrong database

**The one-database rule:**
- Only `ep-muddy-math-b3on57py` / `neondb` is valid
- Manual `npx tsx src/db/migrate.ts` reads `.env.local`
- No chance of running against wrong endpoint

---

## Migration Checklist

**Before generating:**
- [ ] Check `git status` for uncommitted changes
- [ ] Ensure `.env.local` has correct connection string
- [ ] Confirm you're on correct branch

**After generating SQL:**
- [ ] Read `src/db/migrations/*.sql`
- [ ] Verify column names match schema
- [ ] Check data types are correct
- [ ] Confirm no unwanted drops/alters

**Before applying:**
- [ ] Commit schema changes first
- [ ] Push to remote (backup point)
- [ ] Verify `.env.local` still valid

**After applying:**
- [ ] Run `npx tsc --noEmit`
- [ ] Run `npm run build`
- [ ] Commit migration summary

---

## Common Scenarios

### Scenario 1: Add New Field

**Schema edit:**
```typescript
// src/db/schema.ts
field_name: text("field_name"),
```

**Generate:**
```powershell
npx drizzle-kit generate
```

**Review SQL:**
```sql
ALTER TABLE field_visits ADD COLUMN field_name text;
```

**Apply:**
```powershell
npx tsx src/db/migrate.ts
```

### Scenario 2: Change Column Type

**Schema edit:**
```typescript
// Change from text to varchar
field_name: varchar("field_name", { length: 255 }),
```

**Generate → Review SQL → Apply**

### Scenario 3: Add New Table

**Schema edit:**
```typescript
export const newTable = pgTable("new_table", {
  id: serial("id").primaryKey(),
  name: text("name"),
});
```

**Generate → Review SQL → Apply**

---

## Error Handling

### Migration Generated But SQL Is Wrong

**Fix:**
1. Delete SQL file from `src/db/migrations/`
2. Edit schema to fix type/name
3. Regenerate
4. Review new SQL

### Migration Apply Fails

**Recovery:**
1. Read error message
2. Check SQL file for issue
3. Edit SQL or schema as needed
4. Re-generate (deletes old SQL)
5. Re-apply

### Multiple Migrations

**Apply all:**
```powershell
npx tsx src/db/migrate.ts
```

This applies ALL pending migrations in order.

---

## Connection String Verification

**Before any migration work:**

```powershell
# Check .env.local has correct endpoint
$env:DATABASE_URL_UNPOOLED
```

**Should show:**
```
postgres://neondb_owner:***@ep-muddy-math-b3on57py-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb
```

**If wrong:** Stop. Fix `.env.local` before proceeding.

---

## Summary

**Rule: SQL-only generation, manual execution.**

**Workflow:**
1. `npx drizzle-kit generate` → creates SQL
2. Review SQL file
3. `npx tsx src/db/migrate.ts` → applies manually

**No scripts. No auto-execute. No CI/CD migrations.**

**One database: `ep-muddy-math-b3on57py` / `neondb`.**
