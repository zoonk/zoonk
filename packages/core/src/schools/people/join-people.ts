import { eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { holdYears } from "../years/saved-year";
import {
  type Place,
  endPlaces,
  holdPeople,
  holdPlaces,
  isEnrollmentUsed,
  restoreEnd,
} from "./enroll";
import { type Moved, moveRecords, movedSchema, takeRecordsBack } from "./move-records";
import { listPersonIds } from "./person-ids";
import { endsSchema, toEnd } from "./place-ends";
import { listSharedEmails } from "./student-emails";

const alsoChanges = [
  "attendance",
  "care",
  "classes",
  "contacts",
  "custody",
  "health",
  "learning",
  "marks",
  "messages",
  "notes",
] as const;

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
 * Ends the other record's classes where the one that's kept has its own, so from today nobody expects them twice. What was
 * written there today, on its first day, keeps that day.
 */
async function endDoubles({
  db,
  now,
  own,
  theirs,
  today,
}: {
  db: SchoolsDb;
  now: Date;
  own: readonly Place[];
  theirs: readonly Place[];
  today: Date;
}): Promise<void> {
  const doubles = theirs.filter((place) =>
    own.some((one) =>
      one.kind === "main" && place.kind === "main"
        ? one.schoolClass.year.id === place.schoolClass.year.id
        : one.classId === place.classId,
    ),
  );

  const dayBefore = parseIsoDay(addIsoDays({ day: toIsoDay(today), days: -1 }));

  for (const place of doubles) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const hasToday = place.startsOn >= today && (await isEnrollmentUsed(db, place.id));

    // oxlint-disable-next-line no-await-in-loop -- The same connection.
    await endPlaces({ day: hasToday ? today : dayBefore, db, now, places: [place], why: "joined" });
  }
}

/**
 * Two records turn out to be one person. Every class the other had is this one's, with what was done in it, and so is what
 * anybody wrote about them, so whatever reads a student finds all of it. How the other logs in stays on its own record,
 * which `listPersonIds` finds.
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

    await holdPeople(db, [personId, otherId]);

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
    const own = await holdPlaces({ day: today, db, personId });
    const theirs = await holdPlaces({ day: today, db, personId: otherId });

    await endDoubles({ db, now, own, theirs, today });

    const moved = await db
      .update(tables.enrollments)
      .set({ personId })
      .where(eq(tables.enrollments.personId, otherId))
      .returning({ id: tables.enrollments.id });

    const about = await moveRecords(db, { from: otherId, to: personId });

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
      before: {
        about,
        mergedIntoId: null,
        moved: moved.map(({ id }) => id),
        otherId,
        places: theirs.map((place) => toEnd(place)),
      },
      output: {},
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

const joinSchema = z.object({
  about: movedSchema,
  moved: z.array(uuidSchema()),
  places: endsSchema,
});

const NOTHING: Moved = { copiesOfBoth: [], copiesOfOther: [], rows: {} };

/** What the other record brought, and how its classes were when the two were joined, a last day somebody had said too. */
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

  return joinSchema.safeParse(row?.before).data ?? { about: NOTHING, moved: [], places: [] };
}

/** They were two people after all: the other gets its record back, with its classes and what was written about it. */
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

    await holdPeople(db, [personId, otherId]);

    const { about, moved, places } = await readJoin(db, { otherId, personId });

    await db
      .update(tables.enrollments)
      .set({ personId: otherId })
      .where(matching.enrollments({ id: { in: moved }, personId }));

    await takeRecordsBack(db, { from: personId, moved: about, to: otherId });

    const ended = await db.query.enrollments.findMany({
      where: { personId: otherId, whyEnded: "joined" },
      with: { schoolClass: { columns: {}, with: { year: true } } },
    });

    const states = await holdYears(db, [...new Set(ended.map((row) => row.schoolClass.year.id))]);

    for (const { id, schoolClass } of ended) {
      const state = states.get(schoolClass.year.id);
      const was = places.find((place) => place.id === id);
      // A draft's places have its last day until it opens, and nothing else ends without a reason.
      const usual = state === "draft" ? schoolClass.year.endsOn : null;

      if (state !== "closed") {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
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
