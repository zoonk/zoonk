import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { readTimeZone } from "../lessons/returns";
import { addDays, toWeekday } from "../work/_utils/days";
import { countWorkingDays } from "./_utils/month-days";
import { type Month, type MonthItem, isOver, readMonth } from "./_utils/read-month";
import { monthItemSchema } from "./month-contract";

/** Somebody else makes their place ready, or says something of them: it isn't theirs to do. */
function isTheirs({ day, kind, who }: Pick<MonthItem, "day" | "kind" | "who">): boolean {
  return kind !== "say" && (day > 0 || who === null);
}

/** The days of this week they work, from their first one on. */
function listWeek({ startsOn, workingDays: days }: Month, today: Date): Date[] {
  const monday = addDays(today, 1 - toWeekday(today));

  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => addDays(monday, index)).filter(
    (day) => day >= startsOn && countWorkingDays({ days, from: day, to: addDays(day, 1) }) > 0,
  );
}

export const myMonthTodaySchema = z.object({
  /** Whether it's their first day at the company. */
  isFirstDay: z.boolean(),
  /** Whether something of it is for another day. */
  isMore: z.boolean(),
  /** What today needs, what's left from before and what they did today. */
  items: z.array(monthItemSchema),
  week: z.array(z.date()),
});

type MonthToday = {
  /** Null once it's over: what's left of it is on their list like anything else. */
  month: z.output<typeof myMonthTodaySchema> | null;
  /** Works that aren't on the rest of their list: today's part has them, another day will, or they aren't theirs. */
  notListed: ReadonlySet<string>;
};

/** Today's part of somebody's first month. */
export async function readMyMonthToday(
  client: TransactionClient,
  { organizationId, personId, today }: { organizationId: string; personId: string; today: Date },
): Promise<MonthToday> {
  const db = systemDb(client, organizationId);

  const [month, arrivedToday] = await Promise.all([
    readMonth(db, { personId, today }),
    db.teamsStay.count({ where: { fromDay: today, personId, toDay: null } }),
  ]);

  const all = month?.items ?? [];
  const theirs = all.filter((item) => isTheirs(item));

  if (!month || isOver(month, today)) {
    const others = all.filter((item) => !isTheirs(item));
    return { month: null, notListed: new Set(others.map(({ workId }) => workId)) };
  }

  const items = theirs.filter(({ doneOn, dueOn }) =>
    doneOn ? Number(doneOn) === Number(today) : dueOn !== null && dueOn <= today,
  );

  return {
    month: {
      isFirstDay: arrivedToday > 0,
      isMore: theirs.length > items.length,
      items,
      week: listWeek(month, today),
    },
    notListed: new Set(all.map(({ workId }) => workId)),
  };
}

/** Their whole first month: what they did, what's for today and what comes. Empty for whoever has none. */
export const seeMyMonth = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyMonth",
  output: z.object({ items: z.array(monthItemSchema), today: z.date() }),
  run: async ({ actor: { organizationId, personId }, db, now }) => {
    const today = getDateInTimeZone({ date: now, timeZone: await readTimeZone(db) });
    const month = await readMonth(systemDb(prisma, organizationId), { personId, today });

    const items = month?.items.filter(({ day, who }) => day > 0 || who === null) ?? [];
    return { items, today };
  },
});
