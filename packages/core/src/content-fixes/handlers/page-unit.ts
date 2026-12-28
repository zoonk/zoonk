import { type TransactionClient } from "@zoonk/db";
import { type FixUnit } from "../_utils/resolved-change";

/** What's part of a company's page in every language is in the page's history. */
export async function toPageUnit(db: TransactionClient, organizationId: string): Promise<FixUnit> {
  const page = await db.query.brandPages.findFirst({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { organizationId },
  });

  return page ? { id: page.id, kind: "brandPage" } : { id: organizationId, kind: "organization" };
}
