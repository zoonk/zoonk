import "server-only";
import { type Absence, eq, foundRow, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { toJson } from "../work/to-json";
import { type AbsenceCase, type StoryStep, readCase } from "./absence-story";

export async function holdAbsence(db: SchoolsDb, id: string): Promise<Absence | null> {
  await db.execute(sql`SELECT id FROM absences WHERE id = ${id}::uuid FOR UPDATE`);
  return db.query.absences.findFirst({ where: { id } }).then((row) => row ?? null);
}

/** The case with these steps, and what's saved of it. Every change of a case is one or more steps. */
export function withSteps(
  absence: Pick<Absence, "reason" | "state" | "story">,
  steps: readonly StoryStep[],
) {
  const story = toJson([...readCase(absence).story, ...steps]);
  const { reason, state } = readCase({ ...absence, story });
  return { reason, state, story };
}

/** What's saved of a new case, from its first steps. */
export function startCase(steps: readonly StoryStep[]) {
  return withSteps({ reason: null, state: "asked", story: [] }, steps);
}

/** Adds to a case its caller holds. One whose story was deleted stays as it is. */
export async function addToCase(
  db: SchoolsDb,
  { absence, steps }: { absence: Absence; steps: readonly StoryStep[] },
): Promise<AbsenceCase> {
  const before = readCase(absence);

  if (before.isForgotten) {
    return before;
  }

  const saved = foundRow(
    await db
      .update(tables.absences)
      .set(withSteps(absence, steps))
      .where(eq(tables.absences.id, absence.id))
      .returning(),
  );

  return readCase(saved);
}
