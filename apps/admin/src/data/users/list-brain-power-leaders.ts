import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type User, and, countRows, prisma, queryRows, sql } from "@zoonk/db";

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
      countRows(
        prisma.orm.public.User.where((user) =>
          user.dailyProgress.some((day) =>
            and(
              day.brainPowerEarned.gt(0),
              day.date.gte(days.startDate),
              day.date.lte(days.endDate),
            ),
          ),
        ),
      ),
    ]);

    const userIds = brainPowerByUser.map((row) => row.userId);

    const [users, lastActivityDays] = await Promise.all([
      prisma.orm.public.User.where((row) => row.id.in(userIds)).all(),
      queryRows(
        sql`
          SELECT user_id AS "userId", MAX(date) AS "lastDay"
          FROM daily_progress
          WHERE lessons_completed > 0 AND user_id = ANY(${userIds}::uuid[])
          GROUP BY user_id
        `,
        { lastDay: "zoonk/day@1", userId: "pg/text@1" },
      ),
    ]);

    const lastActivityDates = new Map(lastActivityDays.map((row) => [row.userId, row.lastDay]));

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

/** Prisma can group by learner but not order or page the groups by a total. */
async function listBrainPowerByUser({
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
  // Every day in the period, so activities and time on a day without Brain Power still count.
  return queryRows(
    sql`
      SELECT
        user_id AS "userId",
        SUM(brain_power_earned) AS "brainPower",
        SUM(lessons_completed) AS "activitiesCompleted",
        SUM(time_spent_seconds) AS "timeSpentSeconds"
      FROM daily_progress
      WHERE date >= ${startDate}::date AND date <= ${endDate}::date
      GROUP BY user_id
      HAVING SUM(brain_power_earned) > 0
      ORDER BY SUM(brain_power_earned) DESC, user_id ASC
      LIMIT ${limit} OFFSET ${offset}
    `,
    {
      activitiesCompleted: "pg/int8number@1",
      brainPower: "pg/int8number@1",
      timeSpentSeconds: "pg/int8number@1",
      userId: "pg/text@1",
    },
  );
}

function mergeBrainPowerWithUsers({
  brainPowerByUser,
  lastActivityDates,
  offset,
  users,
}: {
  brainPowerByUser: BrainPowerByUser[];
  lastActivityDates: Map<string, Date>;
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
        activitiesCompleted: row.activitiesCompleted,
        brainPower: row.brainPower,
        lastActivityDate: lastActivityDates.get(row.userId) ?? null,
        rank: offset + index + 1,
        timeSpentSeconds: row.timeSpentSeconds,
        user,
      },
    ];
  });
}
