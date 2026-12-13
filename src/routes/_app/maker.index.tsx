import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { requirePermission } from "@/lib/route-guard";
import { pageMeta } from "@/lib/page-meta";
import { stageLabels, stageBadgeVariant, stageColors } from "@/lib/case-format";
import { cn } from "@/lib/utils";
import { formatDisplayDate } from "@/lib/date-format";
import { getSessionToken } from "@/lib/auth-client";
import { api_listMakerCases } from "@/data/case.functions";
import { api_listCustomers } from "@/data/customer.functions";
import { api_listBanks } from "@/data/bank.functions";
import { api_listBranches } from "@/data/branch.functions";
import { listSiteEngineers, listAssignmentUsers, listUploaders } from "@/services/user.service";

export const Route = createFileRoute("/_app/maker/")({
  head: () => pageMeta("My Cases", "Cases assigned to you for review."),
  beforeLoad: requirePermission("maker.access"),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filterStage, setFilterStage] = useState("");
  const [filterBank, setFilterBank] = useState("");
  const [filterBranch, setFilterBranch] = useState("");
  const [filterEngineer, setFilterEngineer] = useState("");
  const [filterChecker, setFilterChecker] = useState("");
  const [filterUploader, setFilterUploader] = useState("");
  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 10;

  const {
    data: result = { cases: [], total: 0 },
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "maker-cases",
      page,
      search,
      filterStage,
      filterBank,
      filterBranch,
      filterEngineer,
      filterChecker,
      filterUploader,
    ],
    queryFn: async () => {
      const token = await getSessionToken();
      if (!token) throw new Error("Not authenticated");
      const input: Parameters<typeof api_listMakerCases>[0] = {
        token,
        limit: ITEMS_PER_PAGE,
        offset: page * ITEMS_PER_PAGE,
        search,
      };
      if (filterStage) input.stage = filterStage;
      if (filterBank) input.bankId = filterBank;
      if (filterBranch) input.branchId = filterBranch;
      if (filterEngineer) input.assignedEngineerId = filterEngineer;
      if (filterChecker) input.assignedCheckerId = filterChecker;
      if (filterUploader) input.assignedUploaderId = filterUploader;

      return api_listMakerCases(input);
    },
  });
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

  const { data: uploaders = [] } = useQuery({ queryKey: ["uploaders"], queryFn: listUploaders });

  const checkersList = useMemo(() => assignmentUsers.filter((u) => u.role === "CHECKER"), [assignmentUsers]);
  const assignmentUserName = useMemo(() => new Map(assignmentUsers.map((u) => [u.id, u.name])), [assignmentUsers]);

  const customerName = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const customerPhone = useMemo(() => new Map(customers.map((c) => [c.id, c.contact])), [customers]);
  const bankName = useMemo(() => new Map(banks.map((b) => [b.id, b.name])), [banks]);
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);
  const engineerName = useMemo(() => new Map(engineers.map((e) => [e.id, e.name])), [engineers]);

  const hasActiveFilters = !!(filterStage || filterBank || filterBranch || filterEngineer || filterChecker || filterUploader);
  const clearFilters = () => { setFilterStage(""); setFilterBank(""); setFilterBranch(""); setFilterEngineer(""); setFilterChecker(""); setFilterUploader(""); setPage(0); };

  const filteredCases = useMemo(() => {
    const term = search.toLowerCase();
    return casesData
      .filter((c) => {
        const haystack = [
          c.caseNumber,
          c.requestNumber,
          customerName.get(c.customerId) ?? "",
          customerPhone.get(c.customerId) ?? "",
          bankName.get(c.bankId) ?? "",
          branchName.get(c.branchId) ?? "",
          engineerName.get(c.assignedEngineerId) ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(term)) return false;
        if (filterStage && c.stage !== filterStage) return false;
        if (filterBank && c.bankId !== filterBank) return false;
        if (filterBranch && c.branchId !== filterBranch) return false;
        if (filterEngineer && c.assignedEngineerId !== filterEngineer) return false;
        if (filterChecker && c.assignedByCheckerId !== filterChecker) return false;
        if (filterUploader && c.uploadedById !== filterUploader) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [casesData, search, customerName, customerPhone, bankName, branchName, engineerName, filterStage, filterBank, filterBranch, filterEngineer, filterChecker, filterUploader]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Cases"
        description="Cases assigned to you for review."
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
            <SelectItem value="MAKER_ASSIGNED">Maker Assigned</SelectItem>
            <SelectItem value="MAKER_PENDING">Maker Pending</SelectItem>
            <SelectItem value="MAKER_COMPLETED">Maker Completed</SelectItem>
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
        <Select value={filterChecker} onValueChange={setFilterChecker}>
          <SelectTrigger className={`h-8 w-[130px] text-xs ${filterChecker ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Checker" />
          </SelectTrigger>
          <SelectContent>
            {checkersList.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterUploader} onValueChange={setFilterUploader}>
          <SelectTrigger className={`h-8 w-[130px] text-xs ${filterUploader ? 'border-green-500 ring-1 ring-green-500/50' : ''}`}>
            <SelectValue placeholder="Uploader" />
          </SelectTrigger>
          <SelectContent>
            {uploaders.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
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
                {search ? "Try adjusting your search terms" : "Cases assigned to you by a Checker will appear here."}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 md:hidden">
                {filteredCases.map((c) => (
                  <CaseListCard
                    key={c.id}
                    caseNumber={c.caseNumber}
                    requestNumber={c.requestNumber}
                    customerName={customerName.get(c.customerId) ?? "—"}
                    bankName={bankName.get(c.bankId) ?? "—"}
                    branchName={branchName.get(c.branchId) ?? "—"}
                    engineerName={engineerName.get(c.assignedEngineerId) ?? "—"}
                    assignmentTooltip={c.assignedByCheckerId ? `Checker: ${assignmentUserName.get(c.assignedByCheckerId) ?? "Unknown"}` : undefined}
                    stage={c.stage}
                    createdAt={c.createdAt}
                    visitDate={c.visitDate}
                    onOpen={() => navigate({ to: "/cases/$caseId", params: { caseId: c.id } })}
                  />
                ))}
              </div>
              <div className="hidden rounded-md border md:block">
                <Table className="w-full table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[18%]">Case Number</TableHead>
                      <TableHead className="w-[22%]">Customer</TableHead>
                      <TableHead className="w-[22%]">Bank</TableHead>
                      <TableHead className="w-[19%]">Site Engineer</TableHead>
                      <TableHead className="w-[19%]">Stage</TableHead>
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
                            <p className="font-medium whitespace-nowrap">{c.caseNumber}</p>
                            <p className="text-xs text-muted-foreground">on {formatDisplayDate(c.createdAt)}</p>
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
                          <Badge title={c.assignedByCheckerId ? `Checker: ${assignmentUserName.get(c.assignedByCheckerId) ?? "Unknown"}` : undefined} className={cn(stageColors[c.stage].bg, stageColors[c.stage].text, "border-0")}>
                            {stageLabels[c.stage]}
                          </Badge>
                        </TableCell>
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
    </div>
  );
}
