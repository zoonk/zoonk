import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { holdWork } from "../work/hold-work";
import { openTry } from "../work/open-try";
import { saveWork } from "../work/save-work";
import { findGivenStudent } from "../work/student-in-class";
import { toJson } from "../work/to-json";
import { NO_READING } from "./reading-place";

/**
 * A student read it to their teacher: the family said no to being listened to, the sound wasn't good enough,
 * or that's how they like it. It's done, with no number.
 */
export const heardInPerson = defineSchoolChange({
  alsoChanges: ["learning", "marks"],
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

    await saveWork(db, {
      id,
      set: { finishedAt: now, firstRead: toJson(NO_READING), state: "finished" },
    });

    return { after: { enrollmentId, state: "finished" }, before: null, output: { workId: id } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
