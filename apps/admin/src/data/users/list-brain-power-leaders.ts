import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type User, prisma } from "@zoonk/db";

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

/** Positional arguments, since React's request memoization compares argument identity. */
const cachedListBrainPowerLeaders = cacheAdminData(
  async (startDateIso: string, endDateIso: string, limit: number, offset: number) => {
    const days = { endDate: new Date(endDateIso), startDate: new Date(startDateIso) };

    const [brainPowerByUser, total] = await Promise.all([
      listBrainPowerByUser({ ...days, limit, offset }),
      prisma.user.count({ where: { dailyProgress: { some: getBrainPowerProgressWhere(days) } } }),
    ]);

    const userIds = brainPowerByUser.map((row) => row.userId);

    const [users, lastActivityDays] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: userIds } } }),
      prisma.dailyProgress.groupBy({
        _max: { date: true },
        by: ["userId"],
        where: { lessonsCompleted: { gt: 0 }, userId: { in: userIds } },
      }),
    ]);

    const lastActivityDates = new Map(lastActivityDays.map((row) => [row.userId, row._max.date]));

    const leaders = mergeBrainPowerWithUsers({
      brainPowerByUser,
      lastActivityDates,
      offset,
      users,
    });

    return { leaders, total };
  },
);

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
  return prisma.dailyProgress.groupBy({
    _sum: { brainPowerEarned: true, lessonsCompleted: true, timeSpentSeconds: true },
    by: ["userId"],
    having: { brainPowerEarned: { _sum: { gt: 0 } } },
    orderBy: [{ _sum: { brainPowerEarned: "desc" } }, { userId: "asc" }],
    skip: offset,
    take: limit,
    // Every day in the period, so activities and time on a day without Brain Power still count.
    where: { date: { gte: startDate, lte: endDate } },
  });
}

function getBrainPowerProgressWhere({ endDate, startDate }: { endDate: Date; startDate: Date }) {
  return { brainPowerEarned: { gt: 0 }, date: { gte: startDate, lte: endDate } };
}

/** Prisma can rank the grouped totals but can't include each user in the same group query. */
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
        activitiesCompleted: row._sum.lessonsCompleted ?? 0,
        brainPower: row._sum.brainPowerEarned ?? 0,
        lastActivityDate: lastActivityDates.get(row.userId) ?? null,
        rank: offset + index + 1,
        timeSpentSeconds: row._sum.timeSpentSeconds ?? 0,
        user,
      },
    ];
  });
}
