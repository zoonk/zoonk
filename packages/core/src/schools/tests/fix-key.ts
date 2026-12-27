import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { after } from "next/server";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { whySchema } from "../marks/change-closed";
import { holdClosedTest } from "../marks/settle-test";
import { type GivenQuestion } from "../work/assignment-content";
import { correctQuestion } from "../work/correct-question";
import { TRUE_FALSE } from "../work/question-choices";
import { toJson } from "../work/to-json";
import { holdTest } from "./hold-test";
import { reportWrongKey } from "./report-wrong-key";
import { type TestRules, isKeptByOffice, sayWhichTest } from "./test-rules";

/** The question with the key it should have had, or none when nobody knows it. */
export function toRightKey(question: GivenQuestion, right: number | null): GivenQuestion {
  const { hasNoKey: _before, ...fixed } = question;

  if (right === null) {
    return { ...fixed, hasNoKey: true };
  }

  if (fixed.format === "trueFalse") {
    return { ...fixed, content: { ...fixed.content, isTrue: TRUE_FALSE[right] ?? true } };
  }

  return fixed.format === "multipleChoice"
    ? {
        ...fixed,
        content: {
          ...fixed.content,
          options: fixed.content.options.map((option, index) => ({
            ...option,
            isCorrect: index === right,
          })),
        },
      }
    : { ...fixed, hasNoKey: true };
}

/** The right answer in words, for the history. */
export function sayRight(question: GivenQuestion, right: number | null): string {
  if (right === null) {
    return "–";
  }

  if (question.format === "trueFalse") {
    return String(TRUE_FALSE[right] ?? "");
  }

  return question.format === "multipleChoice" ? (question.content.options[right]?.text ?? "") : "";
}

/** In one test: the points, the marks and what each student knows, and when it happened for whoever gave it. */
export async function fixTestQuestion({
  assignmentId,
  at,
  by,
  db,
  questionId,
  right,
  timeZone,
}: {
  assignmentId: string;
  at: Date;
  by: TestRules["fixed"][number]["by"];
  db: SchoolsDb;
  questionId: string;
  /** Where the right choice is in the saved question. Null when nobody knows. */
  right: number | null;
  timeZone: string;
}): Promise<{
  isFound: boolean;
  itemId: string | null;
  right: string;
  /** As the history says it. */
  test: ReturnType<typeof sayWhichTest>;
} | null> {
  const { content, row, rules } = await holdTest(db, assignmentId);
  const question = content.questions.find(({ id }) => id === questionId);

  if (!question) {
    return null;
  }

  await correctQuestion({
    assignmentId,
    db,
    question: { ...toRightKey(question, right), everyoneGetsPoints: true },
    timeZone,
  });

  const fixed = rules.fixed.filter((one) => one.questionId !== questionId);
  const found = rules.found.filter((one) => one.questionId !== questionId);

  foundRow(
    await db
      .update(tables.assignments)
      .set({
        rules: toJson({
          ...rules,
          fixed: [...fixed, { at: at.toISOString(), by, questionId }],
          found,
        } satisfies TestRules),
      })
      .where(eq(tables.assignments.id, assignmentId))
      .returning({ id: tables.assignments.id }),
  );

  return {
    isFound: found.length < rules.found.length,
    itemId: question.itemId,
    right: sayRight(question, right),
    test: sayWhichTest(row),
  };
}

/**
 * The key of a question was wrong. Everyone gets its points, whoever's sheet is read later too, and it's the
 * only thing about a given test that ever changes. In a closed term it takes what a closed mark takes.
 */
export const fixKey = defineSchoolChange({
  alsoChanges: ["learning", "marks", "results"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    questionId: uuidSchema(),
    /** The choice that's right, in the question's own order. Null when none is, or nobody can say. */
    right: z.int().min(0).nullable(),
    /** Only where it moves a mark in a term that's closed. */
    why: whySchema.optional(),
  }),
  name: "fixKey",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({ itemId: z.string().nullable() }),
  run: async ({ db, may, now, school }, { assignmentId, questionId, right, why }) => {
    const { rules } = await holdTest(db, assignmentId);

    // One key for every class that takes it, so its office puts it right for all of them.
    if (
      isKeptByOffice({ rules, school }) &&
      !rules.found.some((one) => one.questionId === questionId)
    ) {
      return refuse("officeKeeps");
    }

    const closed = await holdClosedTest({ assignmentId, db, now, school });

    const fixed = await fixTestQuestion({
      assignmentId,
      at: now,
      by: "teacher",
      db,
      questionId,
      right,
      timeZone: school.timeZone,
    });

    if (!fixed) {
      return refuse("otherQuestion");
    }

    const settled = await closed.settle({ mayChangeClosed: may("see", "results"), why });

    return {
      after: { questionId, right: fixed.right, ...fixed.test, ...settled },
      before: why ? {} : null,
      // One we found ourselves is already right in the bank.
      output: { itemId: fixed.isFound ? null : fixed.itemId },
    };
  },
  /** The test's own is right at once. Ours is told, so the next class never gets the same mistake. */
  starts: ({ output: { itemId } }, { right }) => {
    if (itemId) {
      after(() => reportWrongKey({ itemId, right }));
    }
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
