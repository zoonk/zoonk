import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminTabs } from "@/components/admin-tabs";
import { buildAdminHref } from "@/lib/admin-href";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { BrainPowerLeaderboard, BrainPowerLeaderboardSkeleton } from "./brain-power-leaderboard";
import {
  DEFAULT_LEADERBOARD_PERIOD,
  leaderboardPeriodLabels,
  leaderboardPeriods,
  parseLeaderboardPeriod,
} from "./leaderboard-period";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  return (
    <AdminPage>
      <AdminPageHeader title="Leaderboard" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<Skeleton className="h-7.5 w-52 rounded-md" />}>
            <LeaderboardFilters searchParams={searchParams} />
          </Suspense>
        </AdminToolbar>

        <Suspense fallback={<BrainPowerLeaderboardSkeleton />}>
          <BrainPowerLeaderboard searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}

async function LeaderboardFilters({
  searchParams,
}: Pick<PageProps<"/leaderboard">, "searchParams">) {
  const params = await searchParams;
  const period = parseLeaderboardPeriod(params.period);

  return (
    <AdminTabs
      label="Period"
      options={leaderboardPeriods.map((item) => ({
        href: buildAdminHref({
          params: { period: item === DEFAULT_LEADERBOARD_PERIOD ? undefined : item },
          path: "/leaderboard",
        }),
        isActive: period === item,
        label: leaderboardPeriodLabels[item],
      }))}
    />
  );
}
