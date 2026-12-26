import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";
import { whySchema } from "../marks/change-closed";
import { holdClosedTest } from "../marks/settle-test";
import { holdTest } from "./hold-test";
import { sayWhichTest } from "./test-rules";

/**
 * Counts what one student got in a test that came in after their term closed. By itself it stays out of the
 * term, and this takes what any change to a closed mark takes.
 */
export const countLateTest = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    enrollmentId: uuidSchema(),
    /** Asked for with the second step, by whoever is above the teacher. */
    why: whySchema.optional(),
  }),
  name: "countLateTest",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({}),
  run: async ({ db, may, now, school }, { assignmentId, enrollmentId, why }) => {
    const { row } = await holdTest(db, assignmentId);
    const closed = await holdClosedTest({ assignmentId, db, now, school });

    const settled = await closed.count(enrollmentId, {
      mayChangeClosed: may("see", "results"),
      why,
    });

    return { after: { ...settled, ...sayWhichTest(row) }, before: {}, output: {} };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
