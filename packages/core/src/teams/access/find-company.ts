import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

export async function findCompanyId(
  db: Pick<TransactionClient, "teamsCompany">,
  company: string,
): Promise<string | null> {
  const address = company.toLowerCase();

  if (isUuid(company)) {
    return address;
  }

  const found = await db.teamsCompany.findUnique({
    select: { organizationId: true },
    where: { address },
  });

  return found?.organizationId ?? null;
}
