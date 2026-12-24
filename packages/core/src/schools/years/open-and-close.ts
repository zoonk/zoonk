import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { YEAR_ENDED, getSchoolDay } from "../access/school-day";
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
  await db.schoolYear.update({ data: { state }, where: { id } });
}

/** Ends everyone's place in the year before, and opens the one they were given in this. */
async function moveIn(db: SchoolsDb, { id, rules }: Pick<SavedYear, "id" | "rules">) {
  const planned = { endsOn: { not: null }, schoolClass: { yearId: id }, whyEnded: null };

  const last = await db.schoolYear.findFirst({
    orderBy: { startsOn: "desc" },
    select: { endsOn: true, id: true },
    where: { startsOn: { lt: new Date(rules.starts) } },
  });

  if (last) {
    const inLast = { schoolClass: { yearId: last.id } };

    await db.enrollment.updateMany({
      data: { endsOn: last.endsOn, whyEnded: YEAR_ENDED },
      where: { ...inLast, endsOn: null },
    });

    // Someone who leaves in the middle of the new one is only in that one from here on, and still leaving.
    await db.enrollment.updateMany({
      data: { endsOn: last.endsOn },
      where: { ...inLast, endsOn: { gte: new Date(rules.starts) } },
    });
  }

  // Planned for someone who left, or for another class, before the year began.
  await db.enrollment.deleteMany({
    where: { endsOn: { lt: db.enrollment.fields.startsOn }, schoolClass: { yearId: id } },
  });

  await db.enrollment.updateMany({ data: { endsOn: null }, where: planned });
}

/** Turns the draft into the year everyone works in. */
export const openSchoolYear = defineSchoolChange({
  alsoChanges: EVERY_AREA,
  area: "classes",
  input,
  name: "openSchoolYear",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, target }) => {
    const { id, name, rules, state } = await holdYear(db, target.id);

    if (state !== "draft") {
      return refuse("notDraft");
    }

    await moveIn(db, { id, rules });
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
  notOnPhone: "setup",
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

/** Throws a draft away, so it can be made again. */
export const dropDraftYear = defineSchoolChange({
  alsoChanges: ["people", "roles", "teaching"],
  area: "classes",
  input,
  name: "dropDraftYear",
  notOnPhone: "setup",
  output: z.object({}),
  run: async ({ db, target }) => {
    const { id, name, state } = await holdYear(db, target.id);

    if (state !== "draft") {
      return refuse("notDraft");
    }

    if (await isUsed(db, id)) {
      return refuse("inUse");
    }

    await db.enrollment.deleteMany({ where: { schoolClass: { yearId: id } } });
    await db.schoolClass.deleteMany({ where: { yearId: id } });
    await db.schoolYear.delete({ where: { id } });

    return { after: { name: null }, before: { name }, output: {} };
  },
  target: yearOf,
});
