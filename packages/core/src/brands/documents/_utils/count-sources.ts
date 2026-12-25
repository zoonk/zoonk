import { db, eq, tables } from "@zoonk/db";

/** How many pages were read from a document, as an extra of a query that reads it. */
export function countSources({ id }: Pick<typeof tables.brandDocuments, "id">) {
  return db.$count(tables.brandDocumentSources, eq(tables.brandDocumentSources.documentId, id));
}
