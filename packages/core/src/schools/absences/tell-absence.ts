import "server-only";
import { checkOpen } from "../access/check-open";
import { getSchoolDay } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, finishSchoolWork } from "../due/school-due";
import { tellAway } from "./absence-news";
import { holdAbsence } from "./hold-absence";
import { TELL_WORK } from "./settle-absence";
import { WITH_MESSAGES } from "./who-heard";

/**
 * Writes what a family has to hear about a child who isn't there, with a copy for each adult who may hear about
 * them now, and owes its sending. All of it or nothing, so whoever does it again finds it done.
 */
export async function tellAbsence({
  rowId,
  schoolId,
}: Pick<TakenWork, "rowId" | "schoolId">): Promise<void> {
  await workInSchool(schoolId, async ({ db, school }) => {
    await holdAbsence(db, rowId);
    const isOwed = await finishSchoolWork(db, { kind: TELL_WORK, rowId });
    const absence = await db.absence.findUnique({ include: WITH_MESSAGES, where: { id: rowId } });
    const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

    if (isOwed && absence && checkOpen(school, asked) === "open") {
      const now = new Date();
      const isToday = absence.day >= getSchoolDay({ now, timeZone: school.timeZone });
      await tellAway({ absence, db, isToday, now, school });
    }
  });
}
