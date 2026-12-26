import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

export async function findCompanyId(
  db: TransactionClient,
  company: string,
): Promise<string | null> {
  const address = company.toLowerCase();

  if (isUuid(company)) {
    return address;
  }

  // PostgreSQL refuses to look for one. No page of ours sends it.
  if (address.includes("\u0000")) {
    return null;
  }

  const found = await db.query.teamsCompanies.findFirst({
    columns: { organizationId: true },
    where: { address },
  });

  return found?.organizationId ?? null;
}
