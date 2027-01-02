import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { z } from "zod";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { type MonthItem, isOver, readMonth } from "./_utils/read-month";
import { monthItemSchema } from "./month-contract";

function isTheirs({ day, kind, who }: Pick<MonthItem, "day" | "kind" | "who">): boolean {
  return kind !== "say" && (day > 0 || who === null);
}

export const myMonthTodaySchema = z.object({
  isFirstDay: z.boolean(),
  /** All of it that they see, and what only their lead ticks. What's prepared before they come isn't theirs to see. */
  items: z.array(monthItemSchema),
});

type MonthToday = {
  month: z.output<typeof myMonthTodaySchema> | null;
  /** Works that aren't on the rest of their list: the month has them, or they aren't theirs. */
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

  if (!month || isOver(month, today)) {
    const others = all.filter((item) => !isTheirs(item));
    return { month: null, notListed: new Set(others.map(({ workId }) => workId)) };
  }

  return {
    month: {
      isFirstDay: arrivedToday > 0,
      items: all.filter(({ day, who }) => day > 0 || who === null),
    },
    notListed: new Set(all.map(({ workId }) => workId)),
  };
}
