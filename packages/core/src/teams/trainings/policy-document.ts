import "server-only";
import { type TransactionClient, asc, desc } from "@zoonk/db";
import { toMaterialPages } from "../../library/sources/material-pages";
import { systemDb } from "../access/system-db";

const READINGS = ["addDocumentAddress", "addDocumentFile", "readDocumentAgain", "skipUnreadPages"];

/**
 * A document forgets which pages nobody could read once it's read, so its history says it, until a newer file
 * takes its place.
 */
export async function findPartlyRead(
  tx: TransactionClient,
  { documentIds, organizationId }: { documentIds: readonly string[]; organizationId: string },
): Promise<ReadonlySet<string>> {
  const readings = await systemDb(tx, organizationId).query.teamsHistories.findMany({
    columns: { aboutId: true, what: true },
    orderBy: (row) => [asc(row.aboutId), desc(row.createdAt), desc(row.id)],
    where: { aboutId: { in: [...documentIds] }, what: { in: READINGS } },
  });

  return new Set(
    readings.flatMap(({ aboutId, what }, index) =>
      // The last reading of each.
      aboutId && aboutId !== readings[index - 1]?.aboutId && what === "skipUnreadPages"
        ? [aboutId]
        : [],
    ),
  );
}

/**
 * The words are empty while the document is being read or when some page of it couldn't be, since nobody
 * signs a part of something.
 */
export async function readPolicyDocument(
  tx: TransactionClient,
  { documentId, organizationId }: { documentId: string; organizationId: string },
): Promise<{ title: string; words: string } | null> {
  const document = await tx.query.brandDocuments.findFirst({
    where: { archivedAt: { isNull: true }, id: documentId, organizationId },
    with: {
      sources: {
        // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
        orderBy: { source: { createdAt: "asc" }, sourceId: "asc" },
        where: { source: { extractedText: { isNotNull: true }, replacedById: { isNull: true } } },
        with: { source: true },
      },
    },
  });

  if (!document) {
    return null;
  }

  const partly = await findPartlyRead(tx, { documentIds: [documentId], organizationId });

  const pages =
    document.state === "ready" && document.problem === null && !partly.has(documentId)
      ? toMaterialPages(
          document.sources.map(({ source }) => ({ ...source, text: source.extractedText ?? "" })),
        )
      : [];

  return {
    title: document.title,
    words: pages
      .map(({ text }) => text.trim())
      .filter(Boolean)
      .join("\n\n"),
  };
}
