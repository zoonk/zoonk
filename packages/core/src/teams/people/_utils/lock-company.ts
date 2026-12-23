import "server-only";
import { type TransactionClient } from "@zoonk/db";

/**
 * Held from before a company's people are counted until the write ends, so two people joining at once can't both
 * be its first. Taken before the bill's lock.
 */
export async function lockCompany(tx: TransactionClient, organizationId: string): Promise<void> {
  await tx.$queryRaw`
    SELECT 1 FROM teams_companies WHERE organization_id = ${organizationId}::uuid FOR NO KEY UPDATE`;
}
