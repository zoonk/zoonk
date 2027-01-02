import "server-only";
import { type Filter, matching, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { toInstant } from "../day/school-time";
import { type TakenWork, finishSchoolWork, oweSchoolWorks } from "../due/school-due";
import { startSendingMessages } from "../due/start-due-work";

export const REMIND_WORK = "remindReader";
const REMINDS = "remindReader";

/** The history is the only record of a reminder, so it's what says when each message had its last one. */
export async function readReminded({
  db,
  since,
}: {
  db: SchoolsDb;
  since: Date;
}): Promise<ReadonlyMap<string, Date>> {
  const rows = await db.query.schoolHistories.findMany({
    columns: { after: true, createdAt: true },
    orderBy: { createdAt: "asc" },
    where: { area: "messages", capability: REMINDS, createdAt: { gte: since } },
  });

  return new Map(
    rows.flatMap(({ after, createdAt }) => {
      const sent = z.object({ messageId: z.string() }).safeParse(after);
      return sent.success ? [[sent.data.messageId, createdAt] as const] : [];
    }),
  );
}

/** A family's message none of the people it went to opened. */
const UNREAD = {
  message: { NOT: { deliveries: { openedAt: { isNotNull: true } } }, fromFamily: true },
  openedAt: { isNull: true },
  state: { ne: "stopped" },
} as const satisfies Filter<"messageDeliveries">;

/**
 * Asks whoever a family wrote to, to open it: once a day for each message, by email, with nothing of what it says or of
 * whom it's about.
 */
export const remindReader = defineSchoolChange({
  area: "messages",
  input: z.strictObject({
    /** One copy of the message. */
    deliveryId: uuidSchema(),
    schoolId: uuidSchema(),
  }),
  name: REMINDS,
  output: z.object({}),
  run: async ({ actor, db, now, school: { timeZone } }, { deliveryId }) => {
    const copy = await db.query.messageDeliveries.findFirst({
      columns: { messageId: true },
      where: { ...UNREAD, id: deliveryId },
    });

    if (!copy) {
      return refuse("alreadyOpened");
    }

    const { messageId } = copy;
    // Two people who press at once are one reminder.
    await db.execute(sql`SELECT 1 FROM school_messages WHERE id = ${messageId}::uuid FOR UPDATE`);
    const today = toIsoDay(getSchoolDay({ now, timeZone }));

    const reminded = await readReminded({
      db,
      since: toInstant({ day: today, time: "00:00", timeZone }),
    });

    if (reminded.has(messageId)) {
      return refuse("alreadyReminded");
    }

    const copies = await db.query.messageDeliveries.findMany({
      columns: { id: true },
      where: { ...UNREAD, messageId, person: { logins: true }, personId: { ne: actor.personId } },
    });

    if (copies.length === 0) {
      return refuse("nobodyToRemind");
    }

    await oweSchoolWorks(db, { dueAt: now, kind: REMIND_WORK, rowIds: copies.map(({ id }) => id) });

    return { after: { messageId }, before: null, output: {} };
  },
  starts: () => startSendingMessages(),
  target: ({ schoolId }) => ({ school: schoolId }),
});

export type ReaderToRemind = { deliveryId: string; personId: string; schoolId: string };

/** Who hears now. Null when somebody opened it meanwhile. It's over before anything is sent, so nobody hears twice. */
export function planReminder({
  rowId,
  schoolId,
}: Pick<TakenWork, "rowId" | "schoolId">): Promise<ReaderToRemind | null> {
  return workInSchool(schoolId, async ({ db }) => {
    const isOwed = await finishSchoolWork(db, { kind: REMIND_WORK, rowId });

    const isUnread =
      (await db.$count(
        tables.messageDeliveries,
        matching.messageDeliveries({ ...UNREAD, id: rowId }),
      )) > 0;

    const copy =
      isOwed && isUnread
        ? await db.query.messageDeliveries.findFirst({
            columns: { personId: true },
            where: { id: rowId },
          })
        : null;

    return copy ? { deliveryId: rowId, personId: copy.personId, schoolId } : null;
  });
}
