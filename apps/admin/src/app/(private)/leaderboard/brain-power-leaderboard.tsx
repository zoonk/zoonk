import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTableRow, AdminTableRowLink } from "@/components/admin-table-row";
import { AdminPagination } from "@/components/pagination";
import {
  type BrainPowerLeader,
  listBrainPowerLeaders,
} from "@/data/users/list-brain-power-leaders";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDay } from "@/lib/format";
import { formatDuration } from "@/lib/format-duration";
import { getLearnerLabel } from "@/lib/learner-label";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { getRollingDateWindowStarts } from "@/lib/rolling-date-windows";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { TableCell } from "@zoonk/ui/components/table";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import {
  DEFAULT_LEADERBOARD_PERIOD,
  type LeaderboardPeriod,
  getLeaderboardPeriodDays,
  leaderboardPeriodDescriptions,
  parseLeaderboardPeriod,
} from "./leaderboard-period";

const COLUMNS: AdminTableColumn[] = [
  { label: "Learner" },
  { align: "right", label: "Brain Power" },
  { align: "right", label: "Activities" },
  { align: "right", label: "Time learning", size: "wide" },
  { align: "right", label: "Last finish" },
];

export async function BrainPowerLeaderboard({
  searchParams,
}: {
  searchParams: PageProps<"/leaderboard">["searchParams"];
}) {
  const [params, timeZone] = await Promise.all([searchParams, getAdminTimeZone()]);
  const { limit, page } = parseSearchParams(params);
  const period = parseLeaderboardPeriod(params.period);

  return (
    <CachedBrainPowerLeaderboard limit={limit} page={page} period={period} timeZone={timeZone} />
  );
}

/** Primitive props make each leaderboard state its own cache entry. */
async function CachedBrainPowerLeaderboard({
  limit,
  page,
  period,
  timeZone,
}: {
  limit: number;
  page: number;
  period: LeaderboardPeriod;
  timeZone: string;
}) {
  "use cache: private";

  // Progress rows are keyed by the learner's date; "today" is the one staff are living in.
  const today = getDateInTimeZone({ date: new Date(), timeZone });

  const { currentPeriodStart } = getRollingDateWindowStarts({
    days: getLeaderboardPeriodDays(period),
    lastDay: today,
  });

  const {
    leaders,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) =>
      listBrainPowerLeaders({ endDate: today, limit, offset, startDate: currentPeriodStart }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={COLUMNS}
        emptyLabel={`Nobody earned Brain Power ${leaderboardPeriodDescriptions[period]}.`}
        isEmpty={leaders.length === 0}
      >
        {leaders.map((leader) => (
          <LeaderRow key={leader.user.id} leader={leader} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/leaderboard"
        limit={limit}
        page={shownPage}
        queryParams={{ period: period === DEFAULT_LEADERBOARD_PERIOD ? undefined : period }}
        totalPages={totalPages}
      />
    </>
  );
}

function LeaderRow({ leader }: { leader: BrainPowerLeader }) {
  return (
    <AdminTableRow>
      <TableCell>
        <AdminTableRowLink
          className="flex min-w-0 items-center gap-3"
          href={`/users/${leader.user.id}`}
          prefetch
        >
          <span className="text-muted-foreground text-compact w-6 shrink-0 font-mono tabular-nums">
            {leader.rank.toLocaleString("en")}
          </span>
          <PersonAvatar person={leader.user} />
          <span className="truncate font-medium">{getLearnerLabel(leader.user)}</span>
        </AdminTableRowLink>
      </TableCell>

      <TableCell numeric>{leader.brainPower.toLocaleString("en")}</TableCell>
      <TableCell numeric>{leader.activitiesCompleted.toLocaleString("en")}</TableCell>
      <TableCell className="whitespace-normal" numeric>
        {formatDuration(leader.timeSpentSeconds)}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {leader.lastActivityDate ? formatDay(leader.lastActivityDate) : "—"}
      </TableCell>
    </AdminTableRow>
  );
}

export function BrainPowerLeaderboardSkeleton() {
  return <AdminTableColumnsSkeleton columns={COLUMNS} />;
}
