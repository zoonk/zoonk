import "server-only";
import { asc, db } from "@zoonk/db";
import { sourceStructureSchema } from "../../library/sources/source-contract";
import { type SourcePage, orderPages } from "../material/order-pages";

/**
 * The pages of a company's documents, in the order it lists them. Only what's for customers: what a
 * team keeps to itself never reaches a page anyone can open.
 */
export async function loadDocumentPages({
  documentIds,
  organizationId,
}: {
  documentIds: readonly string[];
  organizationId: string;
}): Promise<{ base: string | null; documentId: string; pages: SourcePage[] }[]> {
  const documents = await db.query.brandDocuments.findMany({
    columns: { id: true, origin: true, url: true },
    where: {
      archivedAt: { isNull: true },
      audience: "public",
      id: { in: [...documentIds] },
      organizationId,
    },
    with: {
      sources: {
        columns: {},
        // Pages are read in the order the site's own map has them.
        orderBy: (row) => [asc(row.createdAt), asc(row.sourceId)],
        with: {
          source: {
            columns: { extractedText: true, id: true, structure: true, title: true, url: true },
          },
        },
      },
    },
  });

  const byId = new Map(documents.map((document) => [document.id, document]));

  return documentIds.flatMap((id) => {
    const document = byId.get(id);

    return document
      ? {
          base: document.origin === "site" ? document.url : null,
          documentId: id,
          pages: orderPages(
            document.sources.map(({ source: { extractedText, structure, ...source } }) => ({
              ...source,
              links: sourceStructureSchema.safeParse(structure).data?.links ?? [],
              text: extractedText ?? "",
            })),
          ),
        }
      : [];
  });
}
