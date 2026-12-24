import "server-only";
import {
  type BrandDocumentOrderByWithRelationInput,
  type BrandDocumentWhereInput,
  prisma,
} from "@zoonk/db";
import { findReadingCompanies } from "./reading-companies";

const MAX_DOCUMENTS = 200;

/** One sweep's share, of companies that pay now: the others' would fill it and never be worked on. */
export async function listPaidDocuments({
  orderBy,
  where,
}: {
  orderBy: BrandDocumentOrderByWithRelationInput[];
  where: BrandDocumentWhereInput;
}): Promise<string[]> {
  const owed = { ...where, archivedAt: null };
  const companies = await prisma.brandDocument.groupBy({ by: ["organizationId"], where: owed });
  const paying = await findReadingCompanies(companies.map((company) => company.organizationId));

  const documents = await prisma.brandDocument.findMany({
    orderBy,
    select: { id: true },
    take: MAX_DOCUMENTS,
    where: { ...owed, organizationId: { in: [...paying] } },
  });

  return documents.map((document) => document.id);
}
