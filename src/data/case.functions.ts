/**
 * Client-callable server functions for Case data access.
 * Boundary: Client to createServerFn (here) to the server API to Drizzle/Neon.
 * Lives outside the src/server directory so client code may import it;
 * createServerFn strips the server-only handler and imports from the client bundle.
 */

import { createServerFn } from "@tanstack/react-start";
import {
  api_listCases as db_listCases,
  api_getCase as db_getCase,
  api_createCase as db_createCase,
  api_updateCase as db_updateCase,
  api_deleteCase as db_deleteCase,
  api_listMyCases as db_listMyCases,
  api_listCheckerCases as db_listCheckerCases,
  api_listMakerCases as db_listMakerCases,
  api_assignMaker as db_assignMaker,
  api_reassignSiteEngineer as db_reassignSiteEngineer,
  api_submitToChecker as db_submitToChecker,
  api_submitToUploader as db_submitToUploader,
  api_listUploaderCases as db_listUploaderCases,
  api_listUploaderDashboardCases as db_listUploaderDashboardCases,
  api_markUploadCompleted as db_markUploadCompleted,
  api_holdCase as db_holdCase,
  api_resumeCase as db_resumeCase,
  api_listCompletedCases as db_listCompletedCases,
  api_getDashboardStatsByToken as db_getDashboardStatsByToken,
} from "@/server/api.server";
import type { ValuationCase, DashboardStats } from "@/types";
import type { CompletedCase } from "@/server/api.server";

export type ListCasesInput = {
  limit?: number;
  offset?: number;
  search?: string;
  stage?: string;
  bankId?: string;
  branchId?: string;
  assignedEngineerId?: string;
  assignedMakerId?: string;
  assignedCheckerId?: string;
};

export type ListCompletedCasesInput = {
  limit?: number;
  offset?: number;
  search?: string;
};

type CreateCaseInput = {
  requestNumber: string;
  customerId: string;
  bankId: string;
  branchId: string;
  assignedEngineerId: string;
  createdById: string;
};

type UpdateCaseData = {
  requestNumber?: string;
  customerId?: string;
  bankId?: string;
  branchId?: string;
  assignedEngineerId?: string;
  stage?: string;
};

type UpdateCaseInput = { id: string; data: UpdateCaseData };

type AssignMakerInput = { token: string; caseId: string; makerId: string };
type ReassignSiteEngineerInput = { token: string; caseId: string; engineerId: string };
type SubmitToCheckerInput = { token: string; caseId: string };
type SubmitToUploaderInput = { token: string; caseId: string };
type MarkUploadCompletedInput = { token: string; caseId: string };
type HoldCaseInput = { token: string; caseId: string };
type ResumeCaseInput = { token: string; caseId: string };

const listCasesFn = createServerFn({ method: "GET" })
  .validator((input?: ListCasesInput) => input)
  .handler(async ({ data }) => {
    const result = await db_listCases(data ?? {});
    // If it's an array (old-style), return as { cases, total }
    if (Array.isArray(result)) {
      return { cases: result, total: result.length };
    }
    return result;
  });

// The client passes a Neon Auth session TOKEN (a credential), never a user id.
// The server verifies the token with Neon Auth and derives the engineer id from
// the verified response, so the browser is not the authority on identity.
const listMyCasesFn = createServerFn({ method: "GET" })
  .validator((input: { token: string; limit?: number; offset?: number; search?: string; stage?: string }) => input)
  .handler(({ data }) => db_listMyCases(data));

// Checker queue + Maker "my cases": the client passes only its Neon Auth
// session TOKEN. The server verifies it, enforces the caller's role, and (for
// makers) derives the maker id from the verified token — never trusting a
// client-supplied id or role.
const listCheckerCasesFn = createServerFn({ method: "GET" })
  .validator((input: { token: string; limit?: number; offset?: number; search?: string; stage?: string; bankId?: string; branchId?: string; assignedEngineerId?: string; assignedMakerId?: string }) => input)
  .handler(({ data }) => db_listCheckerCases(data));

const listMakerCasesFn = createServerFn({ method: "GET" })
  .validator((input: { token: string; limit?: number; offset?: number; search?: string; stage?: string; bankId?: string; branchId?: string; assignedEngineerId?: string; assignedCheckerId?: string; assignedUploaderId?: string }) => input)
  .handler(({ data }) => db_listMakerCases(data));

const assignMakerFn = createServerFn({ method: "POST" })
  .validator((input: AssignMakerInput) => input)
  .handler(({ data }) => db_assignMaker(data.token, data.caseId, data.makerId));

const reassignSiteEngineerFn = createServerFn({ method: "POST" })
  .validator((input: ReassignSiteEngineerInput) => input)
  .handler(({ data }) => db_reassignSiteEngineer(data.token, data.caseId, data.engineerId));

const submitToCheckerFn = createServerFn({ method: "POST" })
  .validator((input: SubmitToCheckerInput) => input)
  .handler(({ data }) => db_submitToChecker(data.token, data.caseId));

const submitToUploaderFn = createServerFn({ method: "POST" })
  .validator((input: SubmitToUploaderInput) => input)
  .handler(({ data }) => db_submitToUploader(data.token, data.caseId));

const listUploaderCasesFn = createServerFn({ method: "GET" })
  .validator((input: { token: string; limit?: number; offset?: number; search?: string; stage?: string }) => input)
  .handler(({ data }) => db_listUploaderCases(data));

const listUploaderDashboardCasesFn = createServerFn({ method: "GET" })
  .validator((input: { token: string; limit?: number; offset?: number; search?: string; stage?: string; bankId?: string; branchId?: string }) => input)
  .handler(({ data }) => db_listUploaderDashboardCases(data));

const markUploadCompletedFn = createServerFn({ method: "POST" })
  .validator((input: MarkUploadCompletedInput) => input)
  .handler(({ data }) => db_markUploadCompleted(data.token, data.caseId));

const holdCaseFn = createServerFn({ method: "POST" })
  .validator((input: HoldCaseInput) => input)
  .handler(({ data }) => db_holdCase(data.token, data.caseId));

const resumeCaseFn = createServerFn({ method: "POST" })
  .validator((input: ResumeCaseInput) => input)
  .handler(({ data }) => db_resumeCase(data.token, data.caseId));

const getCaseFn = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(({ data }) => db_getCase(data));

const createCaseFn = createServerFn({ method: "POST" })
  .validator((input: CreateCaseInput) => input)
  .handler(({ data }) => db_createCase(data));

const updateCaseFn = createServerFn({ method: "POST" })
  .validator((input: UpdateCaseInput) => input)
  .handler(({ data }) => db_updateCase(data.id, data.data));

const deleteCaseFn = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .handler(({ data }) => db_deleteCase(data));

export function api_listCases(input?: ListCasesInput): Promise<{ cases: ValuationCase[]; total: number }> {
  return listCasesFn({ data: input });
}

/**
 * Cases assigned to the currently authenticated Site Engineer.
 * Pass the Neon Auth session token; the server verifies it and derives the id.
 */
export function api_listMyCases(input: { token: string; limit?: number; offset?: number; search?: string; stage?: string }): Promise<{ cases: ValuationCase[]; total: number }> {
  return listMyCasesFn({ data: input });
}

export function api_getCase(id: string): Promise<ValuationCase | undefined> {
  return getCaseFn({ data: id });
}

export function api_createCase(data: CreateCaseInput): Promise<ValuationCase> {
  return createCaseFn({ data });
}

export function api_updateCase(
  id: string,
  data: UpdateCaseData,
): Promise<ValuationCase | undefined> {
  return updateCaseFn({ data: { id, data } });
}

export function api_deleteCase(id: string): Promise<boolean> {
  return deleteCaseFn({ data: id });
}

/**
 * Cases eligible for the Checker queue (field visit submitted / maker assigned).
 * Not filtered by checker id — all Checkers see the same cases. Pass the Neon
 * Auth session token; the server verifies it and enforces the CHECKER role.
 */
export function api_listCheckerCases(input: { token: string; limit?: number; offset?: number; search?: string; stage?: string; bankId?: string; branchId?: string; assignedEngineerId?: string; assignedMakerId?: string }): Promise<{ cases: (ValuationCase & { customerName?: string; bankName?: string; branchName?: string })[]; total: number }> {
  return listCheckerCasesFn({ data: input });
}

/**
 * Cases assigned to the currently authenticated Maker. Pass the Neon Auth
 * session token; the server verifies it and derives the maker id from the token.
 */
export function api_listMakerCases(input: { token: string; limit?: number; offset?: number; search?: string; stage?: string; bankId?: string; branchId?: string; assignedEngineerId?: string; assignedCheckerId?: string; assignedUploaderId?: string }): Promise<{ cases: ValuationCase[]; total: number }> {
  return listMakerCasesFn({ data: input });
}

/**
 * Assign a Maker to a case (Checker action). Pass the Neon Auth session token;
 * the server verifies the CHECKER role and enforces that the field visit is
 * submitted and no Maker is already assigned. Rejects otherwise.
 */
export function api_assignMaker(
  token: string,
  caseId: string,
  makerId: string,
): Promise<ValuationCase> {
  return assignMakerFn({ data: { token, caseId, makerId } });
}

/** Reassign the current Site Engineer while the case is pre-submission. */
export function api_reassignSiteEngineer(
  token: string,
  caseId: string,
  engineerId: string,
): Promise<ValuationCase> {
  return reassignSiteEngineerFn({ data: { token, caseId, engineerId } });
}

/**
 * Submit a case from the Maker back to the Checker for review (Maker action).
 * Advances the case to CHECKER_PENDING. Pass the Neon Auth session token; the
 * server verifies the MAKER role, that the caller is the assigned Maker, that
 * the case is at a Maker stage, and that a field visit has been submitted.
 */
export function api_submitToChecker(token: string, caseId: string): Promise<ValuationCase> {
  return submitToCheckerFn({ data: { token, caseId } });
}

/**
 * Submit a case from the Checker to the Uploader (Checker action). Advances the
 * case to UPLOADER_PENDING. Pass the Neon Auth session token; the server
 * verifies the CHECKER role and that the case is at CHECKER_PENDING.
 */
export function api_submitToUploader(token: string, caseId: string): Promise<ValuationCase> {
  return submitToUploaderFn({ data: { token, caseId } });
}

/**
 * Cases in the Uploader queue (awaiting final upload). Not filtered by user id.
 * Pass the Neon Auth session token; the server verifies the UPLOADER role.
 */
export function api_listUploaderCases(input: { token: string; limit?: number; offset?: number; search?: string; stage?: string }): Promise<{ cases: ValuationCase[]; total: number }> {
  return listUploaderCasesFn({ data: input });
}

/**
 * Cases that make up the Uploader's dashboard workload: those awaiting upload
 * (UPLOADER_PENDING) plus those already closed (COMPLETED). Backs the uploader's
 * personal Pending/Completed dashboard split. Pass the Neon Auth session token;
 * the server verifies the UPLOADER role.
 */
export function api_listUploaderDashboardCases(input: { token: string; limit?: number; offset?: number; search?: string; stage?: string; bankId?: string; branchId?: string }): Promise<{ cases: ValuationCase[]; total: number }> {
  return listUploaderDashboardCasesFn({ data: input });
}

/**
 * Close a case (Uploader action). Advances the case from UPLOADER_PENDING to
 * COMPLETED. Pass the Neon Auth session token; the server verifies the UPLOADER
 * role and that the case is awaiting upload.
 */
export function api_markUploadCompleted(token: string, caseId: string): Promise<ValuationCase> {
  return markUploadCompletedFn({ data: { token, caseId } });
}

/** Place a case on hold from an allowed active stage. */
export function api_holdCase(token: string, caseId: string): Promise<ValuationCase> {
  return holdCaseFn({ data: { token, caseId } });
}

/** Resume a held case to the exact stage it had before Hold. */
export function api_resumeCase(token: string, caseId: string): Promise<ValuationCase> {
  return resumeCaseFn({ data: { token, caseId } });
}

const listCompletedCasesFn = createServerFn({ method: "GET" })
  .validator((input?: ListCompletedCasesInput) => input)
  .handler(async ({ data }) => {
    const result = await db_listCompletedCases(data ?? {});
    if (Array.isArray(result)) {
      return { cases: result, total: result.length };
    }
    return result;
  });

/** All completed cases with FMV, area, city, address, and completed date. */
export function api_listCompletedCases(
  input?: ListCompletedCasesInput,
): Promise<{ cases: CompletedCase[]; total: number }> {
  return listCompletedCasesFn({ data: input });
}

// ============================================================================
// DASHBOARD STATISTICS (SQL Aggregates)
// ============================================================================

/**
 * Get dashboard statistics using SQL COUNT and GROUP BY instead of fetching all cases.
 * This replaces the large case fetch in the dashboard to reduce Neon network transfer.
 */
export function api_getDashboardStats(token: string): Promise<DashboardStats> {
  return getDashboardStatsFn({ data: token });
}

const getDashboardStatsFn = createServerFn({ method: "GET" })
  .validator((token: string) => token)
  .handler(({ data }) => db_getDashboardStatsByToken(data));

// ============================================================================
// BACKWARD COMPATIBILITY WRAPPERS
// ============================================================================

/** Wrapper for api_listMyCases that returns only cases array (for older callers) */
export async function api_listMyCasesOld(token: string): Promise<ValuationCase[]> {
  const result = await api_listMyCases({ token, limit: 10000, offset: 0 });
  return result.cases;
}

/** Wrapper for api_listCheckerCases that returns only cases array (for older callers) */
export async function api_listCheckerCasesOld(token: string): Promise<ValuationCase[]> {
  const result = await api_listCheckerCases({ token, limit: 10000, offset: 0 });
  return result.cases;
}

/** Wrapper for api_listMakerCases that returns only cases array (for older callers) */
export async function api_listMakerCasesOld(token: string): Promise<ValuationCase[]> {
  const result = await api_listMakerCases({ token, limit: 10000, offset: 0 });
  return result.cases;
}

/** Wrapper for api_listUploaderCases that returns only cases array (for older callers) */
export async function api_listUploaderCasesOld(token: string): Promise<ValuationCase[]> {
  const result = await api_listUploaderCases({ token, limit: 10000, offset: 0 });
  return result.cases;
}

/** Wrapper for api_listUploaderDashboardCases that returns only cases array (for older callers) */
export async function api_listUploaderDashboardCasesOld(token: string): Promise<ValuationCase[]> {
  const result = await api_listUploaderDashboardCases({ token, limit: 10000, offset: 0 });
  return result.cases;
}
