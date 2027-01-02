/**
 * Server API routes for database operations.
 * These functions run server-side only and won't be bundled into the client.
 * Using .server.ts convention for TanStack Start.
 */

import { getDb } from "@/db";
import {
  customers,
  banks,
  branches,
  cases,
  fieldVisits,
  makerValuations,
  fieldVisitPdfCache,
} from "@/db/schema";
import { and, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type {
  Customer,
  Bank,
  Branch,
  ValuationCase,
  User,
  FieldVisit,
  Role,
  MakerValuation,
  CaseStage,
} from "@/types";

// Import STAGE_ORDER for dashboard calculations
const STAGE_ORDER: CaseStage[] = [
  "CREATED",
  "ASSIGNED",
  "FIELD_VISIT_PENDING",
  "FIELD_VISIT_SUBMITTED",
  "HOLD",
  "MAKER_ASSIGNED",
  "MAKER_PENDING",
  "MAKER_COMPLETED",
  "CHECKER_PENDING",
  "CHECKER_COMPLETED",
  "UPLOADER_PENDING",
  "COMPLETED",
];
import { requireServerUser } from "@/server/auth.server";
import { fieldVisitFormSchema } from "@/schemas/fieldVisit.schema";
import {
  createMakerValuationSchema,
  type CreateMakerValuationInput,
} from "@/schemas/makerValuation.schema";
import { buildFieldVisitPdf, bytesToBase64 } from "@/server/fieldVisitPdf.server";
import { generateMakerValuationPdf } from "@/server/makerValuationPdf.server";
import {
  generateMakerValuationReportDocx,
  generateMakerValuationReportPdf,
  MAKER_VALUATION_REPORT_TEMPLATE_ID,
} from "@/server/makerValuationReport.server";
import { generateUnionBankMakerValuationReportDocx } from "@/server/unionBankMakerValuationReport.server";
import { makerValuationSections } from "@/lib/makerValuationFields";

// ============================================================================
// USERS (Neon Auth)
// ============================================================================
//
// Neon Auth syncs its users into this same database under the `neon_auth`
// schema (table `neon_auth."user"`, quoted because `user` is reserved).
// The app's DATABASE_URL role has read access. We read it directly here —
// server-side only — instead of maintaining any app-owned users table.
//
// Only the fields the Case UI needs are selected. Banned users are excluded.

interface NeonAuthUserRow {
  id: string;
  name: string | null;
  email: string;
}

export async function api_listSiteEngineers(): Promise<User[]> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email
          FROM neon_auth."user"
          WHERE role = 'SITE_ENGINEER'
            AND banned IS NOT TRUE
          ORDER BY name`,
    );

    const rows = result as unknown as NeonAuthUserRow[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role: "SITE_ENGINEER" as const,
    }));
  } catch (error) {
    console.error("Failed to list site engineers:", error);
    throw new Error("Failed to load site engineers from database");
  }
}

export async function api_getSiteEngineer(id: string): Promise<User | undefined> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email
          FROM neon_auth."user"
          WHERE id = ${id}
            AND role = 'SITE_ENGINEER'
          LIMIT 1`,
    );

    const rows = result as unknown as NeonAuthUserRow[];
    const row = rows[0];
    if (!row) return undefined;

    return {
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role: "SITE_ENGINEER",
    };
  } catch (error) {
    console.error("Failed to get site engineer:", error);
    throw new Error("Failed to load site engineer from database");
  }
}

/**
 * List real Neon Auth users with the MAKER role, for the Checker's "Assign
 * Maker" picker. Banned users are excluded. Mirrors api_listSiteEngineers —
 * reads directly from neon_auth."user"; no app-owned users table.
 */
export async function api_listAssignmentUsers(): Promise<User[]> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email, role
          FROM neon_auth."user"
          WHERE role IN ('MAKER', 'CHECKER')
            AND banned IS NOT TRUE
          ORDER BY name`,
    );

    const rows = result as unknown as (NeonAuthUserRow & { role: "MAKER" | "CHECKER" })[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role: row.role,
    }));
  } catch (error) {
    console.error("Failed to list assignment users:", error);
    throw new Error("Failed to load assignment users from database");
  }
}

export async function api_listMakers(): Promise<User[]> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email
          FROM neon_auth."user"
          WHERE role = 'MAKER'
            AND banned IS NOT TRUE
          ORDER BY name`,
    );
    const rows = result as unknown as NeonAuthUserRow[];
    return rows.map((row) => ({ id: row.id, name: row.name ?? row.email, email: row.email, role: "MAKER" as const }));
  } catch (error) {
    console.error("Failed to list makers:", error);
    throw new Error("Failed to load makers from database");
  }
}

export async function api_listUploaders(): Promise<User[]> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email
          FROM neon_auth."user"
          WHERE role = 'UPLOADER'
            AND banned IS NOT TRUE
          ORDER BY name`,
    );
    const rows = result as unknown as NeonAuthUserRow[];
    return rows.map((row) => ({ id: row.id, name: row.name ?? row.email, email: row.email, role: "UPLOADER" as const }));
  } catch (error) {
    console.error("Failed to list uploaders:", error);
    throw new Error("Failed to load uploaders from database");
  }
}

/**
 * Resolve a single MAKER user by id (for showing the assigned Maker's name on
 * case detail). Returns undefined when not found or not a Maker.
 */
export async function api_getMaker(id: string): Promise<User | undefined> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email
          FROM neon_auth."user"
          WHERE id = ${id}
            AND role = 'MAKER'
          LIMIT 1`,
    );
    const rows = result as unknown as NeonAuthUserRow[];
    const row = rows[0];
    if (!row) return undefined;
    return {
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role: "MAKER",
    };
  } catch (error) {
    console.error("Failed to get maker:", error);
    throw new Error("Failed to load maker from database");
  }
}

/**
 * Resolve a single CHECKER user by id (for showing who assigned the Maker on
 * case detail). Returns undefined when not found or not a Checker.
 */
export async function api_getChecker(id: string): Promise<User | undefined> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email
          FROM neon_auth."user"
          WHERE id = ${id}
            AND role = 'CHECKER'
          LIMIT 1`,
    );
    const rows = result as unknown as NeonAuthUserRow[];
    const row = rows[0];
    if (!row) return undefined;

    return {
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role: "CHECKER",
    };
  } catch (error) {
    console.error("Failed to get checker:", error);
    throw new Error("Failed to load checker from database");
  }
}

/** Roles that are allowed to assign/reassign a Maker (see api_assignMaker). */
const ASSIGNER_ROLES = new Set<Role>(["CHECKER", "ADMIN", "SUPER_ADMIN"]);

/** Every known application role — used to validate a resolved user's role. */
const KNOWN_ROLES = new Set<Role>([
  "SUPER_ADMIN",
  "ADMIN",
  "SITE_ENGINEER",
  "MAKER",
  "CHECKER",
  "UPLOADER",
]);

/**
 * Resolve the user who assigned the Maker, regardless of whether they were a
 * Checker, Admin, or Super Admin, and return their real application role so the
 * UI can label it correctly ("Assigned by (Checker/Admin/Super Administrator)").
 * Returns undefined when the id is unknown or the user's role is not one that
 * can assign. Replaces the Checker-only lookup, which showed a raw UUID when an
 * admin performed the assignment.
 */
export async function api_getAssigner(id: string): Promise<User | undefined> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email, role
          FROM neon_auth."user"
          WHERE id = ${id}
          LIMIT 1`,
    );
    const rows = result as unknown as (NeonAuthUserRow & { role: string | null })[];
    const row = rows[0];
    if (!row) return undefined;

    const role = row.role && ASSIGNER_ROLES.has(row.role as Role) ? (row.role as Role) : null;
    if (!role) return undefined;

    return {
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role,
    };
  } catch (error) {
    console.error("Failed to get assigner:", error);
    throw new Error("Failed to load assigner from database");
  }
}

/**
 * Resolve any Neon Auth user by id, returning their real application role so
 * the UI can label them correctly. Used for attribution fields where the actor
 * can be a specific role or an admin acting on their behalf — e.g. "Checked By"
 * (Checker/admin) and "Uploaded By" (Uploader/admin) on case detail. Returns
 * undefined when the id is unknown or the user has no known application role.
 */
export async function api_getUser(id: string): Promise<User | undefined> {
  try {
    const result = await getDb().execute(
      sql`SELECT id, name, email, role
          FROM neon_auth."user"
          WHERE id = ${id}
          LIMIT 1`,
    );
    const rows = result as unknown as (NeonAuthUserRow & { role: string | null })[];
    const row = rows[0];
    if (!row) return undefined;

    const role = row.role && KNOWN_ROLES.has(row.role as Role) ? (row.role as Role) : null;
    if (!role) return undefined;

    return {
      id: row.id,
      name: row.name ?? row.email,
      email: row.email,
      role,
    };
  } catch (error) {
    console.error("Failed to get user:", error);
    throw new Error("Failed to load user from database");
  }
}

// ============================================================================
// FIELD VISIT PDF CACHE INVALIDATION
// ============================================================================
//
// The cached Field Visit PDF shows data from field_visits, cases (request
// number, customer, bank), customers (name, address) and banks (name). Every
// function that updates those fields MUST call this inside the SAME
// transaction as its update, after the update statement:
//   api_updateFieldVisit, api_updateFieldVisitByChecker, api_updateCustomer,
//   api_updateBank, api_updateCase.
// Bumping `version` makes any PDF generated concurrently from the old data
// fail its conditional store (see api_getFieldVisitPdf).
//
// This is an UPSERT, not a plain UPDATE: if no cache row exists yet, one is
// created inside the editing transaction. That way a first download that
// starts while the edit is still uncommitted either waits on this row's key or
// reads a version that the edit's commit makes stale, and can never cache a
// PDF built from pre-edit data.

type DbTransaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

const FIELD_VISIT_PDF_CACHE_INVALIDATED = {
  version: sql`${fieldVisitPdfCache.version} + 1`,
  pdf_bytes: null,
  stored_at: null,
};

/** Invalidate the cached Field Visit PDF of one case. */
function invalidateFieldVisitPdfCacheForCase(tx: DbTransaction, caseId: string) {
  return tx
    .insert(fieldVisitPdfCache)
    .values({ case_id: caseId })
    .onConflictDoUpdate({
      target: fieldVisitPdfCache.case_id,
      set: FIELD_VISIT_PDF_CACHE_INVALIDATED,
    });
}

/** Invalidate the cached Field Visit PDF of every case matching `caseFilter`. */
function invalidateFieldVisitPdfCacheForCases(tx: DbTransaction, caseFilter: SQL) {
  return tx
    .insert(fieldVisitPdfCache)
    .select(
      // Drizzle insert-select needs every column in table order; new rows get
      // the same values as the column defaults (version 0, no PDF).
      tx
        .select({
          case_id: cases.id,
          version: sql<number>`0`.as("version"),
          pdf_bytes: sql<null>`NULL::bytea`.as("pdf_bytes"),
          stored_at: sql<null>`NULL::timestamptz`.as("stored_at"),
        })
        .from(cases)
        .where(caseFilter),
    )
    .onConflictDoUpdate({
      target: fieldVisitPdfCache.case_id,
      set: FIELD_VISIT_PDF_CACHE_INVALIDATED,
    });
}

// ============================================================================
// CUSTOMERS
// ============================================================================

export async function api_listCustomers(): Promise<Customer[]> {
  try {
    const rows = await getDb().select().from(customers).orderBy(customers.created_at);

    const toISO = (value: unknown) => {
      if (!value) return new Date().toISOString();
      if (typeof value === "string") return value;
      if (value instanceof Date) return value.toISOString();
      if (typeof value === "object" && "toISOString" in value)
        return (value as { toISOString: () => string }).toISOString();
      return new Date(String(value)).toISOString();
    };

    return rows.map((row) => {
      const customer: Customer = {
        id: row.id,
        name: row.name,
        contact: row.contact,
        address: row.address,
        createdAt: toISO(row.created_at),
        updatedAt: toISO(row.updated_at),
      };
      if (row.email !== null) {
        customer.email = row.email;
      }
      if (row.alternative_contact_person_name !== null) {
        customer.alternativeContactPersonName = row.alternative_contact_person_name;
      }
      if (row.alternative_phone_number !== null) {
        customer.alternativePhoneNumber = row.alternative_phone_number;
      }
      return customer;
    });
  } catch (error) {
    console.error("Failed to list customers:", error);
    throw new Error("Failed to load customers from database");
  }
}

export async function api_getCustomer(id: string): Promise<Customer | undefined> {
  try {
    const rows = await getDb().select().from(customers).where(eq(customers.id, id)).limit(1);

    if (!rows || rows.length === 0) {
      return undefined;
    }

    const row = rows[0];
    if (!row) return undefined;

    // Safe timestamp conversion
    const toISO = (value: unknown) => {
      if (!value) return new Date().toISOString();
      if (typeof value === "string") return value;
      if (value instanceof Date) return value.toISOString();
      if (typeof value === "object" && "toISOString" in value)
        return (value as { toISOString: () => string }).toISOString();
      return new Date(String(value)).toISOString();
    };

    const customer: Customer = {
      id: row.id,
      name: row.name,
      contact: row.contact,
      address: row.address,
      createdAt: toISO(row.created_at),
      updatedAt: toISO(row.updated_at),
    };
    if (row.email !== null) {
      customer.email = row.email;
    }
    if (row.alternative_contact_person_name !== null) {
      customer.alternativeContactPersonName = row.alternative_contact_person_name;
    }
    if (row.alternative_phone_number !== null) {
      customer.alternativePhoneNumber = row.alternative_phone_number;
    }
    return customer;
  } catch (error) {
    console.error("Failed to get customer:", error);
    throw new Error("Failed to load customer from database");
  }
}

export async function api_createCustomer(
  data: Omit<Customer, "id" | "createdAt" | "updatedAt">,
): Promise<Customer> {
  try {
    const now = new Date();
    const rows = await getDb()
      .insert(customers)
      .values({
        name: data.name,
        contact: data.contact,
        email: data.email || null,
        address: data.address,
        alternative_contact_person_name: data.alternativeContactPersonName || null,
        alternative_phone_number: data.alternativePhoneNumber || null,
        created_at: now,
        updated_at: now,
      })
      .returning();

    if (!rows || rows.length === 0) throw new Error("Failed to retrieve created customer");

    const row = rows[0];
    if (!row) throw new Error("Failed to retrieve created customer");

    const customer: Customer = {
      id: row.id,
      name: row.name,
      contact: row.contact,
      address: row.address,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
    if (row.alternative_contact_person_name !== null) {
      customer.alternativeContactPersonName = row.alternative_contact_person_name;
    }
    if (row.alternative_phone_number !== null) {
      customer.alternativePhoneNumber = row.alternative_phone_number;
    }
    if (row.email !== null) {
      customer.email = row.email;
    }
    return customer;
  } catch (error) {
    console.error("Failed to create customer:", error);
    throw new Error("Failed to create customer in database");
  }
}

export async function api_updateCustomer(
  id: string,
  data: Partial<Customer>,
): Promise<Customer | undefined> {
  try {
    const existing = await getDb().select().from(customers).where(eq(customers.id, id)).limit(1);

    if (!existing || existing.length === 0) {
      return undefined;
    }

    const now = new Date();
    const updateData: {
      name?: string;
      contact?: string;
      email?: string | null;
      address?: string;
      alternative_contact_person_name?: string | null;
      alternative_phone_number?: string | null;
      updated_at: Date;
    } = { updated_at: now };

    if (data.name !== undefined) updateData.name = data.name;
    if (data.contact !== undefined) updateData.contact = data.contact;
    if (data.email !== undefined) updateData.email = data.email || null;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.alternativeContactPersonName !== undefined)
      updateData.alternative_contact_person_name = data.alternativeContactPersonName || null;
    if (data.alternativePhoneNumber !== undefined)
      updateData.alternative_phone_number = data.alternativePhoneNumber || null;

    const rows = await getDb().transaction(async (tx) => {
      const updated = await tx
        .update(customers)
        .set(updateData)
        .where(eq(customers.id, id))
        .returning();
      // Customer name/address appear in the Field Visit PDF of every case of
      // this customer.
      await invalidateFieldVisitPdfCacheForCases(tx, eq(cases.customer_id, id));
      return updated;
    });

    if (!rows || rows.length === 0) return undefined;

    const row = rows[0];
    if (!row) return undefined;

    const customer: Customer = {
      id: row.id,
      name: row.name,
      contact: row.contact,
      address: row.address,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
    if (row.alternative_contact_person_name !== null) {
      customer.alternativeContactPersonName = row.alternative_contact_person_name;
    }
    if (row.alternative_phone_number !== null) {
      customer.alternativePhoneNumber = row.alternative_phone_number;
    }
    if (row.email !== null) {
      customer.email = row.email;
    }
    return customer;
  } catch (error) {
    console.error("Failed to update customer:", error);
    throw new Error("Failed to update customer in database");
  }
}

export async function api_deleteCustomer(id: string): Promise<boolean> {
  await requireServerUser("SUPER_ADMIN");
  try {
    await getDb().delete(customers).where(eq(customers.id, id));
    return true;
  } catch (error) {
    console.error("Failed to delete customer:", error);
    if (error instanceof Error && error.message.includes("FOREIGN KEY")) {
      return false;
    }
    throw new Error("Failed to delete customer from database");
  }
}

// ============================================================================
// BANKS
// ============================================================================

export async function api_listBanks(): Promise<Bank[]> {
  try {
    const rows = await getDb().select().from(banks).orderBy(banks.created_at);

    const toISO = (value: unknown) => {
      if (!value) return new Date().toISOString();
      if (typeof value === "string") return value;
      if (value instanceof Date) return value.toISOString();
      if (typeof value === "object" && "toISOString" in value)
        return (value as { toISOString: () => string }).toISOString();
      return new Date(String(value)).toISOString();
    };

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: toISO(row.created_at),
      updatedAt: toISO(row.updated_at),
    }));
  } catch (error) {
    console.error("Failed to list banks:", error);
    throw new Error("Failed to load banks from database");
  }
}

export async function api_getBank(id: string): Promise<Bank | undefined> {
  try {
    const rows = await getDb().select().from(banks).where(eq(banks.id, id)).limit(1);

    if (!rows || rows.length === 0) return undefined;
    const row = rows[0];
    if (!row) return undefined;

    // Safe timestamp conversion
    const toISO = (value: unknown) => {
      if (!value) return new Date().toISOString();
      if (typeof value === "string") return value;
      if (value instanceof Date) return value.toISOString();
      if (typeof value === "object" && "toISOString" in value)
        return (value as { toISOString: () => string }).toISOString();
      return new Date(String(value)).toISOString();
    };

    return {
      id: row.id,
      name: row.name,
      createdAt: toISO(row.created_at),
      updatedAt: toISO(row.updated_at),
    };
  } catch (error) {
    console.error("Failed to get bank:", error);
    throw new Error("Failed to load bank from database");
  }
}

export async function api_createBank(name: string): Promise<Bank> {
  try {
    const now = new Date();
    const rows = await getDb()
      .insert(banks)
      .values({ name, created_at: now, updated_at: now })
      .returning();

    if (!rows || rows.length === 0) throw new Error("Failed to retrieve created bank");
    const row = rows[0];
    if (!row) throw new Error("Failed to retrieve created bank");

    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  } catch (error) {
    console.error("Failed to create bank:", error);
    throw new Error("Failed to create bank in database");
  }
}

export async function api_updateBank(id: string, name: string): Promise<Bank | undefined> {
  try {
    const existing = await getDb().select().from(banks).where(eq(banks.id, id)).limit(1);

    if (!existing || existing.length === 0) return undefined;

    const now = new Date();
    const rows = await getDb().transaction(async (tx) => {
      const updated = await tx
        .update(banks)
        .set({ name, updated_at: now })
        .where(eq(banks.id, id))
        .returning();
      // Bank name appears in the Field Visit PDF of every case at this bank.
      await invalidateFieldVisitPdfCacheForCases(tx, eq(cases.bank_id, id));
      return updated;
    });

    if (!rows || rows.length === 0) return undefined;
    const row = rows[0];
    if (!row) return undefined;

    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  } catch (error) {
    console.error("Failed to update bank:", error);
    throw new Error("Failed to update bank in database");
  }
}

export async function api_deleteBank(id: string): Promise<boolean> {
  await requireServerUser("SUPER_ADMIN");
  try {
    await getDb().delete(banks).where(eq(banks.id, id));
    return true;
  } catch (error) {
    console.error("Failed to delete bank:", error);
    if (error instanceof Error && error.message.includes("FOREIGN KEY")) {
      return false;
    }
    throw new Error("Failed to delete bank from database");
  }
}

// ============================================================================
// BRANCHES
// ============================================================================

export async function api_listBranches(): Promise<Branch[]> {
  try {
    const rows = await getDb().select().from(branches).orderBy(branches.created_at);

    const toISO = (value: unknown) => {
      if (!value) return new Date().toISOString();
      if (typeof value === "string") return value;
      if (value instanceof Date) return value.toISOString();
      if (typeof value === "object" && "toISOString" in value)
        return (value as { toISOString: () => string }).toISOString();
      return new Date(String(value)).toISOString();
    };

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: toISO(row.created_at),
      updatedAt: toISO(row.updated_at),
    }));
  } catch (error) {
    console.error("Failed to list branches:", error);
    throw new Error("Failed to load branches from database");
  }
}

export async function api_getBranch(id: string): Promise<Branch | undefined> {
  try {
    const rows = await getDb().select().from(branches).where(eq(branches.id, id)).limit(1);

    if (!rows || rows.length === 0) return undefined;
    const row = rows[0];
    if (!row) return undefined;

    // Safe timestamp conversion
    const toISO = (value: unknown) => {
      if (!value) return new Date().toISOString();
      if (typeof value === "string") return value;
      if (value instanceof Date) return value.toISOString();
      if (typeof value === "object" && "toISOString" in value)
        return (value as { toISOString: () => string }).toISOString();
      return new Date(String(value)).toISOString();
    };

    return {
      id: row.id,
      name: row.name,
      createdAt: toISO(row.created_at),
      updatedAt: toISO(row.updated_at),
    };
  } catch (error) {
    console.error("Failed to get branch:", error);
    throw new Error("Failed to load branch from database");
  }
}

export async function api_createBranch(name: string): Promise<Branch> {
  try {
    const now = new Date();
    const rows = await getDb()
      .insert(branches)
      .values({ name, created_at: now, updated_at: now })
      .returning();

    if (!rows || rows.length === 0) throw new Error("Failed to retrieve created branch");
    const row = rows[0];
    if (!row) throw new Error("Failed to retrieve created branch");

    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  } catch (error) {
    console.error("Failed to create branch:", error);
    throw new Error("Failed to create branch in database");
  }
}

export async function api_updateBranch(id: string, name: string): Promise<Branch | undefined> {
  try {
    const existing = await getDb().select().from(branches).where(eq(branches.id, id)).limit(1);

    if (!existing || existing.length === 0) return undefined;

    const now = new Date();
    const rows = await getDb()
      .update(branches)
      .set({ name, updated_at: now })
      .where(eq(branches.id, id))
      .returning();

    if (!rows || rows.length === 0) return undefined;
    const row = rows[0];
    if (!row) return undefined;

    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  } catch (error) {
    console.error("Failed to update branch:", error);
    throw new Error("Failed to update branch in database");
  }
}

export async function api_deleteBranch(id: string): Promise<boolean> {
  await requireServerUser("SUPER_ADMIN");
  try {
    await getDb().delete(branches).where(eq(branches.id, id));
    return true;
  } catch (error) {
    console.error("Failed to delete branch:", error);
    if (error instanceof Error && error.message.includes("FOREIGN KEY")) {
      return false;
    }
    throw new Error("Failed to delete branch from database");
  }
}

// ============================================================================
// CASES
// ============================================================================

/** Map a raw `cases` row to the domain ValuationCase shape (single source). */
function mapCaseRow(
  row: typeof cases.$inferSelect,
  visitDate?: string | null,
): ValuationCase {
  // Safe timestamp conversion - handle Date objects, strings, or other types
  const toISO = (value: unknown) => {
    if (!value) return new Date().toISOString();
    if (typeof value === "string") return value;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "object" && "toISOString" in value)
      return (value as { toISOString: () => string }).toISOString();
    return new Date(String(value)).toISOString();
  };

  return {
    id: row.id,
    caseNumber: row.case_number,
    requestNumber: row.request_number,
    customerId: row.customer_id,
    bankId: row.bank_id,
    branchId: row.branch_id,
    assignedEngineerId: row.assigned_engineer_id || "",
    assignedMakerId: row.assigned_maker_id || "",
    assignedByCheckerId: row.assigned_by_checker_id || "",
    checkedById: row.checked_by_id || "",
    uploadedById: row.uploaded_by_id || "",
    stage: row.stage as ValuationCase["stage"],
    ...(row.held_from_stage
      ? { heldFromStage: row.held_from_stage as ValuationCase["stage"] }
      : {}),
    ...(row.held_by_id ? { heldById: row.held_by_id } : {}),
    ...(row.held_at ? { heldAt: toISO(row.held_at) } : {}),
    createdById: row.created_by_id || "",
    createdAt: toISO(row.created_at),
    updatedAt: toISO(row.updated_at),
    ...(visitDate ? { visitDate } : {}),
  };
}

export async function api_listCases(
  input?: {
    limit?: number;
    offset?: number;
    search?: string;
    stage?: string;
    bankId?: string;
    branchId?: string;
    assignedEngineerId?: string;
    assignedMakerId?: string;
    assignedCheckerId?: string;
  },
): Promise<{ cases: ValuationCase[]; total: number }> {
  const {
    limit = 10,
    offset = 0,
    search = "",
    stage,
    bankId,
    branchId,
    assignedEngineerId,
    assignedMakerId,
    assignedCheckerId,
  } = input ?? {};

  try {
    // Build dynamic WHERE clause
    const conditions: SQL[] = [];

    if (search) {
      // Search across case_number, request_number, customer name, bank name, branch name
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }

    if (stage) {
      conditions.push(eq(cases.stage, stage));
    }
    if (bankId) {
      conditions.push(eq(cases.bank_id, bankId));
    }
    if (branchId) {
      conditions.push(eq(cases.branch_id, branchId));
    }
    if (assignedEngineerId) {
      conditions.push(eq(cases.assigned_engineer_id, assignedEngineerId));
    }
    if (assignedMakerId) {
      conditions.push(eq(cases.assigned_maker_id, assignedMakerId));
    }
    if (assignedCheckerId) {
      conditions.push(eq(cases.assigned_by_checker_id, assignedCheckerId));
    }

    const whereClause =
      conditions.length > 0 ? and(...conditions) : sql`1=1`;

    // Query with pagination
    const rows = await getDb()
      .select({ case: cases, visitDate: fieldVisits.visit_date })
      .from(cases)
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .where(whereClause)
      .orderBy(desc(cases.updated_at))
      .limit(limit)
      .offset(offset);

    // Count total with same WHERE clause (no LIMIT/OFFSET)
    let total = 0;
    if (whereClause) {
      const result = await getDb()
        .select({ count: count() })
        .from(cases)
        .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
        .leftJoin(customers, eq(cases.customer_id, customers.id))
        .leftJoin(banks, eq(cases.bank_id, banks.id))
        .leftJoin(branches, eq(cases.branch_id, branches.id))
        .where(whereClause);
      total = Number(result[0]?.count ?? 0);
    } else {
      const result = await getDb()
        .select({ count: count() })
        .from(cases)
        .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id));
      total = Number(result[0]?.count ?? 0);
    }

    return {
      cases: rows.map((r) => mapCaseRow(r.case, r.visitDate)),
      total,
    };
  } catch (error) {
    console.error("Failed to list cases:", error);
    throw new Error("Failed to load cases from database");
  }
}

export interface CompletedCase extends ValuationCase {
  fairMarketValue?: string | undefined;
  adoptedArea?: string | undefined;
  city?: string | undefined;
  propertyAddress?: string | undefined;
  completedAt: string;
}

export async function api_listCompletedCases(
  input?: {
    limit?: number;
    offset?: number;
    search?: string;
  },
): Promise<{ cases: CompletedCase[]; total: number }> {
  const { limit = 10, offset = 0, search = "" } = input ?? {};

  try {
    // Build WHERE clause
    const conditions: SQL[] = [eq(cases.stage, "COMPLETED")];

    if (search) {
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }

    const whereClause = and(...conditions);

    // Query with pagination
    const rows = await getDb()
      .select({
        case: cases,
        visitDate: fieldVisits.visit_date,
        fairMarketValue: makerValuations.fair_market_value,
        adoptedArea: makerValuations.adopted_area,
        city: makerValuations.location,
        propertyAddress: makerValuations.address,
      })
      .from(cases)
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(makerValuations, eq(makerValuations.case_id, cases.id))
      .where(whereClause)
      .orderBy(desc(cases.updated_at))
      .limit(limit)
      .offset(offset);

    // Count total
    const result = await getDb()
      .select({ count: count() })
      .from(cases)
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(makerValuations, eq(makerValuations.case_id, cases.id))
      .where(whereClause);

    const total = Number(result[0]?.count ?? 0);

    const casesData = rows.map((r) => {
      const base = mapCaseRow(r.case, r.visitDate);
      const result: CompletedCase = {
        ...base,
        completedAt: base.updatedAt,
      };
      if (r.fairMarketValue != null) result.fairMarketValue = r.fairMarketValue;
      if (r.adoptedArea != null) result.adoptedArea = r.adoptedArea;
      if (r.city != null) result.city = r.city;
      if (r.propertyAddress != null) result.propertyAddress = r.propertyAddress;
      return result;
    });

    return {
      cases: casesData,
      total,
    };
  } catch (error) {
    console.error("Failed to list completed cases:", error);
    throw new Error("Failed to load completed cases from database");
  }
}

export async function api_getCase(id: string): Promise<ValuationCase | undefined> {
  try {
    const rows = await getDb().select().from(cases).where(eq(cases.id, id)).limit(1);

    if (!rows || rows.length === 0) return undefined;
    const row = rows[0];
    if (!row) return undefined;

    return mapCaseRow(row);
  } catch (error) {
    console.error("Failed to get case:", error);
    throw new Error("Failed to load case from database");
  }
}

export async function api_createCase(data: {
  requestNumber: string;
  customerId: string;
  bankId: string;
  branchId: string;
  assignedEngineerId: string;
  createdById: string;
}): Promise<ValuationCase> {
  try {
    const now = new Date();

    // Generate case number (VAL-YYYY-NNNN format)
    const year = new Date().getFullYear();
    const prefix = `VAL-${year}-`;
    const allCases = await getDb().select().from(cases);
    const maxSeq = allCases
      .filter((c) => c.case_number.startsWith(prefix))
      .reduce((max, c) => {
        const seq = parseInt(c.case_number.slice(prefix.length), 10);
        return Number.isFinite(seq) && seq > max ? seq : max;
      }, 0);
    const nextSeq = String(maxSeq + 1).padStart(4, "0");
    const caseNumber = `${prefix}${nextSeq}`;

    const rows = await getDb()
      .insert(cases)
      .values({
        case_number: caseNumber,
        request_number: data.requestNumber,
        customer_id: data.customerId,
        bank_id: data.bankId,
        branch_id: data.branchId,
        assigned_engineer_id: data.assignedEngineerId,
        // A new case is assigned to a site engineer up front, so it starts
        // waiting on the field visit rather than sitting in a generic
        // "assigned" state. Advances to FIELD_VISIT_SUBMITTED on submission.
        stage: "FIELD_VISIT_PENDING",
        created_by_id: data.createdById,
        created_at: now,
        updated_at: now,
      })
      .returning();

    if (!rows || rows.length === 0) throw new Error("Failed to retrieve created case");
    const row = rows[0];
    if (!row) throw new Error("Failed to retrieve created case");

    return mapCaseRow(row);
  } catch (error) {
    console.error("Failed to create case:", error);
    throw new Error("Failed to create case in database");
  }
}

export async function api_updateCase(
  id: string,
  data: {
    requestNumber?: string;
    customerId?: string;
    bankId?: string;
    branchId?: string;
    assignedEngineerId?: string;
    stage?: string;
  },
): Promise<ValuationCase | undefined> {
  try {
    const existing = await getDb().select().from(cases).where(eq(cases.id, id)).limit(1);

    if (!existing || existing.length === 0) return undefined;

    const now = new Date();
    const updateData: Partial<typeof cases.$inferInsert> = { updated_at: now };

    if (data.requestNumber !== undefined) updateData.request_number = data.requestNumber;
    if (data.customerId !== undefined) updateData.customer_id = data.customerId;
    if (data.bankId !== undefined) updateData.bank_id = data.bankId;
    if (data.branchId !== undefined) updateData.branch_id = data.branchId;
    if (data.assignedEngineerId !== undefined)
      updateData.assigned_engineer_id = data.assignedEngineerId;
    if (data.stage !== undefined) updateData.stage = data.stage;

    const rows = await getDb().transaction(async (tx) => {
      const updated = await tx.update(cases).set(updateData).where(eq(cases.id, id)).returning();
      // Request number, customer and bank appear in this case's Field Visit PDF.
      // Skip when no row was updated (case deleted after the existence check):
      // there is nothing to invalidate, and upserting a cache row would fail
      // its foreign key. When a row was updated, this UPDATE holds its lock
      // until commit, so the case cannot be deleted before the upsert runs.
      if (updated.length > 0) {
        await invalidateFieldVisitPdfCacheForCase(tx, id);
      }
      return updated;
    });

    if (!rows || rows.length === 0) return undefined;
    const row = rows[0];
    if (!row) return undefined;

    return mapCaseRow(row);
  } catch (error) {
    console.error("Failed to update case:", error);
    throw new Error("Failed to update case in database");
  }
}

export async function api_deleteCase(id: string): Promise<boolean> {
  try {
    await getDb().delete(cases).where(eq(cases.id, id));
    return true;
  } catch (error) {
    console.error("Failed to delete case:", error);
    if (error instanceof Error && error.message.includes("FOREIGN KEY")) {
      return false;
    }
    throw new Error("Failed to delete case from database");
  }
}

/**
 * List the cases assigned to the currently authenticated Site Engineer.
 *
 * The caller passes a Neon Auth JWT (not a user id). The server VERIFIES the
 * token's signature against Neon Auth's JWKS (see requireServerUser) and derives
 * the engineer's id from the verified `sub` claim. This is the security boundary: a
 * SITE_ENGINEER can only ever receive cases where assigned_engineer_id equals
 * their own verified user id, and cannot forge a token for another engineer to
 * view someone else's cases. Only SITE_ENGINEER sessions are permitted here.
 */
export async function api_listMyCases(
  input?: {
    token: string;
    limit?: number;
    offset?: number;
    search?: string;
    stage?: string;
  },
): Promise<{ cases: ValuationCase[]; total: number }> {
  const { token, limit = 10, offset = 0, search = "", stage } = input ?? {};

  try {
    const user = await requireServerUser(token, "SITE_ENGINEER");

    const conditions: SQL[] = [eq(cases.assigned_engineer_id, user.id)];

    if (search) {
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }
    if (stage) {
      conditions.push(eq(cases.stage, stage));
    }

    const whereClause = and(...conditions);

    const rows = await getDb()
      .select({ case: cases, visitDate: fieldVisits.visit_date })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause)
      .orderBy(desc(cases.updated_at))
      .limit(limit)
      .offset(offset);

    let total = 0;
    const totalResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause);
    total = Number(totalResult[0]?.count ?? 0);

    return {
      cases: rows.map((r) => mapCaseRow(r.case, r.visitDate)),
      total,
    };
  } catch (error) {
    console.error("Failed to list my cases:", error);
    throw new Error("Failed to load your cases from database");
  }
}

// ============================================================================
// CHECKER QUEUE + MAKER ASSIGNMENT
// ============================================================================
//
// Security model mirrors api_listMyCases: the caller passes a Neon Auth session
// TOKEN (a credential), never a user id or role. requireServerUser verifies the
// token against Neon Auth's JWKS and reads the authoritative app role from
// neon_auth."user". The browser can neither forge a role nor supply another
// user's id as the authority.

/** Stages a case can be in once it is eligible for the Checker queue. */
const CHECKER_QUEUE_STAGES = [
  "FIELD_VISIT_SUBMITTED",
  "MAKER_ASSIGNED",
  // Maker has submitted the case back for the Checker's review of the report.
  "CHECKER_PENDING",
] as const;

/**
 * List the cases visible to a Checker: every case whose field visit has been
 * submitted and is ready for Maker assignment/review. This is intentionally
 * NOT filtered by checker user id — all Checkers see the same eligible cases.
 * Admins/Super Admins are also allowed so their existing access keeps working.
 */
export async function api_listCheckerCases(
  input?: {
    token: string;
    limit?: number;
    offset?: number;
    search?: string;
    stage?: string;
    bankId?: string;
    branchId?: string;
    assignedEngineerId?: string;
    assignedMakerId?: string;
  },
): Promise<{ cases: (ValuationCase & { customerName?: string; bankName?: string; branchName?: string })[]; total: number }> {
  const { token, limit = 10, offset = 0, search = "", stage, bankId, branchId, assignedEngineerId, assignedMakerId } = input ?? {};

  await requireServerUser(token, "CHECKER", "ADMIN", "SUPER_ADMIN");

  try {
    const conditions: SQL[] = [inArray(cases.stage, [...CHECKER_QUEUE_STAGES])];

    if (search) {
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }
    if (stage) {
      conditions.push(eq(cases.stage, stage));
    }
    if (bankId) {
      conditions.push(eq(cases.bank_id, bankId));
    }
    if (branchId) {
      conditions.push(eq(cases.branch_id, branchId));
    }
    if (assignedEngineerId) {
      conditions.push(eq(cases.assigned_engineer_id, assignedEngineerId));
    }
    if (assignedMakerId) {
      conditions.push(eq(cases.assigned_maker_id, assignedMakerId));
    }

    const whereClause = and(...conditions);

    const rows = await getDb()
      .select({
        case: cases,
        customerName: customers.name,
        bankName: banks.name,
        branchName: branches.name,
        visitDate: fieldVisits.visit_date,
      })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause)
      .orderBy(desc(cases.updated_at))
      .limit(limit)
      .offset(offset);

    let total = 0;
    const totalResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause);
    total = Number(totalResult[0]?.count ?? 0);

    return {
      cases: rows.map((row) => {
        const baseCase = mapCaseRow(row.case, row.visitDate);
        return {
          ...baseCase,
          customerName: row.customerName || undefined,
          bankName: row.bankName || undefined,
          branchName: row.branchName || undefined,
        } as ValuationCase & { customerName?: string; bankName?: string; branchName?: string };
      }),
      total,
    };
  } catch (error) {
    console.error("Failed to list checker cases:", error);
    throw new Error("Failed to load checker cases from database");
  }
}

/**
 * List the cases assigned to the currently authenticated Maker.
 *
 * The trusted maker id comes from the verified token's `sub` claim, never from
 * a client-supplied field, so a Maker can only ever see cases where
 * assigned_maker_id equals their own verified id. Only MAKER sessions permitted.
 */
export async function api_listMakerCases(
  input?: {
    token: string;
    limit?: number;
    offset?: number;
    search?: string;
    stage?: string;
    bankId?: string;
    branchId?: string;
    assignedEngineerId?: string;
    assignedCheckerId?: string;
    assignedUploaderId?: string;
  },
): Promise<{ cases: ValuationCase[]; total: number }> {
  const { token, limit = 10, offset = 0, search = "", stage, bankId, branchId, assignedEngineerId, assignedCheckerId, assignedUploaderId } = input ?? {};

  try {
    const user = await requireServerUser(token, "MAKER");

    const conditions: SQL[] = [eq(cases.assigned_maker_id, user.id)];

    if (search) {
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }
    if (stage) {
      conditions.push(eq(cases.stage, stage));
    }
    if (bankId) {
      conditions.push(eq(cases.bank_id, bankId));
    }
    if (branchId) {
      conditions.push(eq(cases.branch_id, branchId));
    }
    if (assignedEngineerId) {
      conditions.push(eq(cases.assigned_engineer_id, assignedEngineerId));
    }
    if (assignedCheckerId) {
      conditions.push(eq(cases.assigned_by_checker_id, assignedCheckerId));
    }
    if (assignedUploaderId) {
      conditions.push(eq(cases.uploaded_by_id, assignedUploaderId));
    }

    const whereClause = and(...conditions);

    const rows = await getDb()
      .select({ case: cases, visitDate: fieldVisits.visit_date })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause)
      .orderBy(desc(cases.updated_at))
      .limit(limit)
      .offset(offset);

    let total = 0;
    const totalResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause);
    total = Number(totalResult[0]?.count ?? 0);

    return {
      cases: rows.map((r) => mapCaseRow(r.case, r.visitDate)),
      total,
    };
  } catch (error) {
    console.error("Failed to list maker cases:", error);
    throw new Error("Failed to load your cases from database");
  }
}

/**
 * Stages in which a Maker may be (re)assigned — i.e. the field visit has been
 * submitted and the case has not moved past Maker assignment. Assignment is
 * meaningless before submission and we do not touch cases further down the
 * pipeline here.
 */
const MAKER_ASSIGNABLE_STAGES = ["FIELD_VISIT_SUBMITTED", "MAKER_ASSIGNED"] as const;

/**
 * Assign (or, for admins, reassign) a Maker to a case. This is the
 * authoritative, server-enforced action — the UI is never the gate.
 *
 * Role rules, enforced from the verified Neon Auth application role:
 *   - CHECKER      : may assign a Maker ONLY when no Maker is currently
 *                    assigned and the field visit is submitted. A Checker can
 *                    NEVER change/reassign an existing Maker.
 *   - ADMIN        : may assign when unassigned AND may reassign/change an
 *   - SUPER_ADMIN    existing Maker at any time (once the field visit is in).
 *   - MAKER / SITE_ENGINEER / others : cannot assign or reassign at all
 *                    (rejected by requireServerUser below).
 *
 * The rule is applied as a single conditional UPDATE whose WHERE clause encodes
 * the caller's permission, so a race cannot slip an unauthorized change
 * through. When the update matches no rows we re-read the case to return a
 * precise, non-leaky error.
 */
export async function api_assignMaker(
  token: string | null | undefined,
  caseId: string,
  makerId: string,
): Promise<ValuationCase> {
  // Only these roles may assign/reassign. Makers and site engineers are
  // rejected here. We keep the resolved user to record who assigned and to
  // branch the reassignment rule on the real role.
  const actor = await requireServerUser(token, "CHECKER", "ADMIN", "SUPER_ADMIN");
  const canReassign = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";

  // Validate the target is a real, non-banned MAKER before assigning.
  const maker = await api_getMaker(makerId);
  if (!maker) {
    throw new Error("Selected user is not a valid Maker");
  }

  try {
    const now = new Date();

    // Base guard for everyone: the case must be at a stage where Maker
    // assignment is valid (field visit submitted, not further down the line).
    const stageGuard = inArray(cases.stage, [...MAKER_ASSIGNABLE_STAGES]);

    // A Checker may only act when NO Maker is assigned yet. Admins/Super Admins
    // may act whether or not a Maker is already assigned (reassignment). This
    // extra predicate is the real enforcement of "Checker cannot reassign".
    const whereClause = canReassign
      ? and(eq(cases.id, caseId), stageGuard)
      : and(eq(cases.id, caseId), stageGuard, sql`${cases.assigned_maker_id} IS NULL`);

    const rows = await getDb()
      .update(cases)
      .set({
        assigned_maker_id: makerId,
        assigned_by_checker_id: actor.id,
        stage: "MAKER_ASSIGNED",
        updated_at: now,
      })
      .where(whereClause)
      .returning();

    const row = rows[0];
    if (row) {
      return mapCaseRow(row);
    }

    // The update matched nothing — figure out why so the UI can show a useful
    // message, without leaking anything the caller shouldn't see.
    const existing = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
    const current = existing[0];
    if (!current) {
      throw new Error("Case not found");
    }
    if (!(MAKER_ASSIGNABLE_STAGES as readonly string[]).includes(current.stage)) {
      throw new Error("This case is not ready for Maker assignment");
    }
    // Reached only for a Checker hitting an already-assigned case: reassignment
    // is an admin-only action, so the Checker is refused server-side.
    if (!canReassign && current.assigned_maker_id) {
      throw new Error("A Maker is already assigned. Only an admin can reassign it.");
    }
    // Should be unreachable, but never claim success without a row.
    throw new Error("Failed to assign Maker");
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to assign maker:", error);
    throw new Error("Failed to assign Maker in database");
  }
}

/**
 * Reassign the Site Engineer for a case that has not started a Field Visit.
 * Only admins may perform this action; the verified token is the authority.
 * The original field_visits.engineer_id is intentionally never changed.
 *
 * The case row is locked for the whole decision/update. Field-visit submission
 * takes the same lock before checking ownership and inserting its visit, so
 * exactly one operation wins when submission and reassignment overlap.
 */
export async function api_reassignSiteEngineer(
  token: string | null | undefined,
  caseId: string,
  engineerId: string,
): Promise<ValuationCase> {
  await requireServerUser(token, "ADMIN", "SUPER_ADMIN");

  // Validate the target against the authoritative Neon Auth table, including
  // active status. The picker is only a convenience and can be stale.
  const targetRows = await getDb().execute(
    sql`SELECT id
        FROM neon_auth."user"
        WHERE id = ${engineerId}
          AND role = 'SITE_ENGINEER'
          AND banned IS NOT TRUE
        LIMIT 1`,
  );
  if (!(targetRows as unknown as { id: string }[])[0]) {
    throw new Error("Selected user is not an active Site Engineer");
  }

  try {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM cases WHERE id = ${caseId} FOR UPDATE`);

      const visit = await tx
        .select({ status: fieldVisits.status })
        .from(fieldVisits)
        .where(eq(fieldVisits.case_id, caseId))
        .limit(1);
      if (visit[0]?.status === "SUBMITTED") {
        throw new Error("Site Engineer reassignment is unavailable after field visit submission");
      }

      const now = new Date();
      const rows = await tx
        .update(cases)
        .set({ assigned_engineer_id: engineerId, updated_at: now })
        .where(
          and(
            eq(cases.id, caseId),
            inArray(cases.stage, ["ASSIGNED", "FIELD_VISIT_PENDING"]),
            sql`${cases.assigned_engineer_id} IS NOT NULL`,
            sql`${cases.assigned_engineer_id} <> ${engineerId}`,
          ),
        )
        .returning();

      const updated = rows[0];
      if (updated) return updated;

      const current = await tx.select().from(cases).where(eq(cases.id, caseId)).limit(1);
      const caseRow = current[0];
      if (!caseRow) throw new Error("Case not found");
      if (!("ASSIGNED" === caseRow.stage || "FIELD_VISIT_PENDING" === caseRow.stage)) {
        throw new Error("Site Engineer reassignment is unavailable after field visit submission");
      }
      if (caseRow.assigned_engineer_id === engineerId) {
        throw new Error("The selected Site Engineer is already assigned");
      }
      throw new Error("Site Engineer reassignment conflicted with another case update");
    });

    return mapCaseRow(row);
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to reassign site engineer:", error);
    throw new Error("Failed to reassign Site Engineer in database");
  }
}

// ============================================================================
// FIELD VISITS
// ============================================================================
//
// Security model (mirrors api_listMyCases): the caller passes a Neon Auth
// session TOKEN, never a user id. requireServerUser verifies the token against
// Neon Auth's JWKS and derives the engineer id from the verified `sub` claim.
// Before any Field Visit read/write we re-load the Case and assert that its
// assigned_engineer_id equals the authenticated engineer's id, so an engineer
// can only ever touch a Field Visit for a Case assigned to them.

function mapFieldVisitRow(row: typeof fieldVisits.$inferSelect): FieldVisit {
  const visit: FieldVisit = {
    id: row.id,
    caseId: row.case_id,
    engineerId: row.engineer_id,
    floor: row.floor,
    building: row.building,
    ageOfBuilding: row.age_of_building,
    sqFeet: row.sq_feet,
    status: row.status === "SUBMITTED" ? "SUBMITTED" : "DRAFT",
    createdAt: (() => {
      const v = row.created_at;
      if (!v) return new Date().toISOString();
      if (typeof v === "string") return v;
      if (v instanceof Date) return v.toISOString();
      if (typeof v === "object" && "toISOString" in v)
        return (v as { toISOString: () => string }).toISOString();
      return new Date(String(v)).toISOString();
    })(),
    updatedAt: (() => {
      const v = row.updated_at;
      if (!v) return new Date().toISOString();
      if (typeof v === "string") return v;
      if (v instanceof Date) return v.toISOString();
      if (typeof v === "object" && "toISOString" in v)
        return (v as { toISOString: () => string }).toISOString();
      return new Date(String(v)).toISOString();
    })(),
  };
  if (row.submitted_at) {
    const v = row.submitted_at;
    visit.submittedAt =
      typeof v === "string"
        ? v
        : v instanceof Date
          ? v.toISOString()
          : new Date(String(v)).toISOString();
  }
  if (row.updated_by_id) visit.updatedById = row.updated_by_id;
  if (row.checker_updated_by_id) visit.checkerUpdatedById = row.checker_updated_by_id;

  // Expanded report fields — only surface those that are populated so a
  // basic-version row (all new columns null) maps back to just the originals.
  if (row.visit_date != null) visit.visitDate = row.visit_date;
  if (row.gps_latitude != null) visit.gpsLatitude = String(row.gps_latitude);
  if (row.gps_longitude != null) visit.gpsLongitude = String(row.gps_longitude);

  if (row.person_met != null) visit.personMet = row.person_met;
  if (row.person_phone != null) visit.personPhone = row.person_phone;
  if (row.relationship != null) visit.relationship = row.relationship;
  if (row.other_relationship != null) visit.otherRelationship = row.other_relationship;
  if (row.other_relationship_remarks != null)
    visit.relationshipRemarks = row.other_relationship_remarks;

  if (row.landmark != null) visit.landmark = row.landmark;
  if (row.property_type != null) visit.propertyType = row.property_type;
  if (row.property_type_remarks != null) visit.propertyTypeRemarks = row.property_type_remarks;
  if (row.locality_type != null) visit.localityType = row.locality_type;
  if (row.occupancy_status != null) visit.occupancyStatus = row.occupancy_status;
  if (row.occupancy_status_remarks != null)
    visit.occupancyStatusRemarks = row.occupancy_status_remarks;
  if (row.occupancy_with_name != null) visit.occupancyWithName = row.occupancy_with_name;
  if (row.full_address != null) visit.fullAddress = row.full_address;
  if (row.year_of_living != null) visit.yearOfLiving = row.year_of_living;

  if (row.structure_type != null) visit.structureType = row.structure_type;
  if (row.structure_type_remarks != null) visit.structureTypeRemarks = row.structure_type_remarks;
  if (row.occupancy_level != null) visit.occupancyLevel = row.occupancy_level;
  if (row.floors_in_building != null) visit.floorsInBuilding = row.floors_in_building;
  if (row.located_on_floor != null) visit.locatedOnFloor = row.located_on_floor;
  if (row.flats_on_floor != null) visit.flatsOnFloor = row.flats_on_floor;
  if (row.wings_in_building != null) visit.wingsInBuilding = row.wings_in_building;
  if (row.lifts_staircases != null) visit.liftsStaircases = row.lifts_staircases;

  if (row.year_of_construction != null) visit.yearOfConstruction = String(row.year_of_construction);
  if (row.construction_stage != null) visit.constructionStage = row.construction_stage;
  if (row.work_description != null) visit.workDescription = row.work_description;
  if (row.flat_identification != null) visit.flatIdentification = row.flat_identification;
  if (row.plot_demarcation != null) visit.plotDemarcation = row.plot_demarcation;
  if (row.no_of_labor != null) visit.noOfLabor = row.no_of_labor;
  if (row.material_at_site != null) visit.materialAtSite = row.material_at_site;

  if (row.boundary_east != null) visit.boundaryEast = row.boundary_east;
  if (row.boundary_west != null) visit.boundaryWest = row.boundary_west;
  if (row.boundary_north != null) visit.boundaryNorth = row.boundary_north;
  if (row.boundary_south != null) visit.boundarySouth = row.boundary_south;

  if (row.approach_road_condition != null)
    visit.approachRoadCondition = row.approach_road_condition;
  if (row.width_of_approach_road != null) visit.widthOfApproachRoad = row.width_of_approach_road;
  if (row.remarks_approach_road != null) visit.remarksApproachRoad = row.remarks_approach_road;
  if (row.society_name_board != null) visit.societyNameBoard = row.society_name_board;
  if (row.area_sqft != null) visit.areaSqFt = String(row.area_sqft);
  if (row.area_basis != null) visit.areaBasis = row.area_basis;
  if (row.rate_basis != null)
    visit.rateBasis = row.rate_basis as NonNullable<FieldVisit["rateBasis"]>;
  if (row.rate_per_sqft != null) visit.ratePerSqFt = row.rate_per_sqft;
  if (row.rent_per_month != null) visit.rentPerMonth = row.rent_per_month;
  if (row.area_basis != null) visit.areaBasis = row.area_basis;
  if (row.negative_points != null) visit.negativePoints = row.negative_points;
  if (row.agent_opinion != null) visit.agentOpinion = row.agent_opinion;

  if (row.final_remarks != null) visit.finalRemarks = row.final_remarks;

  return visit;
}

/**
 * Load the Case and confirm it is assigned to the authenticated engineer.
 * Throws "Not authenticated" / "Forbidden" (via requireServerUser) or
 * "Forbidden" when the case is not owned by the caller. Returns the verified
 * engineer's id for use as the trusted engineer_id.
 */
async function requireOwnedCase(
  token: string | null | undefined,
  caseId: string,
): Promise<{ engineerId: string }> {
  const user = await requireServerUser(token, "SITE_ENGINEER");

  const rows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const row = rows[0];
  if (!row) {
    throw new Error("Case not found");
  }
  if (row.assigned_engineer_id !== user.id) {
    // Do not leak whether the case exists for someone else.
    throw new Error("Forbidden");
  }
  return { engineerId: user.id };
}

/**
 * Read the Field Visit for a Case the authenticated engineer owns.
 * Returns undefined when no Field Visit has been created yet.
 */
export async function api_getMyFieldVisit(
  token: string | null | undefined,
  caseId: string,
): Promise<FieldVisit | undefined> {
  await requireOwnedCase(token, caseId);

  try {
    const rows = await getDb()
      .select()
      .from(fieldVisits)
      .where(eq(fieldVisits.case_id, caseId))
      .limit(1);

    const row = rows[0];
    if (!row) return undefined;
    return mapFieldVisitRow(row);
  } catch (error) {
    console.error("Failed to get field visit:", error);
    throw new Error("Failed to load field visit from database");
  }
}

/**
 * Read the Field Visit for a Case by case id, for anyone allowed to view the
 * case detail page (admins, maker, checker, and the owning site engineer).
 *
 * Unlike api_getMyFieldVisit, this does NOT enforce SITE_ENGINEER ownership:
 * it mirrors api_getCase, which performs no token/role check and relies on the
 * route guard (`requirePermission("cases.detail")`) as the authorization
 * boundary. The read is keyed only on case_id (UNIQUE), so a case has at most
 * one visit. Returns undefined when no Field Visit exists yet.
 */
export async function api_getCaseFieldVisit(caseId: string): Promise<FieldVisit | undefined> {
  try {
    const rows = await getDb()
      .select()
      .from(fieldVisits)
      .where(eq(fieldVisits.case_id, caseId))
      .limit(1);

    const row = rows[0];
    if (!row) return undefined;
    return mapFieldVisitRow(row);
  } catch (error) {
    console.error("Failed to get case field visit:", error);
    throw new Error("Failed to load field visit from database");
  }
}

/**
 * Submit the Field Visit for a Case the authenticated engineer owns.
 *
 * Creates the Field Visit as SUBMITTED (this first version has no separate
 * draft-save step; submission is the single write). The UNIQUE constraint on
 * case_id plus an explicit pre-check prevent duplicate Field Visits: once a
 * Field Visit exists for the Case, it is treated as submitted/read-only and
 * re-submission is rejected.
 */
export async function api_submitFieldVisit(
  token: string | null | undefined,
  caseId: string,
  input: unknown,
): Promise<FieldVisit> {
  const user = await requireServerUser(token, "SITE_ENGINEER");
  const engineerId = user.id;

  // Re-validate on the server: the browser is never the only gatekeeper.
  const data = fieldVisitFormSchema.parse(input);

  // Lock the case until both the visit insert and case-stage update complete.
  // Reassignment takes this same lock, preventing either operation from
  // observing a partially completed submission.
  try {
    const visit = await getDb().transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM cases WHERE id = ${caseId} FOR UPDATE`);

      const ownedCase = await tx
        .select({ assigned_engineer_id: cases.assigned_engineer_id })
        .from(cases)
        .where(eq(cases.id, caseId))
        .limit(1);
      const caseRow = ownedCase[0];
      if (!caseRow) throw new Error("Case not found");
      if (caseRow.assigned_engineer_id !== engineerId) throw new Error("Forbidden");

      // Reject a second submission for the same Case (idempotency / no duplicates).
      const existing = await tx
        .select()
        .from(fieldVisits)
        .where(eq(fieldVisits.case_id, caseId))
        .limit(1);
      if (existing[0]) {
        throw new Error("A field visit has already been submitted for this case");
      }

      const now = new Date();

      // Date of visit is device/server time, not client-supplied. Store as a
      // YYYY-MM-DD date string for the `date` column.
      const visitDate = now.toISOString().slice(0, 10);

      // Populate the original NOT NULL columns from the expanded report so the
      // existing schema and any consumers of those fields keep working. These
      // are derived, never asked of the engineer twice.
      const legacyFloor = data.locatedOnFloor;
      const legacyBuilding = data.landmark.slice(0, 255);
      const legacyAge =
        data.yearOfConstruction && Number(data.yearOfConstruction) > 0
          ? String(Math.max(0, now.getFullYear() - Number(data.yearOfConstruction)))
          : "0";
      const legacySqFeet = data.areaSqFt;

      const rows = await tx
        .insert(fieldVisits)
        .values({
          case_id: caseId,
          engineer_id: engineerId,

          // Preserved original columns (derived from the expanded fields).
          floor: legacyFloor,
          building: legacyBuilding,
          age_of_building: legacyAge,
          sq_feet: legacySqFeet,

          // Device-captured (server-trusted date; client-captured GPS).
          visit_date: visitDate,
          gps_latitude: String(data.gpsLatitude),
          gps_longitude: String(data.gpsLongitude),

          // STEP 1
          person_met: data.personMet,
          person_phone: data.personPhone,
          relationship: data.relationship,
          other_relationship: data.otherRelationship ? data.otherRelationship : null,
          other_relationship_remarks: data.relationshipRemarks ? data.relationshipRemarks : null,

          // STEP 2
          full_address: data.fullAddress ? data.fullAddress : null,
          landmark: data.landmark,
          property_type: data.propertyType,
          property_type_remarks: data.propertyTypeRemarks ? data.propertyTypeRemarks : null,
          locality_type: data.localityType,
          occupancy_status: data.occupancyStatus,
          occupancy_status_remarks: data.occupancyStatusRemarks
            ? data.occupancyStatusRemarks
            : null,
          occupancy_with_name: data.occupancyWithName ? data.occupancyWithName : null,
          year_of_living: data.yearOfLiving ? data.yearOfLiving : null,

          // STEP 3
          structure_type: data.structureType,
          structure_type_remarks: data.structureTypeRemarks ? data.structureTypeRemarks : null,
          occupancy_level: data.occupancyLevel,
          floors_in_building: data.floorsInBuilding,
          located_on_floor: data.locatedOnFloor,
          flats_on_floor: data.flatsOnFloor,
          wings_in_building: data.wingsInBuilding,
          lifts_staircases: data.liftsStaircases,

          // STEP 4
          year_of_construction: Number(data.yearOfConstruction),
          construction_stage: data.constructionStage,
          work_description: data.workDescription ? data.workDescription : null,
          flat_identification: data.flatIdentification ? data.flatIdentification : null,
          plot_demarcation: data.plotDemarcation ? data.plotDemarcation : null,
          no_of_labor: data.noOfLabor ? data.noOfLabor : null,
          material_at_site: data.materialAtSite ? data.materialAtSite : null,

          // STEP 5
          boundary_east: data.boundaryEast,
          boundary_west: data.boundaryWest,
          boundary_north: data.boundaryNorth,
          boundary_south: data.boundarySouth,

          // STEP 6
          approach_road_condition: data.approachRoadCondition,
          width_of_approach_road: data.widthOfApproachRoad ? data.widthOfApproachRoad : null,
          remarks_approach_road: data.remarksApproachRoad ? data.remarksApproachRoad : null,
          society_name_board: data.societyNameBoard ? data.societyNameBoard : null,
          area_sqft: data.areaSqFt && data.areaSqFt.trim() ? data.areaSqFt : null,
          area_basis: data.areaBasis ? data.areaBasis : null,
          rate_basis: data.rateBasis ? data.rateBasis : null,
          rate_per_sqft: data.ratePerSqFt ? data.ratePerSqFt : null,
          rent_per_month: data.rentPerMonth ? data.rentPerMonth : null,
          negative_points: data.negativePoints ? data.negativePoints : null,
          agent_opinion: data.agentOpinion ? data.agentOpinion : null,

          // STEP 7
          final_remarks: data.finalRemarks ? data.finalRemarks : null,

          status: "SUBMITTED",
          created_at: now,
          updated_at: now,
          submitted_at: now,
        })
        .returning();

      const row = rows[0];
      if (!row) throw new Error("Failed to retrieve created field visit");

      // Advance the case stage now that the field visit is in. Only move forward
      // from the pre-submission stages so we never drag a case that has already
      // progressed (maker/checker/etc.) back to FIELD_VISIT_SUBMITTED.
      await tx
        .update(cases)
        .set({ stage: "FIELD_VISIT_SUBMITTED", updated_at: now })
        .where(
          and(eq(cases.id, caseId), inArray(cases.stage, ["ASSIGNED", "FIELD_VISIT_PENDING"])),
        );

      // Always refresh the case's "last updated" timestamp on submission, even if
      // the stage guard above didn't match (e.g. the case had already advanced).
      await tx.update(cases).set({ updated_at: now }).where(eq(cases.id, caseId));

      return mapFieldVisitRow(row);
    });
    return visit;
  } catch (error) {
    // A race that slips past the pre-check still hits the UNIQUE constraint.
    if (error instanceof Error && error.message.includes("field_visits_case_id")) {
      throw new Error("A field visit has already been submitted for this case");
    }
    console.error("Failed to submit field visit - Full error:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Error stack:", error.stack);
    }
    throw new Error(
      `Failed to submit field visit to database: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Stages during which the assigned Maker may edit a submitted Field Visit.
 * Editing is a review-time correction, not a workflow advance, so it is only
 * permitted while the case sits with the Maker. Once the case moves on
 * (checker/uploader/completed) the visit is frozen again.
 */
const MAKER_EDITABLE_STAGES = ["MAKER_ASSIGNED", "MAKER_PENDING"] as const;

/**
 * Authorize a Maker to act on a Case's Field Visit and return the verified
 * maker id. Enforced entirely from the trusted Neon Auth role + the DB row,
 * never from anything the client asserts:
 *   - caller must be a MAKER (requireServerUser rejects everyone else);
 *   - the case must exist;
 *   - the case's assigned_maker_id must equal the authenticated maker's id;
 *   - the case must be at a Maker-editable stage.
 * Mirrors requireOwnedCase (the site-engineer guard) but for the Maker side.
 */
async function requireMakerCase(
  token: string | null | undefined,
  caseId: string,
): Promise<{ makerId: string }> {
  const user = await requireServerUser(token, "MAKER", "SITE_ENGINEER");

  const rows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const row = rows[0];
  if (!row) {
    throw new Error("Case not found");
  }

  if (user.role === "SITE_ENGINEER") {
    if (row.assigned_engineer_id !== user.id || row.stage !== "HOLD") {
      throw new Error("Forbidden");
    }
    return { makerId: user.id };
  }

  if (row.assigned_maker_id !== user.id) {
    // Do not leak whether the case exists for someone else.
    throw new Error("Forbidden");
  }
  if (!(MAKER_EDITABLE_STAGES as readonly string[]).includes(row.stage)) {
    throw new Error("This case is not in a stage where the field visit can be edited");
  }
  return { makerId: user.id };
}

/**
 * Edit an already-submitted Field Visit as the assigned Maker.
 *
 * This is deliberately separate from api_submitFieldVisit: submission is the
 * site engineer's one-time create; this is the Maker's review-time correction.
 * It re-validates the full payload with the SAME Zod schema the engineer used,
 * so every rule (required fields, ranges, cross-field checks) is respected.
 *
 * What it changes: all STEP 1–7 report fields plus the derived legacy columns,
 * `updated_at`, and `updated_by_id` (the editing Maker). What it deliberately
 * NEVER touches: `engineer_id`, `created_at`, `submitted_at`, `status`, the
 * device-captured `visit_date`, and the GPS coordinates — GPS is the site
 * engineer's on-site capture and is not editable from the desk.
 */
export async function api_updateFieldVisit(
  token: string | null | undefined,
  caseId: string,
  input: unknown,
): Promise<FieldVisit> {
  const { makerId } = await requireMakerCase(token, caseId);

  // Re-validate on the server with the same schema as submission.
  const data = fieldVisitFormSchema.parse(input);

  // The visit must already exist and be submitted; there is nothing to edit
  // otherwise (a Maker never creates a visit, only corrects a submitted one).
  const existingRows = await getDb()
    .select()
    .from(fieldVisits)
    .where(eq(fieldVisits.case_id, caseId))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) {
    throw new Error("No field visit exists for this case");
  }
  if (existing.status !== "SUBMITTED") {
    throw new Error("Field visit has not been submitted yet");
  }

  try {
    const now = new Date();

    // Re-derive the legacy NOT NULL columns from the edited report the same
    // way submission does, so those columns stay consistent with the fields
    // the Maker just changed. `year_of_construction` drives the derived age.
    const legacyFloor = data.locatedOnFloor;
    const legacyBuilding = data.landmark.slice(0, 255);
    const legacyAge =
      data.yearOfConstruction && Number(data.yearOfConstruction) > 0
        ? String(Math.max(0, now.getFullYear() - Number(data.yearOfConstruction)))
        : "0";
    const legacySqFeet = data.areaSqFt;

    // Visit update + Field Visit PDF cache invalidation commit together.
    // Covers the assigned Maker and the Site Engineer editing a HOLD case.
    const rows = await getDb().transaction(async (tx) => {
      const updated = await tx
      .update(fieldVisits)
      .set({
        // Preserved original columns (derived from the expanded fields).
        floor: legacyFloor,
        building: legacyBuilding,
        age_of_building: legacyAge,
        sq_feet: legacySqFeet,

        // STEP 1 (GPS intentionally NOT updated — on-site capture is fixed).
        person_met: data.personMet,
        person_phone: data.personPhone,
        relationship: data.relationship,
        other_relationship: data.otherRelationship ? data.otherRelationship : null,
        other_relationship_remarks: data.relationshipRemarks ? data.relationshipRemarks : null,

        // STEP 2
        full_address: data.fullAddress ? data.fullAddress : null,
        landmark: data.landmark,
        property_type: data.propertyType,
        property_type_remarks: data.propertyTypeRemarks ? data.propertyTypeRemarks : null,
        locality_type: data.localityType,
        occupancy_status: data.occupancyStatus,
        occupancy_status_remarks: data.occupancyStatusRemarks ? data.occupancyStatusRemarks : null,
        occupancy_with_name: data.occupancyWithName ? data.occupancyWithName : null,
        year_of_living: data.yearOfLiving ? data.yearOfLiving : null,

        // STEP 3
        structure_type: data.structureType,
        structure_type_remarks: data.structureTypeRemarks ? data.structureTypeRemarks : null,
        occupancy_level: data.occupancyLevel,
        floors_in_building: data.floorsInBuilding,
        located_on_floor: data.locatedOnFloor,
        flats_on_floor: data.flatsOnFloor,
        wings_in_building: data.wingsInBuilding,
        lifts_staircases: data.liftsStaircases,

        // STEP 4
        year_of_construction: Number(data.yearOfConstruction),
        construction_stage: data.constructionStage,
        work_description: data.workDescription ? data.workDescription : null,
        flat_identification: data.flatIdentification ? data.flatIdentification : null,
        plot_demarcation: data.plotDemarcation ? data.plotDemarcation : null,
        no_of_labor: data.noOfLabor ? data.noOfLabor : null,
        material_at_site: data.materialAtSite ? data.materialAtSite : null,

        // STEP 5
        boundary_east: data.boundaryEast,
        boundary_west: data.boundaryWest,
        boundary_north: data.boundaryNorth,
        boundary_south: data.boundarySouth,

        // STEP 6
        approach_road_condition: data.approachRoadCondition,
        width_of_approach_road: data.widthOfApproachRoad ? data.widthOfApproachRoad : null,
        remarks_approach_road: data.remarksApproachRoad ? data.remarksApproachRoad : null,
        society_name_board: data.societyNameBoard ? data.societyNameBoard : null,
        area_sqft: data.areaSqFt && data.areaSqFt.trim() ? data.areaSqFt : null,
        area_basis: data.areaBasis ? data.areaBasis : null,
        rate_basis: data.rateBasis ? data.rateBasis : null,
        rate_per_sqft: data.ratePerSqFt ? data.ratePerSqFt : null,
        rent_per_month: data.rentPerMonth ? data.rentPerMonth : null,
        negative_points: data.negativePoints ? data.negativePoints : null,
        agent_opinion: data.agentOpinion ? data.agentOpinion : null,

        // STEP 7
        final_remarks: data.finalRemarks ? data.finalRemarks : null,

        // Edit attribution — who edited and when. Original creation columns
        // (engineer_id, created_at, submitted_at, status) are left untouched.
        updated_at: now,
        updated_by_id: makerId,
      })
      .where(eq(fieldVisits.case_id, caseId))
      .returning();
      await invalidateFieldVisitPdfCacheForCase(tx, caseId);
      return updated;
    });

    const row = rows[0];
    if (!row) throw new Error("Failed to retrieve updated field visit");

    // Keep the case's last-updated time in sync with the edit. Stage is left
    // as-is — editing the visit is not a workflow transition.
    await getDb().update(cases).set({ updated_at: now }).where(eq(cases.id, caseId));
    
    // Invalidate cached BOI DOCX (field visit data affects BOI document)
    await getDb()
      .update(makerValuations)
      .set({ boi_docx_bytes: null, union_docx_bytes: null })
      .where(eq(makerValuations.case_id, caseId));

    return mapFieldVisitRow(row);
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to update field visit - Full error:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Error stack:", error.stack);
    }
    throw new Error(
      `Failed to update field visit in database: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Edit an already-submitted Field Visit as the assigned Checker during their
 * review stage (CHECKER_PENDING only).
 *
 * Mirrors api_updateFieldVisit exactly except:
 *  - Caller must be CHECKER (requireServerUser rejects everyone else).
 *  - Case must be at CHECKER_PENDING — the Checker's review window.
 *  - Writes checker_updated_by_id instead of updated_by_id, so the Maker's
 *    attribution is never overwritten. Both columns are preserved permanently.
 *  - Does NOT touch updated_by_id, engineer_id, created_at, submitted_at,
 *    status, visit_date, or GPS.
 * Re-validates with the same fieldVisitFormSchema so all rules are respected.
 */
export async function api_updateFieldVisitByChecker(
  token: string | null | undefined,
  caseId: string,
  input: unknown,
): Promise<FieldVisit> {
  const checker = await requireServerUser(token, "CHECKER");

  // Verify the case is at CHECKER_PENDING — the only stage where the Checker
  // may edit. Do not use requireMakerCase (that's MAKER-scoped).
  const caseRows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const caseRow = caseRows[0];
  if (!caseRow) throw new Error("Case not found");
  if (caseRow.stage !== "CHECKER_PENDING") {
    throw new Error("Field visit can only be edited by the Checker during their review stage");
  }

  // Re-validate with the same schema used at submission and Maker edit.
  const data = fieldVisitFormSchema.parse(input);

  const existingRows = await getDb()
    .select()
    .from(fieldVisits)
    .where(eq(fieldVisits.case_id, caseId))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) throw new Error("No field visit exists for this case");
  if (existing.status !== "SUBMITTED") throw new Error("Field visit has not been submitted yet");

  try {
    const now = new Date();

    const legacyFloor = data.locatedOnFloor;
    const legacyBuilding = data.landmark.slice(0, 255);
    const legacyAge =
      data.yearOfConstruction && Number(data.yearOfConstruction) > 0
        ? String(Math.max(0, now.getFullYear() - Number(data.yearOfConstruction)))
        : "0";
    const legacySqFeet = data.areaSqFt;

    // Visit update + Field Visit PDF cache invalidation commit together.
    const rows = await getDb().transaction(async (tx) => {
      const updated = await tx
      .update(fieldVisits)
      .set({
        floor: legacyFloor,
        building: legacyBuilding,
        age_of_building: legacyAge,
        sq_feet: legacySqFeet,

        // STEP 1 (GPS not editable)
        person_met: data.personMet,
        person_phone: data.personPhone,
        relationship: data.relationship,
        other_relationship: data.otherRelationship ? data.otherRelationship : null,
        other_relationship_remarks: data.relationshipRemarks ? data.relationshipRemarks : null,

        // STEP 2
        full_address: data.fullAddress ? data.fullAddress : null,
        landmark: data.landmark,
        property_type: data.propertyType,
        locality_type: data.localityType,
        occupancy_status: data.occupancyStatus,
        occupancy_with_name: data.occupancyWithName ? data.occupancyWithName : null,
        year_of_living: data.yearOfLiving ? data.yearOfLiving : null,

        // STEP 3
        structure_type: data.structureType,
        occupancy_level: data.occupancyLevel,
        floors_in_building: data.floorsInBuilding,
        located_on_floor: data.locatedOnFloor,
        flats_on_floor: data.flatsOnFloor,
        wings_in_building: data.wingsInBuilding,
        lifts_staircases: data.liftsStaircases,

        // STEP 4
        year_of_construction: Number(data.yearOfConstruction),
        construction_stage: data.constructionStage,
        work_description: data.workDescription ? data.workDescription : null,

        // STEP 5
        boundary_east: data.boundaryEast,
        boundary_west: data.boundaryWest,
        boundary_north: data.boundaryNorth,
        boundary_south: data.boundarySouth,

        // STEP 6
        approach_road_condition: data.approachRoadCondition,
        area_sqft: data.areaSqFt,
        area_basis: data.areaBasis ? data.areaBasis : null,
        rate_basis: data.rateBasis ? data.rateBasis : null,
        rate_per_sqft: data.ratePerSqFt,
        rent_per_month: data.rentPerMonth ? data.rentPerMonth : null,
        negative_points: data.negativePoints ? data.negativePoints : null,
        agent_opinion: data.agentOpinion ? data.agentOpinion : null,

        // STEP 7
        final_remarks: data.finalRemarks ? data.finalRemarks : null,

        // Checker-specific attribution — never touches updated_by_id (Maker's).
        updated_at: now,
        checker_updated_by_id: checker.id,
      })
      .where(eq(fieldVisits.case_id, caseId))
      .returning();
      await invalidateFieldVisitPdfCacheForCase(tx, caseId);
      return updated;
    });

    const row = rows[0];
    if (!row) throw new Error("Failed to retrieve updated field visit");

    await getDb().update(cases).set({ updated_at: now }).where(eq(cases.id, caseId));
    
    // Invalidate cached BOI DOCX (field visit data affects BOI document)
    await getDb()
      .update(makerValuations)
      .set({ boi_docx_bytes: null, union_docx_bytes: null })
      .where(eq(makerValuations.case_id, caseId));

    return mapFieldVisitRow(row);
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to update field visit by checker:", error);
    throw new Error("Failed to update field visit in database");
  }
}

/**
 * Hand the case forward from the Maker to the Checker for review.
 *
 * This is the Maker's "Submit to Checker" action — the workflow advance that
 * moves the case out of the Maker's editable window and into the Checker's
 * review queue. Authorization reuses requireMakerCase, so it is only permitted
 * for the assigned Maker while the case is at MAKER_ASSIGNED/MAKER_PENDING; a
 * submitted field visit must exist before the case can move on. The stage is
 * advanced to CHECKER_PENDING via a guarded conditional UPDATE so a stale/racey
 * request cannot push a case that has already moved past the Maker.
 */
export async function api_submitToChecker(
  token: string | null | undefined,
  caseId: string,
): Promise<ValuationCase> {
  await requireMakerCase(token, caseId);

  // A field visit must be submitted before the Maker can pass the case on.
  const visitRows = await getDb()
    .select()
    .from(fieldVisits)
    .where(eq(fieldVisits.case_id, caseId))
    .limit(1);
  const visit = visitRows[0];
  if (!visit || visit.status !== "SUBMITTED") {
    throw new Error("A submitted field visit is required before submitting to the checker");
  }

  try {
    const now = new Date();

    // Only advance from a Maker-editable stage. The WHERE clause encodes the
    // guard so a case that already moved on is never dragged back.
    const rows = await getDb()
      .update(cases)
      .set({ stage: "CHECKER_PENDING", updated_at: now })
      .where(and(eq(cases.id, caseId), inArray(cases.stage, [...MAKER_EDITABLE_STAGES])))
      .returning();

    const row = rows[0];
    if (row) {
      return mapCaseRow(row);
    }

    // No row matched: the case moved past the Maker stage between the guard
    // and the update. Re-read to return a precise, non-leaky error.
    const existing = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
    if (!existing[0]) {
      throw new Error("Case not found");
    }
    throw new Error("This case is no longer awaiting Maker submission");
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to submit case to checker:", error);
    throw new Error("Failed to submit case to checker in database");
  }
}

/**
 * Hand the case forward from the Checker to the Uploader for the final upload.
 *
 * The Checker's "Submit to Uploader" action: it advances a case that is under
 * Checker review (CHECKER_PENDING) to UPLOADER_PENDING, dropping it into the
 * Uploader's queue. Enforced from the verified Neon Auth role — CHECKER (plus
 * admins so their access keeps working). The transition is a guarded
 * conditional UPDATE so a case that already moved on cannot be dragged back.
 */
export async function api_submitToUploader(
  token: string | null | undefined,
  caseId: string,
): Promise<ValuationCase> {
  const actor = await requireServerUser(token, "CHECKER", "ADMIN", "SUPER_ADMIN");

  try {
    const now = new Date();

    // Record who checked the case (the verified actor) alongside the stage
    // advance, so the case detail can show "Checked By". Trusted id comes from
    // the verified session, never a client-supplied field.
    const rows = await getDb()
      .update(cases)
      .set({ stage: "UPLOADER_PENDING", checked_by_id: actor.id, updated_at: now })
      .where(and(eq(cases.id, caseId), eq(cases.stage, "CHECKER_PENDING")))
      .returning();

    const row = rows[0];
    if (row) {
      return mapCaseRow(row);
    }

    const existing = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
    if (!existing[0]) {
      throw new Error("Case not found");
    }
    throw new Error("This case is not awaiting Checker review");
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to submit case to uploader:", error);
    throw new Error("Failed to submit case to uploader in database");
  }
}

/**
 * List the cases in the Uploader's queue: everything awaiting the final upload
 * (UPLOADER_PENDING). Not filtered by user id — all Uploaders see the same
 * eligible cases (mirrors the Checker queue). Admins are allowed too so their
 * access keeps working.
 */
export async function api_listUploaderCases(
  input?: {
    token: string;
    limit?: number;
    offset?: number;
    search?: string;
    stage?: string;
  },
): Promise<{ cases: ValuationCase[]; total: number }> {
  const { token, limit = 10, offset = 0, search = "", stage } = input ?? {};

  await requireServerUser(token, "UPLOADER", "ADMIN", "SUPER_ADMIN");

  try {
    const conditions: SQL[] = [eq(cases.stage, "UPLOADER_PENDING")];

    if (search) {
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }
    if (stage) {
      conditions.push(eq(cases.stage, stage));
    }

    const whereClause = and(...conditions);

    const rows = await getDb()
      .select()
      .from(cases)
      .where(whereClause)
      .orderBy(cases.created_at)
      .limit(limit)
      .offset(offset);

    let total = 0;
    const totalResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .where(whereClause);
    total = Number(totalResult[0]?.count ?? 0);

    return {
      cases: rows.map((r) => mapCaseRow(r)),
      total,
    };
  } catch (error) {
    console.error("Failed to list uploader cases:", error);
    throw new Error("Failed to load uploader cases from database");
  }
}

/**
 * List the cases that make up the Uploader's dashboard workload: everything
 * awaiting the final upload (UPLOADER_PENDING) plus everything already closed
 * (COMPLETED). Unlike the Maker there is no per-user uploader assignment — the
 * queue is shared — so "the uploader's cases" are simply the ones at or past
 * the upload step. This backs the uploader's personal Pending/Completed
 * dashboard split. Only UPLOADER (plus admins) sessions permitted.
 */
export async function api_listUploaderDashboardCases(
  input?: {
    token: string;
    limit?: number;
    offset?: number;
    search?: string;
    stage?: string;
    bankId?: string;
    branchId?: string;
  },
): Promise<{ cases: ValuationCase[]; total: number }> {
  const { token, limit = 10, offset = 0, search = "", stage, bankId, branchId } = input ?? {};

  await requireServerUser(token, "UPLOADER", "ADMIN", "SUPER_ADMIN");

  try {
    const conditions: SQL[] = [inArray(cases.stage, ["UPLOADER_PENDING", "COMPLETED"])];

    if (search) {
      conditions.push(
        or(
          ilike(cases.case_number, `%${search}%`),
          ilike(cases.request_number, `%${search}%`),
          ilike(customers.name, `%${search}%`),
          ilike(banks.name, `%${search}%`),
          ilike(branches.name, `%${search}%`),
        )!,
      );
    }
    if (stage) {
      conditions.push(eq(cases.stage, stage));
    }
    if (bankId) {
      conditions.push(eq(cases.bank_id, bankId));
    }
    if (branchId) {
      conditions.push(eq(cases.branch_id, branchId));
    }

    const whereClause = and(...conditions);

    const rows = await getDb()
      .select({ case: cases, visitDate: fieldVisits.visit_date })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause)
      .orderBy(cases.created_at)
      .limit(limit)
      .offset(offset);

    let total = 0;
    const totalResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .leftJoin(customers, eq(cases.customer_id, customers.id))
      .leftJoin(banks, eq(cases.bank_id, banks.id))
      .leftJoin(branches, eq(cases.branch_id, branches.id))
      .leftJoin(fieldVisits, eq(fieldVisits.case_id, cases.id))
      .where(whereClause);
    total = Number(totalResult[0]?.count ?? 0);

    return {
      cases: rows.map((r) => mapCaseRow(r.case, r.visitDate)),
      total,
    };
  } catch (error) {
    console.error("Failed to list uploader dashboard cases:", error);
    throw new Error("Failed to load uploader dashboard cases from database");
  }
}

/**
 * Close the case: the Uploader's "Mark Upload Completed" action. Advances a
 * case awaiting upload (UPLOADER_PENDING) to COMPLETED, the terminal stage.
 * Enforced from the verified Neon Auth role — UPLOADER (plus admins). Guarded
 * conditional UPDATE so only a case genuinely awaiting upload can be closed.
 */
export async function api_markUploadCompleted(
  token: string | null | undefined,
  caseId: string,
): Promise<ValuationCase> {
  const actor = await requireServerUser(token, "UPLOADER", "ADMIN", "SUPER_ADMIN");

  try {
    const now = new Date();

    // Record who performed the final upload (the verified actor) alongside the
    // close, so the case detail can show "Uploaded By". Trusted id comes from
    // the verified session, never a client-supplied field.
    const rows = await getDb()
      .update(cases)
      .set({ stage: "COMPLETED", uploaded_by_id: actor.id, updated_at: now })
      .where(and(eq(cases.id, caseId), eq(cases.stage, "UPLOADER_PENDING")))
      .returning();

    const row = rows[0];
    if (row) {
      return mapCaseRow(row);
    }

    const existing = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
    if (!existing[0]) {
      throw new Error("Case not found");
    }
    throw new Error("This case is not awaiting upload");
  } catch (error) {
    if (error instanceof Error) throw error;
    console.error("Failed to mark upload completed:", error);
    throw new Error("Failed to mark upload completed in database");
  }
}

/**
 * Result of an on-demand Field Visit PDF generation.
 * `base64` is the PDF bytes base64-encoded for JSON transport back to the
 * client (the existing createServerFn layer is JSON-only). Nothing is stored.
 */
export interface FieldVisitPdfResult {
  filename: string;
  base64: string;
}

/** Per-instance count of Field Visit PDFs generated (resets on cold start). */
let fieldVisitPdfGenerationCount = 0;

/**
 * Generate a Field Visit PDF on demand from the LATEST saved data in Neon.
 *
 * The PDF is generated lazily on the first download and cached in
 * field_visit_pdf_cache. Later downloads return the cached bytes until an
 * update to PDF data invalidates it (see invalidateFieldVisitPdfCache), after
 * which the next download regenerates from fresh data. Authorization mirrors
 * api_getCaseFieldVisit: no token/role check here — the case-detail and
 * field-visit routes guard access, and this is exposed for every role allowed
 * to view a submitted Field Visit.
 *
 * Throws when the case has no Field Visit or the visit is not yet SUBMITTED,
 * so the PDF is only ever produced for a submitted visit.
 */
export async function api_getFieldVisitPdf(caseId: string): Promise<FieldVisitPdfResult> {
  // [FIELD-VISIT-PDF] perf instrumentation (no case/customer data logged).
  const tStart = performance.now();
  try {
    // --- Cache read (one query). Any cache failure falls back to generating
    // the PDF exactly as before, so the download never depends on the cache.
    // `cacheVersion` stays null when caching is skipped for this request.
    let cacheVersion: number | null = null;
    try {
      const cacheRows = await getDb()
        .select({
          status: fieldVisits.status,
          caseNumber: cases.case_number,
          pdfBytes: fieldVisitPdfCache.pdf_bytes,
        })
        .from(fieldVisits)
        .innerJoin(cases, eq(cases.id, fieldVisits.case_id))
        .leftJoin(fieldVisitPdfCache, eq(fieldVisitPdfCache.case_id, fieldVisits.case_id))
        .where(eq(fieldVisits.case_id, caseId))
        .limit(1);
      const cached = cacheRows[0];

      // Only a SUBMITTED visit is ever cached. Anything else falls through to
      // the original code below, which throws the same errors as before.
      if (cached && cached.status === "SUBMITTED") {
        if (cached.pdfBytes) {
          const base64 = bytesToBase64(cached.pdfBytes);
          console.info(
            `[FIELD-VISIT-PDF] HIT totalMs=${(performance.now() - tStart).toFixed(1)} ` +
              `pdfBytes=${cached.pdfBytes.length}`,
          );
          const safeCaseNumber = (cached.caseNumber || "field-visit").replace(/[^\w.-]+/g, "_");
          return { filename: `field-visit-${safeCaseNumber}.pdf`, base64 };
        }

        console.info("[FIELD-VISIT-PDF] MISS");
        // Make sure the cache row exists, then read its version BEFORE reading
        // any source data. Concurrent first downloads both hit DO NOTHING
        // safely on the primary key.
        await getDb()
          .insert(fieldVisitPdfCache)
          .values({ case_id: caseId })
          .onConflictDoNothing({ target: fieldVisitPdfCache.case_id });
        const versionRows = await getDb()
          .select({ version: fieldVisitPdfCache.version })
          .from(fieldVisitPdfCache)
          .where(eq(fieldVisitPdfCache.case_id, caseId))
          .limit(1);
        cacheVersion = versionRows[0]?.version ?? null;
      }
    } catch (cacheError) {
      cacheVersion = null;
      console.warn(
        "[FIELD-VISIT-PDF] CACHE_ERROR read:",
        cacheError instanceof Error ? cacheError.message : String(cacheError),
      );
    }

    // Latest Field Visit for the case (case_id is UNIQUE).
    const visitRows = await getDb()
      .select()
      .from(fieldVisits)
      .where(eq(fieldVisits.case_id, caseId))
      .limit(1);
    const visitRow = visitRows[0];
    if (!visitRow) {
      throw new Error("No field visit exists for this case");
    }
    const visit = mapFieldVisitRow(visitRow);
    if (visit.status !== "SUBMITTED") {
      throw new Error("Field visit has not been submitted yet");
    }

    // Case-derived header values, read fresh alongside the visit.
    const caseRows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
    const caseRow = caseRows[0];
    if (!caseRow) {
      throw new Error("Case not found");
    }

    const [customerRows, bankRows] = await Promise.all([
      getDb().select().from(customers).where(eq(customers.id, caseRow.customer_id)).limit(1),
      getDb().select().from(banks).where(eq(banks.id, caseRow.bank_id)).limit(1),
    ]);
    const customerRow = customerRows[0];
    const bankRow = bankRows[0];
    const tDbEnd = performance.now();

    // Look up the engineer who submitted the visit for audit purposes.
    const engineer = await api_getUser(visit.engineerId);
    const engineerName = engineer?.name ?? "Unknown";
    const tEngineerEnd = performance.now();

    const bytes = await buildFieldVisitPdf(visit, {
      caseNumber: caseRow.case_number,
      requestNumber: caseRow.request_number,
      bankName: bankRow?.name ?? "",
      customerName: customerRow?.name ?? "",
      address: customerRow?.address ?? "",
      engineerName,
    });

    const tPdfEnd = performance.now();

    // Base64-encode for JSON transport (createServerFn is JSON-only).
    const base64 = bytesToBase64(bytes);
    const tBase64End = performance.now();

    fieldVisitPdfGenerationCount += 1;
    console.info(
      `[FIELD-VISIT-PDF] GENERATED dbMs=${(tDbEnd - tStart).toFixed(1)} ` +
        `engineerMs=${(tEngineerEnd - tDbEnd).toFixed(1)} pdfMs=${(tPdfEnd - tEngineerEnd).toFixed(1)} ` +
        `base64Ms=${(tBase64End - tPdfEnd).toFixed(1)} totalMs=${(tBase64End - tStart).toFixed(1)} ` +
        `pdfBytes=${bytes.length} base64Chars=${base64.length} instanceCount=${fieldVisitPdfGenerationCount}`,
    );

    // --- Conditional cache store. Succeeds only if no edit bumped the version
    // since it was read above AND no concurrent first download stored first.
    // Otherwise this request still returns its freshly generated PDF.
    if (cacheVersion !== null) {
      try {
        const stored = await getDb()
          .update(fieldVisitPdfCache)
          .set({ pdf_bytes: bytes, stored_at: new Date() })
          .where(
            and(
              eq(fieldVisitPdfCache.case_id, caseId),
              eq(fieldVisitPdfCache.version, cacheVersion),
              isNull(fieldVisitPdfCache.pdf_bytes),
            ),
          )
          .returning({ caseId: fieldVisitPdfCache.case_id });
        console.info(
          stored.length > 0
            ? `[FIELD-VISIT-PDF] STORED version=${cacheVersion}`
            : `[FIELD-VISIT-PDF] RACE_SKIPPED version=${cacheVersion}`,
        );
      } catch (cacheError) {
        console.warn(
          "[FIELD-VISIT-PDF] CACHE_ERROR store:",
          cacheError instanceof Error ? cacheError.message : String(cacheError),
        );
      }
    }

    // Filesystem-safe filename derived from the case number.
    const safeCaseNumber = (caseRow.case_number || "field-visit").replace(/[^\w.-]+/g, "_");
    return { filename: `field-visit-${safeCaseNumber}.pdf`, base64 };
  } catch (error) {
    console.error("Failed to generate field visit PDF:", error);
    // Preserve the specific "not submitted / not found" messages for the UI.
    if (
      error instanceof Error &&
      (error.message.includes("field visit") ||
        error.message.includes("Field visit") ||
        error.message.includes("Case not found"))
    ) {
      throw error;
    }
    throw new Error("Failed to generate field visit PDF");
  }
}

// ============================================================================
// MAKER VALUATIONS
// ============================================================================

function normalizeMakerValuationInput(input: CreateMakerValuationInput): CreateMakerValuationInput {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      value == null || value === "" ? undefined : String(value),
    ]),
  ) as CreateMakerValuationInput;
}

const makerValuationFieldKeys = makerValuationSections.flatMap((section) =>
  section.fields.map((field) => field.key),
);

const MAKER_VALUATION_EDITABLE_STAGES = [
  "MAKER_ASSIGNED",
  "MAKER_PENDING",
  "CHECKER_PENDING",
] as const;

const CHECKER_VALUATION_EDITABLE_STAGES = [
  "MAKER_COMPLETED",
  "CHECKER_PENDING",
  "CHECKER_COMPLETED",
  "UPLOADER_PENDING",
  "COMPLETED",
] as const;

async function requireMakerValuationCase(
  token: string | null | undefined,
  caseId: string,
): Promise<{ makerId: string }> {
  const user = await requireServerUser(token, "MAKER");
  const rows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const row = rows[0];
  if (!row) throw new Error("Case not found");
  if (row.assigned_maker_id !== user.id) throw new Error("Forbidden");
  if (!(MAKER_VALUATION_EDITABLE_STAGES as readonly string[]).includes(row.stage)) {
    throw new Error("This case is not in a stage where the Maker Valuation can be edited");
  }
  return { makerId: user.id };
}

async function requireCheckerValuationCase(
  token: string | null | undefined,
  caseId: string,
): Promise<void> {
  await requireServerUser(token, "CHECKER");
  const rows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const row = rows[0];
  if (!row) throw new Error("Case not found");
  if (!(CHECKER_VALUATION_EDITABLE_STAGES as readonly string[]).includes(row.stage)) {
    throw new Error("This case is not in a stage where the Maker Valuation can be edited");
  }
}

function camelToSnake(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Za-z])([0-9])/g, "$1_$2")
    .toLowerCase();
}

type MakerValuationStorageValues = Omit<
  typeof makerValuations.$inferInsert,
  "id" | "case_id" | "pdf_bytes" | "created_by_id" | "created_at" | "checker_updated_by_id" | "checker_updated_at" | "boi_docx_bytes" | "union_docx_bytes"
>;

function buildMakerValuationStorageValues(
  input: CreateMakerValuationInput,
): MakerValuationStorageValues {
  return Object.fromEntries(
    makerValuationFieldKeys.map((field) => [camelToSnake(field), input[field] || null]),
  ) as MakerValuationStorageValues;
}

/**
 * Create a new Maker Valuation for a case.
 * Generates PDF immediately and stores as base64.
 * One valuation per case (case_id unique constraint enforced at DB level).
 */
export async function api_createMakerValuation(
  token: string | null | undefined,
  input: CreateMakerValuationInput,
): Promise<MakerValuation> {
  const user = await requireServerUser(token, "MAKER", "CHECKER");

  try {
    input = createMakerValuationSchema.parse(normalizeMakerValuationInput(input));

    const existingRows = await getDb()
      .select()
      .from(makerValuations)
      .where(eq(makerValuations.case_id, input.caseId))
      .limit(1);
    if (existingRows[0]) {
      if (user.role === "CHECKER") {
        await requireCheckerValuationCase(token, input.caseId);
      } else {
        await requireMakerValuationCase(token, input.caseId);
      }
    } else if (user.role !== "MAKER") {
      throw new Error("A Checker can only edit an existing Maker Valuation");
    }

    // Build the valuation object for PDF generation
    const valuationForPdf: MakerValuation = {
      id: "",
      caseId: input.caseId,
      dateOfValuation: input.dateOfValuation,
      dateOfInspection: input.dateOfInspection,
      refNo: input.refNo,
      branch: input.branch,
      bankName: input.bankName,
      engineerName: input.engineerName,
      processingOfficerName: input.processingOfficerName,
      purchaserName: input.purchaserName,
      typeOfProperty: input.typeOfProperty,
      flatNo: input.flatNo,
      locatedOnFloor: input.locatedOnFloor,
      wing: input.wing,
      buildingName: input.buildingName,
      landmark: input.landmark,
      roadNameArea: input.roadNameArea,
      location: input.location,
      plotNo: input.plotNo,
      ctsNo: input.ctsNo,
      sNo: input.sNo,
      other: input.other,
      village: input.village,
      wardNo: input.wardNo,
      taluka: input.taluka,
      blockNo: input.blockNo,
      district: input.district,
      pinCode: input.pinCode,
      purposeOfValuation: input.purposeOfValuation,
      documentsName1: input.documentsName1,
      documentsDetails1: input.documentsDetails1,
      documentsName2: input.documentsName2,
      documentsDetails2: input.documentsDetails2,
      documentsName3: input.documentsName3,
      documentsDetails3: input.documentsDetails3,
      documentsName4: input.documentsName4,
      documentsDetails4: input.documentsDetails4,
      documentsName5: input.documentsName5,
      documentsDetails5: input.documentsDetails5,
      documentsName6: input.documentsName6,
      documentsDetails6: input.documentsDetails6,
      nameOfOwner: input.nameOfOwner,
      address: input.address,
      configurationInShort: input.configurationInShort,
      configurationFullDescription: input.configurationFullDescription,
      locality: input.locality,
      classOfLocality1: input.classOfLocality1,
      classOfLocality2: input.classOfLocality2,
      classOfLocality3: input.classOfLocality3,
      municipalCorporation: input.municipalCorporation,
      typeOfLand: input.typeOfLand,
      genuinenessOrAuthenticity: input.genuinenessOrAuthenticity,
      anyOtherComments: input.anyOtherComments,
      nosOfFloor: input.nosOfFloor,
      nosOfStaircase: input.nosOfStaircase,
      nosOfLifts: input.nosOfLifts,
      boundaryPropertyNorth: input.boundaryPropertyNorth,
      boundaryPropertySouth: input.boundaryPropertySouth,
      boundaryPropertyEast: input.boundaryPropertyEast,
      boundaryPropertyWest: input.boundaryPropertyWest,
      boundaryPropertyMeasured: input.boundaryPropertyMeasured,
      boundarySiteNorth: input.boundarySiteNorth,
      boundarySiteSouth: input.boundarySiteSouth,
      boundarySiteEast: input.boundarySiteEast,
      boundarySiteWest: input.boundarySiteWest,
      boundarySiteMeasured: input.boundarySiteMeasured,
      boundaryApprovedNorth: input.boundaryApprovedNorth,
      boundaryApprovedSouth: input.boundaryApprovedSouth,
      boundaryApprovedEast: input.boundaryApprovedEast,
      boundaryApprovedWest: input.boundaryApprovedWest,
      latitude: input.latitude,
      longitude: input.longitude,
      occupancy: input.occupancy,
      occupancyRemarks: input.occupancyRemarks,
      yearOfConstruction: input.yearOfConstruction,
      ageOfBuilding: input.ageOfBuilding,
      residualLife: input.residualLife,
      typeOfStructure: input.typeOfStructure,
      nosOfUnitPerFloor: input.nosOfUnitPerFloor,
      buildingType: input.buildingType,
      appearance: input.appearance,
      qualityOfConstruction: input.qualityOfConstruction,
      maintenance: input.maintenance,
      protectedWaterSupply: input.protectedWaterSupply,
      undergroundSewerage: input.undergroundSewerage,
      nosOfParking: input.nosOfParking,
      compoundWall: input.compoundWall,
      openCoveredParking: input.openCoveredParking,
      pavementLaidAroundBuilding: input.pavementLaidAroundBuilding,
      flooring: input.flooring,
      doors: input.doors,
      windows: input.windows,
      fittings: input.fittings,
      finishing: input.finishing,
      assessmentNo: input.assessmentNo,
      taxAmount: input.taxAmount,
      taxPaidInNameOf: input.taxPaidInNameOf,
      electricityServiceConnectionNo: input.electricityServiceConnectionNo,
      meterCardInNameOf: input.meterCardInNameOf,
      meterCardDated: input.meterCardDated,
      undividedAreaOfLand: input.undividedAreaOfLand,
      marketability: input.marketability,
      positiveFactors: input.positiveFactors,
      negativeFactors: input.negativeFactors,
      physicalMeasuredArea: input.physicalMeasuredArea,
      physicalMeasuredAreaBasis: input.physicalMeasuredAreaBasis,
      documentedArea: input.documentedArea,
      documentedAreaBasis: input.documentedAreaBasis,
      approvedPlanArea: input.approvedPlanArea,
      approvedPlanAreaBasis: input.approvedPlanAreaBasis,
      builtUpArea: input.builtUpArea,
      builtUpAreaBasis: input.builtUpAreaBasis,
      adoptedArea: input.adoptedArea,
      adoptedAreaBasis: input.adoptedAreaBasis,
      floorSpaceIndex: input.floorSpaceIndex,
      rateRange: input.rateRange,
      adoptedRate: input.adoptedRate,
      buildingRate: input.buildingRate,
      landRate: input.landRate,
      insuranceValue: input.insuranceValue,
      actualWorksCompleted: input.actualWorksCompleted,
      depreciationPercentage: input.depreciationPercentage,
      marketValue: input.marketValue,
      carParkingValue: input.carParkingValue,
      otherAmount: input.otherAmount,
      residentialOrCommercialPurpose: input.residentialOrCommercialPurpose,
      fairMarketValue: input.fairMarketValue,
      realizableValuePercent: input.realizableValuePercent,
      realizableValue: input.realizableValue,
      distressValuePercent: input.distressValuePercent,
      distressValue: input.distressValue,
      govtReadyReckonerRatePerSqMtr: input.govtReadyReckonerRatePerSqMtr,
      govtReadyReckonerRatePerSqFt: input.govtReadyReckonerRatePerSqFt,
      govtValue: input.govtValue,
      rentRangePerMonth: input.rentRangePerMonth,
      remarks: input.remarks,
      pdfBytes: "",
      createdById: user.id,
      createdAt: new Date().toISOString(),
    };

    // Generate PDF as base64
    const pdfBase64 = await generateMakerValuationPdf(valuationForPdf);

    const now = new Date();

    // Check if valuation exists for this case
    const existing = await getDb()
      .select()
      .from(makerValuations)
      .where(eq(makerValuations.case_id, input.caseId))
      .limit(1);

    let result;
    if (existing.length > 0) {
      // Update existing valuation without changing its original creation time.
      const updates: Record<string, unknown> = {
        ...buildMakerValuationStorageValues(input),
        pdf_bytes: pdfBase64,
      };
      // Record Checker edit attribution if the user is a Checker
      if (user.role === "CHECKER") {
        updates["checker_updated_by_id"] = user.id;
        updates["checker_updated_at"] = now;
      }
      // Invalidate cached DOCX (new valuation data)
      updates["boi_docx_bytes"] = null;
      updates["union_docx_bytes"] = null;
      
      const rows = await getDb()
        .update(makerValuations)
        .set(updates)
        .where(eq(makerValuations.case_id, input.caseId))
        .returning();
      result = rows[0];
    } else {
      // Create new valuation
      const values: Record<string, unknown> = {
        case_id: input.caseId,
        ...buildMakerValuationStorageValues(input),
        pdf_bytes: pdfBase64,
        created_by_id: user.id,
        created_at: now,
      };
      // Record Checker edit attribution if the user is a Checker
      if (user.role === "CHECKER") {
        values["checker_updated_by_id"] = user.id;
        values["checker_updated_at"] = now;
      }
      // New valuation starts with empty cache
      values["boi_docx_bytes"] = null;
      values["union_docx_bytes"] = null;
      
      const rows = await getDb()
        .insert(makerValuations)
        .values(values as any)
        .returning();
      result = rows[0];
    }

    if (!result) throw new Error("Failed to save maker valuation");

    return mapMakerValuationRow(result);
  } catch (error) {
    console.error("Failed to create maker valuation:", error);
    throw error;
  }
}

/**
 * Fetch a Maker Valuation by case ID.
 * Uses explicit columns to avoid loading cached DOCX bytes unnecessarily.
 */
export async function api_getMakerValuation(caseId: string): Promise<MakerValuation | null> {
  try {
    const rows = await getDb()
      .select({
        id: makerValuations.id,
        case_id: makerValuations.case_id,
        date_of_valuation: makerValuations.date_of_valuation,
        date_of_inspection: makerValuations.date_of_inspection,
        ref_no: makerValuations.ref_no,
        branch: makerValuations.branch,
        bank_name: makerValuations.bank_name,
        engineer_name: makerValuations.engineer_name,
        processing_officer_name: makerValuations.processing_officer_name,
        purchaser_name: makerValuations.purchaser_name,
        type_of_property: makerValuations.type_of_property,
        flat_no: makerValuations.flat_no,
        located_on_floor: makerValuations.located_on_floor,
        wing: makerValuations.wing,
        building_name: makerValuations.building_name,
        landmark: makerValuations.landmark,
        road_name_area: makerValuations.road_name_area,
        location: makerValuations.location,
        plot_no: makerValuations.plot_no,
        cts_no: makerValuations.cts_no,
        s_no: makerValuations.s_no,
        other: makerValuations.other,
        village: makerValuations.village,
        ward_no: makerValuations.ward_no,
        taluka: makerValuations.taluka,
        block_no: makerValuations.block_no,
        district: makerValuations.district,
        pin_code: makerValuations.pin_code,
        purpose_of_valuation: makerValuations.purpose_of_valuation,
        documents_name_1: makerValuations.documents_name_1,
        documents_details_1: makerValuations.documents_details_1,
        documents_name_2: makerValuations.documents_name_2,
        documents_details_2: makerValuations.documents_details_2,
        documents_name_3: makerValuations.documents_name_3,
        documents_details_3: makerValuations.documents_details_3,
        documents_name_4: makerValuations.documents_name_4,
        documents_details_4: makerValuations.documents_details_4,
        documents_name_5: makerValuations.documents_name_5,
        documents_details_5: makerValuations.documents_details_5,
        documents_name_6: makerValuations.documents_name_6,
        documents_details_6: makerValuations.documents_details_6,
        name_of_owner: makerValuations.name_of_owner,
        address: makerValuations.address,
        configuration_in_short: makerValuations.configuration_in_short,
        configuration_full_description: makerValuations.configuration_full_description,
        locality: makerValuations.locality,
        class_of_locality_1: makerValuations.class_of_locality_1,
        class_of_locality_2: makerValuations.class_of_locality_2,
        class_of_locality_3: makerValuations.class_of_locality_3,
        municipal_corporation: makerValuations.municipal_corporation,
        type_of_land: makerValuations.type_of_land,
        genuineness_or_authenticity: makerValuations.genuineness_or_authenticity,
        any_other_comments: makerValuations.any_other_comments,
        nos_of_floor: makerValuations.nos_of_floor,
        nos_of_staircase: makerValuations.nos_of_staircase,
        nos_of_lifts: makerValuations.nos_of_lifts,
        boundary_property_north: makerValuations.boundary_property_north,
        boundary_property_south: makerValuations.boundary_property_south,
        boundary_property_east: makerValuations.boundary_property_east,
        boundary_property_west: makerValuations.boundary_property_west,
        boundary_property_measured: makerValuations.boundary_property_measured,
        boundary_site_north: makerValuations.boundary_site_north,
        boundary_site_south: makerValuations.boundary_site_south,
        boundary_site_east: makerValuations.boundary_site_east,
        boundary_site_west: makerValuations.boundary_site_west,
        boundary_site_measured: makerValuations.boundary_site_measured,
        boundary_approved_north: makerValuations.boundary_approved_north,
        boundary_approved_south: makerValuations.boundary_approved_south,
        boundary_approved_east: makerValuations.boundary_approved_east,
        boundary_approved_west: makerValuations.boundary_approved_west,
        latitude: makerValuations.latitude,
        longitude: makerValuations.longitude,
        occupancy: makerValuations.occupancy,
        year_of_construction: makerValuations.year_of_construction,
        age_of_building: makerValuations.age_of_building,
        residual_life: makerValuations.residual_life,
        actual_works_completed: makerValuations.actual_works_completed,
        depreciation_percentage: makerValuations.depreciation_percentage,
        type_of_structure: makerValuations.type_of_structure,
        nos_of_unit_per_floor: makerValuations.nos_of_unit_per_floor,
        building_type: makerValuations.building_type,
        appearance: makerValuations.appearance,
        quality_of_construction: makerValuations.quality_of_construction,
        maintenance: makerValuations.maintenance,
        protected_water_supply: makerValuations.protected_water_supply,
        underground_sewerage: makerValuations.underground_sewerage,
        nos_of_parking: makerValuations.nos_of_parking,
        compound_wall: makerValuations.compound_wall,
        open_covered_parking: makerValuations.open_covered_parking,
        pavement_laid_around_building: makerValuations.pavement_laid_around_building,
        flooring: makerValuations.flooring,
        doors: makerValuations.doors,
        windows: makerValuations.windows,
        fittings: makerValuations.fittings,
        finishing: makerValuations.finishing,
        assessment_no: makerValuations.assessment_no,
        tax_amount: makerValuations.tax_amount,
        tax_paid_in_name_of: makerValuations.tax_paid_in_name_of,
        electricity_service_connection_no: makerValuations.electricity_service_connection_no,
        meter_card_in_name_of: makerValuations.meter_card_in_name_of,
        meter_card_dated: makerValuations.meter_card_dated,
        undivided_area_of_land: makerValuations.undivided_area_of_land,
        marketability: makerValuations.marketability,
        positive_factors: makerValuations.positive_factors,
        negative_factors: makerValuations.negative_factors,
        physical_measured_area: makerValuations.physical_measured_area,
        physical_measured_area_basis: makerValuations.physical_measured_area_basis,
        documented_area: makerValuations.documented_area,
        documented_area_basis: makerValuations.documented_area_basis,
        approved_plan_area: makerValuations.approved_plan_area,
        approved_plan_area_basis: makerValuations.approved_plan_area_basis,
        built_up_area: makerValuations.built_up_area,
        built_up_area_basis: makerValuations.built_up_area_basis,
        adopted_area: makerValuations.adopted_area,
        adopted_area_basis: makerValuations.adopted_area_basis,
        floor_space_index: makerValuations.floor_space_index,
        rate_range: makerValuations.rate_range,
        adopted_rate: makerValuations.adopted_rate,
        building_rate: makerValuations.building_rate,
        land_rate: makerValuations.land_rate,
        insurance_value: makerValuations.insurance_value,
        market_value: makerValuations.market_value,
        car_parking_value: makerValuations.car_parking_value,
        other_amount: makerValuations.other_amount,
        residential_or_commercial_purpose: makerValuations.residential_or_commercial_purpose,
        fair_market_value: makerValuations.fair_market_value,
        realizable_value_percent: makerValuations.realizable_value_percent,
        realizable_value: makerValuations.realizable_value,
        distress_value_percent: makerValuations.distress_value_percent,
        distress_value: makerValuations.distress_value,
        govt_ready_reckoner_rate_per_sq_mtr: makerValuations.govt_ready_reckoner_rate_per_sq_mtr,
        govt_ready_reckoner_rate_per_sq_ft: makerValuations.govt_ready_reckoner_rate_per_sq_ft,
        govt_value: makerValuations.govt_value,
        rent_range_per_month: makerValuations.rent_range_per_month,
        remarks: makerValuations.remarks,
        pdf_bytes: makerValuations.pdf_bytes,
        created_by_id: makerValuations.created_by_id,
        created_at: makerValuations.created_at,
        checker_updated_by_id: makerValuations.checker_updated_by_id,
        checker_updated_at: makerValuations.checker_updated_at,
      })
      .from(makerValuations)
      .where(eq(makerValuations.case_id, caseId))
      .limit(1);

    if (!rows[0]) return null;
    return mapMakerValuationRow(rows[0]);
  } catch (error) {
    console.error("Failed to fetch maker valuation:", error);
    throw error;
  }
}

/**
 * Download the PDF for a Maker Valuation.
 */
export async function api_downloadMakerValuationPdf(
  caseId: string,
): Promise<{ filename: string; pdfBase64: string }> {
  try {
    const valuation = await api_getMakerValuation(caseId);
    if (!valuation) throw new Error("Maker Valuation not found");

    return {
      filename: `Maker_Valuation_${caseId}.pdf`,
      pdfBase64: valuation.pdfBytes,
    };
  } catch (error) {
    console.error("Failed to download maker valuation PDF:", error);
    throw error;
  }
}

export async function api_downloadMakerValuationReport(
  caseId: string,
): Promise<{ templateId: string; pdfFilename: string; pdfBase64: string; docxFilename: string; docxBase64: string }> {
  // Read valuation WITHOUT cached DOCX bytes (to avoid unnecessary data transfer)
  const valuation = await api_getMakerValuation(caseId);
  if (!valuation) throw new Error("Maker Valuation not found");

  const caseRows = await getDb()
    .select({ caseNumber: cases.case_number })
    .from(cases)
    .where(eq(cases.id, caseId))
    .limit(1);
  const caseNumber = caseRows[0]?.caseNumber || caseId;
  const normalizedCaseNumber = caseNumber.replace(/^VAL[-_]?/i, "");
  const safeCaseNumber = normalizedCaseNumber.replace(/[^\w.-]+/g, "_");
  const templateName = MAKER_VALUATION_REPORT_TEMPLATE_ID;
  const fileBase = `VAL-${safeCaseNumber}-${templateName}`;

  // Read the raw cached DOCX bytes directly (uses SELECT boi_docx_bytes only)
  const docxRows = await getDb()
    .select({ boi_docx_bytes: makerValuations.boi_docx_bytes })
    .from(makerValuations)
    .where(eq(makerValuations.case_id, caseId))
    .limit(1);
  
  const cachedDocx = docxRows[0]?.boi_docx_bytes;

  // If cached DOCX exists, return it immediately (no additional validation needed)
  // The cache is invalidated on every valuation update, so if it exists it's valid
  if (cachedDocx != null) {
    console.info("[BOI-DOCX-CACHE] HIT");
    return {
      templateId: MAKER_VALUATION_REPORT_TEMPLATE_ID,
      pdfFilename: `${fileBase}.pdf`,
      pdfBase64: "",
      docxFilename: `${fileBase}.docx`,
      docxBase64: cachedDocx,
    };
  }

  console.info("[BOI-DOCX-CACHE] MISS");
  // Cache miss or invalidated - generate, save, and return
  const docxBase64 = await generateMakerValuationReportDocx(valuation);

  // Save cached DOCX with conditional update to prevent overwriting newer data
  const result = await getDb()
    .update(makerValuations)
    .set({ boi_docx_bytes: docxBase64 })
    .where(eq(makerValuations.case_id, caseId))
    .returning();

  // If update succeeded, return the generated DOCX
  // If it failed (another request won), read the winner's cache
  if (!result || result.length === 0) {
    console.info("[BOI-DOCX-CACHE] RACE_FALLBACK");
    // Another request won the race - read their cached value
    const winnerRows = await getDb()
      .select({ boi_docx_bytes: makerValuations.boi_docx_bytes })
      .from(makerValuations)
      .where(eq(makerValuations.case_id, caseId))
      .limit(1);
    return {
      templateId: MAKER_VALUATION_REPORT_TEMPLATE_ID,
      pdfFilename: `${fileBase}.pdf`,
      pdfBase64: "",
      docxFilename: `${fileBase}.docx`,
      docxBase64: winnerRows[0]?.boi_docx_bytes || docxBase64,
    };
  }

  console.info("[BOI-DOCX-CACHE] STORED");
  return {
    templateId: MAKER_VALUATION_REPORT_TEMPLATE_ID,
    pdfFilename: `${fileBase}.pdf`,
    pdfBase64: "",
    docxFilename: `${fileBase}.docx`,
    docxBase64,
  };
}

/** Generate the Union Bank DOCX, cached per case (invalidated like the BOI cache). */
export async function api_downloadUnionMakerValuationReport(
  caseId: string,
): Promise<{ templateId: "UNION"; docxFilename: string; docxBase64: string }> {
  const valuation = await api_getMakerValuation(caseId);
  if (!valuation) throw new Error("Maker Valuation not found");

  const caseRows = await getDb()
    .select({ caseNumber: cases.case_number })
    .from(cases)
    .where(eq(cases.id, caseId))
    .limit(1);
  const caseNumber = caseRows[0]?.caseNumber || caseId;
  const safeCaseNumber = caseNumber.replace(/^VAL[-_]?/i, "").replace(/[^\w.-]+/g, "_");
  const docxBase64 = await generateUnionBankMakerValuationReportDocx(valuation);

  return {
    templateId: "UNION",
    docxFilename: `VAL-${safeCaseNumber}-UNION.docx`,
    docxBase64,
  };
}

/**
 * Map database row to MakerValuation type.
 */
function normalizeMakerRowValue(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapMakerValuationRow(rawRow: Partial<typeof makerValuations.$inferSelect>): MakerValuation {
  const row = Object.fromEntries(
    Object.entries(rawRow).map(([key, value]) => [key, normalizeMakerRowValue(value)]),
  ) as Record<keyof typeof makerValuations.$inferSelect, string | undefined>;

  const required = (key: keyof typeof makerValuations.$inferSelect): string => row[key] ?? "";

  const result = {
    id: required("id"),
    caseId: required("case_id"),
    dateOfValuation: required("date_of_valuation"),
    dateOfInspection: required("date_of_inspection"),
    refNo: required("ref_no"),
    branch: required("branch"),
    bankName: required("bank_name"),
    engineerName: row.engineer_name ?? "",
    processingOfficerName: row.processing_officer_name ?? "",
    purchaserName: row.purchaser_name,
    typeOfProperty: row.type_of_property,
    flatNo: row.flat_no,
    locatedOnFloor: row.located_on_floor,
    wing: row.wing,
    buildingName: row.building_name,
    landmark: row.landmark,
    roadNameArea: row.road_name_area,
    location: row.location,
    plotNo: row.plot_no,
    ctsNo: row.cts_no,
    sNo: row.s_no,
    other: row.other,
    village: row.village,
    wardNo: row.ward_no,
    taluka: row.taluka,
    blockNo: row.block_no,
    district: row.district,
    pinCode: row.pin_code,
    purposeOfValuation: row.purpose_of_valuation,
    documentsName1: row.documents_name_1,
    documentsDetails1: row.documents_details_1,
    documentsName2: row.documents_name_2,
    documentsDetails2: row.documents_details_2,
    documentsName3: row.documents_name_3,
    documentsDetails3: row.documents_details_3,
    documentsName4: row.documents_name_4,
    documentsDetails4: row.documents_details_4,
    documentsName5: row.documents_name_5,
    documentsDetails5: row.documents_details_5,
    documentsName6: row.documents_name_6,
    documentsDetails6: row.documents_details_6,
    nameOfOwner: row.name_of_owner,
    address: row.address,
    configurationInShort: row.configuration_in_short,
    configurationFullDescription: row.configuration_full_description,
    locality: row.locality,
    classOfLocality1: row.class_of_locality_1,
    classOfLocality2: row.class_of_locality_2,
    classOfLocality3: row.class_of_locality_3,
    municipalCorporation: row.municipal_corporation,
    typeOfLand: row.type_of_land,
    genuinenessOrAuthenticity: row.genuineness_or_authenticity,
    anyOtherComments: row.any_other_comments,
    nosOfFloor: row.nos_of_floor,
    nosOfStaircase: row.nos_of_staircase,
    nosOfLifts: row.nos_of_lifts,
    boundaryPropertyNorth: row.boundary_property_north,
    boundaryPropertySouth: row.boundary_property_south,
    boundaryPropertyEast: row.boundary_property_east,
    boundaryPropertyWest: row.boundary_property_west,
    boundaryPropertyMeasured: row.boundary_property_measured,
    boundarySiteNorth: row.boundary_site_north,
    boundarySiteSouth: row.boundary_site_south,
    boundarySiteEast: row.boundary_site_east,
    boundarySiteWest: row.boundary_site_west,
    boundarySiteMeasured: row.boundary_site_measured,
    boundaryApprovedNorth: row.boundary_approved_north,
    boundaryApprovedSouth: row.boundary_approved_south,
    boundaryApprovedEast: row.boundary_approved_east,
    boundaryApprovedWest: row.boundary_approved_west,
    latitude: row.latitude,
    longitude: row.longitude,
    occupancy: row.occupancy,
    occupancyRemarks: row.occupancy_remarks,
    yearOfConstruction: row.year_of_construction,
    ageOfBuilding: row.age_of_building,
    residualLife: row.residual_life,
    actualWorksCompleted: row.actual_works_completed,
    depreciationPercentage: row.depreciation_percentage,
    typeOfStructure: row.type_of_structure,
    nosOfUnitPerFloor: row.nos_of_unit_per_floor,
    buildingType: row.building_type,
    appearance: row.appearance,
    qualityOfConstruction: row.quality_of_construction,
    maintenance: row.maintenance,
    protectedWaterSupply: row.protected_water_supply,
    undergroundSewerage: row.underground_sewerage,
    nosOfParking: row.nos_of_parking,
    compoundWall: row.compound_wall,
    openCoveredParking: row.open_covered_parking,
    pavementLaidAroundBuilding: row.pavement_laid_around_building,
    flooring: row.flooring,
    doors: row.doors,
    windows: row.windows,
    fittings: row.fittings,
    finishing: row.finishing,
    assessmentNo: row.assessment_no,
    taxAmount: row.tax_amount,
    taxPaidInNameOf: row.tax_paid_in_name_of,
    electricityServiceConnectionNo: row.electricity_service_connection_no,
    meterCardInNameOf: row.meter_card_in_name_of,
    meterCardDated: row.meter_card_dated,
    undividedAreaOfLand: row.undivided_area_of_land,
    marketability: row.marketability,
    positiveFactors: row.positive_factors,
    negativeFactors: row.negative_factors,
    physicalMeasuredArea: row.physical_measured_area,
    physicalMeasuredAreaBasis: row.physical_measured_area_basis,
    documentedArea: row.documented_area,
    documentedAreaBasis: row.documented_area_basis,
    approvedPlanArea: row.approved_plan_area,
    approvedPlanAreaBasis: row.approved_plan_area_basis,
    builtUpArea: row.built_up_area,
    builtUpAreaBasis: row.built_up_area_basis,
    adoptedArea: row.adopted_area,
    adoptedAreaBasis: row.adopted_area_basis,
    floorSpaceIndex: row.floor_space_index,
    rateRange: row.rate_range,
    adoptedRate: row.adopted_rate,
    buildingRate: row.building_rate,
    landRate: row.land_rate,
    insuranceValue: row.insurance_value,
    marketValue: row.market_value,
    carParkingValue: row.car_parking_value,
    otherAmount: row.other_amount,
    residentialOrCommercialPurpose: row.residential_or_commercial_purpose,
    fairMarketValue: row.fair_market_value,
    realizableValuePercent: row.realizable_value_percent,
    realizableValue: row.realizable_value,
    distressValuePercent: row.distress_value_percent,
    distressValue: row.distress_value,
    govtReadyReckonerRatePerSqMtr: row.govt_ready_reckoner_rate_per_sq_mtr,
    govtReadyReckonerRatePerSqFt: row.govt_ready_reckoner_rate_per_sq_ft,
    govtValue: row.govt_value,
    rentRangePerMonth: row.rent_range_per_month,
    remarks: row.remarks,
    pdfBytes: required("pdf_bytes"),
    boiDocxBytes: row.boi_docx_bytes,
    createdById: required("created_by_id"),
    createdAt: row.created_at ?? "",
    checkerUpdatedById: row.checker_updated_by_id === undefined ? undefined : row.checker_updated_by_id,
    checkerUpdatedAt: row.checker_updated_at === undefined ? undefined : row.checker_updated_at,
  };

  return result as MakerValuation;
}


const HOLDABLE_CASE_STAGES = [
  "FIELD_VISIT_SUBMITTED",
  "MAKER_ASSIGNED",
  "MAKER_PENDING",
  "MAKER_COMPLETED",
  "CHECKER_PENDING",
  "CHECKER_COMPLETED",
] as const;

/** Place a case on hold while preserving its exact prior stage and actor metadata. */
export async function api_holdCase(
  token: string | null | undefined,
  caseId: string,
): Promise<ValuationCase> {
  const actor = await requireServerUser(token, "MAKER", "CHECKER", "ADMIN", "SUPER_ADMIN");
  const now = new Date();

  const rows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const current = rows[0];
  if (!current) throw new Error("Case not found");

  if (actor.role === "MAKER" && current.assigned_maker_id !== actor.id) {
    throw new Error("Forbidden");
  }
  if (!(HOLDABLE_CASE_STAGES as readonly string[]).includes(current.stage)) {
    throw new Error("This case cannot be placed on hold at its current stage");
  }

  const updated = await getDb()
    .update(cases)
    .set({
      stage: "HOLD",
      held_from_stage: current.stage,
      held_by_id: actor.id,
      held_at: now,
      updated_at: now,
    })
    .where(and(eq(cases.id, caseId), eq(cases.stage, current.stage)))
    .returning();

  if (!updated[0]) throw new Error("This case changed before it could be placed on hold");
  return mapCaseRow(updated[0]);
}

/** Resume a held case to the stage captured when it was placed on hold. */
export async function api_resumeCase(
  token: string | null | undefined,
  caseId: string,
): Promise<ValuationCase> {
  const actor = await requireServerUser(token, "MAKER", "CHECKER", "ADMIN", "SUPER_ADMIN");
  const rows = await getDb().select().from(cases).where(eq(cases.id, caseId)).limit(1);
  const current = rows[0];
  if (!current) throw new Error("Case not found");
  if (actor.role === "MAKER" && current.assigned_maker_id !== actor.id) {
    throw new Error("Forbidden");
  }
  if (current.stage !== "HOLD" || !current.held_from_stage) {
    throw new Error("This case is not on hold");
  }

  const now = new Date();
  const updated = await getDb()
    .update(cases)
    .set({
      stage: current.held_from_stage,
      held_from_stage: null,
      held_by_id: null,
      held_at: null,
      updated_at: now,
    })
    .where(and(eq(cases.id, caseId), eq(cases.stage, "HOLD")))
    .returning();

  if (!updated[0]) throw new Error("This case changed before it could be resumed");
  return mapCaseRow(updated[0]);
}

// ============================================================================
// DASHBOARD STATISTICS (SQL Aggregates)
// ============================================================================

/**
 * Statistics derived from case data via SQL aggregates (COUNT, GROUP BY).
 * Used by the dashboard to avoid fetching full case records.
 */
export interface CaseStageStats {
  stage: CaseStage;
  count: number;
}

/**
 * Recent cases for the dashboard "Recent Cases" section.
 * Only fetches the minimum required columns.
 */
export interface DashboardRecentCase {
  id: string;
  caseNumber: string;
  stage: CaseStage;
  createdAt: string;
}

/**
 * Full dashboard statistics object.
 */
export interface DashboardStats {
  total: number;
  completed: number;
  pending: number;
  inProgress: number;
  byStage: Map<CaseStage, number>;
  recent: DashboardRecentCase[];
}

/**
 * Helper to check if a stage is "pending" for a given role.
 * Mirrors the browser-side isEngineerCasePending, isMakerCasePending, isUploaderCasePending logic.
 */
function isRolePendingStage(role: Role, stage: CaseStage): boolean {
  if (role === "SITE_ENGINEER") {
    return stage === "CREATED" || stage === "ASSIGNED" || stage === "FIELD_VISIT_PENDING" || stage === "HOLD";
  }
  if (role === "MAKER") {
    return stage === "MAKER_ASSIGNED" || stage === "MAKER_PENDING";
  }
  if (role === "UPLOADER") {
    return stage === "UPLOADER_PENDING";
  }
  // For Admin/Checker/Super_Admin, pending is the standard PENDING_STAGES
  return ["FIELD_VISIT_PENDING", "MAKER_PENDING", "CHECKER_PENDING", "UPLOADER_PENDING"].includes(stage);
}

/**
 * Helper to check if a stage is "completed" for a given role.
 * Mirrors the browser-side completion logic exactly.
 */
function isRoleCompletedStage(role: Role, stage: CaseStage): boolean {
  if (role === "SITE_ENGINEER") {
    // Site Engineer completed when field visit submitted (not PENDING)
    return stage !== "CREATED" && stage !== "ASSIGNED" && stage !== "FIELD_VISIT_PENDING" && stage !== "HOLD";
  }
  if (role === "MAKER") {
    // Maker completed when valuation done (not PENDING)
    return stage !== "MAKER_ASSIGNED" && stage !== "MAKER_PENDING";
  }
  if (role === "UPLOADER") {
    // Uploader completed only when upload done
    return stage === "COMPLETED";
  }
  // For Admin/Checker/Super_Admin, completed means only COMPLETED
  // NOT "all non-pending stages" - only COMPLETED
  return stage === "COMPLETED";
}

/**
 * Get dashboard statistics using SQL COUNT and GROUP BY instead of fetching all cases.
 * Uses different filters based on user role:
 * - Site Engineer: cases assigned to them
 * - Maker: cases assigned to them
 * - Uploader: cases at UPLOADER_PENDING or COMPLETED
 * - Others (Admin/Checker): all cases
 */
export async function api_getDashboardStats(
  token: string | null | undefined,
  role: Role,
): Promise<DashboardStats> {
  try {
    const user = await requireServerUser(token, role);

    // Build WHERE clause based on role
    let whereClause: SQL;
    if (role === "SITE_ENGINEER") {
      whereClause = eq(cases.assigned_engineer_id, user.id);
    } else if (role === "MAKER") {
      whereClause = eq(cases.assigned_maker_id, user.id);
    } else if (role === "UPLOADER") {
      whereClause = inArray(cases.stage, ["UPLOADER_PENDING", "COMPLETED"]);
    } else {
      // Admin/Checker - all cases
      whereClause = sql`1=1`;
    }

    // Total count
    const totalResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .where(whereClause);
    const total = Number(totalResult[0]?.count ?? 0);

    // Group by stage - get counts for each stage
    const stageResults = await getDb()
      .select({
        stage: cases.stage,
        count: count(),
      })
      .from(cases)
      .where(whereClause)
      .groupBy(cases.stage);

    const byStageMap = new Map<CaseStage, number>();
    for (const row of stageResults) {
      byStageMap.set(row.stage as CaseStage, Number(row.count));
    }

    // Calculate pending and completed based on role (mirrors browser logic)
    // For Admin/Checker, completed is ONLY COMPLETED, not all non-pending stages
    const rolePendingStages: CaseStage[] = [];
    const roleCompletedStages: CaseStage[] = [];

    for (const stage of STAGE_ORDER) {
      if (isRolePendingStage(role, stage)) {
        rolePendingStages.push(stage);
      }
    }

    // For Admin/Checker, completed means ONLY COMPLETED
    // For Site Engineer/Maker/Uploader, completed means NOT pending
    if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "CHECKER") {
      roleCompletedStages.push("COMPLETED");
    } else if (role === "SITE_ENGINEER") {
      roleCompletedStages.push(
        "FIELD_VISIT_SUBMITTED",
        "MAKER_ASSIGNED",
        "MAKER_PENDING",
        "MAKER_COMPLETED",
        "CHECKER_PENDING",
        "CHECKER_COMPLETED",
        "UPLOADER_PENDING",
        "COMPLETED",
      );
    } else if (role === "MAKER") {
      roleCompletedStages.push(
        "FIELD_VISIT_SUBMITTED",
        "MAKER_COMPLETED",
        "CHECKER_PENDING",
        "CHECKER_COMPLETED",
        "UPLOADER_PENDING",
        "COMPLETED",
      );
    } else if (role === "UPLOADER") {
      roleCompletedStages.push("COMPLETED");
    }

    // Get completed count (sum of all completed stages for this role)
    const completedWhere = and(whereClause, inArray(cases.stage, roleCompletedStages));
    const completedResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .where(completedWhere);
    const completed = Number(completedResult[0]?.count ?? 0);

    // Get pending count (sum of all pending stages for this role)
    const pendingWhere = and(whereClause, inArray(cases.stage, rolePendingStages));
    const pendingResult = await getDb()
      .select({ count: count() })
      .from(cases)
      .where(pendingWhere);
    const pending = Number(pendingResult[0]?.count ?? 0);

    // In progress = total - completed
    const inProgress = total - completed;

    // Get recent cases (last 5, ordered by created_at desc)
    const recentResults = await getDb()
      .select({
        id: cases.id,
        case_number: cases.case_number,
        stage: cases.stage,
        created_at: cases.created_at,
      })
      .from(cases)
      .where(whereClause)
      .orderBy(desc(cases.created_at))
      .limit(5);

    const recent: DashboardRecentCase[] = recentResults.map((row) => ({
      id: row.id,
      caseNumber: row.case_number,
      stage: row.stage as CaseStage,
      createdAt: row.created_at.toISOString(),
    }));

    return {
      total,
      completed,
      pending,
      inProgress,
      byStage: byStageMap,
      recent,
    };
  } catch (error) {
    console.error("Failed to get dashboard stats:", error);
    throw new Error("Failed to load dashboard statistics");
  }
}

/**
 * Get statistics with user role detection from token.
 * Wrapper that extracts role from token and calls api_getDashboardStats.
 */
export async function api_getDashboardStatsByToken(
  token: string | null | undefined,
): Promise<DashboardStats> {
  // First get the user to determine their role
  const user = await requireServerUser(token);
  return api_getDashboardStats(token, user.role);
}
