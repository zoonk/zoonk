import "server-only";
import {
  type BrandDocument,
  type Filter,
  type TransactionClient,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  MAX_SOURCE_UPLOAD_BYTES,
  SOURCE_UPLOAD_CONTENT_TYPES,
} from "../../library/sources/source-limits";
import { type PrivateUpload, createPrivateUpload } from "../_utils/private-upload";
import { discardUnreadFile } from "./document-file";
import { NOTHING_UNREAD } from "./document-reading";

/** For a caller that checked who asks: a place in the company's folder for one file, open for a quarter of an hour. */
export function openUploadPlace({
  fileName,
  organizationId,
}: {
  fileName: string;
  organizationId: string;
}): Promise<PrivateUpload> {
  return createPrivateUpload({
    contentTypes: SOURCE_UPLOAD_CONTENT_TYPES,
    maxBytes: MAX_SOURCE_UPLOAD_BYTES,
    pathname: getSourceUploadPathname({ fileName, userId: organizationId }),
  });
}

/** The file that waits to replace the document's, unless a run is reading it, which deletes it itself. */
async function lockWaitingFile(
  tx: TransactionClient,
  { documentId, organizationId }: { documentId: string; organizationId: string },
): Promise<string | null> {
  await tx.execute(sql`
    SELECT id FROM brand_documents
    WHERE id = ${documentId}::uuid AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `);

  const document = await tx.query.brandDocuments.findFirst({
    columns: { replacementUrl: true },
    where: { id: documentId, organizationId, runId: { isNull: true } },
  });

  return document?.replacementUrl ?? null;
}

/**
 * Keeps a file the company sent as a document of its own, or in the place of `replaces` once it's read whole, and
 * owes its reading. `passedOver` is a newer file nobody read, which `dropPassedOver` deletes after the write.
 */
export async function registerDocumentFile(
  tx: TransactionClient,
  {
    file: { fileName, pathname, replaces },
    organizationId,
    use,
    userId,
  }: {
    file: { fileName: string; pathname: string; replaces?: string };
    organizationId: string;
    use: Pick<BrandDocument, "audience" | "topic">;
    userId: string;
  },
): Promise<{ documentId: string | null; passedOver: string | null }> {
  const passedOver = replaces
    ? await lockWaitingFile(tx, { documentId: replaces, organizationId })
    : null;

  if (replaces) {
    const count =
      (
        await tx
          .update(tables.brandDocuments)
          .set({
            ...NOTHING_UNREAD,
            problem: null,
            replacementTitle: fileName,
            replacementUrl: pathname,
            runId: null,
            state: "owed",
          })
          .where(
            matching.brandDocuments({
              archivedAt: { isNull: true },
              id: replaces,
              organizationId,
              origin: "upload",
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return { documentId: null, passedOver: null };
    }
  }

  const { id: documentId } = replaces
    ? { id: replaces }
    : foundRow(
        await tx
          .insert(tables.brandDocuments)
          .values({ ...use, organizationId, origin: "upload", title: fileName, url: pathname })
          .returning(),
      );

  await oweReading(tx, { documentId, userId });
  return { documentId, passedOver };
}

/** Has a document read, by a run of its own. */
export function oweReading(
  tx: TransactionClient,
  { userId, ...input }: { documentId: string; skipUnread?: boolean; userId: string },
): Promise<void> {
  return oweFollowUps({ db: tx, followUps: [{ input, kind: "readBrandDocument" }], userId });
}

export async function dropPassedOver(file: {
  documentId: string;
  pathname: string;
}): Promise<void> {
  const { error } = await safeAsync(() => discardUnreadFile(file));

  if (error) {
    reportFailure("A company's private file stayed after a newer one replaced it", { error });
  }
}

type Asked = { documentId: string; organizationId: string; userId: string };

/** Reads an address again now instead of waiting for its week. False when the company has no such address. */
export async function readAgain(
  tx: TransactionClient,
  { documentId, organizationId, userId }: Asked,
): Promise<boolean> {
  const address = {
    archivedAt: { isNull: true },
    id: documentId,
    organizationId,
    origin: { ne: "upload" as const },
  } satisfies Filter<"brandDocuments">;

  const count =
    (
      await tx
        .update(tables.brandDocuments)
        .set({ state: "owed" })
        .where(matching.brandDocuments({ ...address, state: { in: ["failed", "ready"] } }))
    ).rowCount ?? 0;

  if (count > 0) {
    await oweReading(tx, { documentId, userId });
  }

  return (await tx.$count(tables.brandDocuments, matching.brandDocuments(address))) > 0;
}

/** Uses a file without the pages that couldn't be read, which a person decides knowing which they are. */
export async function skipUnread(
  tx: TransactionClient,
  { documentId, organizationId, userId }: Asked,
): Promise<boolean> {
  const { rowCount } = await tx
    .update(tables.brandDocuments)
    .set({ state: "owed" })
    .where(
      matching.brandDocuments({
        RAW: (row) => sql`cardinality(${row.unreadPages}) > 0`,
        archivedAt: { isNull: true },
        id: documentId,
        organizationId,
        state: "failed",
      }),
    );

  const isOwed = (rowCount ?? 0) > 0;

  if (isOwed) {
    await oweReading(tx, { documentId, skipUnread: true, userId });
  }

  return isOwed;
}
