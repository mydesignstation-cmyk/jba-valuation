import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { stageLabels, stageBadgeVariant, stageColors, isUploaderCasePending } from "@/lib/case-format";
import { cn } from "@/lib/utils";
import { formatDisplayDate } from "@/lib/date-format";
import { getSessionToken } from "@/lib/auth-client";
import { api_listUploaderDashboardCases } from "@/data/case.functions";
import { api_listCustomers } from "@/data/customer.functions";
import { api_listBanks } from "@/data/bank.functions";
import { api_listBranches } from "@/data/branch.functions";
import type { ValuationCase } from "@/types";

export const Route = createFileRoute("/_app/uploader/")({
  head: () => pageMeta("My Cases", "Cases ready for final upload."),
  beforeLoad: requirePermission("uploader.access"),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filterStage, setFilterStage] = useState("");
  const [filterBank, setFilterBank] = useState("");
  const [filterBranch, setFilterBranch] = useState("");
  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 10;

  const {
    data: result = { cases: [], total: 0 },
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: [
      "uploader-dashboard-cases",
      page,
      search,
      filterStage,
      filterBank,
      filterBranch,
    ],
    queryFn: async () => {
      const token = await getSessionToken();
      if (!token) throw new Error("Not authenticated");
      const input: Parameters<typeof api_listUploaderDashboardCases>[0] = {
        token,
        limit: ITEMS_PER_PAGE,
        offset: page * ITEMS_PER_PAGE,
        search,
      };
      if (filterStage) input.stage = filterStage;
      if (filterBank) input.bankId = filterBank;
      if (filterBranch) input.branchId = filterBranch;

      return api_listUploaderDashboardCases(input);
    },
  });
  const casesData = result.cases ?? [];
  const total = result.total ?? 0;
  const { data: customers = [] } = useQuery({ queryKey: ["customers"], queryFn: api_listCustomers });
  const { data: banks = [] } = useQuery({ queryKey: ["banks"], queryFn: api_listBanks });
  const { data: branches = [] } = useQuery({ queryKey: ["branches"], queryFn: api_listBranches });

  const customerName = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const customerPhone = useMemo(() => new Map(customers.map((c) => [c.id, c.contact])), [customers]);
  const bankName = useMemo(() => new Map(banks.map((b) => [b.id, b.name])), [banks]);
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const hasActiveFilters = !!(filterStage || filterBank || filterBranch);
  const clearFilters = () => { setFilterStage(""); setFilterBank(""); setFilterBranch(""); setPage(0); };

  const filterAndSort = (list: ValuationCase[]) => {
    const term = search.toLowerCase();
    return list
      .filter((c) => {
        const haystack = [
          c.caseNumber,
          c.requestNumber,
          customerName.get(c.customerId) ?? "",
          customerPhone.get(c.customerId) ?? "",
          bankName.get(c.bankId) ?? "",
          branchName.get(c.branchId) ?? "",
        ].join(" ").toLowerCase();
        if (!haystack.includes(term)) return false;
        if (filterStage && c.stage !== filterStage) return false;
        if (filterBank && c.bankId !== filterBank) return false;
        if (filterBranch && c.branchId !== filterBranch) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  };

  const pendingCases = useMemo(
    () => filterAndSort(casesData.filter((c) => isUploaderCasePending(c.stage))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [casesData, search, filterStage, filterBank, filterBranch, customerName, customerPhone, bankName, branchName],
  );
  const completedCases = useMemo(
    () => filterAndSort(casesData.filter((c) => !isUploaderCasePending(c.stage))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [casesData, search, filterStage, filterBank, filterBranch, customerName, customerPhone, bankName, branchName],
  );

  const renderList = (list: ValuationCase[], emptyMessage: string) => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center py-12">
          <p className="text-muted-foreground">Loading cases...</p>
        </div>
      );
    }
    if (isError) {
      return (
        <div className="flex flex-col items-center justify-center py-12">
          <p className="text-destructive">Error loading cases: {(error as Error).message}</p>
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="rounded-full bg-muted p-4 mb-4">
            <Search className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold">No cases found</h3>
          <p className="text-muted-foreground mt-2">
            {search ? "Try adjusting your search terms" : emptyMessage}
          </p>
        </div>
      );
    }

    return (
      <>
        {/* Mobile: compact card list */}
        <div className="flex flex-col gap-2 md:hidden">
          {list.map((c) => (
            <CaseListCard
              key={c.id}
              caseNumber={c.caseNumber}
              requestNumber={c.requestNumber}
              customerName=""
              bankName=""
              branchName=""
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
                <TableHead className="w-[30%]">Case Number</TableHead>
                <TableHead className="w-[70%]">Stage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => navigate({ to: "/cases/$caseId", params: { caseId: c.id } })}
                >
                  <TableCell className="font-medium">
                    <div className="min-w-0">
                      <p className="font-medium whitespace-nowrap">{c.caseNumber}</p>
                      <p className="text-xs text-muted-foreground">on {formatDisplayDate(c.createdAt)}</p>
                      {c.requestNumber && c.requestNumber !== "NA" && (
                        <p className="text-xs text-muted-foreground">{c.requestNumber}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge className={cn(stageColors[c.stage].bg, stageColors[c.stage].text, "border-0")}>
                      {stageLabels[c.stage]}
                    </Badge>
                    {c.visitDate && (
                      <p className="mt-0.5 text-xs text-muted-foreground">Visited: {formatDisplayDate(c.visitDate)}</p>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Cases"
        description="Cases ready for final upload."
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
            <SelectItem value="UPLOADER_PENDING">Uploader Pending</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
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
          <Tabs defaultValue="pending">
            <TabsList className="inline-flex w-auto">
              <TabsTrigger value="pending">
                Pending
                {pendingCases.length > 0 && (
                  <span className="ml-2 rounded-full bg-muted px-1.5 text-xs tabular-nums">
                    {pendingCases.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="completed">
                Completed
                {completedCases.length > 0 && (
                  <span className="ml-2 rounded-full bg-muted px-1.5 text-xs tabular-nums">
                    {completedCases.length}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-6">
              {renderList(
                pendingCases,
                "Cases submitted by a Checker for upload will appear here.",
              )}
            </TabsContent>

            <TabsContent value="completed" className="mt-6">
              {renderList(
                completedCases,
                "Cases you have marked as upload completed will appear here.",
              )}
            </TabsContent>
          </Tabs>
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
