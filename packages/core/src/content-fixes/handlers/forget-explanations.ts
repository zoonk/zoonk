import { type TransactionClient, and, or, sql } from "@zoonk/db";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixScope } from "../_utils/fix-scope";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { questionPartProblem, questionReaders } from "./bank-item";
import { onScreen, screenPartProblem } from "./company-removals";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";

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
  const step = await db.orm.public.Step.where({ id }).with(onScreen).first();

  if (step) {
    return {
      problem: screenPartProblem(step, scope),
      unit: { id: step.lessonId, kind: "lesson" as const },
    };
  }

  const item = await db.orm.public.Item.where({ id }).with(questionReaders).first();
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
    const item =
      unit.kind === "item" ? await tx.orm.public.Item.where({ id }).firstOrThrow() : null;

    await tx.orm.public.AnswerExplanation.where((row) => row.model.neq(COMPANY_WRITER))
      .where((row) =>
        item
          ? or(
              row.itemId.eq(id),
              row.item.some((replaced) =>
                and(
                  replaced.retiredAt.isNotNull(),
                  replaced.organizationId.eq(item.organizationId),
                  replaced.skillId.eq(item.skillId),
                ),
              ),
            )
          : or(
              row.stepId.eq(id),
              row.step.some((replaced) =>
                and(replaced.retiredAt.isNotNull(), replaced.lessonId.eq(unit.id)),
              ),
            ),
      )
      .deleteAndCount();
  },
  audience: "company",
  lockIds: () => [],
  model,
  op: "forget",
  proposal: {
    rules: `{ model: "${model}", id: <a screen or a practice question>, forget: true }. Deletes every explanation Zoonk's AI wrote there for answers people typed (hiddenExplanations), and can't be undone. The next person who types one of them and asks why gets a new one, on the company's bill.`,
    schema: z
      .strictObject({ forget: z.literal(true), id: idSchema, model: z.literal(model) })
      .transform(({ id }) => ({ id: idSchema.parse(id) })),
  },
  resolve: (db, { id }, scope) => resolveForget(db, id, scope),
  revert: async () => refuse("Explanations written for what people typed don't come back."),
  stored: forgetStored,
  table: sql`answer_explanations`,
  targets: ({ id }) => [{ id, model, part: "forgotten" }],
  toProposed: ({ id }) => ({ id }),
});
