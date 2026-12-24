import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { holdWork } from "../work/hold-work";
import { openTry } from "../work/open-try";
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
  output: z.object({ workId: uuidSchema() }),
  run: async ({ db, now, target }, { assignmentId, enrollmentId }) => {
    const enrollment = await db.enrollment.findUnique({ where: { id: enrollmentId } });

    const { enrollmentIds, kind } = await db.assignment.findUniqueOrThrow({
      where: { id: assignmentId },
    });

    const isForThem = enrollmentIds.length === 0 || enrollmentIds.includes(enrollmentId);

    if (
      !enrollment ||
      !isForThem ||
      kind !== "readAloud" ||
      enrollment.classId !== target.classId
    ) {
      return refuse("notTheirs");
    }

    const { classId, personId } = enrollment;
    const student = { classId, id: enrollmentId, personId };
    const id = await openTry({ assignmentId, db, now, student });
    await holdWork(db, id);

    await db.work.update({
      data: { finishedAt: now, firstRead: toJson(NO_READING), state: "finished" },
      where: { id },
    });

    return { after: { enrollmentId, state: "finished" }, before: null, output: { workId: id } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
