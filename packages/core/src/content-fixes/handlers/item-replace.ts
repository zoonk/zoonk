import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import { toOriginId } from "../_utils/origin-id";
import { type Json, PRIVATE_CONTENT, type Resolution, refuse } from "../_utils/resolved-change";
import { isPrivateQuestion, loadBankItem } from "./bank-item";
import {
  type FieldChange,
  type FixTarget,
  defineFixHandler,
  fieldChangeSchema,
  idSchema,
} from "./fix-handler";
import { ITEMS, contentChange, contentOf } from "./item-content";
import { checkItemContent } from "./item-content-rules";
import { newRowId } from "./new-row-ids";
import {
  type ChangedAnswers,
  changedAnswersSchema,
  moveCompanyAnswers,
  newAnswersSchema,
  resolveAnswers,
  revertAnswers,
} from "./question-answers";

const contentSchema = z
  .strictObject({ answers: newAnswersSchema.optional(), content: z.json() })
  .meta({ description: "The question's whole content, as its format stores it" });

type Answers = z.infer<typeof newAnswersSchema>;

type ReplaceStored = {
  fields: FieldChange[];
  id: string;
  model: "Item";
  answers?: ChangedAnswers;
  op: "replace";
  replacementId: string;
};

async function replacementProblem(
  db: TransactionClient,
  replacementId: string | undefined,
): Promise<string | null> {
  const taken = replacementId
    ? await db.$count(tables.items, eq(tables.items.id, replacementId))
    : 0;

  return taken > 0 ? `Item ${replacementId ?? ""} already replaced this question.` : null;
}

/**
 * The replacement's id is chosen when the fix is proposed, so approving prepares the same change
 * again and can tell whether anything moved.
 */
async function resolveItemReplace(
  db: TransactionClient,
  {
    id,
    replace,
    replacementId,
  }: { id: string; replace: { answers?: Answers; content: Json }; replacementId?: string },
  scope: FixScope,
): Promise<Resolution<ReplaceStored>> {
  const { answers } = replace;

  if (answers && !(scope.kind === "company" && scope.byHand)) {
    return refuse("replace.answers: change what people read with a change of its own.");
  }

  const loaded = await loadBankItem(db, { id, scope });

  if (!loaded.ok) {
    return loaded;
  }

  const checked = checkItemContent({
    byCompany: scope.kind === "company",
    inPlace: false,
    item: loaded.item,
    sent: replace.content,
  });

  if ("ok" in checked) {
    return checked;
  }

  const taken = await replacementProblem(db, replacementId);

  if (taken) {
    return refuse(taken);
  }

  const newId = replacementId ?? (await newRowId(db));

  return {
    effects: [{ itemId: id, kind: "itemReplaced", replacementId: newId }],
    ok: true,
    stored: {
      ...(await resolveAnswers(db, { answers: answers ?? [], itemId: id })),
      fields: contentChange({ after: checked.after, before: loaded.item.content }),
      id,
      model: "Item",
      op: "replace",
      replacementId: newId,
    },
    unit: { id, kind: "item" },
  };
}

type RestoreStored = {
  answers?: ChangedAnswers;
  id: string;
  model: "Item";
  op: "restore";
  retires: string;
};

/**
 * Undoes a replacement: the original goes back to practice and its replacement leaves it, only
 * while the replacement is still the question practice asks. What the company wrote on the
 * replacement since goes back with it.
 */
async function resolveItemRestore(
  db: TransactionClient,
  { answers, id, retires }: { answers: Answers; id: string; retires: string },
  scope: FixScope,
): Promise<Resolution<RestoreStored>> {
  const items = await db.query.items.findMany({
    columns: { id: true, retiredAt: true, teamOnly: true },
    where: { id: { in: [id, retires] } },
    with: { skill: { columns: { ownerId: true, visibility: true } } },
  });

  const original = items.find((item) => item.id === id);
  const replacement = items.find((item) => item.id === retires);

  if (!original || !replacement) {
    return refuse(`No Item with id ${original ? retires : id}.`);
  }

  if (isPrivateQuestion(scope, original)) {
    return refuse(PRIVATE_CONTENT);
  }

  if (!original.retiredAt) {
    return refuse(`Item ${id} is already back in practice.`);
  }

  if (replacement.retiredAt) {
    return refuse(`Item ${retires} left practice since; another correction replaced it.`);
  }

  return {
    effects: [
      { itemId: id, kind: "itemRestored" },
      { itemId: retires, kind: "itemRetired" },
    ],
    ok: true,
    stored: {
      ...(await resolveAnswers(db, { answers, itemId: retires })),
      id,
      model: "Item",
      op: "restore",
      retires,
    },
    unit: { id, kind: "item" },
  };
}

/** Asks `id` again instead of `retires`, without the answers the change that asked it wrote. */
async function takeBack(
  db: TransactionClient,
  { answers, id, retires }: { answers?: ChangedAnswers; id: string; retires: string },
  scope: FixScope,
): Promise<Resolution<RestoreStored>> {
  const reverted = await revertAnswers(db, { answers, itemId: retires });
  return resolveItemRestore(db, { answers: reverted, id, retires }, scope);
}

function toNewAnswers(answers: ChangedAnswers = []): Answers {
  return answers.map(({ after, answer }) => ({ after, answer }));
}

function itemTargets(ids: readonly string[]): FixTarget[] {
  return ids.flatMap((id) => [
    { id, model: "Item", part: "content" },
    { id, model: "Item", part: "retired" },
  ]);
}

export const itemReplace = defineFixHandler({
  apply: async (tx, stored, context) => {
    const { fixId, now } = context;
    const original = foundRow(await tx.query.items.findFirst({ where: { id: stored.id } }));

    await tx
      .insert(tables.items)
      .values({
        content: contentOf(stored.fields),
        difficulty: original.difficulty,
        examBlueprintId: original.examBlueprintId,
        field: original.field,
        format: original.format,
        generatedAt: now,
        id: stored.replacementId,
        language: original.language,
        mediaAssetId: original.mediaAssetId,
        model: "content-fix",
        organizationId: original.organizationId,
        originId: toOriginId(original),
        promptVersion: "content-fix",
        runId: fixId,
        skillId: original.skillId,
        sourceCitation: original.sourceCitation,
        sourceHash: original.sourceHash,
        sourceId: original.sourceId,
        teamOnly: original.teamOnly,
      });

    foundRow(
      await tx
        .update(tables.items)
        .set({ retiredAt: now })
        .where(eq(tables.items.id, stored.id))
        .returning({ id: tables.items.id }),
    );

    await moveCompanyAnswers(tx, {
      answers: stored.answers,
      context,
      from: original,
      to: stored.replacementId,
    });
  },
  audience: "everyone",
  model: "Item",
  named: ({ id }: { id: string }) => id,
  op: "replace",
  planRoots: ({ id }) => ({ itemIds: [id] }),
  proposal: {
    fields: ["content"],
    rules:
      "{ model: 'Item', id, replace: { content } } retires a practice question and asks a corrected copy with the same format, skill and picture: for a new right answer, or for any question graded by its words (typed, spoken, essay, numeric…). Sessions that already hold the old one keep grading it, its history stays with it, and its mistakes no longer replay.",
    schema: z.strictObject({ id: idSchema, model: z.literal("Item"), replace: contentSchema }),
  },
  resolve: (
    db,
    proposed: { id: string; replace: { answers?: Answers; content: Json }; replacementId?: string },
    scope,
  ) => resolveItemReplace(db, proposed, scope),
  revert: (db, { answers, id, replacementId: retires }, _context, scope) =>
    takeBack(db, { answers, id, retires }, scope),
  stored: z.object({
    answers: changedAnswersSchema.optional(),
    fields: z.array(fieldChangeSchema).min(1),
    id: idSchema,
    model: z.literal("Item"),
    op: z.literal("replace"),
    replacementId: idSchema,
  }),
  table: ITEMS,
  targets: ({ id, replacementId }) => [
    { id, model: "Item", part: "retired" },
    ...itemTargets([replacementId]),
  ],
  toProposed: ({ answers, fields, id, replacementId }) => ({
    id,
    replace: { content: contentOf(fields), ...(answers && { answers: toNewAnswers(answers) }) },
    replacementId,
  }),
});

export const itemRestore = defineFixHandler({
  apply: async (tx, { answers, id, retires }, context) => {
    foundRow(
      await tx
        .update(tables.items)
        .set({ retiredAt: null })
        .where(eq(tables.items.id, id))
        .returning({ id: tables.items.id }),
    );

    const from = foundRow(
      await tx
        .update(tables.items)
        .set({ retiredAt: context.now })
        .where(eq(tables.items.id, retires))
        .returning(),
    );

    await moveCompanyAnswers(tx, { answers, context, from, to: id });
  },
  audience: "everyone",
  lockIds: ({ id, retires }) => [id, retires],
  model: "Item",
  op: "restore",
  planRoots: ({ id, retires }) => ({ itemIds: [id, retires] }),
  resolve: (db, proposed: { answers: Answers; id: string; retires: string }, scope) =>
    resolveItemRestore(db, proposed, scope),
  revert: (db, { answers, id: retires, retires: id }, _context, scope) =>
    takeBack(db, { answers, id, retires }, scope),
  stored: z.object({
    answers: changedAnswersSchema.optional(),
    id: idSchema,
    model: z.literal("Item"),
    op: z.literal("restore"),
    retires: idSchema,
  }),
  table: ITEMS,
  targets: ({ id, retires }) => itemTargets([id, retires]),
  toProposed: ({ answers, id, retires }) => ({ answers: toNewAnswers(answers), id, retires }),
});
