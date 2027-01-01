import { eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { holdYears } from "../years/saved-year";
import { endPlaces, holdPerson, holdPlaces, isEnrollmentUsed, restoreEnd } from "./enroll";
import { listPersonIds } from "./person-ids";
import { endsSchema, toEnd } from "./place-ends";
import { listSharedEmails } from "./student-emails";

const alsoChanges = ["attendance", "classes", "contacts", "custody", "learning", "marks"] as const;

/**
 * Whether an adult may do something for one of two records and not for the other. Joined, what either allows would hold
 * for both, so a right a judge took away could come back.
 */
async function areRightsApart(db: SchoolsDb, childIds: readonly string[]): Promise<boolean> {
  const links = await db.query.guardians.findMany({ where: { childId: { in: [...childIds] } } });

  return [...Map.groupBy(links, ({ adultId }) => adultId).values()].some((own) =>
    (["getsMessages", "mayPickUp", "maySee"] as const).some(
      (right) => new Set(own.map((link) => link[right])).size > 1,
    ),
  );
}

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
    if (!(await reach.schoolPeople.findFirst({ where: { id: otherId } }))) {
      return refuse("notFound");
    }

    // In one order, so two joins of the same pair wait for each other.
    for (const id of [personId, otherId].toSorted()) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await holdPerson(db, id);
    }

    const [person, other] = [
      await db.query.schoolPeople.findFirst({ where: { id: personId } }),
      await db.query.schoolPeople.findFirst({
        where: { id: otherId },
        with: { logins: true, merged: true },
      }),
    ];

    if (!person || !other || personId === otherId || person.mergedIntoId || other.mergedIntoId) {
      return refuse("notFound");
    }

    // Someone who signs in is the record to keep, and a chain of records nobody could take apart.
    if (other.logins.length > 0 || other.merged.length > 0) {
      return refuse("otherWay");
    }

    if (await areRightsApart(db, [...(await listPersonIds(db, personId)), otherId])) {
      return refuse("rightsApart");
    }

    const today = getSchoolDay({ now, timeZone: school.timeZone });
    const own = await holdPlaces({ day: today, db, kind: "main", personId });
    const theirs = await holdPlaces({ day: today, db, personId: otherId });
    const has = new Set(own.map(({ schoolClass }) => schoolClass.year.id));

    await endPlaces({ day: today, db, now, places: theirs, why: "joined" });

    // In a year where only the other record had a class, that class is theirs now.
    const rows = theirs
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
      }));

    if (rows.length > 0) {
      await db.insert(tables.enrollments).values(rows);
    }

    foundRow(
      await db
        .update(tables.schoolPeople)
        .set({ mergedIntoId: personId })
        .where(eq(tables.schoolPeople.id, otherId))
        .returning({ id: tables.schoolPeople.id }),
    );

    // What one of them logs in with is an address of the other's family.
    if ((await listSharedEmails(db, personId)).length > 0) {
      return refuse("sharedEmail");
    }

    return {
      after: { mergedIntoId: personId, otherId },
      before: { mergedIntoId: null, otherId, places: theirs.map((place) => toEnd(place)) },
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
  const row = await db.query.enrollments.findFirst({
    where: { ...lent, createdAt: { eq: lent.createdAt } },
  });

  if (row && !(await isEnrollmentUsed(db, row.id))) {
    foundRow(
      await db
        .delete(tables.enrollments)
        .where(eq(tables.enrollments.id, row.id))
        .returning({ id: tables.enrollments.id }),
    );
  }
}

const joinSchema = z.object({ places: endsSchema });

/** How the other record's classes were when the two were joined, a last day somebody had said too. */
async function readJoin(
  db: SchoolsDb,
  { otherId, personId }: { otherId: string; personId: string },
) {
  const row = await db.query.schoolHistories.findFirst({
    orderBy: { createdAt: "desc" },
    where: {
      RAW: ({ after }) => jsonAt(after, ["otherId"]).eq(otherId),
      capability: joinPeople.name,
      personId,
    },
  });

  return joinSchema.safeParse(row?.before).data ?? { places: [] };
}

/** They were two people after all: the other gets its record and its classes back. */
export const splitPeople = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: z.strictObject({ otherId: uuidSchema(), personId: uuidSchema() }),
  name: "splitPeople",
  output: z.object({}),
  run: async ({ db, reach }, { otherId, personId }) => {
    if (!(await reach.schoolPeople.findFirst({ where: { id: otherId } }))) {
      return refuse("notFound");
    }

    const count =
      (
        await db
          .update(tables.schoolPeople)
          .set({ mergedIntoId: null })
          .where(matching.schoolPeople({ id: otherId, mergedIntoId: personId }))
      ).rowCount ?? 0;

    if (count === 0) {
      return refuse("notFound");
    }

    await holdPerson(db, personId);

    const { places } = await readJoin(db, { otherId, personId });

    const ended = await db.query.enrollments.findMany({
      where: { personId: otherId, whyEnded: "joined" },
      with: { schoolClass: { columns: {}, with: { year: true } } },
    });

    const states = await holdYears(db, [...new Set(ended.map((row) => row.schoolClass.year.id))]);

    for (const { classId, id, schoolClass, updatedAt } of ended) {
      const state = states.get(schoolClass.year.id);
      const was = places.find((place) => place.id === id);
      // A draft's places have its last day until it opens, and nothing else ends without a reason.
      const usual = state === "draft" ? schoolClass.year.endsOn : null;

      if (state !== "closed") {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await takeBackLent(db, { classId, createdAt: updatedAt, personId });

        // oxlint-disable-next-line no-await-in-loop -- The same connection.
        await restoreEnd(db, {
          endsOn: was?.whyEnded && was.endsOn ? new Date(was.endsOn) : usual,
          id,
          whyEnded: was?.whyEnded ?? null,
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
