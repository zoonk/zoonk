import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { YEAR_ENDED, getSchoolDay } from "../access/school-day";
import { makeFirstYear } from "./first-year";
import { type SavedYear, holdYear } from "./saved-year";

const input = z.strictObject({ yearId: uuidSchema() });
const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });
const EVERY_AREA = ["attendance", "marks", "people", "results", "teaching"] as const;

async function setState(db: SchoolsDb, { id, state }: Pick<SavedYear, "id" | "state">) {
  await db.schoolYear.update({ data: { state }, where: { id } });
}

/** The first year of a school that has none, by its place's own rules. */
export const startSchoolYear = defineSchoolChange({
  alsoChanges: EVERY_AREA,
  area: "classes",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "startSchoolYear",
  output: z.object({ yearId: z.string() }),
  run: async ({ db, now, school }) => {
    const yearId = await makeFirstYear({ db, now, school });
    return { after: { yearId }, before: null, output: { yearId } };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Turns the draft into the year everyone works in. */
export const openSchoolYear = defineSchoolChange({
  alsoChanges: EVERY_AREA,
  area: "classes",
  input,
  name: "openSchoolYear",
  output: z.object({}),
  run: async ({ db, target }) => {
    const { id, name, state } = await holdYear(db, target.id);

    if (state !== "draft") {
      return refuse("notDraft");
    }

    await setState(db, { id, state: "open" });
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
    const { id, name, rules, state } = await holdYear(db, target.id);

    if (state !== "open") {
      return refuse("notOpen");
    }

    if (getSchoolDay({ now, timeZone: school.timeZone }) < new Date(rules.ends)) {
      return refuse("notOver");
    }

    await db.enrollment.updateMany({
      data: { endsOn: new Date(rules.ends), whyEnded: YEAR_ENDED },
      where: { endsOn: null, schoolClass: { yearId: id } },
    });

    await setState(db, { id, state: "closed" });
    return { after: { name, state: "closed" }, before: { name, state }, output: {} };
  },
  target: yearOf,
});

async function isUsed(db: SchoolsDb, yearId: string): Promise<boolean> {
  const inYear = { classSubject: { schoolClass: { yearId } } };

  // One transaction has one connection, so these take turns.
  const session = await db.classSession.findFirst({ select: { id: true }, where: inYear });

  return (
    session !== null ||
    (await db.assignment.findFirst({ select: { id: true }, where: inYear })) !== null
  );
}

/** Throws a draft away, so it can be made again. Its students go back to where they were. */
export const dropDraftYear = defineSchoolChange({
  alsoChanges: ["people", "roles", "teaching"],
  area: "classes",
  input,
  name: "dropDraftYear",
  output: z.object({}),
  run: async ({ db, target }) => {
    const { id, name, rules, state } = await holdYear(db, target.id);

    if (state !== "draft") {
      return refuse("notDraft");
    }

    if (await isUsed(db, id)) {
      return refuse("inUse");
    }

    const inDraft = { schoolClass: { yearId: id } };

    const moved = await db.enrollment.findMany({ select: { personId: true }, where: inDraft });
    await db.enrollment.deleteMany({ where: inDraft });
    await db.schoolClass.deleteMany({ where: { yearId: id } });
    await db.schoolYear.delete({ where: { id } });

    const last = await db.schoolYear.findFirst({
      orderBy: { startsOn: "desc" },
      select: { id: true },
      where: { startsOn: { lt: new Date(rules.starts) }, state: "open" },
    });

    if (last) {
      await db.enrollment.updateMany({
        data: { endsOn: null, whyEnded: null },
        where: {
          kind: "main",
          personId: { in: moved.map(({ personId }) => personId) },
          schoolClass: { yearId: last.id },
          whyEnded: YEAR_ENDED,
        },
      });
    }

    return { after: { name: null }, before: { name }, output: {} };
  },
  target: yearOf,
});
