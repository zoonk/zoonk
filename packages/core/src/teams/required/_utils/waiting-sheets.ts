import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isSignedOnPaper } from "../../../requirements/certificate-fields";
import { findLawCard } from "../../../requirements/requirements";
import { systemDb } from "../../access/system-db";
import { listWorkNeeds, readOpenWorks } from "../../work/_utils/open-works";
import { readPlacedCompany, toRequirementFacts } from "../law-facts";

/** More than this at once is a company that prints them in lots. */
const MOST = 200;

/**
 * Works of one training that are over but for the sheet signed by hand. It reads what's left of each, which is
 * the person's own, and says only that: whose sheet is awaited.
 */
export async function listWaitingSheets(
  {
    now,
    organizationId,
    personIds,
    trainingId,
  }: { now: Date; organizationId: string; personIds: readonly string[]; trainingId: string },
  tx: TransactionClient = prisma,
): Promise<string[]> {
  const db = systemDb(tx, organizationId);

  const [company, training] = await Promise.all([
    readPlacedCompany(db),
    db.teamsTraining.findFirst({ select: { cardId: true }, where: { id: trainingId } }),
  ]);

  const card = training?.cardId ? findLawCard(training.cardId) : null;

  if (!isSignedOnPaper(card, toRequirementFacts(company))) {
    return [];
  }

  const started = await db.teamsWork.findMany({
    orderBy: { startedOn: "asc" },
    select: { id: true },
    take: MOST,
    where: {
      doneOn: null,
      kind: "training",
      personId: { in: [...personIds] },
      startedOn: { not: null },
      trainingId,
    },
  });

  const works = await readOpenWorks(db, { now, workIds: started.map(({ id }) => id) });

  return works
    .filter((open) => listWorkNeeds(open).every((need) => need === "signedSheet"))
    .map(({ work }) => work.id);
}
