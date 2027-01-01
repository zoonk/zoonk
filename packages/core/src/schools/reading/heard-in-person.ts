import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { oweTallies } from "../results/owe-tallies";
import { holdWork } from "../work/hold-work";
import { openTry } from "../work/open-try";
import { findGivenStudent } from "../work/student-in-class";
import { toJson } from "../work/to-json";
import { NO_READING } from "./reading-place";

/**
 * A student read it to their teacher: the family said no to being listened to, the sound wasn't good enough,
 * or that's how they like it. It's done, with no number.
 */
export const heardInPerson = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), enrollmentId: uuidSchema() }),
  name: "heardInPerson",
  needsLessons: true,
  output: z.object({ workId: uuidSchema() }),
  run: async ({ db, now, target }, { assignmentId, enrollmentId }) => {
    const { classId } = target;
    const given = await findGivenStudent({ assignmentId, classId, db, enrollmentId });

    if (given?.assignment.kind !== "readAloud") {
      return refuse("notTheirs");
    }

    const id = await openTry({ assignmentId, db, now, student: given.student });
    await holdWork(db, id);

    foundRow(
      await db
        .update(tables.works)
        .set({ finishedAt: now, firstRead: toJson(NO_READING), state: "finished" })
        .where(eq(tables.works.id, id))
        .returning({ id: tables.works.id }),
    );

    await oweTallies(db, { assignmentIds: [assignmentId] });

    return { after: { enrollmentId, state: "finished" }, before: null, output: { workId: id } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
