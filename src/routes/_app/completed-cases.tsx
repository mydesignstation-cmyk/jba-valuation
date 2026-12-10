import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Hash,
  User as UserIcon,
  Landmark,
  IndianRupee,
  MapPin,
  CalendarCheck,
  Search,
  Layers,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useQuery } from "@tanstack/react-query";
import { api_listCompletedCases } from "@/data/case.functions";
import { api_listCustomers } from "@/data/customer.functions";
import { api_listBanks } from "@/data/bank.functions";
import { api_listBranches } from "@/data/branch.functions";
import { formatDisplayDate } from "@/lib/date-format";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchInput } from "@/components/app/SearchInput";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/route-guard";
import { pageMeta } from "@/lib/page-meta";
import type { ListCompletedCasesInput } from "@/data/case.functions";

export const Route = createFileRoute("/_app/completed-cases")({
  head: () => pageMeta("Completed Cases", "All completed valuation cases."),
  beforeLoad: requirePermission("completedCases.view"),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 10;

  const { data: result = { cases: [], total: 0 }, isLoading, isError, error } = useQuery({
    queryKey: ["completed-cases", page, search],
    queryFn: () => {
      const params: ListCompletedCasesInput = {
        limit: ITEMS_PER_PAGE,
        offset: page * ITEMS_PER_PAGE,
        search,
      };
      return api_listCompletedCases(params);
    },
  });
  const completedCasesData = result.cases ?? [];
  const total = result.total ?? 0;
  const { data: customers = [] } = useQuery({ queryKey: ["customers"], queryFn: api_listCustomers });
  const { data: banks = [] } = useQuery({ queryKey: ["banks"], queryFn: api_listBanks });
  const { data: branches = [] } = useQuery({ queryKey: ["branches"], queryFn: api_listBranches });

  const customerName = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const bankName = useMemo(() => new Map(banks.map((b) => [b.id, b.name])), [banks]);
  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Completed Cases"
        description="All valuation cases that have been completed."
        actions={
          <div className="flex items-center gap-2">
            <SearchInput
              placeholder="Search completed cases..."
              value={search}
              onValueChange={setSearch}
            />
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>
            Completed Cases
            {completedCasesData.length > 0 && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({completedCasesData.length})
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-muted-foreground">Loading completed cases...</p>
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center py-12">
              <p className="text-destructive">
                Error loading cases: {(error as Error).message}
              </p>
            </div>
          ) : completedCasesData.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-4 mb-4">
                <Search className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold">No completed cases found</h3>
              <p className="text-muted-foreground mt-2">
                {search ? "Try adjusting your search terms" : "No cases have been completed yet."}
              </p>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table className="w-full min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[14%]">
                      <span className="flex items-center gap-1.5">
                        <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                        Case Number
                      </span>
                    </TableHead>
                    <TableHead className="w-[16%]">
                      <span className="flex items-center gap-1.5">
                        <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        Customer
                      </span>
                    </TableHead>
                    <TableHead className="w-[14%]">
                      <span className="flex items-center gap-1.5">
                        <Landmark className="h-3.5 w-3.5 text-muted-foreground" />
                        Bank / Branch
                      </span>
                    </TableHead>
                    <TableHead className="w-[14%]">
                      <span className="flex items-center gap-1.5">
                        <IndianRupee className="h-3.5 w-3.5 text-muted-foreground" />
                        Fair Market Value
                      </span>
                    </TableHead>
                    <TableHead className="w-[10%]">
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                        Area
                      </span>
                    </TableHead>
                    <TableHead className="w-[16%]">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                        City / Address
                      </span>
                    </TableHead>
                    <TableHead className="w-[12%]">
                      <span className="flex items-center gap-1.5">
                        <CalendarCheck className="h-3.5 w-3.5 text-muted-foreground" />
                        Completed Date
                      </span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {completedCasesData.map((c) => (
                    <TableRow
                      key={c.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() =>
                        navigate({ to: "/cases/$caseId", params: { caseId: c.id } })
                      }
                    >
                      <TableCell className="font-medium">
                        <div className="min-w-0">
                          <span className="flex items-center gap-1.5 font-medium">
                            <Hash className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="whitespace-nowrap">{c.caseNumber}</span>
                          </span>
                          <p className="text-xs text-muted-foreground pl-5">
                            {c.requestNumber && c.requestNumber !== "NA" ? c.requestNumber : ""}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="truncate">{customerName.get(c.customerId) ?? "—"}</p>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-0">
                          <p className="truncate">{bankName.get(c.bankId) ?? "—"}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {branchName.get(c.branchId) ?? "—"}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        {c.fairMarketValue ? (
                          <span className="font-medium text-green-700">
                            ₹{Number(c.fairMarketValue).toLocaleString("en-IN")}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{c.adoptedArea ?? "—"}</span>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-0">
                          {c.city && (
                            <p className="truncate font-medium text-sm">{c.city}</p>
                          )}
                          {c.propertyAddress && (
                            <p className="truncate text-xs text-muted-foreground">
                              {c.propertyAddress}
                            </p>
                          )}
                          {!c.city && !c.propertyAddress && (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm whitespace-nowrap">
                          {formatDisplayDate(c.completedAt)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4">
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
        </CardContent>
      </Card>

      <div className="text-sm text-muted-foreground">
        Total: {total}
      </div>
    </div>
  );
}
