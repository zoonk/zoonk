import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { holdYears } from "../years/saved-year";
import { endPlaces, holdPerson, holdPlaces, isEnrollmentUsed, restoreEnd } from "./enroll";

const alsoChanges = ["attendance", "classes", "contacts", "custody", "learning", "marks"] as const;

/**
 * Two records turn out to be one person. Each keeps its own history, and this one's page shows both. The
 * other's classes end today, so no roll expects them twice.
 */
export const joinPeople = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: z.strictObject({ otherId: uuidSchema(), personId: uuidSchema() }),
  name: "joinPeople",
  output: z.object({}),
  run: async ({ db, now, reach, school }, { otherId, personId }) => {
    // The other record is asked for the same way as this one: by what this person may reach.
    if (!(await reach.schoolPerson.findFirst({ where: { id: otherId } }))) {
      return refuse("notFound");
    }

    const [person, other] = [
      await db.schoolPerson.findUnique({ where: { id: personId } }),
      await db.schoolPerson.findUnique({
        include: { logins: true, merged: true },
        where: { id: otherId },
      }),
    ];

    if (!person || !other || personId === otherId || person.mergedIntoId || other.mergedIntoId) {
      return refuse("notFound");
    }

    // Someone who signs in is the record to keep, and a chain of records nobody could take apart.
    if (other.logins.length > 0 || other.merged.length > 0) {
      return refuse("otherWay");
    }

    const today = getSchoolDay({ now, timeZone: school.timeZone });
    const own = await holdPlaces({ day: today, db, kind: "main", personId });
    const theirs = await holdPlaces({ day: today, db, personId: otherId });
    const has = new Set(own.map(({ schoolClass }) => schoolClass.year.id));

    await endPlaces({ day: today, db, now, places: theirs, why: "joined" });

    // In a year where only the other record had a class, that class is theirs now.
    await db.enrollment.createMany({
      data: theirs
        .filter(({ kind, schoolClass }) => kind === "main" && !has.has(schoolClass.year.id))
        .map(({ classId, endsOn, gradeKey, number, startsOn, whyEnded }) => ({
          classId,
          createdAt: now,
          endsOn,
          gradeKey,
          number,
          personId,
          startsOn: today > startsOn ? today : startsOn,
          whyEnded,
        })),
    });

    await db.schoolPerson.update({ data: { mergedIntoId: personId }, where: { id: otherId } });

    return {
      after: { mergedIntoId: personId, otherId },
      before: { mergedIntoId: null, otherId },
      output: {},
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** The class the join itself gave, at that very moment, unless something was written there since. */
async function takeBackLent(
  db: SchoolsDb,
  lent: { classId: string; createdAt: Date; personId: string },
): Promise<void> {
  const row = await db.enrollment.findFirst({ where: lent });

  if (row && !(await isEnrollmentUsed(db, row.id))) {
    await db.enrollment.delete({ where: { id: row.id } });
  }
}

/** They were two people after all: the other gets its record and its classes back. */
export const splitPeople = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: z.strictObject({ otherId: uuidSchema(), personId: uuidSchema() }),
  name: "splitPeople",
  output: z.object({}),
  run: async ({ db, reach }, { otherId, personId }) => {
    if (!(await reach.schoolPerson.findFirst({ where: { id: otherId } }))) {
      return refuse("notFound");
    }

    const { count } = await db.schoolPerson.updateMany({
      data: { mergedIntoId: null },
      where: { id: otherId, mergedIntoId: personId },
    });

    if (count === 0) {
      return refuse("notFound");
    }

    await holdPerson(db, personId);

    const ended = await db.enrollment.findMany({
      include: { schoolClass: { select: { year: true } } },
      where: { personId: otherId, whyEnded: "joined" },
    });

    const states = await holdYears(db, [...new Set(ended.map((row) => row.schoolClass.year.id))]);

    for (const { classId, id, schoolClass, updatedAt } of ended) {
      const { year } = schoolClass;
      const state = states.get(year.id);

      if (state !== "closed") {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await takeBackLent(db, { classId, createdAt: updatedAt, personId });

        // oxlint-disable-next-line no-await-in-loop -- The same connection.
        await restoreEnd(db, {
          endsOn: state === "draft" ? year.endsOn : null,
          id,
          whyEnded: null,
        });
      }
    }

    return {
      after: { mergedIntoId: null, otherId },
      before: { mergedIntoId: personId, otherId },
      output: {},
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
