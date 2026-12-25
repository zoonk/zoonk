import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { toInstant } from "../day/school-time";
import { getFullName } from "../day/shown-name";

/** Older than this and nobody is waiting anymore: they called, or it went by. */
const DAYS_BACK = 30;

const waitingSchema = z.object({
  /** Whom it's about, by name. */
  children: z.array(z.string()),
  /** The oldest of what they sent, by its copy. */
  id: z.string(),
  /** The reader's own to open. */
  isMine: z.boolean(),
  since: z.iso.date(),
  /** Whom they wrote to. */
  to: z.string(),
});

/**
 * Families who wrote to somebody at school before today, and nobody opened it. Whoever leads sees who waits,
 * for whom and since when. What was written stays between the two of them, so it isn't here.
 */
export const seeFamiliesWaiting = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeFamiliesWaiting",
  output: z.object({
    /** How many people wrote. One who wrote to two teachers is in `waiting` twice. */
    families: z.int(),
    today: z.iso.date(),
    waiting: z.array(waitingSchema),
  }),
  run: async ({ actor, db, now, school: { timeZone } }) => {
    const today = toIsoDay(getSchoolDay({ now, timeZone }));

    const copies = await db.query.messageDeliveries.findMany({
      orderBy: { message: { createdAt: "asc" } },
      where: {
        message: {
          createdAt: {
            gte: new Date(now.getTime() - DAYS_BACK * MS_PER_DAY),
            lt: toInstant({ day: today, time: "00:00", timeZone }),
          },
          fromFamily: true,
        },
        openedAt: { isNull: true },
        state: { ne: "stopped" },
      },
      with: {
        message: {
          columns: { createdAt: true, senderId: true },
          with: { sender: { columns: { mergedIntoId: true } } },
        },
        person: true,
      },
    });

    // Two messages to the same teacher are one family waiting.
    const talks = Map.groupBy(
      copies,
      ({ message: { senderId }, personId }) => `${senderId}:${personId}`,
    );

    const children = await db.query.schoolPeople.findMany({
      where: { id: { in: [...new Set(copies.flatMap(({ childIds }) => childIds))] } },
    });

    const nameOf = new Map(children.map((child) => [child.id, getFullName(child)]));

    const writers = copies.map(({ message }) => message.sender?.mergedIntoId ?? message.senderId);

    return {
      families: new Set(writers).size,
      today,
      waiting: [...talks.values()].flatMap((own) => {
        const [first] = own;

        return first
          ? [
              {
                children: [...new Set(own.flatMap(({ childIds }) => childIds))].flatMap(
                  (id) => nameOf.get(id) ?? [],
                ),
                id: first.id,
                isMine: first.personId === actor.personId,
                since: toIsoDay(getSchoolDay({ now: first.message.createdAt, timeZone })),
                to: getFullName(first.person),
              },
            ]
          : [];
      }),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
