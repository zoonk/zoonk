import { type TransactionClient, sql, tables } from "@zoonk/db";
import { matching } from "../../teams/access/matching";
import { everyCompanyDb, systemDb } from "../../teams/access/system-db";

const FREE_RUNS = 3;

/**
 * One practice is free for a company with no plan, and for each account once, wherever it opens companies.
 * Only its owner can take it.
 */
export async function claimFreePractice(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<boolean> {
  // One account asking for two companies at once would break the unique key and with it the whole write.
  await tx.execute(sql`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`);
  const db = systemDb(tx, organizationId);

  const [company, elsewhere, runs] = await Promise.all([
    db.query.teamsCompanies.findFirst(),
    everyCompanyDb(tx).query.teamsCompanies.findFirst({
      where: { freePracticeById: userId, organizationId: { ne: organizationId } },
    }),
    db.$count(tables.practiceRuns, matching.practiceRuns({ channel: { ne: "colleague" } })),
  ]);

  if (company?.freePracticeById) {
    // The run being started is counted too.
    return company.freePracticeById === userId && runs <= FREE_RUNS;
  }

  if (!company || elsewhere) {
    return false;
  }

  const count =
    (
      await db
        .update(tables.teamsCompanies)
        .set({ freePracticeById: userId })
        .where(matching.teamsCompanies({ freePracticeById: { isNull: true } }))
    ).rowCount ?? 0;

  return count > 0;
}
