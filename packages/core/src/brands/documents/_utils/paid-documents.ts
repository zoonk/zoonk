import "server-only";
import { type Filter, prisma } from "@zoonk/db";
import { findSubscribedBrands } from "../../sites/subscription";

const MAX_DOCUMENTS = 200;

/** One sweep's share, of companies that pay now: the others' would fill it and never be worked on. */
export async function listPaidDocuments({
  dueFirst = false,
  where,
}: {
  /** Those never read, then the longest due, before the oldest. */
  dueFirst?: boolean;
  where: Filter<"BrandDocument">;
}): Promise<string[]> {
  const owed = prisma.orm.public.BrandDocument.where({ archivedAt: null })
    .where((document) =>
      document.organization.some((company) => company.brandSite.some({ removedAt: null })),
    )
    .where(where);

  const companies = await owed.select("organizationId").distinct("organizationId").all();
  const paying = await findSubscribedBrands(companies.map((company) => company.organizationId));

  const documents = await owed
    .where((document) => document.organizationId.in([...paying]))
    .with(
      (due) => dueFirst && due.orderBy((document) => document.nextReadAt.asc({ nulls: "first" })),
    )
    .orderBy((document) => document.id.asc())
    .limit(MAX_DOCUMENTS)
    .select("id")
    .all();

  return documents.map((document) => document.id);
}
