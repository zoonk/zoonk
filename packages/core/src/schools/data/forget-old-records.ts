import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { readSchoolFacts } from "../access/school-facts";
import { deleteHeldPictures, saysAnyOf } from "../late/held-changes";
import { findPlace } from "../places/find-place";
import { type Kept } from "../places/place-file-schema";
import { type Deleting, deleteBatch } from "./delete-batch";
import { forgetBoards } from "./forget-boards";
import { forgetOldHistory } from "./forget-history";
import { forgetMessages } from "./forget-messages";
import { forgetWhoLeft } from "./forget-people";
import { forgetWork } from "./forget-work";

/**
 * What a device sent twice is only needed while it may send it again, and whoever asked to join months ago
 * isn't waiting anymore.
 */
const RECEIPT_DAYS = 90;
/** Nobody answered for what somebody sent after they left. */
const HELD_DAYS = 30;

function monthsBefore(now: Date, months: number): Date {
  const day = new Date(now);
  day.setUTCMonth(day.getUTCMonth() - months);
  return day;
}

async function forgetReceipts(deleting: Deleting): Promise<void> {
  const daysAgo = (days: number) => new Date(deleting.now.getTime() - days * MS_PER_DAY);

  await deleteBatch(deleting, ({ db: client }) =>
    client
      .delete(tables.schoolJoinAsks)
      .where(matching.schoolJoinAsks({ askedAt: { lt: daysAgo(RECEIPT_DAYS) } })),
  );

  await deleteBatch(deleting, ({ db: client }) =>
    client
      .delete(tables.schoolReceipts)
      .where(
        matching.schoolReceipts({
          createdAt: { lt: daysAgo(RECEIPT_DAYS) },
          outcome: { ne: "held" },
        }),
      ),
  );

  await deleteBatch(deleting, async ({ db: client, heldIds }) => {
    const places = await client.query.enrollments.findMany({
      columns: { id: true },
      where: { personId: { in: heldIds } },
    });

    const placeIds = places.map(({ id }) => id);

    const waiting = await client.query.schoolReceipts.findMany({
      where: { createdAt: { lt: daysAgo(HELD_DAYS) }, outcome: "held" },
    });

    const old = waiting.filter((one) => !saysAnyOf(one, placeIds));

    // Files go before the rows that name them, so one that couldn't be deleted is found again.
    await deleteHeldPictures(client, old);

    await client
      .delete(tables.schoolReceipts)
      .where(matching.schoolReceipts({ id: { in: old.map(({ id }) => id) } }));
  });
}

/**
 * Deletes each kind of record of one school whose time is over, by its place's rules today. It finds them by
 * their own dates, so a restored backup is cleaned by running it again. A hold leaves out what it names.
 */
export async function forgetOldRecords({
  now = new Date(),
  schoolId,
}: {
  now?: Date;
  schoolId: string;
}): Promise<Partial<Record<Kept, number>>> {
  const school = await readSchoolFacts(schoolId);

  if (!school) {
    return {};
  }

  const { keeps } = findPlace({ code: school.place });
  const deleting = { now, schoolId };

  /** Null for a kind that stays as long as the school does. */
  const beforeOf = (kind: Kept) => {
    const months = keeps[kind]?.months;
    return months ? monthsBefore(now, months) : null;
  };

  const [work, notes, messages, history] = [
    beforeOf("work"),
    beforeOf("notes"),
    beforeOf("messages"),
    beforeOf("history"),
  ];

  await forgetReceipts(deleting);

  return {
    ...(work && {
      work:
        (await forgetWork({ endedBefore: work, personIds: null, ...deleting })) +
        (await forgetBoards({ endedBefore: work, ...deleting })),
    }),
    ...(notes && { notes: await forgetWhoLeft({ before: notes, ...deleting }) }),
    ...(messages && { messages: await forgetMessages({ before: messages, ...deleting }) }),
    ...(history && { history: await forgetOldHistory({ before: history, ...deleting }) }),
  };
}

export async function listSchoolsToTend(): Promise<string[]> {
  const schools = await db.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
  });

  return schools.map(({ id }) => id);
}
