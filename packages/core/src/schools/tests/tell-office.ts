import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { toJson } from "../work/to-json";
import { holdTest } from "./hold-test";
import { type TestRules, isKeptByOffice, sayWhichTest } from "./test-rules";

/**
 * A teacher says a key is wrong in a test many classes take. Nothing changes in their class alone: the office that
 * made it sees which question, and puts it right for everyone.
 */
export const tellOffice = defineSchoolChange({
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    questionId: uuidSchema(),
    /** The choice they say is right, as `fixKey` takes it. */
    right: z.int().min(0).nullable(),
  }),
  name: "tellOffice",
  output: z.object({}),
  run: async ({ db, now, school }, { assignmentId, questionId, right }) => {
    const { content, row, rules } = await holdTest(db, assignmentId);
    const { round } = rules;

    if (!round || !isKeptByOffice({ rules, school })) {
      return refuse("notThere");
    }

    if (!content.questions.some(({ id }) => id === questionId)) {
      return refuse("otherQuestion");
    }

    const others = round.saysWrong.filter((one) => one.questionId !== questionId);

    foundRow(
      await db
        .update(tables.assignments)
        .set({
          rules: toJson({
            ...rules,
            round: {
              ...round,
              saysWrong: [...others, { at: now.toISOString(), questionId, right }],
            },
          } satisfies TestRules),
        })
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return { after: { questionId, ...sayWhichTest(row) }, before: null, output: {} };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
