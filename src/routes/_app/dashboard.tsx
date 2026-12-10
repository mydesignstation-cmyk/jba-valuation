import { formatDisplayDate } from "@/lib/date-format";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  FolderKanban,
  Loader2,
  CheckCircle2,
  Clock,
  Users,
  Building2,
  Landmark,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/PageHeader";
import { requirePermission } from "@/lib/route-guard";
import { useCurrentUser, getSessionToken } from "@/lib/auth-client";
import { pageMeta } from "@/lib/page-meta";
import {
  stageLabels,
  stageBadgeVariant,
  stageColors,
  isEngineerCasePending,
  isMakerCasePending,
  isUploaderCasePending,
} from "@/lib/case-format";
import { cn } from "@/lib/utils";
import {
  api_getDashboardStats,
} from "@/data/case.functions";
import { api_listCustomers } from "@/data/customer.functions";
import { api_listBanks } from "@/data/bank.functions";
import { api_listBranches } from "@/data/branch.functions";
import type { CaseStage, DashboardStats } from "@/types";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => pageMeta("Dashboard", "Overview of your valuation work."),
  beforeLoad: requirePermission("dashboard.view"),
  component: Page,
});

/** Stages that represent work waiting on someone to act. */
const PENDING_STAGES: CaseStage[] = [
  "FIELD_VISIT_PENDING",
  "MAKER_PENDING",
  "CHECKER_PENDING",
  "UPLOADER_PENDING",
];

/** Fixed pipeline order so the "cases by stage" grid always reads top-to-bottom. */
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

function KpiCard({
  label,
  value,
  icon: Icon,
  loading,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  loading: boolean;
}) {
  return (
    <Card className="shadow-card">
      <CardContent className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          {loading ? (
            <Loader2 className="mt-1 h-6 w-6 animate-spin text-muted-foreground" />
          ) : (
            <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
          )}
        </div>
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function Page() {
  const navigate = useNavigate();
  const currentUser = useCurrentUser();
  // Site Engineers, Makers and Uploaders get a focused, personal dashboard:
  // they only ever see the cases in their own workload and a simple
  // Pending/Completed split. Their dashboard must never leak org-wide cases or
  // master-data (customers, banks, branches). Every other role keeps the full
  // pipeline-wide view.
  const isSiteEngineer = currentUser?.role === "SITE_ENGINEER";
  const isMaker = currentUser?.role === "MAKER";
  const isChecker = currentUser?.role === "CHECKER";
  const isUploader = currentUser?.role === "UPLOADER";
  const isPersonal = isSiteEngineer || isMaker || isUploader;
  const hideMasterDataCards = isPersonal || isChecker;

  // Get dashboard statistics using SQL COUNT and GROUP BY instead of fetching all cases.
  // This replaces the large case fetch to reduce Neon network transfer.
  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const token = await getSessionToken();
      if (!token) throw new Error("Not authenticated");
      return api_getDashboardStats(token);
    },
    staleTime: 0,
  });
  const stats = statsData ?? {
    total: 0,
    completed: 0,
    pending: 0,
    inProgress: 0,
    byStage: new Map(),
    recent: [],
  };

  // Org-wide master-data totals are only meaningful to admins. Site Engineers
  // and Makers see a personal workload dashboard, so skip these reference queries.
  const { data: customers = [], isLoading: customersLoading } = useQuery({
    queryKey: ["customers"],
    queryFn: api_listCustomers,
    enabled: !hideMasterDataCards,
  });
  const { data: banks = [], isLoading: banksLoading } = useQuery({
    queryKey: ["banks"],
    queryFn: api_listBanks,
    enabled: !hideMasterDataCards,
  });
  const { data: branches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ["branches"],
    queryFn: api_listBranches,
    enabled: !hideMasterDataCards,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Overview of your valuation work."
        crumbs={[{ label: "Dashboard" }]}
      />

      <div className="space-y-6">
        {/* Case KPIs. For a Site Engineer, Maker or Uploader these count only
          their own workload, and Pending/Completed reflect it. A personal
          dashboard drops the pipeline-wide "In Progress" card. */}
        <div
          className={
            isPersonal ? "grid gap-4 sm:grid-cols-3" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          }
        >
          <KpiCard
            label={isPersonal ? "My Cases" : "Total Cases"}
            value={stats.total}
            icon={FolderKanban}
            loading={statsLoading}
          />
          {!isPersonal && (
            <KpiCard
              label="In Progress"
              value={stats.inProgress}
              icon={Loader2}
              loading={statsLoading}
            />
          )}
          <KpiCard
            label={isPersonal ? "Pending" : "Awaiting Action"}
            value={stats.pending}
            icon={Clock}
            loading={statsLoading}
          />
          <KpiCard
            label="Completed"
            value={stats.completed}
            icon={CheckCircle2}
            loading={statsLoading}
          />
        </div>

        {/* Status totals — hidden for Makers; their top three workload KPIs are enough. */}
        <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", isMaker && "hidden")}>
          {STAGE_ORDER.map((stage) => (
            <Card key={stage} className="shadow-card">
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <Badge
                  variant={stageBadgeVariant[stage]}
                  className={cn(stageColors[stage].bg, stageColors[stage].text, "border-0")}
                >
                  {stageLabels[stage]}
                </Badge>
                {statsLoading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                ) : (
                  <span className="text-3xl font-semibold tracking-tight tabular-nums">
                    {stats.byStage.get(stage) ?? 0}
                  </span>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Reference totals — org-wide master data, admins only. */}
        {!hideMasterDataCards && (
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              label="Customers"
              value={customers.length}
              icon={Users}
              loading={customersLoading}
            />
            <KpiCard label="Banks" value={banks.length} icon={Landmark} loading={banksLoading} />
            <KpiCard
              label="Branches"
              value={branches.length}
              icon={Building2}
              loading={branchesLoading}
            />
          </div>
        )}

        <div className={isPersonal ? "grid gap-6" : "grid gap-6 lg:grid-cols-2"}>
          {/* Cases by stage — pipeline-wide breakdown, not meaningful for the
            focused personal (Maker / Site Engineer) dashboards. */}
          {!isPersonal && (
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle>Cases by Stage</CardTitle>
              </CardHeader>
              <CardContent>
                {statsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                ) : stats.total === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No cases yet.</p>
                ) : (
                  <ul className="divide-y">
                    {STAGE_ORDER.filter((stage) => (stats.byStage.get(stage) ?? 0) > 0).map(
                      (stage) => (
                        <li key={stage} className="flex items-center justify-between py-2.5">
                          <Badge className={cn(stageColors[stage].bg, stageColors[stage].text, "border-0")}>
                            {stageLabels[stage]}
                          </Badge>
                          <span className="text-sm font-medium tabular-nums">
                            {stats.byStage.get(stage) ?? 0}
                          </span>
                        </li>
                      ),
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          {/* Recent cases */}
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle>Recent Cases</CardTitle>
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : stats.recent.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No cases yet.</p>
              ) : (
                <ul className="divide-y">
                  {stats.recent.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => navigate({ to: "/cases/$caseId", params: { caseId: c.id } })}
                        className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-muted/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{c.caseNumber}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {formatDisplayDate(c.createdAt)}
                          </p>
                        </div>
                        <Badge className={cn(stageColors[c.stage].bg, stageColors[c.stage].text, "border-0")}>
                          {c.stage === "FIELD_VISIT_SUBMITTED" ? (
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Field Visit
                            </span>
                          ) : (
                            stageLabels[c.stage]
                          )}
                        </Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}