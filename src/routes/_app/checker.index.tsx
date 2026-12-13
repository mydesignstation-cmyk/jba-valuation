import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Search,
  MoreHorizontal,
  Eye,
  UserCog,
  Hash,
  FileText,
  HardHat,
  Activity,
  CalendarClock,
  CheckCircle2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { PageHeader } from "@/components/app/PageHeader";
import { SearchInput } from "@/components/app/SearchInput";
import { CaseListCard } from "@/components/app/CaseListCard";
import { formatDisplayDate } from "@/lib/date-format";
import { AssignMakerDialog } from "@/components/case/AssignMakerDialog";
import { requirePermission } from "@/lib/route-guard";
import { pageMeta } from "@/lib/page-meta";
import { stageLabels, stageBadgeVariant, stageColors } from "@/lib/case-format";
import { cn } from "@/lib/utils";
import { getSessionToken } from "@/lib/auth-client";
import { api_listCheckerCases, api_assignMaker } from "@/data/case.functions";
import { api_listCustomers } from "@/data/customer.functions";
import { api_listBanks } from "@/data/bank.functions";
import { api_listBranches } from "@/data/branch.functions";
import { listSiteEngineers, listAssignmentUsers, listMakers } from "@/services/user.service";
import type { ValuationCase } from "@/types";

type CheckerCase = ValuationCase & {
  bankName?: string;
  branchName?: string;
  customerName?: string;
};

export const Route = createFileRoute("/_app/checker/")({
  head: () => pageMeta("My Cases", "Cases waiting for Checker review."),
  beforeLoad: requirePermission("checker.access"),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filterStage, setFilterStage] = useState("");
  const [filterBank, setFilterBank] = useState("");
  const [filterBranch, setFilterBranch] = useState("");
  const [filterEngineer, setFilterEngineer] = useState("");
  const [filterMaker, setFilterMaker] = useState("");
  const [assignCase, setAssignCase] = useState<ValuationCase | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);
  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 10;

  const {
    data: result = { cases: [], total: 0 },
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "checker-cases",
      page,
      search,
      filterStage,
      filterBank,
      filterBranch,
      filterEngineer,
      filterMaker,
    ],
    queryFn: async () => {
      const token = await getSessionToken();
      if (!token) throw new Error("Not authenticated");
      const input: Parameters<typeof api_listCheckerCases>[0] = {
        token,
        limit: ITEMS_PER_PAGE,
        offset: page * ITEMS_PER_PAGE,
        search,
      };
      if (filterStage) input.stage = filterStage;
      if (filterBank) input.bankId = filterBank;
      if (filterBranch) input.branchId = filterBranch;
      if (filterEngineer) input.assignedEngineerId = filterEngineer;
      if (filterMaker) input.assignedMakerId = filterMaker;
      // Note: filterUploader is client-side only since api_listCheckerCases doesn't support it

      return api_listCheckerCases(input);
    },
  });
  const casesData = result.cases ?? [];
  const total = result.total ?? 0;
  const { data: engineers = [] } = useQuery({
    queryKey: ["site-engineers"],
    queryFn: listSiteEngineers,
  });

  const { data: customers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: api_listCustomers,
  });

  const { data: banks = [] } = useQuery({ queryKey: ["banks"], queryFn: api_listBanks });
  const { data: branches = [] } = useQuery({ queryKey: ["branches"], queryFn: api_listBranches });

  const { data: assignmentUsers = [] } = useQuery({
    queryKey: ["assignment-users"],
    queryFn: listAssignmentUsers,
  });

  const makersList = useMemo(() => assignmentUsers.filter((u) => u.role === "MAKER"), [assignmentUsers]);
  const customerPhone = useMemo(() => new Map(customers.map((c) => [c.id, c.contact])), [customers]);
  const engineerName = useMemo(() => new Map(engineers.map((e) => [e.id, e.name])), [engineers]);
  const assignmentUserName = useMemo(() => new Map(assignmentUsers.map((u) => [u.id, u.name])), [assignmentUsers]);

  const hasActiveFilters = !!(filterStage || filterBank || filterBranch || filterEngineer || filterMaker);
  const clearFilters = () => { setFilterStage(""); setFilterBank(""); setFilterBranch(""); setFilterEngineer(""); setFilterMaker(""); setPage(0); };

  const filteredCases = useMemo(() => {
    const term = search.toLowerCase();
    return casesData
      .filter((c) => {
        const cc = c as CheckerCase;
        const haystack = [
          c.caseNumber,
          c.requestNumber,
          cc.customerName ?? "",
          customerPhone.get(c.customerId) ?? "",
          cc.bankName ?? "",
          cc.branchName ?? "",
          engineerName.get(c.assignedEngineerId) ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(term)) return false;
        if (filterStage && c.stage !== filterStage) return false;
        if (filterBank && c.bankId !== filterBank) return false;
        if (filterBranch && c.branchId !== filterBranch) return false;
        if (filterEngineer && c.assignedEngineerId !== filterEngineer) return false;
        if (filterMaker && c.assignedMakerId !== filterMaker) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [casesData, search, engineerName, customerPhone, filterStage, filterBank, filterBranch, filterEngineer, filterMaker]);

  const handleAssign = async (makerId: string) => {
    if (!assignCase) return;
    setIsAssigning(true);
    try {
      const token = await getSessionToken();
      if (!token) throw new Error("Not authenticated");
      await api_assignMaker(token, assignCase.id, makerId);
      toast.success(`Maker assigned to ${assignCase.caseNumber}`);
      queryClient.invalidateQueries({ queryKey: ["checker-cases"] });
      queryClient.invalidateQueries({ queryKey: ["cases", assignCase.id] });
      setAssignCase(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign Maker");
    } finally {
      setIsAssigning(false);
    }
  };

  // Secondary shortcut only — the primary Assign Maker action lives on Case
  // Detail. A case can only be assigned while it's still FIELD_VISIT_SUBMITTED
  // and has no Maker yet; the server enforces this regardless of the UI.
  const canAssign = (c: ValuationCase) => c.stage === "FIELD_VISIT_SUBMITTED" && !c.assignedMakerId;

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
          {canAssign(c) && (
            <DropdownMenuItem onClick={() => setAssignCase(c)}>
              <UserCog className="mr-2 h-4 w-4" />
              Assign Maker
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Cases"
        description="Cases with a field visit, ready for Maker assignment."
        actions={
          <SearchInput placeholder="Search cases..." value={search} onValueChange={setSearch} />
        }
      />

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Select value={filterStage} onValueChange={setFilterStage}>
          <SelectTrigger className={`h-8 w-[140px] text-xs ${filterStage ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Stage" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="FIELD_VISIT_SUBMITTED">Field Visit Submitted</SelectItem>
            <SelectItem value="MAKER_ASSIGNED">Maker Assigned</SelectItem>
            <SelectItem value="MAKER_PENDING">Maker Pending</SelectItem>
            <SelectItem value="MAKER_COMPLETED">Maker Completed</SelectItem>
            <SelectItem value="CHECKER_PENDING">Checker Pending</SelectItem>
            <SelectItem value="CHECKER_COMPLETED">Checker Completed</SelectItem>
            <SelectItem value="HOLD">On Hold</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterBank} onValueChange={setFilterBank}>
          <SelectTrigger className={`h-8 w-[140px] text-xs ${filterBank ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Bank" />
          </SelectTrigger>
          <SelectContent>
            {banks.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterBranch} onValueChange={setFilterBranch}>
          <SelectTrigger className={`h-8 w-[130px] text-xs ${filterBranch ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Branch" />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterEngineer} onValueChange={setFilterEngineer}>
          <SelectTrigger className={`h-8 w-[140px] text-xs ${filterEngineer ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Site Engineer" />
          </SelectTrigger>
          <SelectContent>
            {engineers.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterMaker} onValueChange={setFilterMaker}>
          <SelectTrigger className={`h-8 w-[130px] text-xs ${filterMaker ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Maker" />
          </SelectTrigger>
          <SelectContent>
            {makersList.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {(hasActiveFilters || search) && (
          <span className="text-xs text-muted-foreground">Total: {total}</span>
        )}
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={clearFilters}>
            <X className="mr-1 h-3 w-3" />Clear
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>My Cases</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-muted-foreground">Loading cases...</p>
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-destructive">Error loading cases: {(error as Error).message}</p>
            </div>
          ) : filteredCases.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-4 mb-4">
                <Search className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold">No cases found</h3>
              <p className="text-muted-foreground mt-2">
                {search
                  ? "Try adjusting your search terms"
                  : "Cases with a field visit will appear here."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile: compact card list */}
              <div className="flex flex-col gap-2 md:hidden">
                {filteredCases.map((c) => (
                  <CaseListCard
                    key={c.id}
                    caseNumber={c.caseNumber}
                    requestNumber={c.requestNumber}
                    customerName=""
                    bankName=""
                    branchName=""
                    engineerName={engineerName.get(c.assignedEngineerId) ?? "—"}
                    assignmentTooltip={c.assignedMakerId ? `Maker: ${assignmentUserName.get(c.assignedMakerId) ?? "Unknown"}` : undefined}
                    stage={c.stage}
                    fieldVisitIconLabel
                    createdAt={c.createdAt}
                    visitDate={c.visitDate}
                    onOpen={() => navigate({ to: "/cases/$caseId", params: { caseId: c.id } })}
                    actions={renderActions(c)}
                  />
                ))}
              </div>

              {/* Desktop: full table */}
              <div className="hidden rounded-md border md:block">
                <Table className="w-full table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[18%]">
                        <span className="flex items-center gap-1.5">
                          <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                          Case Number
                        </span>
                      </TableHead>
                      <TableHead className="w-[20%]">Bank Name</TableHead>
                      <TableHead className="w-[22%]">Customer Name</TableHead>
                      <TableHead className="w-[17%]">
                        <span className="flex items-center gap-1.5">
                          <HardHat className="h-3.5 w-3.5 text-muted-foreground" />
                          Site Engineer
                        </span>
                      </TableHead>
                      <TableHead className="w-[17%]">
                        <span className="flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                          Stage
                        </span>
                      </TableHead>
                      <TableHead className="w-[6%] text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCases.map((c) => (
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
                            <p className="truncate">{(c as CheckerCase).bankName ?? "—"}</p>
                            <p className="truncate text-xs text-muted-foreground">{(c as CheckerCase).branchName ?? "—"}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="truncate">{(c as CheckerCase).customerName ?? "—"}</p>
                            {c.requestNumber && c.requestNumber !== "NA" && (
                              <p className="truncate text-xs text-muted-foreground">{c.requestNumber}</p>
                            )}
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
                          <Badge title={c.assignedMakerId ? `Maker: ${assignmentUserName.get(c.assignedMakerId) ?? "Unknown"}` : undefined} className={cn(stageColors[c.stage].bg, stageColors[c.stage].text, "border-0")}>
                            {c.stage === "FIELD_VISIT_SUBMITTED" ? (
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
      {total > 0 && (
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
            Page {page + 1} of {Math.ceil(total / ITEMS_PER_PAGE)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(Math.min(Math.ceil(total / ITEMS_PER_PAGE) - 1, page + 1))}
            disabled={page === Math.ceil(total / ITEMS_PER_PAGE) - 1}
          >
            Next
          </Button>
        </div>
      )}

      <AssignMakerDialog
        open={!!assignCase}
        onOpenChange={(open) => {
          if (!open) setAssignCase(null);
        }}
        caseNumber={assignCase?.caseNumber ?? ""}
        onAssign={handleAssign}
        isSubmitting={isAssigning}
      />
    </div>
  );
}
