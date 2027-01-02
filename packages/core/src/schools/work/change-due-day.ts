import "server-only";
import { type Assignment, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { toDueAt } from "./due-days";
import { toSchoolDay } from "./given-rows";
import { readAssignment } from "./read-assignment";

/** A test's hours are its own, a path has no day, and nobody gave what a class answered together or the lesson it does next. */
export function hasDueDay({
  givenById,
  kind,
  path,
}: Pick<Assignment, "givenById" | "kind" | "path">): boolean {
  return givenById !== null && path === null && kind !== "test" && kind !== "quickCheck";
}

/** More days for what a class already has, fewer, or any day. What students handed in stays as it is. */
export const changeDueDay = defineSchoolChange({
  alsoChanges: ["learning", "marks"],
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), dueOn: z.iso.date().nullable() }),
  name: "changeDueDay",
  output: z.object({}),
  run: async ({ db, now, school: { timeZone } }, { assignmentId, dueOn }) => {
    const assignment = await readAssignment(db, assignmentId);

    if (!hasDueDay(assignment)) {
      return refuse("notThere");
    }

    if (assignment.classSubject.schoolClass.year.state !== "open") {
      return refuse("yearClosed");
    }

    if (dueOn && dueOn < toSchoolDay(now, timeZone)) {
      return refuse("dayPassed");
    }

    foundRow(
      await db
        .update(tables.assignments)
        .set({ dueAt: toDueAt({ dueOn, timeZone }) })
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    const { dueAt, title } = assignment;

    return {
      after: { dueOn, title },
      before: { dueOn: dueAt && toSchoolDay(dueAt, timeZone), title },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
