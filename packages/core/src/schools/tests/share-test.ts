import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { sharingSchema, showSharing } from "../marks/plan-sharing";
import { shareResults, takeBackResults } from "../marks/share-results";
import { readTest } from "./hold-test";
import { keepsResults } from "./keeps-results";
import { mayReadResults } from "./may-read-results";
import { sayWhichTest } from "./test-rules";

const ofTest = z.strictObject({ assignmentId: uuidSchema() });

/**
 * What each student got goes to them at the school's calm hour, and to their family after it. The year's
 * first test says what a class already knows, so nobody is told a result of it.
 */
export const shareTest = defineSchoolChange({
  alsoChanges: ["learning", "work"],
  area: "marks",
  input: ofTest,
  name: "shareTest",
  output: sharingSchema,
  run: async ({ db, now, school }, { assignmentId }) => {
    const test = await readTest(db, assignmentId);

    if (!test?.isGiven || test.rules.isFirst) {
      return refuse("notShared");
    }

    if (keepsResults(test.row, now)) {
      return refuse("stillOpen");
    }

    const { timeZone } = school;

    // Another class hasn't sat it yet.
    if (!mayReadResults({ now, rules: test.rules, teaches: false, timeZone })) {
      return refuse("notOver");
    }

    const { studentSeesAt } = await shareResults({ db, now, school, shared: { assignmentId } });
    const shown = showSharing(studentSeesAt);

    return {
      after: { studentSeesAt: shown.studentSeesAt, ...sayWhichTest(test.row) },
      before: null,
      output: shown,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

export const takeBackTest = defineSchoolChange({
  alsoChanges: ["learning", "work"],
  area: "marks",
  input: ofTest,
  name: "takeBackTest",
  output: z.object({}),
  run: ({ db, now }, shared) => takeBackResults({ db, now, shared }),
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
