import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { findPlace } from "../places/find-place";
import { type Kept } from "../places/place-schema";
import { forgetOldHistory } from "./forget-history";
import { forgetMessages } from "./forget-messages";
import { findWhoLeft, forgetAboutPeople } from "./forget-people";
import { forgetWork } from "./forget-work";
import { readHeld } from "./hold-records";

/** What a device sent twice is only needed while it may send it again. */
const RECEIPT_DAYS = 90;
/** Nobody answered for what somebody sent after they left. */
const HELD_DAYS = 30;

function monthsBefore(now: Date, months: number): Date {
  const day = new Date(now);
  day.setUTCMonth(day.getUTCMonth() - months);
  return day;
}

async function forgetReceipts({ now, schoolId }: { now: Date; schoolId: string }): Promise<void> {
  const daysAgo = (days: number) => new Date(now.getTime() - days * MS_PER_DAY);

  await workInSchool(schoolId, ({ db }) =>
    db.schoolReceipt.deleteMany({
      where: {
        OR: [
          { createdAt: { lt: daysAgo(RECEIPT_DAYS) } },
          { createdAt: { lt: daysAgo(HELD_DAYS) }, outcome: "held" },
        ],
      },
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
  const held = school && (await workInSchool(schoolId, ({ db }) => readHeld(db, now)));

  if (!school || !held || held.everyone) {
    return {};
  }

  const { keeps } = findPlace({ code: school.place });
  const { ids: heldIds } = held;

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

  await forgetReceipts({ now, schoolId });

  return {
    ...(work && {
      work: await forgetWork({ endedBefore: work, heldIds, personIds: null, schoolId }),
    }),
    ...(notes && {
      notes: await forgetAboutPeople({
        heldIds,
        ids: await findWhoLeft({ before: notes, heldIds, schoolId }),
        schoolId,
      }),
    }),
    ...(messages && { messages: await forgetMessages({ before: messages, heldIds, schoolId }) }),
    ...(history && { history: await forgetOldHistory({ before: history, heldIds, schoolId }) }),
  };
}

export async function listSchoolsToTend(): Promise<string[]> {
  const schools = await prisma.school.findMany({ orderBy: { id: "asc" }, select: { id: true } });
  return schools.map(({ id }) => id);
}
