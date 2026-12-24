import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

/** A company's id as we write it, from that id or from the address its pages and links carry. */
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
