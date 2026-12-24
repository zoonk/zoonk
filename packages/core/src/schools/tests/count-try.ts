import "server-only";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  oweSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { writeSchoolHistory } from "../history/write-history";
import { settleClosedTest } from "../marks/settle-test";
import { getLastMoment, isTryOver, moveClock, readClock } from "./test-clock";

const KIND = "countTry";
const MOST_AT_ONCE = 50;
const SHOWN = ["learning", "marks", "results", "work"] as const;

/**
 * Someone above gave more time in a term that's closed: what each of them does with it counts once their time
 * is over, whether they hand it in or never come back.
 */
export async function oweTries(
  db: SchoolsDb,
  works: readonly { endsAt: Date; id: string }[],
): Promise<void> {
  for (const { endsAt, id } of works) {
    const due = { dueAt: getLastMoment(endsAt), kind: KIND, rowId: id } as const;
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await oweSchoolWork(db, due);
    // oxlint-disable-next-line no-await-in-loop -- The same. More time again moves what's owed.
    await delaySchoolWork(db, due);
  }
}

/** They handed it in, so what's owed doesn't wait for the end of their time. */
export function hurryTry(db: SchoolsDb, { now, workId }: { now: Date; workId: string }) {
  return delaySchoolWork(db, { dueAt: now, kind: KIND, rowId: workId });
}

export function hasTriesToCount(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

type Try = Pick<TakenWork, "rowId" | "schoolId">;

export async function takeTriesToCount(now: Date): Promise<Try[]> {
  const taken = await takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });
  return taken.map(({ rowId, schoolId }) => ({ rowId, schoolId }));
}

/** Works the closed term out again with what they did in the time they were given. */
export async function countTry({ rowId, schoolId }: Try): Promise<void> {
  const now = new Date();

  await workInSchool(schoolId, async ({ db, school }) => {
    const work = await db.work.findUnique({
      include: { assignment: { select: { classSubjectId: true, dueAt: true } } },
      where: { id: rowId },
    });

    const closesAt = work?.assignment.dueAt ?? null;

    if (work && !isTryOver({ closesAt, now, work })) {
      const { endsAt } = moveClock({ clock: readClock(work), closesAt, now });
      await delaySchoolWork(db, { dueAt: getLastMoment(endsAt ?? now), kind: KIND, rowId });
      return;
    }

    if (work) {
      const {
        assignment: { classSubjectId },
        assignmentId,
        enrollmentId,
      } = work;

      const settled = await settleClosedTest({
        assignmentId,
        db,
        enrollmentIds: [enrollmentId],
        now,
        school,
        who: null,
      });

      if (settled.moved) {
        await writeSchoolHistory({
          db,
          entry: {
            action: "change",
            actor: null,
            after: settled,
            area: "work",
            before: {},
            capability: "giveMoreTime",
            target: {
              classId: work.classId,
              classSubjectId,
              forEnrollmentIds: [],
              id: assignmentId,
              message: null,
              ownerId: null,
              personId: work.personId,
              schoolId,
            },
          },
        });
      }
    }

    await finishSchoolWork(db, { kind: KIND, rowId });
  });

  revalidateCacheTags(SHOWN.map((area) => getSchoolTag({ area, schoolId })));
}
