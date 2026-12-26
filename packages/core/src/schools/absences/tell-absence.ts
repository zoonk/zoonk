import "server-only";
import { type Absence } from "@zoonk/db";
import { checkOpen } from "../access/check-open";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { askAgain, tellAway } from "./absence-news";
import { readCase } from "./absence-story";
import { holdDayRolls, unexcuseMarks } from "./excuse-marks";
import { addToCase, holdAbsence } from "./hold-absence";
import { TELL_WORK } from "./settle-absence";
import { findWhenOutdated } from "./when-outdated";
import { WITH_MESSAGES } from "./who-heard";

const findTold = (db: SchoolsDb, id: string) =>
  db.query.absences.findFirst({ ...WITH_MESSAGES, where: { id } });

/** Nobody knows where they are, so the day isn't excused, and the office has them on its list like anybody else. */
async function doubt(db: SchoolsDb, { absence, now }: { absence: Absence; now: Date }) {
  await unexcuseMarks(db, readCase(absence).story);
  await addToCase(db, { absence, steps: [{ at: now, personId: null, step: "outdated" }] });
}

/**
 * Writes what a family has to hear about a child who isn't there, with a copy for each adult who may hear about
 * them now, and owes its sending. While they're waited for, it owes the look at the end of the wait. All of it or
 * nothing, so whoever does it again finds it done.
 */
export async function tellAbsence({
  rowId,
  schoolId,
}: Pick<TakenWork, "rowId" | "schoolId">): Promise<void> {
  await workInSchool(schoolId, async ({ db, school }) => {
    const known = await db.query.absences.findFirst({ where: { id: rowId } });

    // Rolls are held before cases, as everywhere.
    if (known) {
      await holdDayRolls(db, known);
    }

    await holdAbsence(db, rowId);
    const isOwed = await finishSchoolWork(db, { kind: TELL_WORK, rowId });
    const absence = await findTold(db, rowId);
    const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

    if (!isOwed || !absence || checkOpen(school, asked) !== "open") {
      return;
    }

    const now = new Date();
    const isToday = absence.day >= getSchoolDay({ now, timeZone: school.timeZone });
    const outdatedAt = await findWhenOutdated({ absence, db, school });

    if (outdatedAt && outdatedAt <= now) {
      await doubt(db, { absence, now });
      const doubted = await findTold(db, rowId);

      // Asking the day after helps nobody: the office has it on its list.
      if (doubted && isToday) {
        await askAgain({ absence: doubted, db, now, school });
      }

      return;
    }

    await tellAway({ absence, db, isToday, now, school });

    if (outdatedAt) {
      await oweSchoolWork(db, { dueAt: outdatedAt, kind: TELL_WORK, rowId });
    }
  });
}
