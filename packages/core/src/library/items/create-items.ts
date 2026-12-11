import { type GeneratedItem, type ItemFormat } from "@zoonk/ai/tasks/items/item-schemas";
import { type Item } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { type ImageAnalytics } from "../media/_utils/draw-library-image";
import { drawItemImage, getItemImageRequest, loadItemImageScope } from "../media/item-images";
import { type DataTables, toTableSourceVersion } from "../quality/_utils/table-cells";
import { type SourceVersion, reconcileItemReviewFlags } from "../sources/content-review-flags";
import { type KeyCheckedItem, type KeyedFormat } from "./check-item-keys";
import { type CheckedItem, toCheckedItem } from "./item-checks";
import { type ItemAnswerFormat, toStoredItem } from "./item-content";
import { drawItemVisual } from "./item-visuals";

export type RejectedItem = { index: number; problems: string[] };

/** A format whose key a blind solve can check takes only the items `checkItemKeys` kept. */
type ItemsToStore =
  | { format: Exclude<ItemFormat, KeyedFormat>; items: readonly GeneratedItem[] }
  | { format: ItemFormat; items: readonly KeyCheckedItem[] };

type ItemRows = {
  answerFormat: ItemAnswerFormat;
  examBlueprintId: string | null;
  field: string | null;
  mockOnly: boolean;
  format: ItemFormat;
  language: string;
  provenance: LibraryProvenance;
  skillId: string;
  source: SourceVersion | null;
  sourceCitation: string | null;
};

const PICTURE_FAILED = "Its picture couldn't be drawn, so the question can't be asked.";

type StoredEntry = CheckedItem & { mediaAssetId: string | null; tableSource: SourceVersion | null };

async function reconcileItemSources(
  transaction: Parameters<Parameters<typeof writePlanInputs>[0]>[0],
  stored: readonly { id: string; source: SourceVersion | null }[],
) {
  const bySource = Map.groupBy(
    stored.filter((entry) => entry.source !== null),
    (entry) => `${entry.source?.sourceId}:${entry.source?.contentHash}`,
  );

  await Promise.all(
    [...bySource.values()].flatMap((group) => {
      const source = group[0]?.source;
      const itemIds = group.map((entry) => entry.id);

      return source ? [reconcileItemReviewFlags(transaction, { itemIds, source })] : [];
    }),
  );
}

async function storeBatch({
  entries,
  pictured,
  rows,
}: {
  entries: readonly StoredEntry[];
  pictured: boolean;
  rows: ItemRows;
}): Promise<Item[]> {
  const { answerFormat, format, provenance, skillId, source, ...shared } = rows;

  return writePlanInputs(async (transaction) => {
    const existing = await transaction.item.findMany({
      orderBy: { id: "asc" },
      where: {
        format,
        mediaAssetId: pictured ? { not: null } : null,
        runId: provenance.runId,
        skillId,
        ...(format === "multipleChoice"
          ? { content: { equals: answerFormat.select ?? 1, path: ["select"] } }
          : {}),
      },
    });

    if (existing.length > 0 || entries.length === 0) {
      return existing;
    }

    await lockPlanSourceWrite(transaction, {
      blueprintIds: shared.examBlueprintId ? [shared.examBlueprintId] : [],
      skillIds: [skillId],
    });

    // A drill cites its law; other questions are flagged by the table they draw, or else the
    // guideline they were written from.
    const sources = entries.map((entry) =>
      shared.sourceCitation ? source : (entry.tableSource ?? source),
    );

    const created = await transaction.item.createManyAndReturn({
      data: entries.map(({ item, mediaAssetId }, index) => ({
        ...toStoredItem(item, { ...answerFormat, citesSource: shared.sourceCitation !== null }),
        ...shared,
        mediaAssetId,
        skillId,
        sourceHash: sources[index]?.contentHash ?? null,
        sourceId: sources[index]?.sourceId ?? null,
        ...toProvenanceData(provenance),
      })),
    });

    await reconcileItemSources(
      transaction,
      created.map((item, index) => ({ id: item.id, source: sources[index] ?? null })),
    );

    await scheduleFreshnessChecks({
      db: transaction,
      targets: [...new Set(sources.flatMap((entry) => entry?.sourceId ?? []))].map((sourceId) => ({
        kind: "source" as const,
        sourceId,
      })),
    });

    return created;
  });
}

async function drawPictures({
  analytics,
  entries,
  language,
  skillId,
}: {
  analytics?: ImageAnalytics;
  entries: readonly (CheckedItem & { tableSource: SourceVersion | null })[];
  language: string;
  skillId: string;
}) {
  if (entries.length === 0) {
    return { drawn: [], failed: [], unchecked: [] };
  }

  const scope = await loadItemImageScope(skillId);

  const results = await Promise.all(
    entries.map(async (entry) => {
      const picture = await drawItemImage({ analytics, item: entry.item, language, scope });
      return { ...entry, mediaAssetId: picture?.assetId ?? null, picture };
    }),
  );

  return {
    drawn: results.filter((entry) => entry.mediaAssetId !== null),
    failed: results
      .filter((entry) => entry.mediaAssetId === null)
      .map(({ index }) => ({ index, problems: [PICTURE_FAILED] })),
    unchecked: results.flatMap((entry) => (entry.picture?.drawn ? [entry.picture.assetId] : [])),
  };
}

/** Internal workflow bridge for shared content; callers must start background checks for returned `unchecked` pictures. */
export async function createItems({
  analytics,
  entry,
  examBlueprintId = null,
  field = null,
  mockOnly = false,
  format,
  items,
  language,
  optionCount = null,
  provenance,
  select,
  skillId,
  source = null,
  sourceCitation = null,
  optionLanguage = null,
  tables = [],
}: ItemAnswerFormat &
  ItemsToStore & {
    analytics?: ImageAnalytics;
    examBlueprintId?: string | null;
    field?: string | null;
    mockOnly?: boolean;
    language: string;
    optionCount?: number | null;
    provenance: LibraryProvenance;
    skillId: string;
    source?: SourceVersion | null;
    sourceCitation?: string | null;
    /** A language goal's options are in the practiced language, so their numbers are read its way. */
    optionLanguage?: string | null;
    tables?: DataTables;
  }): Promise<{ created: Item[]; rejected: RejectedItem[]; unchecked: string[] }> {
  const answerFormat = { entry, select };

  const checked = items.map((written, index) => {
    const drawn = drawItemVisual({ item: written, tables });

    const item = toCheckedItem({
      answerFormat,
      format,
      index,
      item: drawn.item,
      language,
      optionCount,
      optionLanguage,
    });

    return {
      ...item,
      problems: [...drawn.problems, ...item.problems],
      tableSource: drawn.table ? toTableSourceVersion(drawn.table) : null,
    };
  });

  const passing = checked.filter((checkedItem) => checkedItem.problems.length === 0);

  const rows = {
    answerFormat,
    examBlueprintId,
    field,
    format,
    language,
    mockOnly,
    provenance,
    skillId,
    source,
    sourceCitation,
  };

  const [plain, pictures] = await Promise.all([
    storeBatch({
      entries: passing
        .filter((checkedItem) => !getItemImageRequest(checkedItem.item))
        .map((checkedItem) => ({ ...checkedItem, mediaAssetId: null })),
      pictured: false,
      rows,
    }),
    drawPictures({
      analytics,
      entries: passing.filter((checkedItem) => getItemImageRequest(checkedItem.item)),
      language,
      skillId,
    }),
  ]);

  const pictured = await storeBatch({ entries: pictures.drawn, pictured: true, rows });

  return {
    created: [...plain, ...pictured],
    rejected: [
      ...checked
        .filter((checkedItem) => checkedItem.problems.length > 0)
        .map(({ index, problems }) => ({ index, problems })),
      ...pictures.failed,
    ],
    unchecked: pictures.unchecked,
  };
}
