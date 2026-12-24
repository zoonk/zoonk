import { type TransactionClient } from "@zoonk/db";
import { everyCompanyDb, systemDb } from "../../teams/access/system-db";
import { lockCompany } from "../../teams/people/_utils/lock-company";

/** The free one, and the ways back into it. */
const FREE_RUNS = 3;

/**
 * One practice is free for a company with no plan, and for each account once, wherever it opens companies. Only
 * its owner can take it. What it costs is ours.
 */
export async function claimFreePractice(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<boolean> {
  // One account asking for two companies at once would break the unique key and with it the whole write.
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
  await lockCompany(tx, organizationId);
  const db = systemDb(tx, organizationId);

  const [company, elsewhere, runs] = await Promise.all([
    db.teamsCompany.findFirst(),
    everyCompanyDb(tx).teamsCompany.findFirst({
      where: { freePracticeById: userId, organizationId: { not: organizationId } },
    }),
    db.practiceRun.count({ where: { channel: { not: "colleague" } } }),
  ]);

  if (company?.freePracticeById) {
    // The run being started is counted too.
    return company.freePracticeById === userId && runs <= FREE_RUNS;
  }

  if (!company || elsewhere) {
    return false;
  }

  await db.teamsCompany.updateMany({ data: { freePracticeById: userId }, where: {} });
  return true;
}
