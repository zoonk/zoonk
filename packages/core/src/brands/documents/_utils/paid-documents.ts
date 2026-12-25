import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { findSubscribedBrands } from "../../sites/subscription";

const MAX_DOCUMENTS = 200;

type Query = NonNullable<Parameters<typeof db.query.brandDocuments.findMany>[0]>;

/** One sweep's share, of companies that pay now: the others' would fill it and never be worked on. */
export async function listPaidDocuments({
  orderBy,
  where,
}: {
  orderBy: Query["orderBy"];
  where: Filter<"brandDocuments">;
}): Promise<string[]> {
  const owed = {
    ...where,
    archivedAt: { isNull: true },
    organization: { brandSite: { removedAt: { isNull: true } } },
  } satisfies Filter<"brandDocuments">;

  const companies = await db
    .selectDistinct({ organizationId: tables.brandDocuments.organizationId })
    .from(tables.brandDocuments)
    .where(matching.brandDocuments(owed));

  const paying = await findSubscribedBrands(companies.map((company) => company.organizationId));

  const documents = await db.query.brandDocuments.findMany({
    columns: { id: true },
    limit: MAX_DOCUMENTS,
    orderBy,
    where: { ...owed, organizationId: { in: [...paying] } },
  });

  return documents.map((document) => document.id);
}
