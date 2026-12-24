import { randomUUIDv7 } from "node:crypto";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { holdYears } from "../years/saved-year";
import {
  type Place,
  endPlaces,
  enroll,
  goingPast,
  holdPerson,
  holdPlaces,
  isEnrollmentUsed,
  restoreEnd,
} from "./enroll";

const alsoChanges = ["attendance", "classes", "marks"] as const;
const onPerson = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });
/** What taking this very change back asks for. */
const changed = z.object({ changeId: z.string() });

function toDay(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

type End = { endsOn: string | null; id: string; whyEnded: string | null };

function toEnd({ endsOn, id, whyEnded }: Pick<Place, "endsOn" | "id" | "whyEnded">): End {
  return { endsOn: endsOn?.toISOString().slice(0, 10) ?? null, id, whyEnded };
}

/** How these places are now, for the history to say what a change did to each. */
async function readEnds(db: SchoolsDb, places: readonly Place[]): Promise<End[]> {
  const ids = places.map(({ id }) => id);
  const rows = await db.enrollment.findMany({ where: { id: { in: ids } } });
  return rows.map((row) => toEnd(row));
}

/** Someone who left and comes back has the class next year's draft had for them. */
async function planAgain(
  db: SchoolsDb,
  { personId, yearId }: { personId: string; yearId: string },
): Promise<Place[]> {
  const planned = await db.enrollment.findMany({
    include: { schoolClass: { select: { year: true } } },
    where: {
      personId,
      schoolClass: { year: { state: "draft" }, yearId: { not: yearId } },
      whyEnded: "left",
    },
  });

  for (const { id, schoolClass } of planned) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await restoreEnd(db, { endsOn: schoolClass.year.endsOn, id, whyEnded: null });
  }

  return planned;
}

/**
 * To another class from a day on, or into their first one. The day before is their last in the old class,
 * so no roll expects them twice, and what they did there stays there. It takes the place of whatever was
 * planned for them later in that year, a last day too.
 */
export const moveStudent = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: onPerson.extend({
    classId: uuidSchema(),
    from: z.iso.date(),
    /** Asked for when a class of several grades doesn't have theirs. */
    gradeKey: z.string().optional(),
  }),
  name: "moveStudent",
  output: changed.extend({ enrollmentId: z.string() }),
  run: async ({ db, now, reach }, { classId, from, gradeKey, personId }) => {
    const into = await reach.schoolClass.findFirst({
      include: { year: { select: { state: true } } },
      where: { id: classId },
    });

    if (!into) {
      return refuse("noClass");
    }

    const [first, last] = [toDay(from), toDay(addIsoDays({ day: from, days: -1 }))];
    const held = await holdPlaces({ day: last, db, kind: "main", personId });

    // Their place in next year's draft is another year's, and waits for it.
    const places = held.filter(
      ({ endsOn, schoolClass: { year } }) =>
        year.id === into.yearId || (endsOn === null && into.year.state !== "draft"),
    );

    const was = await db.enrollment.findFirst({
      orderBy: { startsOn: "desc" },
      where: {
        ...goingPast(db, new Date(0)),
        kind: "main",
        personId,
        schoolClass: { yearId: into.yearId },
        startsOn: { lte: first },
      },
    });

    const there = places.find((one) => one.classId === classId && one.startsOn <= first);

    if (there && !there.whyEnded) {
      return refuse("sameClass");
    }

    const leaving = places.filter((one) => one !== there);
    await endPlaces({ day: last, db, now, places: leaving, why: "moved" });
    const planned = await planAgain(db, { personId, yearId: into.yearId });

    if (there) {
      await restoreEnd(db, { endsOn: null, id: there.id, whyEnded: null });
    }

    const made = there
      ? null
      : await enroll({ classId, db, gradeKey, personId, startsOn: first, was: was?.gradeKey });

    const touched = [...places, ...planned];
    const [changeId, enrollmentId] = [randomUUIDv7(), made?.id ?? there?.id ?? ""];

    return {
      after: {
        changeId,
        classId,
        from,
        madeId: made?.id ?? null,
        places: await readEnds(db, touched),
      },
      before: { classId: was?.classId ?? null, places: touched.map((one) => toEnd(one)) },
      output: { changeId, enrollmentId },
    };
  },
  target,
});

/**
 * Their last day at the school, which still counts. Everything they did stays, and their way in stops. It
 * ends whatever goes past that day, so one who leaves never starts in a class planned for them.
 */
export const leaveSchool = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: onPerson.extend({ lastDay: z.iso.date() }),
  name: "leaveSchool",
  output: changed,
  run: async ({ db, now }, { lastDay, personId }) => {
    const places = await holdPlaces({ day: toDay(lastDay), db, personId });

    if (places.length === 0) {
      return refuse("notHere");
    }

    await endPlaces({ day: toDay(lastDay), db, now, places, why: "left" });
    const changeId = randomUUIDv7();

    return {
      after: { changeId, lastDay, madeId: null, places: await readEnds(db, places) },
      before: { lastDay: null, places: places.map((one) => toEnd(one)) },
      output: { changeId },
    };
  },
  target,
});

const endsSchema = z.array(
  z.object({ endsOn: z.iso.date().nullable(), id: z.string(), whyEnded: z.string().nullable() }),
);

const beforeSchema = z.object({ places: endsSchema });
const afterSchema = z.object({ madeId: z.string().nullable(), places: endsSchema });

/** What a move or a departure did, as the school's own history has it. */
async function readChange(
  db: SchoolsDb,
  { changeId, personId }: { changeId: string; personId: string },
) {
  const row = await db.schoolHistory.findFirst({
    where: {
      after: { equals: changeId, path: ["changeId"] },
      capability: { in: [moveStudent.name, leaveSchool.name] },
      personId,
    },
  });

  return row
    ? { after: afterSchema.parse(row.after), before: beforeSchema.parse(row.before) }
    : refuse("nothingToUndo");
}

/** Takes back one move or departure, as long as nothing it did was changed or used since. */
export const undoEnrollmentChange = defineSchoolChange({
  alsoChanges,
  area: "people",
  input: onPerson.extend({ changeId: uuidSchema() }),
  name: "undoEnrollmentChange",
  output: z.object({}),
  run: async ({ db }, { changeId, personId }) => {
    await holdPerson(db, personId);
    const { after, before } = await readChange(db, { changeId, personId });
    const ids = [...after.places.map(({ id }) => id), ...(after.madeId ? [after.madeId] : [])];

    const rows = await db.enrollment.findMany({
      include: { schoolClass: { select: { yearId: true } } },
      where: { id: { in: ids }, personId },
    });

    const yearIds = [...new Set(rows.map(({ schoolClass }) => schoolClass.yearId))];
    const states = await holdYears(db, yearIds);

    if ([...states.values()].includes("closed")) {
      return refuse("closedYear");
    }

    const made = rows.find(({ id }) => id === after.madeId);

    const left = [
      ...after.places,
      ...(after.madeId ? [{ endsOn: null, id: after.madeId, whyEnded: null }] : []),
    ];

    const isAsLeft = left.every((one) => {
      const row = rows.find(({ id }) => id === one.id);
      const end = row && toEnd(row);
      return end?.endsOn === one.endsOn && end.whyEnded === one.whyEnded;
    });

    // Put in a class since: the one they'd go back to would be a second one.
    const [ended] = after.places.flatMap(({ endsOn }) => endsOn ?? []).toSorted();

    const isElsewhere =
      ended !== undefined &&
      (await db.enrollment.count({
        where: {
          ...goingPast(db, toDay(ended)),
          id: { notIn: ids },
          kind: "main",
          personId,
          schoolClass: { yearId: { in: yearIds } },
        },
      })) > 0;

    if (!isAsLeft || isElsewhere) {
      return refuse("changedSince");
    }

    if (made && (await isEnrollmentUsed(db, made.id))) {
      return refuse("tooLate");
    }

    if (made) {
      await db.enrollment.delete({ where: { id: made.id } });
    }

    for (const { endsOn, id, whyEnded } of before.places) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await restoreEnd(db, { endsOn: endsOn ? toDay(endsOn) : null, id, whyEnded });
    }

    return { after: before, before: after, output: {} };
  },
  target,
});
