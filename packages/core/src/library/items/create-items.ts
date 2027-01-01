import { type GeneratedItem, type ItemFormat } from "@zoonk/ai/tasks/items/item-schemas";
import {
  type ContentStage,
  type Item,
  type TransactionClient,
  db,
  jsonAt,
  tables,
} from "@zoonk/db";
import { type ContentOwner, LIBRARY_OWNER } from "../_utils/content-organization";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import {
  type ImageAnalytics,
  type LibraryPicture,
  drawLibraryImage,
} from "../media/_utils/draw-library-image";
import { getItemImageRequest, loadItemImageScope, planItemImage } from "../media/item-images";
import { type DataTables, toTableSourceVersion } from "../quality/_utils/table-cells";
import { type SourceVersion, reconcileItemReviewFlags } from "../sources/content-review-flags";
import { type KeyCheckedItem, type KeyedFormat } from "./check-item-keys";
import { type CheckedItem, toCheckedItem } from "./item-checks";
import { type ItemAnswerFormat, toStoredItem } from "./item-content";
import { drawItemVisual } from "./item-visuals";

type RejectedItem = { index: number; problems: string[] };

/** A format whose key a blind solve can check takes only the items `checkItemKeys` kept. */
type ItemsToStore =
  | { format: Exclude<ItemFormat, KeyedFormat>; items: readonly GeneratedItem[] }
  | { format: ItemFormat; items: readonly KeyCheckedItem[] };

type ItemRows = {
  answerFormat: ItemAnswerFormat;
  contentOwner: ContentOwner;
  examBlueprintId: string | null;
  field: string | null;
  heldFor: Item["heldFor"];
  format: ItemFormat;
  language: string;
  provenance: LibraryProvenance;
  skillId: string;
  source: SourceVersion | null;
  sourceCitation: string | null;
  stage: ContentStage | null;
};

const PICTURE_FAILED = "Its picture couldn't be drawn, so the question can't be asked.";

type StoredEntry = CheckedItem & { mediaAssetId: string | null; tableSource: SourceVersion | null };

async function reconcileItemSources(
  transaction: TransactionClient,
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
  const { answerFormat, contentOwner, format, provenance, skillId, source, ...shared } = rows;

  return db.transaction(async (transaction) => {
    const existing = await transaction.query.items.findMany({
      orderBy: { id: "asc" },
      where: {
        format,
        mediaAssetId: pictured ? { isNotNull: true } : { isNull: true },
        runId: provenance.runId,
        skillId,
        ...(format === "multipleChoice"
          ? { RAW: (row) => jsonAt(row.content, ["select"]).eq(answerFormat.select ?? 1) }
          : {}),
      },
    });

    if (existing.length > 0 || entries.length === 0) {
      return existing;
    }

    const sources = entries.map((entry) =>
      shared.sourceCitation ? source : (entry.tableSource ?? source),
    );

    await scheduleFreshnessChecks({
      db: transaction,
      targets: [...new Set(sources.flatMap((entry) => entry?.sourceId ?? []))].map((sourceId) => ({
        kind: "source" as const,
        sourceId,
      })),
    });

    const created = await transaction
      .insert(tables.items)
      .values(
        entries.map(({ item, mediaAssetId }, index) => ({
          ...toStoredItem(item, { ...answerFormat, citesSource: shared.sourceCitation !== null }),
          ...shared,
          ...contentOwner,
          mediaAssetId,
          skillId,
          sourceHash: sources[index]?.contentHash ?? null,
          sourceId: sources[index]?.sourceId ?? null,
          ...toProvenanceData(provenance),
        })),
      )
      .returning();

    await reconcileItemSources(
      transaction,
      created.map((item, index) => ({ id: item.id, source: sources[index] ?? null })),
    );

    return created;
  });
}

export async function storePlainItems({
  analytics,
  contentOwner = LIBRARY_OWNER,
  entry: entryMode,
  examBlueprintId = null,
  field = null,
  heldFor = null,
  format,
  items,
  language,
  optionCount = null,
  provenance,
  select,
  skillId,
  source = null,
  sourceCitation = null,
  stage = null,
  optionLanguage = null,
  tables: dataTables = [],
}: ItemAnswerFormat &
  ItemsToStore & {
    analytics?: ImageAnalytics;
    /** Whose course teaches the skill, which alone asks them. An exam's are the library's. */
    contentOwner?: ContentOwner;
    examBlueprintId?: string | null;
    field?: string | null;
    heldFor?: "mock" | "test" | null;
    language: string;
    optionCount?: number | null;
    provenance: LibraryProvenance;
    skillId: string;
    source?: SourceVersion | null;
    sourceCitation?: string | null;
    /** The age of a school's students they're for. */
    stage?: ContentStage | null;
    /** A language goal's options are in the practiced language, so their numbers are read its way. */
    optionLanguage?: string | null;
    tables?: DataTables;
  }) {
  const answerFormat = { entry: entryMode, select };

  const checked = items.map((written, index) => {
    const drawn = drawItemVisual({ item: written, tables: dataTables });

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
    contentOwner,
    examBlueprintId,
    field,
    format,
    heldFor,
    language,
    provenance,
    skillId,
    source,
    sourceCitation,
    stage,
  };

  const entries = passing.filter((entry) => getItemImageRequest(entry.item));

  const plain = passing
    .filter((item) => !getItemImageRequest(item.item))
    .map((item) => ({ ...item, mediaAssetId: null }));

  const [created, scope] = await Promise.all([
    storeBatch({ entries: plain, pictured: false, rows }),
    entries.length > 0 ? loadItemImageScope(skillId) : Promise.resolve(null),
  ]);

  const requests = scope
    ? entries.map(({ item }) => planItemImage({ analytics, item, language, scope }))
    : [];

  const rejected = checked
    .filter((entry) => entry.problems.length > 0)
    .map(({ index, problems }) => ({ index, problems }));

  return { created, plan: { entries, rows }, rejected, requests };
}

/** Callers start background checks for newly drawn pictures. */
export async function storePicturedItems({
  plan: { entries, rows },
  pictures,
}: {
  plan: Awaited<ReturnType<typeof storePlainItems>>["plan"];
  pictures: (LibraryPicture | null)[];
}): Promise<{ created: Item[]; rejected: RejectedItem[]; unchecked: string[] }> {
  const results = entries.map((entry, index) => ({
    ...entry,
    mediaAssetId: pictures[index]?.assetId ?? null,
  }));

  const illustrated = await storeBatch({
    entries: results.filter((entry) => entry.mediaAssetId !== null),
    pictured: true,
    rows,
  });

  const failed = results
    .filter((entry) => entry.mediaAssetId === null)
    .map(({ index }) => ({ index, problems: [PICTURE_FAILED] }));

  return {
    created: illustrated,
    rejected: failed,
    unchecked: pictures.flatMap((picture) => (picture?.drawn ? [picture.assetId] : [])),
  };
}

export async function createItems(input: Parameters<typeof storePlainItems>[0]) {
  const { created, plan, rejected, requests } = await storePlainItems(input);

  const pictures = await Promise.all(
    requests.map(async (request) => (request ? drawLibraryImage(request) : null)),
  );

  const pictured = await storePicturedItems({ pictures, plan });

  return {
    created: [...created, ...pictured.created],
    rejected: [...rejected, ...pictured.rejected],
    unchecked: pictured.unchecked,
  };
}
