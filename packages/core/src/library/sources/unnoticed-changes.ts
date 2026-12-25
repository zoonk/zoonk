import "server-only";
import { type Filter, type Source, type TransactionClient, foundRow, sql } from "@zoonk/db";
import {
  SOURCE_READ_VERSION,
  type SourceTopic,
  hasOwnFreshnessChecks,
  sourceStructureSchema,
} from "./source-contract";
import { appendTextChange, summarizeTextChange } from "./text-change";

const NOTICE_FAILURES = 3;

export const owesSourceNotice = {
  noticeFailures: { lt: NOTICE_FAILURES },
  unnoticedChangedAt: { isNotNull: true },
} satisfies Filter<"sources">;

type OwedColumns = Pick<
  Source,
  | "contentHash"
  | "noticeFailures"
  | "unnoticedChangedAt"
  | "unnoticedChanges"
  | "unnoticedFromHash"
  | "unnoticedRevision"
>;

export type OwedSourceChange = {
  change: string;
  contentHash: string;
  noticeFailures: number;
  previousHash: string;
  revision: number;
};

/**
 * Call in the transaction that saves `text` as the source's new content, and save what it returns
 * with it. A change already owed keeps its earlier lines, so a page that changes back still flags
 * what was written from the version in between, and a new change gets its notice new attempts.
 */
export async function oweSourceChangeNotice({
  contentHash,
  previousReadingHash,
  scanned,
  sourceId,
  text,
  topic,
  tx,
}: {
  contentHash: string;
  /** `hashPreviousReading` of the bytes `text` was read from, for a source stored by that reader. */
  previousReadingHash: string | null;
  scanned: boolean;
  sourceId: string;
  text: string | null;
  topic: SourceTopic;
  tx: TransactionClient;
}): Promise<Partial<OwedColumns>> {
  if (!hasOwnFreshnessChecks(topic)) {
    return {};
  }

  // Saves of one page at once take turns, so each diffs against the text the one before it saved.
  await tx.execute(sql`SELECT id FROM sources WHERE id = ${sourceId}::uuid FOR NO KEY UPDATE`);

  // Taken once the save holds the row: content written before it read the text this save replaces.
  const changedAt = new Date();

  const stored = foundRow(
    await tx.query.sources.findFirst({
      columns: {
        contentHash: true,
        extractedText: true,
        readVersion: true,
        structure: true,
        unnoticedChanges: true,
        unnoticedFromHash: true,
        unnoticedRevision: true,
      },
      where: { id: sourceId },
    }),
  );

  const isRereading =
    stored.readVersion < SOURCE_READ_VERSION && previousReadingHash === stored.contentHash;

  if (stored.contentHash === contentHash || isRereading) {
    return {};
  }

  const hadScans = sourceStructureSchema.safeParse(stored.structure).data?.visualPages;

  const change =
    summarizeTextChange({ current: text, previous: stored.extractedText }) ??
    (topic === "dataArtifact" ? "The published data table file changed." : null) ??
    (scanned || hadScans ? "The published PDF with scanned pages changed." : null);

  if (!change) {
    return {};
  }

  return {
    noticeFailures: 0,
    unnoticedChangedAt: changedAt,
    unnoticedChanges: stored.unnoticedChanges
      ? appendTextChange({ earlier: stored.unnoticedChanges, later: change })
      : change,
    unnoticedFromHash: stored.unnoticedFromHash ?? stored.contentHash,
    unnoticedRevision: stored.unnoticedRevision + 1,
  };
}

/** Null when nothing is owed, or when the notice failed every time it was tried. */
export function getOwedSourceChange(source: OwedColumns): OwedSourceChange | null {
  const { noticeFailures, unnoticedChangedAt, unnoticedChanges, unnoticedFromHash } = source;

  if (
    !unnoticedChangedAt ||
    !unnoticedChanges ||
    !unnoticedFromHash ||
    noticeFailures >= NOTICE_FAILURES
  ) {
    return null;
  }

  return {
    change: unnoticedChanges,
    contentHash: source.contentHash,
    noticeFailures,
    previousHash: unnoticedFromHash,
    revision: source.unnoticedRevision,
  };
}
