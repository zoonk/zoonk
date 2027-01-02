import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { toInstant } from "../day/school-time";
import { getFullName } from "../day/shown-name";
import { readReminded } from "../messages/remind-reader";

/** Older than this and nobody is waiting anymore: they called, or it went by. */
const DAYS_BACK = 30;

const waitingSchema = z.object({
  /** Somebody else has to open it, and can be written to. */
  canRemind: z.boolean(),
  /** Whom it's about, by name. */
  children: z.array(z.string()),
  /** The oldest of what they sent, by its copy. */
  id: z.string(),
  /** The reader's own to open. */
  isMine: z.boolean(),
  /** The last day somebody reminded them. */
  remindedOn: z.iso.date().nullable(),
  since: z.iso.date(),
  /** Whom they wrote to, several where it's the office. */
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

    const from = new Date(now.getTime() - DAYS_BACK * MS_PER_DAY);

    const copies = await db.query.messageDeliveries.findMany({
      orderBy: { message: { createdAt: "asc" } },
      where: {
        message: {
          // What goes to the whole office waits until one of them opens it.
          NOT: { deliveries: { openedAt: { isNotNull: true } } },
          createdAt: { gte: from, lt: toInstant({ day: today, time: "00:00", timeZone }) },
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
        person: { with: { logins: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } } },
      },
    });

    const messages = [...Map.groupBy(copies, ({ messageId }) => messageId).values()];

    // Two messages to the same teacher, or to the same office, are one family waiting.
    const talks = Map.groupBy(messages, (own) =>
      [own[0]?.message.senderId, ...own.map(({ personId }) => personId).toSorted()].join(":"),
    );

    const children = await db.query.schoolPeople.findMany({
      where: { id: { in: [...new Set(copies.flatMap(({ childIds }) => childIds))] } },
    });

    const nameOf = new Map(children.map((child) => [child.id, getFullName(child)]));

    const reminded = copies.length > 0 ? await readReminded({ db, since: from }) : null;

    const writers = copies.map(({ message }) => message.sender?.mergedIntoId ?? message.senderId);

    return {
      families: new Set(writers).size,
      today,
      waiting: [...talks.values()].flatMap((said) => {
        const own = said.flat();
        const mine = own.find(({ personId }) => personId === actor.personId);
        const [first] = own;
        const remindedAt = first && reminded?.get(first.messageId);
        const to = new Set(own.map(({ person }) => getFullName(person)));

        return first
          ? [
              {
                canRemind:
                  mine === undefined &&
                  own.some(
                    ({ messageId, person }) =>
                      messageId === first.messageId && person.logins.length > 0,
                  ),
                children: [...new Set(own.flatMap(({ childIds }) => childIds))].flatMap(
                  (id) => nameOf.get(id) ?? [],
                ),
                id: (mine ?? first).id,
                isMine: mine !== undefined,
                remindedOn: remindedAt
                  ? toIsoDay(getSchoolDay({ now: remindedAt, timeZone }))
                  : null,
                since: toIsoDay(getSchoolDay({ now: first.message.createdAt, timeZone })),
                to: [...to].join(", "),
              },
            ]
          : [];
      }),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

export type SeenFamiliesWaiting = z.output<typeof seeFamiliesWaiting.output>;
