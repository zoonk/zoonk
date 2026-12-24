import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getFamilyTime } from "../marks/plan-sharing";
import { shareResults, takeBackResults } from "../marks/share-results";
import { readTest } from "./hold-test";

const ofTest = z.strictObject({ assignmentId: uuidSchema() });

export const sharingSchema = z.object({
  familySeesAt: z.iso.datetime(),
  studentSeesAt: z.iso.datetime(),
});

export function showSharing(studentSeesAt: Date): z.output<typeof sharingSchema> {
  return {
    familySeesAt: getFamilyTime(studentSeesAt).toISOString(),
    studentSeesAt: studentSeesAt.toISOString(),
  };
}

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

    const { studentSeesAt } = await shareResults({ db, now, school, shared: { assignmentId } });
    const shown = showSharing(studentSeesAt);

    return {
      after: { studentSeesAt: shown.studentSeesAt, title: test.row.title },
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
  run: async ({ db, now }, shared) => {
    await takeBackResults({ db, now, shared });
    return { after: { shared: false }, before: { shared: true }, output: {} };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
