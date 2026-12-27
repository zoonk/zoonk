import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { readSharedGrade } from "../../learner/shared-grade-schema";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { PRIVATE_CONTENT, type Resolution, refuse } from "../_utils/resolved-change";
import { QUESTION_READERS, isPrivateQuestion } from "./bank-item";
import { defineFixHandler, idSchema } from "./fix-handler";
import { ON_SCREEN } from "./screen-part";

const model = "SharedGrade" as const;

const forgetStored = z.object({
  /** What the approver reads, since the grade is gone once it applies. */
  deleted: z.object({
    answer: z.string(),
    feedback: z.string().nullable(),
    isCorrect: z.boolean(),
  }),
  id: idSchema,
  model: z.literal(model),
  op: z.literal("forget"),
});

async function resolveForget(
  db: TransactionClient,
  id: string,
  scope: FixScope,
): Promise<Resolution<z.infer<typeof forgetStored>>> {
  const row = await db.query.sharedGrades.findFirst({
    columns: { answer: true, grade: true, itemId: true, stepId: true },
    where: { id },
    with: { item: QUESTION_READERS, step: ON_SCREEN },
  });

  const grade = row && readSharedGrade(row.grade);

  if (!row || !grade) {
    return refuse(`No SharedGrade with id ${id}.`);
  }

  // A replaced screen or question can still be open in someone's lesson or session, so it's allowed.
  const isPrivate = row.step
    ? isPrivateTo(scope, row.step.lesson)
    : row.item && isPrivateQuestion(scope, row.item);

  if (isPrivate) {
    return refuse(PRIVATE_CONTENT);
  }

  const unit = row.step
    ? { id: row.step.lessonId, kind: "lesson" as const }
    : { id: foundRow(row.itemId), kind: "item" as const };

  const deleted = { answer: row.answer, feedback: grade.feedback, isCorrect: grade.isCorrect };

  return { effects: [], ok: true, stored: { deleted, id, model, op: "forget" }, unit };
}

/** Deletes one saved grade that's wrong, so a model grades that answer again. */
export const sharedGradeForget = defineFixHandler({
  apply: async (tx, { id }) => {
    foundRow(
      await tx
        .delete(tables.sharedGrades)
        .where(eq(tables.sharedGrades.id, id))
        .returning({ id: tables.sharedGrades.id }),
    );
  },
  model,
  named: ({ id }) => id,
  op: "forget",
  proposal: {
    rules: `{ model: "${model}", id, forget: true }. Deletes the grade our AI gave one typed answer, which everyone who types it gets, and can't be undone. The next person who types it is graded again. When the question or its key points caused the wrong grade, fix those instead: that also stops the old grades.`,
    schema: z.strictObject({ forget: z.literal(true), id: idSchema, model: z.literal(model) }),
  },
  resolve: (db, { id }, scope) => resolveForget(db, id, scope),
  revert: async () => refuse("A deleted grade doesn't come back. The answer is graded again."),
  stored: forgetStored,
  table: "shared_grades",
  targets: ({ id }) => [{ id, model, part: "forgotten" }],
  toProposed: ({ id }) => ({ forget: true as const, id, model }),
});
