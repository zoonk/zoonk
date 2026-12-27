import "server-only";
import { type Filter, eq, foundRow, lt, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { waitForChanges } from "../access/closed-year";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { YEAR_ENDED, getSchoolDay } from "../access/school-day";
import { followRoundsAgain } from "../rounds/follow-round";
import { type SavedYear, holdYear } from "./saved-year";

const input = z.strictObject({ yearId: uuidSchema() });
const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });

const EVERY_AREA = [
  "attendance",
  "classes",
  "keys",
  "marks",
  "people",
  "results",
  "teaching",
] as const;

async function setState(db: SchoolsDb, { id, state }: Pick<SavedYear, "id" | "state">) {
  foundRow(
    await db
      .update(tables.schoolYears)
      .set({ state })
      .where(eq(tables.schoolYears.id, id))
      .returning({ id: tables.schoolYears.id }),
  );
}

/** Ends everyone's place in the year before, and opens the one they were given in this. */
async function moveIn(db: SchoolsDb, { id, rules }: Pick<SavedYear, "id" | "rules">) {
  const planned = {
    endsOn: { isNotNull: true },
    schoolClass: { yearId: id },
    whyEnded: { isNull: true },
  } satisfies Filter<"enrollments">;

  const last = await db.query.schoolYears.findFirst({
    columns: { endsOn: true, id: true },
    orderBy: { startsOn: "desc" },
    where: { startsOn: { lt: new Date(rules.starts) } },
  });

  if (last) {
    const inLast = { schoolClass: { yearId: last.id } } satisfies Filter<"enrollments">;

    await db
      .update(tables.enrollments)
      .set({ endsOn: last.endsOn, whyEnded: YEAR_ENDED })
      .where(matching.enrollments({ ...inLast, endsOn: { isNull: true } }));

    // Someone who leaves in the middle of the new one is only in that one from here on, and still leaving.
    await db
      .update(tables.enrollments)
      .set({ endsOn: last.endsOn })
      .where(matching.enrollments({ ...inLast, endsOn: { gte: new Date(rules.starts) } }));
  }

  // Planned for someone who left, or for another class, before the year began.
  await db
    .delete(tables.enrollments)
    .where(
      matching.enrollments({
        RAW: (row) => lt(row.endsOn, row.startsOn),
        schoolClass: { yearId: id },
      }),
    );

  await db.update(tables.enrollments).set({ endsOn: null }).where(matching.enrollments(planned));
}

/** Turns the draft into the year everyone works in. */
export const openSchoolYear = defineSchoolChange({
  alsoChanges: EVERY_AREA,
  area: "classes",
  input,
  name: "openSchoolYear",
  output: z.object({}),
  run: async ({ db, now, target }) => {
    const { id, name, rules, state } = await holdYear(db, target.id);

    if (state !== "draft") {
      return refuse("notDraft");
    }

    await moveIn(db, { id, rules });
    await setState(db, { id, state: "open" });
    await followRoundsAgain(db, now);
    return { after: { name, state: "open" }, before: { name, state }, output: {} };
  },
  target: yearOf,
});

/** Ends a year for good: it reads fine from then on and nothing in it changes. */
export const closeSchoolYear = defineSchoolChange({
  alsoChanges: EVERY_AREA,
  area: "settings",
  input,
  name: "closeSchoolYear",
  output: z.object({}),
  run: async ({ db, now, school, target }) => {
    await waitForChanges(db, target.id);
    const { id, name, rules, state } = await holdYear(db, target.id);

    if (state !== "open") {
      return refuse("notOpen");
    }

    if (getSchoolDay({ now, timeZone: school.timeZone }) < new Date(rules.ends)) {
      return refuse("notOver");
    }

    await db
      .update(tables.enrollments)
      .set({ endsOn: new Date(rules.ends), whyEnded: YEAR_ENDED })
      .where(matching.enrollments({ endsOn: { isNull: true }, schoolClass: { yearId: id } }));

    await setState(db, { id, state: "closed" });
    return { after: { name, state: "closed" }, before: { name, state }, output: {} };
  },
  target: yearOf,
});

async function isUsed(db: SchoolsDb, yearId: string): Promise<boolean> {
  const inYear = { classSubject: { schoolClass: { yearId } } } satisfies Filter<"classSessions">;

  // One transaction has one connection, so these take turns.
  const session = await db.query.classSessions.findFirst({ columns: { id: true }, where: inYear });

  return (
    session !== undefined ||
    (await db.query.assignments.findFirst({ columns: { id: true }, where: inYear })) !== undefined
  );
}

/** Throws a draft away, so it can be made again. */
export const dropDraftYear = defineSchoolChange({
  alsoChanges: ["people", "roles", "teaching"],
  area: "classes",
  input,
  name: "dropDraftYear",
  output: z.object({}),
  run: async ({ db, target }) => {
    const { id, name, state } = await holdYear(db, target.id);

    if (state !== "draft") {
      return refuse("notDraft");
    }

    if (await isUsed(db, id)) {
      return refuse("inUse");
    }

    await db
      .delete(tables.enrollments)
      .where(matching.enrollments({ schoolClass: { yearId: id } }));

    await db.delete(tables.schoolClasses).where(eq(tables.schoolClasses.yearId, id));

    foundRow(
      await db
        .delete(tables.schoolYears)
        .where(eq(tables.schoolYears.id, id))
        .returning({ id: tables.schoolYears.id }),
    );

    return { after: { name: null }, before: { name }, output: {} };
  },
  target: yearOf,
});
