import "server-only";
import { type TransactionClient } from "@zoonk/db";

/**
 * The company whose bill a new goal would be on, wherever it's started: the goal's own company, but
 * not for a job's plan it chose to leave to the person. Whether it can pay is decided by the claim.
 */
export async function findPayingCompany(
  tx: TransactionClient,
  {
    companyRequest,
    organizationId,
  }: { companyRequest?: { openingId?: string }; organizationId?: string | null },
): Promise<string | undefined> {
  if (!organizationId || !companyRequest?.openingId) {
    return organizationId ?? undefined;
  }

  const site = await tx.query.brandSites.findFirst({
    columns: { paysJobPrep: true },
    where: { organizationId },
  });

  return site?.paysJobPrep ? organizationId : undefined;
}
