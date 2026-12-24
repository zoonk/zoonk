import { addIsoDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { enroll, isEnrollmentUsed, openAgain } from "./enroll";

const alsoChanges = ["attendance", "classes", "marks"] as const;
const onPerson = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });

function toDay(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function findOpen(db: SchoolsDb, personId: string) {
  return db.enrollment.findFirst({
    include: { schoolClass: { select: { name: true } } },
    where: { endsOn: null, kind: "main", personId },
  });
}

/**
 * To another class from a day on, or into their first one. The day before is their last in the old class,
 * so no roll expects them twice, and what they did there stays there.
 */
export const moveStudent = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: onPerson.extend({ classId: uuidSchema(), from: z.iso.date() }),
  name: "moveStudent",
  output: z.object({ enrollmentId: z.string() }),
  run: async ({ db, reach }, { classId, from, personId }) => {
    if (!(await reach.schoolClass.findFirst({ where: { id: classId } }))) {
      return refuse("noClass");
    }

    const old = await findOpen(db, personId);

    if (old?.classId === classId) {
      return refuse("sameClass");
    }

    if (old) {
      const lastDay = toDay(addIsoDays({ day: from, days: -1 }));

      // Put in the wrong class today: they were never there.
      if (lastDay < old.startsOn && (await isEnrollmentUsed(db, old.id))) {
        return refuse("tooEarly");
      }

      await (lastDay < old.startsOn
        ? db.enrollment.delete({ where: { id: old.id } })
        : db.enrollment.update({
            data: { endsOn: lastDay, whyEnded: "moved" },
            where: { id: old.id },
          }));
    }

    const { id } = await enroll({ classId, db, personId, startsOn: toDay(from) });

    return {
      after: { classId, enrollmentId: id, from },
      before: old && { classId: old.classId, enrollmentId: old.id },
      output: { enrollmentId: id },
    };
  },
  target,
});

/**
 * Their last day at the school, which still counts. Everything they did stays, and their way in stops. One
 * who leaves in the holidays never starts in the class they had for the new year.
 */
export const leaveSchool = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: onPerson.extend({ lastDay: z.iso.date() }),
  name: "leaveSchool",
  output: z.object({}),
  run: async ({ db }, { lastDay, personId }) => {
    const day = toDay(lastDay);
    const open = await db.enrollment.findMany({ where: { endsOn: null, personId } });

    if (open.length === 0) {
      return refuse("notHere");
    }

    for (const { id, startsOn } of open) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      if (startsOn > day && (await isEnrollmentUsed(db, id))) {
        return refuse("tooEarly");
      }
    }

    await db.enrollment.updateMany({
      data: { endsOn: day, whyEnded: "left" },
      where: { id: { in: open.map(({ id }) => id) } },
    });

    return {
      after: { enrollmentIds: open.map(({ id }) => id), lastDay },
      before: { enrollmentIds: open.map(({ id }) => id), lastDay: null },
      output: {},
    };
  },
  target,
});

/** Takes back the last move or departure, as long as nothing was written in the class it led to. */
export const undoEnrollmentChange = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: onPerson,
  name: "undoEnrollmentChange",
  output: z.object({}),
  run: async ({ db }, { personId }) => {
    const last = await db.enrollment.findFirst({
      orderBy: { updatedAt: "desc" },
      where: { endsOn: { not: null }, personId, whyEnded: { in: ["left", "moved"] } },
    });

    if (!last?.endsOn) {
      return refuse("nothingToUndo");
    }

    const now = await findOpen(db, personId);

    if (last.whyEnded === "left" ? now : !now || (await isEnrollmentUsed(db, now.id))) {
      return refuse("tooLate");
    }

    if (now) {
      await db.enrollment.delete({ where: { id: now.id } });
    }

    // Everything that ended with it: a departure ends their extra classes too.
    const ended = await db.enrollment.findMany({
      where: { endsOn: last.endsOn, personId, whyEnded: last.whyEnded },
    });

    await openAgain(db, ended);

    return {
      after: { enrollmentIds: ended.map(({ id }) => id) },
      before: { endsOn: last.endsOn.toISOString().slice(0, 10), whyEnded: last.whyEnded },
      output: {},
    };
  },
  target,
});
