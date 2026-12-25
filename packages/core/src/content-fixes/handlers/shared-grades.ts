import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import { type Resolution, refuse, toJson } from "../_utils/resolved-change";
import { QUESTION_READERS, questionPartProblem } from "./bank-item";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";
import { ON_SCREEN, screenPartProblem } from "./screen-part";

const model = "SharedGrade" as const;

const forgetStored = z.object({
  fields: z.array(fieldChangeSchema).min(1),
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

  if (!row) {
    return refuse(`No SharedGrade with id ${id}.`);
  }

  const problem = row.step
    ? screenPartProblem(row.step, scope)
    : row.item && questionPartProblem(scope, row.item);

  if (problem) {
    return refuse(problem);
  }

  const unit = row.step
    ? { id: row.step.lessonId, kind: "lesson" as const }
    : { id: foundRow(row.itemId), kind: "item" as const };

  const fields = [
    { after: null, before: row.answer, field: "answer" },
    { after: null, before: toJson(row.grade), field: "grade" },
  ];

  return { effects: [], ok: true, stored: { fields, id, model, op: "forget" }, unit };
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
