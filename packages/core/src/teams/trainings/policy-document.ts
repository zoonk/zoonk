import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toMaterialPages } from "../../library/sources/material-pages";
import { systemDb } from "../access/system-db";

/** What starts a reading of a document, by the name its history keeps. */
const READINGS = ["addDocumentAddress", "addDocumentFile", "readDocumentAgain", "skipUnreadPages"];

/**
 * The documents somebody uses without the pages nobody could read. A document forgets which those were once it's
 * read, so its history says it, until a newer file takes its place.
 */
export async function findPartlyRead(
  tx: TransactionClient,
  { documentIds, organizationId }: { documentIds: readonly string[]; organizationId: string },
): Promise<ReadonlySet<string>> {
  const readings = await systemDb(tx, organizationId).teamsHistory.findMany({
    distinct: ["aboutId"],
    orderBy: [{ aboutId: "asc" }, { createdAt: "desc" }, { id: "desc" }],
    select: { aboutId: true, what: true },
    where: { aboutId: { in: [...documentIds] }, what: { in: READINGS } },
  });

  return new Set(
    readings.flatMap(({ aboutId, what }) =>
      aboutId && what === "skipUnreadPages" ? [aboutId] : [],
    ),
  );
}

/**
 * The words of one of the company's own documents, page after page. They're empty while it's being read or when
 * some page of it couldn't be, since nobody signs a part of something.
 */
export async function readPolicyDocument(
  tx: TransactionClient,
  { documentId, organizationId }: { documentId: string; organizationId: string },
): Promise<{ title: string; words: string } | null> {
  const document = await tx.brandDocument.findFirst({
    include: {
      sources: {
        include: { source: true },
        orderBy: { source: { createdAt: "asc" } },
        where: { source: { extractedText: { not: null }, replacedById: null } },
      },
    },
    where: { archivedAt: null, id: documentId, organizationId },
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
