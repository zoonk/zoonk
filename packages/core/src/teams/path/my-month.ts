import "server-only";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { readTimeZone } from "../lessons/_utils/read-returns";
import { toWeekday } from "../work/_utils/days";
import { countWorkingDays } from "./_utils/month-days";
import { type Month, type MonthItem, isOver, readMonth } from "./_utils/read-month";
import { monthItemSchema } from "./month-contract";

function isTheirs({ day, kind, who }: Pick<MonthItem, "day" | "kind" | "who">): boolean {
  return kind !== "say" && (day > 0 || who === null);
}

function listWeek({ startsOn, workingDays: days }: Month, today: Date): Date[] {
  const monday = addDays(today, 1 - toWeekday(today));

  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => addDays(monday, index)).filter(
    (day) => day >= startsOn && countWorkingDays({ days, from: day, to: addDays(day, 1) }) > 0,
  );
}

export const myMonthTodaySchema = z.object({
  isFirstDay: z.boolean(),
  isMore: z.boolean(),
  items: z.array(monthItemSchema),
  week: z.array(z.date()),
});

type MonthToday = {
  month: z.output<typeof myMonthTodaySchema> | null;
  /** Works that aren't on the rest of their list: today's part has them, another day will, or they aren't theirs. */
  notListed: ReadonlySet<string>;
};

export async function readMyMonthToday(
  client: TransactionClient,
  { organizationId, personId, today }: { organizationId: string; personId: string; today: Date },
): Promise<MonthToday> {
  const database = systemDb(client, organizationId);

  const [month, arrivedToday] = await Promise.all([
    readMonth(database, { personId, today }),
    database.$count(
      tables.teamsStays,
      matching.teamsStays({ fromDay: { eq: today }, personId, toDay: { isNull: true } }),
    ),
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

export const seeMyMonth = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyMonth",
  output: z.object({ items: z.array(monthItemSchema), today: z.date() }),
  run: async ({ actor: { organizationId, personId }, db: database, now }) => {
    const today = getDateInTimeZone({ date: now, timeZone: await readTimeZone(database) });
    const month = await readMonth(systemDb(db, organizationId), { personId, today });

    const items = month?.items.filter(({ day, who }) => day > 0 || who === null) ?? [];
    return { items, today };
  },
});
