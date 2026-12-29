import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Search,
  MoreHorizontal,
  Eye,
  PenLine,
  Trash2,
  Hash,
  FileText,
  User as UserIcon,
  Landmark,
  HardHat,
  Activity,
  CalendarClock,
  CheckCircle2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  api_listCases,
  api_createCase,
  api_updateCase,
  api_deleteCase,
  type ListCasesInput,
} from "@/data/case.functions";
import { api_listCustomers } from "@/data/customer.functions";
import { api_listBanks } from "@/data/bank.functions";
import { api_listBranches } from "@/data/branch.functions";
import { listSiteEngineers, listAssignmentUsers } from "@/services/user.service";
import { formatDisplayDate } from "@/lib/date-format";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchInput } from "@/components/app/SearchInput";
import { FormModal } from "@/components/app/FormModal";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { CaseWithCustomerTabs, type CaseFormValues } from "@/components/case/CaseWithCustomerTabs";
import { CaseListCard } from "@/components/app/CaseListCard";
import { requirePermission } from "@/lib/route-guard";
import { can } from "@/lib/permissions";
import { pageMeta } from "@/lib/page-meta";
import { stageLabels, stageBadgeVariant, stageColors } from "@/lib/case-format";
import { cn } from "@/lib/utils";
import { getCurrentUser, useCurrentUser } from "@/lib/auth-client";
import type { ValuationCase } from "@/types";

export const Route = createFileRoute("/_app/cases/")({
  head: () => pageMeta("Cases", "All valuation cases."),
  beforeLoad: requirePermission("cases.view"),
  component: Page,
});

function Page() {
  const queryClient = useQueryClient();
  const user = useCurrentUser();
  const canDelete = can(user?.role, "cases.delete");
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filterStage, setFilterStage] = useState("");
  const [filterBank, setFilterBank] = useState("");
  const [filterBranch, setFilterBranch] = useState("");
  const [filterEngineer, setFilterEngineer] = useState("");
  const [filterMaker, setFilterMaker] = useState("");
  const [filterChecker, setFilterChecker] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<ValuationCase | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [caseToDelete, setCaseToDelete] = useState<ValuationCase | null>(null);

  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 10;

  const {
    data: result = { cases: [], total: 0 },
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "cases",
      page,
      search,
      filterStage,
      filterBank,
      filterBranch,
      filterEngineer,
      filterMaker,
      filterChecker,
    ],
    queryFn: () => {
      const params: ListCasesInput = {
        limit: ITEMS_PER_PAGE,
        offset: page * ITEMS_PER_PAGE,
        search,
      };
      if (filterStage) params.stage = filterStage;
      if (filterBank) params.bankId = filterBank;
      if (filterBranch) params.branchId = filterBranch;
      if (filterEngineer) params.assignedEngineerId = filterEngineer;
      if (filterMaker) params.assignedMakerId = filterMaker;
      if (filterChecker) params.assignedCheckerId = filterChecker;

      return api_listCases(params);
    },
  });
  const { data: overallResult } = useQuery({
    queryKey: ["cases", "overall-total"],
    queryFn: () => api_listCases({ limit: 1, offset: 0, search: "" }),
  });
  const overallTotal = overallResult?.total ?? 0;
  const casesData = result.cases ?? [];
  const total = result.total ?? 0;
  const { data: customers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: api_listCustomers,
  });
  const { data: banks = [] } = useQuery({ queryKey: ["banks"], queryFn: api_listBanks });
  const { data: branches = [] } = useQuery({ queryKey: ["branches"], queryFn: api_listBranches });
  const { data: engineers = [] } = useQuery({
    queryKey: ["site-engineers"],
    queryFn: listSiteEngineers,
  });

  const { data: assignmentUsers = [] } = useQuery({
    queryKey: ["assignment-users"],
    queryFn: listAssignmentUsers,
  });

  const assignmentUserName = useMemo(
    () => new Map(assignmentUsers.map((u) => [u.id, u.name])),
    [assignmentUsers],
  );

  const makers = useMemo(() => assignmentUsers.filter((u) => u.role === "MAKER"), [assignmentUsers]);
  const checkers = useMemo(() => assignmentUsers.filter((u) => u.role === "CHECKER"), [assignmentUsers]);

  const customerName = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const customerPhone = useMemo(() => new Map(customers.map((c) => [c.id, c.contact])), [customers]);
  const bankName = useMemo(() => new Map(banks.map((b) => [b.id, b.name])), [banks]);
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);
  const engineerName = useMemo(() => new Map(engineers.map((e) => [e.id, e.name])), [engineers]);

  const openCreate = () => {
    setEditingCase(null);
    setFormOpen(true);
  };

  const openEdit = (valuationCase: ValuationCase) => {
    setEditingCase(valuationCase);
    setFormOpen(true);
  };

  const handleSubmit = async (data: CaseFormValues) => {
    setIsSubmitting(true);
    try {
      if (editingCase) {
        await api_updateCase(editingCase.id, {
          requestNumber: data.requestNumber,
          customerId: data.customerId,
          bankId: data.bankId,
          branchId: data.branchId,
          assignedEngineerId: data.assignedEngineerId,
        });
        toast.success("Case updated successfully");
      } else {
        const currentUser = getCurrentUser();
        console.log("Current user:", currentUser);
        if (!currentUser?.id) {
          throw new Error("User not authenticated - cannot create case");
        }
        const created = await api_createCase({
          requestNumber: data.requestNumber,
          customerId: data.customerId,
          bankId: data.bankId,
          branchId: data.branchId,
          assignedEngineerId: data.assignedEngineerId,
          createdById: currentUser.id,
        });
        console.log("Case created successfully:", created);
        toast.success(`Case ${created.caseNumber} created successfully`);
      }
      queryClient.invalidateQueries({ queryKey: ["cases"] });
      setFormOpen(false);
      setEditingCase(null);
    } catch (err) {
      console.error("Error in case submission:", err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      toast.error(
        editingCase
          ? `Failed to update case: ${errorMessage}`
          : `Failed to create case: ${errorMessage}`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!caseToDelete) return;
    if (!canDelete) {
      toast.error("You do not have permission to delete cases");
      return;
    }
    try {
      const result = await api_deleteCase(caseToDelete.id);
      if (result) {
        toast.success(`Case ${caseToDelete.caseNumber} deleted successfully`);
        queryClient.invalidateQueries({ queryKey: ["cases"] });
        setDeleteDialogOpen(false);
        setCaseToDelete(null);
      } else {
        toast.error("Failed to delete case");
      }
    } catch (err) {
      toast.error("Failed to delete case");
    }
  };

  // Shared row-actions dropdown, used by both the desktop table and the
  // mobile card list so View / Edit / Delete stay consistent everywhere.
  const renderActions = (c: ValuationCase) => (
    <div onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">Open menu</span>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            {/* @ts-expect-error - route path type inference issue with template literals */}
            <Link to={`/cases/${c.id}`} className="block w-full">
              <Eye className="mr-2 h-4 w-4" />
              View
            </Link>
          </DropdownMenuItem>
          {c.stage === "FIELD_VISIT_PENDING" && can(user?.role, "cases.update") && (
            <DropdownMenuItem onClick={() => openEdit(c)}>
              <PenLine className="mr-2 h-4 w-4" />
              Edit
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem
              onClick={() => {
                setCaseToDelete(c);
                setDeleteDialogOpen(true);
              }}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const hasActiveFilters = !!(filterStage || filterBank || filterBranch || filterEngineer || filterMaker || filterChecker);

  const activeFilterCount = [filterStage, filterBank, filterBranch, filterEngineer, filterMaker, filterChecker].filter(Boolean).length;
  const canCreate = can(user?.role, "cases.create");

  const clearFilters = () => {
    setFilterStage("");
    setFilterBank("");
    setFilterBranch("");
    setFilterEngineer("");
    setFilterMaker("");
    setFilterChecker("");
    setPage(0);
  };

  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cases"
        description={
          <>
            All valuation cases ·{" "}
            {hasActiveFilters || search ? (
              <>
                <span className="font-semibold text-foreground">{total}</span> of{" "}
                <span className="font-semibold text-foreground">{overallTotal}</span> (filtered)
                <button
                  type="button"
                  onClick={() => {
                    clearFilters();
                    setSearch("");
                  }}
                  className="ml-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <X className="h-3 w-3" />
                  Reset
                </button>
              </>
            ) : (
              <>
                <span className="font-semibold text-foreground">{total}</span> total
              </>
            )}
          </>
        }
        actions={
          <>
        <div className="min-w-0 flex-1 sm:w-64 sm:flex-none">
          <SearchInput
            placeholder="Search cases..."
            value={search}
            onValueChange={(v) => {
              setSearch(v);
              setPage(0);
            }}
          />
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={cn("shrink-0", activeFilterCount > 0 && "border-green-500 ring-1 ring-green-500/50")}
            >
              <SlidersHorizontal className="mr-2 h-4 w-4" />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[min(92vw,22rem)]">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium">Filters</span>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={clearFilters}>
                  <X className="mr-1 h-3 w-3" />
                  Clear
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
        <Select value={filterStage} onValueChange={(v) => { setFilterStage(v); setPage(0); }}>
          <SelectTrigger className={`h-8 w-full text-xs ${filterStage ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Stage" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="CREATED">Created</SelectItem>
            <SelectItem value="ASSIGNED">Assigned</SelectItem>
            <SelectItem value="FIELD_VISIT_PENDING">Field Visit Pending</SelectItem>
            <SelectItem value="FIELD_VISIT_SUBMITTED">Field Visit Submitted</SelectItem>
            <SelectItem value="HOLD">On Hold</SelectItem>
            <SelectItem value="MAKER_ASSIGNED">Maker Assigned</SelectItem>
            <SelectItem value="MAKER_PENDING">Maker Pending</SelectItem>
            <SelectItem value="MAKER_COMPLETED">Maker Completed</SelectItem>
            <SelectItem value="CHECKER_PENDING">Checker Pending</SelectItem>
            <SelectItem value="CHECKER_COMPLETED">Checker Completed</SelectItem>
            <SelectItem value="UPLOADER_PENDING">Uploader Pending</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filterBank} onValueChange={(v) => { setFilterBank(v); setPage(0); }}>
          <SelectTrigger className={`h-8 w-full text-xs ${filterBank ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Bank" />
          </SelectTrigger>
          <SelectContent>
            {banks.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterBranch} onValueChange={(v) => { setFilterBranch(v); setPage(0); }}>
          <SelectTrigger className={`h-8 w-full text-xs ${filterBranch ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Branch" />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterEngineer} onValueChange={(v) => { setFilterEngineer(v); setPage(0); }}>
          <SelectTrigger className={`h-8 w-full text-xs ${filterEngineer ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Site Engineer" />
          </SelectTrigger>
          <SelectContent>
            {engineers.map((e) => (
              <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterMaker} onValueChange={(v) => { setFilterMaker(v); setPage(0); }}>
          <SelectTrigger className={`h-8 w-full text-xs ${filterMaker ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Maker" />
          </SelectTrigger>
          <SelectContent>
            {makers.map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterChecker} onValueChange={(v) => { setFilterChecker(v); setPage(0); }}>
          <SelectTrigger className={`h-8 w-full text-xs ${filterChecker ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Checker" />
          </SelectTrigger>
          <SelectContent>
            {checkers.map((ch) => (
              <SelectItem key={ch.id} value={ch.id}>{ch.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
            </div>
          </PopoverContent>
        </Popover>
            {canCreate && (
              <Button onClick={openCreate} className="shrink-0">
                <Plus className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">New</span>
                <span className="sr-only sm:hidden">New case</span>
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardHeader className="sr-only">
          <CardTitle>Cases</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-muted-foreground">Loading cases...</p>
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-destructive">Error loading cases: {(error as Error).message}</p>
            </div>
          ) : casesData.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-4 mb-4">
                <Search className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold">No cases found</h3>
              <p className="text-muted-foreground mt-2">
                {search
                  ? "Try adjusting your search terms"
                  : "Create your first case to get started"}
              </p>
              {!search && !hasActiveFilters && canCreate && (
                <Button className="mt-4" onClick={openCreate}>
                  <Plus className="mr-2 h-4 w-4" />
                  New
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile: compact card list */}
              <div className="flex flex-col gap-2 p-3 md:hidden">
                {casesData.map((c) => (
                  <CaseListCard
                    key={c.id}
                    caseNumber={c.caseNumber}
                    requestNumber={c.requestNumber}
                    customerName={customerName.get(c.customerId) ?? "—"}
                    bankName={bankName.get(c.bankId) ?? "—"}
                    branchName={branchName.get(c.branchId) ?? "—"}
                    engineerName={engineerName.get(c.assignedEngineerId) ?? "—"}
                    assignmentTooltip={[
                      c.assignedMakerId && assignmentUserName.get(c.assignedMakerId)
                        ? `Maker: ${assignmentUserName.get(c.assignedMakerId)}`
                        : "",
                      c.assignedByCheckerId && assignmentUserName.get(c.assignedByCheckerId)
                        ? `Checker: ${assignmentUserName.get(c.assignedByCheckerId)}`
                        : "",
                    ].filter(Boolean).join(" · ")}
                    stage={c.stage}
                    fieldVisitIconLabel
                    createdAt={c.createdAt}
                    visitDate={c.visitDate}
                    onOpen={() => navigate({ to: "/cases/$caseId", params: { caseId: c.id } })}
                    actions={renderActions(c)}
                  />
                ))}
              </div>

              <div className="hidden overflow-hidden rounded-lg md:block">
                <Table className="w-full table-fixed [&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_td]:py-3 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5 [&_th]:h-11">
                  <TableHeader className="bg-muted/40">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[18%]">
                        <span className="flex items-center gap-1.5">
                          <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                          Case Number
                        </span>
                      </TableHead>
                      <TableHead className="w-[22%]">
                        <span className="flex items-center gap-1.5">
                          <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />
                          Customer
                        </span>
                      </TableHead>
                      <TableHead className="w-[20%]">
                        <span className="flex items-center gap-1.5">
                          <Landmark className="h-3.5 w-3.5 text-muted-foreground" />
                          Bank
                        </span>
                      </TableHead>

                      <TableHead className="w-[17%]">
                        <span className="flex items-center gap-1.5">
                          <HardHat className="h-3.5 w-3.5 text-muted-foreground" />
                          Site Engineer
                        </span>
                      </TableHead>
                      <TableHead className="w-[15%]">
                        <span className="flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                          Stage
                        </span>
                      </TableHead>
                      <TableHead className="w-[8%] text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {casesData.map((c) => (
                      <TableRow
                        key={c.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => navigate({ to: "/cases/$caseId", params: { caseId: c.id } })}
                      >
                        <TableCell className="font-medium">
                          <div className="min-w-0">
                            <span className="flex items-center gap-1.5 font-medium">
                              <Hash className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="whitespace-nowrap">{c.caseNumber}</span>
                            </span>
                            <p className="text-xs text-muted-foreground pl-5">on {formatDisplayDate(c.createdAt)}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="truncate">{customerName.get(c.customerId) ?? "—"}</p>
                            {c.requestNumber && c.requestNumber !== "NA" && (
                              <p className="truncate text-xs text-muted-foreground">{c.requestNumber}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="truncate">{bankName.get(c.bankId) ?? "—"}</p>
                            <p className="truncate text-xs text-muted-foreground">{branchName.get(c.branchId) ?? "—"}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="truncate">{engineerName.get(c.assignedEngineerId) ?? "—"}</p>
                            {c.visitDate && (
                              <p className="truncate text-xs text-muted-foreground">Visited: {formatDisplayDate(c.visitDate)}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            title={[
                              c.assignedMakerId && assignmentUserName.get(c.assignedMakerId)
                                ? `Maker: ${assignmentUserName.get(c.assignedMakerId)}`
                                : "",
                              c.assignedByCheckerId && assignmentUserName.get(c.assignedByCheckerId)
                                ? `Checker: ${assignmentUserName.get(c.assignedByCheckerId)}`
                                : "",
                            ].filter(Boolean).join(" · ") || undefined}
                            className={cn(stageColors[c.stage].bg, stageColors[c.stage].text, "border-0 hover:brightness-90")}
                          >                            {c.stage === "FIELD_VISIT_SUBMITTED" ? (
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Field Visit
                              </span>
                            ) : (
                              stageLabels[c.stage]
                            )}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">{renderActions(c)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(Math.max(0, page - 1))}
            disabled={page === 0}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page + 1} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(Math.min(totalPages - 1, page + 1))}
            disabled={page === totalPages - 1}
          >
            Next
          </Button>
        </div>
      )}

      <FormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingCase(null);
        }}
        title={editingCase ? "Edit Case" : "New Case"}
        description={
          editingCase
            ? `Update details for ${editingCase.caseNumber}`
            : "Create a new valuation case. The case number is generated automatically."
        }
      >
        <CaseWithCustomerTabs
          key={editingCase?.id ?? "new"}
          initialData={
            editingCase
              ? {
                  customerId: editingCase.customerId,
                  requestNumber: editingCase.requestNumber,
                  bankId: editingCase.bankId,
                  branchId: editingCase.branchId,
                  assignedEngineerId: editingCase.assignedEngineerId,
                }
              : undefined
          }
          onSubmit={handleSubmit}
          onCancel={() => {
            setFormOpen(false);
            setEditingCase(null);
          }}
          isSubmitting={isSubmitting}
          submitText={editingCase ? "Update Case" : "Create Case"}
          isNewCase={!editingCase}
        />
      </FormModal>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Case"
        description={`Are you sure you want to delete "${caseToDelete?.caseNumber}"? This action cannot be undone.`}
        cancelText="Cancel"
        confirmText="Delete Case"
        onConfirm={handleDelete}
        variant="destructive"
      />
    </div>
  );
}
