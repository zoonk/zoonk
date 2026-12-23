import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { isEnrollmentUsed, openAgain } from "./enroll";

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
    const open = await db.enrollment.findMany({ where: { endsOn: null, personId: otherId } });
    const own = await db.enrollment.count({ where: { endsOn: null, kind: "main", personId } });

    for (const { id, startsOn } of open) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.enrollment.update({
        data: { endsOn: startsOn > today ? startsOn : today, whyEnded: "joined" },
        where: { id },
      });
    }

    const main = open.find(({ kind }) => kind === "main");

    // The only class they're in was the other record's, so it's theirs now.
    if (own === 0 && main) {
      await db.enrollment.update({ data: { number: null }, where: { id: main.id } });

      await db.enrollment.create({
        data: {
          classId: main.classId,
          gradeKey: main.gradeKey,
          number: main.number,
          personId,
          startsOn: today > main.startsOn ? today : main.startsOn,
          whyEnded: null,
        },
      });
    }

    await db.schoolPerson.update({ data: { mergedIntoId: personId }, where: { id: otherId } });

    return {
      after: { mergedIntoId: personId, otherId },
      before: { mergedIntoId: null, otherId },
      output: {},
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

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

    const ended = await db.enrollment.findMany({
      orderBy: { kind: "asc" },
      where: { personId: otherId, whyEnded: "joined" },
    });

    const [first] = ended;

    // The class the join put this one in, unless something was written there since.
    const lent =
      first &&
      (await db.enrollment.findFirst({
        where: {
          classId: first.classId,
          createdAt: { gte: new Date(first.updatedAt.getTime() - 1000) },
          endsOn: null,
          personId,
        },
      }));

    if (lent && !(await isEnrollmentUsed(db, lent.id))) {
      await db.enrollment.delete({ where: { id: lent.id } });
    }

    await openAgain(db, ended);

    return {
      after: { mergedIntoId: null, otherId },
      before: { mergedIntoId: personId, otherId },
      output: {},
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
