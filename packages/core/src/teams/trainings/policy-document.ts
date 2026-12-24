import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { toMaterialPages } from "../../library/sources/material-pages";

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

  const pages =
    document.state === "ready" && document.problem === null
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
