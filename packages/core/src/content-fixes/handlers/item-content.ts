import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type FixScope } from "../_utils/fix-scope";
import { type Json, type Resolution, refuse, toJson } from "../_utils/resolved-change";
import { type ContentFixEffect } from "../contract";
import { loadBankItem } from "./bank-item";
import {
  type FieldChange,
  defineFixHandler,
  fieldChangeSchema,
  idSchema,
  setFieldsSchema,
  toRevertedSet,
  toSetProposal,
} from "./fix-handler";
import { checkItemContent } from "./item-content-rules";
import { findAskingScreen, resolveScreenItemSet } from "./numeric-screen";

export const ITEMS = "items";

type SetStored = { fields: FieldChange[]; id: string; model: "Item"; op: "set" };

export function contentChange({ after, before }: { after: Json; before: unknown }): FieldChange[] {
  return [{ after, before: toJson(before), field: "content" }];
}

export function contentOf(fields: readonly FieldChange[]) {
  const content = fields.find((field) => field.field === "content")?.after;

  if (!isJsonObject(content)) {
    throw new Error("A question fix holds no content object");
  }

  return content;
}

async function resolveItemSet(
  db: TransactionClient,
  { id, set }: { id: string; set: Record<string, Json> },
  scope: FixScope,
): Promise<Resolution<SetStored>> {
  if (!isDeepStrictEqual(Object.keys(set), ["content"])) {
    return refuse("An Item fix sets only content, the whole question as JSON.");
  }

  const screen = await findAskingScreen(db, id);

  if (screen) {
    return resolveScreenItemSet(db, { id, scope, screen, sent: set.content ?? null });
  }

  const loaded = await loadBankItem(db, { id, scope });

  if (!loaded.ok) {
    return loaded;
  }

  const checked = checkItemContent({
    byCompany: scope.kind === "company",
    inPlace: true,
    item: loaded.item,
    sent: set.content ?? null,
  });

  if ("ok" in checked) {
    return checked;
  }

  const explanations = await db.$count(
    tables.answerExplanations,
    matching.answerExplanations({ itemId: id, model: { ne: COMPANY_WRITER } }),
  );

  const effects: ContentFixEffect[] =
    explanations > 0 ? [{ count: explanations, itemId: id, kind: "itemExplanationsDeleted" }] : [];

  return {
    effects,
    ok: true,
    stored: {
      fields: contentChange({ after: checked.after, before: loaded.item.content }),
      id,
      model: "Item",
      op: "set",
    },
    unit: { id, kind: "item" },
  };
}

export const itemSet = defineFixHandler({
  apply: async (tx, stored) => {
    foundRow(
      await tx
        .update(tables.items)
        .set({ content: contentOf(stored.fields) })
        .where(eq(tables.items.id, stored.id))
        .returning({ id: tables.items.id }),
    );

    await tx
      .delete(tables.answerExplanations)
      .where(matching.answerExplanations({ itemId: stored.id, model: { ne: COMPANY_WRITER } }));
  },
  audience: "everyone",
  model: "Item",
  named: ({ id }) => id,
  op: "set",
  proposal: {
    fields: ["content"],
    rules:
      "Changes a multipleChoice or trueFalse practice question's words in place: which answers are right, how many to pick, the options' count and order, its picture and visual stay. Its saved answer explanations are deleted. Any other change is a replace. A numeric question a lesson screen asks changes in place in the same fix as that screen (the screen as the question draws it): its words, or the numbers that decide its answer (math variables, solution, answer, tolerance, otherSolutions), not both.",
    schema: z.strictObject({ id: idSchema, model: z.literal("Item"), set: setFieldsSchema }),
  },
  resolve: resolveItemSet,
  revert: (db, stored, _context, scope) => resolveItemSet(db, toRevertedSet(stored), scope),
  stored: z.object({
    fields: z.array(fieldChangeSchema).min(1),
    id: idSchema,
    model: z.literal("Item"),
    op: z.literal("set"),
  }),
  table: ITEMS,
  targets: ({ id }) => [{ id, model: "Item", part: "content" }],
  toProposed: (stored) => toSetProposal(stored),
});
