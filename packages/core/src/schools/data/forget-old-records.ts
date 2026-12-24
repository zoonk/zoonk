import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { readSchoolFacts } from "../access/school-facts";
import { findPlace } from "../places/find-place";
import { type Kept } from "../places/place-schema";
import { type Deleting, deleteBatch } from "./delete-batch";
import { forgetOldHistory } from "./forget-history";
import { forgetMessages } from "./forget-messages";
import { forgetWhoLeft } from "./forget-people";
import { forgetWork } from "./forget-work";

/**
 * What a device sent twice is only needed while it may send it again, and whoever asked to join months ago
 * isn't waiting anymore.
 */
const RECEIPT_DAYS = 90;

function monthsBefore(now: Date, months: number): Date {
  const day = new Date(now);
  day.setUTCMonth(day.getUTCMonth() - months);
  return day;
}

async function forgetReceipts(deleting: Deleting): Promise<void> {
  const before = new Date(deleting.now.getTime() - RECEIPT_DAYS * MS_PER_DAY);

  await deleteBatch(deleting, ({ db }) =>
    db.schoolJoinAsk.deleteMany({ where: { askedAt: { lt: before } } }),
  );

  await deleteBatch(deleting, ({ db }) =>
    db.schoolReceipt.deleteMany({
      // One that's held waits for the office, however long it takes.
      where: { createdAt: { lt: before }, outcome: { not: "held" } },
    }),
  );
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
    ...(work && { work: await forgetWork({ endedBefore: work, personIds: null, ...deleting }) }),
    ...(notes && { notes: await forgetWhoLeft({ before: notes, ...deleting }) }),
    ...(messages && { messages: await forgetMessages({ before: messages, ...deleting }) }),
    ...(history && { history: await forgetOldHistory({ before: history, ...deleting }) }),
  };
}

export async function listSchoolsToTend(): Promise<string[]> {
  const schools = await prisma.school.findMany({ orderBy: { id: "asc" }, select: { id: true } });
  return schools.map(({ id }) => id);
}
