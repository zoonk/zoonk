import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type Filter, type User, asc, db, desc, matching, max, sql, sum, tables } from "@zoonk/db";

export type BrainPowerLeader = {
  brainPower: number;
  /** The last day they finished an activity, in any period; null when they never have. */
  lastActivityDate: Date | null;
  activitiesCompleted: number;
  rank: number;
  timeSpentSeconds: number;
  user: User;
};

type BrainPowerByUser = Awaited<ReturnType<typeof listBrainPowerByUser>>[number];

async function cachedListBrainPowerLeaders(
  startDateIso: string,
  endDateIso: string,
  limit: number,
  offset: number,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const days = { endDate: new Date(endDateIso), startDate: new Date(startDateIso) };

  const [brainPowerByUser, total] = await Promise.all([
    listBrainPowerByUser({ ...days, limit, offset }),
    db.$count(
      tables.users,
      matching.users({ dailyProgress: getBrainPowerProgressWhere(days), storeReviewer: false }),
    ),
  ]);

  const userIds = brainPowerByUser.map((row) => row.userId);

  const [users, lastActivityDays] = await Promise.all([
    db.query.users.findMany({ where: { id: { in: [...userIds] } } }),
    db
      .select({ lastDate: max(tables.dailyProgress.date), userId: tables.dailyProgress.userId })
      .from(tables.dailyProgress)
      .where(matching.dailyProgress({ lessonsCompleted: { gt: 0 }, userId: { in: userIds } }))
      .groupBy(tables.dailyProgress.userId),
  ]);

  const lastActivityDates = new Map(lastActivityDays.map((row) => [row.userId, row.lastDate]));

  const leaders = mergeBrainPowerWithUsers({ brainPowerByUser, lastActivityDates, offset, users });

  return { leaders, total };
}

/**
 * `startDate` to `endDate` are calendar days. A learner far east can already be on the day after
 * `endDate`, so the period is closed on both ends.
 */
export function listBrainPowerLeaders({
  endDate,
  limit,
  offset,
  startDate,
}: {
  endDate: Date;
  limit: number;
  offset: number;
  startDate: Date;
}) {
  return cachedListBrainPowerLeaders(startDate.toISOString(), endDate.toISOString(), limit, offset);
}

function listBrainPowerByUser({
  endDate,
  limit,
  offset,
  startDate,
}: {
  endDate: Date;
  limit: number;
  offset: number;
  startDate: Date;
}) {
  return (
    db
      .select({
        brainPowerEarned: sum(tables.dailyProgress.brainPowerEarned).mapWith(Number),
        lessonsCompleted: sum(tables.dailyProgress.lessonsCompleted).mapWith(Number),
        timeSpentSeconds: sum(tables.dailyProgress.timeSpentSeconds).mapWith(Number),
        userId: tables.dailyProgress.userId,
      })
      .from(tables.dailyProgress)
      // Every day in the period, so activities and time on a day without Brain Power still count.
      .where(
        matching.dailyProgress({
          date: { gte: startDate, lte: endDate },
          user: { storeReviewer: false },
        }),
      )
      .groupBy(tables.dailyProgress.userId)
      .having(sql`${sum(tables.dailyProgress.brainPowerEarned)} > 0`)
      .orderBy(desc(sum(tables.dailyProgress.brainPowerEarned)), asc(tables.dailyProgress.userId))
      .limit(limit)
      .offset(offset)
  );
}

function getBrainPowerProgressWhere({ endDate, startDate }: { endDate: Date; startDate: Date }) {
  return {
    brainPowerEarned: { gt: 0 },
    date: { gte: startDate, lte: endDate },
  } satisfies Filter<"dailyProgress">;
}

/** The grouped query ranks totals; the users come from their own read. */
function mergeBrainPowerWithUsers({
  brainPowerByUser,
  lastActivityDates,
  offset,
  users,
}: {
  brainPowerByUser: BrainPowerByUser[];
  lastActivityDates: Map<string, Date | null>;
  offset: number;
  users: User[];
}): BrainPowerLeader[] {
  const usersById = new Map(users.map((user) => [user.id, user]));

  return brainPowerByUser.flatMap((row, index) => {
    const user = usersById.get(row.userId);

    // An admin can delete a user between the two queries, so a missing account is left out.
    if (!user) {
      return [];
    }

    return [
      {
        activitiesCompleted: row.lessonsCompleted ?? 0,
        brainPower: row.brainPowerEarned ?? 0,
        lastActivityDate: lastActivityDates.get(row.userId) ?? null,
        rank: offset + index + 1,
        timeSpentSeconds: row.timeSpentSeconds ?? 0,
        user,
      },
    ];
  });
}
