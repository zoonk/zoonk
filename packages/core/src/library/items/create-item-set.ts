import { type GeneratedItem, type ItemFormat } from "@zoonk/ai/tasks/items/item-schemas";
import { type Item, type ItemSet, type ItemSetKind, and, jsonAt, prisma, toJson } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { type SourceVersion, reconcileItemReviewFlags } from "../sources/content-review-flags";
import { type KeyCheckedItem, type KeyedFormat } from "./check-item-keys";
import { type RejectedItem } from "./create-items";
import { toCheckedItem } from "./item-checks";
import { toStoredItem } from "./item-content";
import { parseItemSetContent } from "./item-set-content";

export type WrittenSetItem = { format: ItemFormat; item: GeneratedItem; skillId: string };

/** A format whose key a blind solve can check takes only the items `checkItemSetKeys` kept. */
type SetItem =
  | { format: Exclude<ItemFormat, KeyedFormat>; item: GeneratedItem; skillId: string }
  | { format: ItemFormat; item: KeyCheckedItem; skillId: string };

export type ItemSetToStore<Question = SetItem> = {
  content: object;
  mockOnly?: boolean;
  examBlueprintId?: string | null;
  items: readonly Question[];
  kind: ItemSetKind;
  language: string;
  minItems?: number;
  optionCount?: number | null;
  provenance: LibraryProvenance;
  /** A language exam's options are in the practiced language, so their numbers are read its way. */
  optionLanguage?: string | null;
  source?: SourceVersion | null;
};

/** Throws if the stimulus does not match its kind's schema; retries of the same run reuse its stored set. */
export async function createItemSet({
  content,
  examBlueprintId = null,
  mockOnly = false,
  items,
  kind,
  language,
  minItems = 1,
  optionCount = null,
  provenance,
  optionLanguage = null,
  source = null,
}: ItemSetToStore): Promise<{
  rejected: RejectedItem[];
  set: (ItemSet & { items: Item[] }) | null;
}> {
  parseItemSetContent({ content, kind });

  const checked = items.map(({ format, item, skillId }, index) => ({
    ...toCheckedItem({
      answerFormat: {},
      format,
      index,
      item,
      language,
      optionCount,
      optionLanguage,
    }),
    skillId,
  }));

  const passing = checked.filter((question) => question.problems.length === 0);

  const rejected = checked.flatMap(({ index, problems }) =>
    problems.length > 0 ? [{ index, problems }] : [],
  );

  if (passing.length === 0 || passing.length < minItems) {
    return { rejected, set: null };
  }

  const shared = { examBlueprintId, language, mockOnly };

  const set = await prisma.transaction(async (transaction) => {
    const existing = await transaction.orm.public.ItemSet.where((row, tools) =>
      and(
        jsonAt(tools, row.content).eq(content),
        row.examBlueprintId.eq(examBlueprintId),
        row.kind.eq(kind),
        row.mockOnly.eq(mockOnly),
        row.runId.eq(provenance.runId),
      ),
    )
      .include("items", (itemsRow) => itemsRow.orderBy((entry) => entry.setPosition.asc()))
      .first();

    if (existing) {
      return existing;
    }

    const stored = await transaction.orm.public.ItemSet.create({
      ...shared,
      content: toJson(content),
      kind,
      ...toProvenanceData(provenance),
    });

    const storedItems = await transaction.orm.public.Item.createAll(
      passing.map(({ item, skillId }, position) => ({
        ...toStoredItem(item, {}),
        ...shared,
        setId: stored.id,
        setPosition: position,
        skillId,
        sourceHash: source?.contentHash ?? null,
        sourceId: source?.sourceId ?? null,
        ...toProvenanceData(provenance),
      })),
    );

    const created = { ...stored, items: storedItems };

    if (source) {
      // A set can be the only thing written from a guideline, so it keeps the guideline checked.
      await scheduleFreshnessChecks({
        db: transaction,
        targets: [{ kind: "source", sourceId: source.sourceId }],
      });

      await reconcileItemReviewFlags(transaction, {
        itemIds: created.items.map((item) => item.id),
        source,
      });
    }

    return created;
  });

  return { rejected, set };
}
