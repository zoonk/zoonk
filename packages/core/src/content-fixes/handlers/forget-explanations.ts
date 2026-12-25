import { type Filter, type TransactionClient, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixScope } from "../_utils/fix-scope";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { QUESTION_READERS, questionPartProblem } from "./bank-item";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";
import { ON_SCREEN, screenPartProblem } from "./screen-part";

const model = "AnswerExplanation" as const;

const forgetStored = z.object({
  /** Says that something goes and nothing else: what people typed isn't the company's to read. */
  fields: z.array(fieldChangeSchema),
  id: idSchema,
  model: z.literal(model),
  op: z.literal("forget"),
  unit: z.object({ id: idSchema, kind: z.enum(["item", "lesson"]) }),
});

async function findPlace(db: TransactionClient, id: string, scope: FixScope) {
  const step = await db.query.steps.findFirst({ ...ON_SCREEN, where: { id } });

  if (step) {
    return {
      problem: screenPartProblem(step, scope),
      unit: { id: step.lessonId, kind: "lesson" as const },
    };
  }

  const item = await db.query.items.findFirst({ ...QUESTION_READERS, where: { id } });
  return item && { problem: questionPartProblem(scope, item), unit: { id, kind: "item" as const } };
}

async function resolveForget(
  db: TransactionClient,
  id: string,
  scope: FixScope,
): Promise<Resolution<z.infer<typeof forgetStored>>> {
  const place = await findPlace(db, id, scope);

  if (!place || place.problem) {
    return refuse(place?.problem ?? "Name a screen or a practice question.");
  }

  const { unit } = place;
  const fields = [{ after: null, before: {}, field: "explanation" }];
  return { effects: [], ok: true, stored: { fields, id, model, op: "forget", unit }, unit };
}

/**
 * Deletes what our AI explained for answers people typed, on one screen or practice question and on
 * what they replaced, which an undo can bring back.
 */
export const explanationsForget = defineFixHandler({
  apply: async (tx, { id, unit }) => {
    const replaced = { retiredAt: { isNotNull: true } } satisfies Filter<"items">;

    const item =
      unit.kind === "item" ? foundRow(await tx.query.items.findFirst({ where: { id } })) : null;

    const place = item
      ? [
          { itemId: id },
          {
            item: {
              ...replaced,
              organizationId: sameAs(item.organizationId),
              skillId: item.skillId,
            },
          },
        ]
      : [{ stepId: id }, { step: { ...replaced, lessonId: unit.id } }];

    await tx
      .delete(tables.answerExplanations)
      .where(matching.answerExplanations({ OR: place, model: { ne: COMPANY_WRITER } }));

    await tx.delete(tables.sharedGrades).where(matching.sharedGrades({ OR: place }));
  },
  audience: "company",
  lockIds: () => [],
  model,
  op: "forget",
  proposal: {
    rules: `{ model: "${model}", id: <a screen or a practice question>, forget: true }. Deletes every explanation Zoonk's AI wrote there for answers people typed (hiddenExplanations) and every grade it saved for one, and can't be undone. The next person who types one of them gets a new grade, and a new explanation if they ask why, on the company's bill.`,
    schema: z
      .strictObject({ forget: z.literal(true), id: idSchema, model: z.literal(model) })
      .transform(({ id }) => ({ id: idSchema.parse(id) })),
  },
  resolve: (db, { id }, scope) => resolveForget(db, id, scope),
  revert: async () => refuse("Explanations written for what people typed don't come back."),
  stored: forgetStored,
  table: "answer_explanations",
  targets: ({ id }) => [{ id, model, part: "forgotten" }],
  toProposed: ({ id }) => ({ id }),
});
