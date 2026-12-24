import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isSignedOnPaper } from "../../../requirements/certificate-fields";
import { findLawCard } from "../../../requirements/requirements";
import { systemDb } from "../../access/system-db";
import { listWorkNeeds, readOpenWorks } from "../../work/_utils/open-works";
import { toRequirementFacts } from "../law-facts";
import { type WhatsLeft, toWhatsLeft } from "./whats-left";

/**
 * What's left for these people of each of these trainings, by work, where there's something to say. It reads how far
 * each of them is, which is their own, so nothing but `toWhatsLeft` leaves here.
 */
export async function readWhatsLeft(
  {
    now,
    organizationId,
    personIds,
    trainingIds,
  }: {
    now: Date;
    organizationId: string;
    personIds: readonly string[];
    trainingIds: readonly string[];
  },
  tx: TransactionClient = prisma,
): Promise<ReadonlyMap<string, WhatsLeft>> {
  const db = systemDb(tx, organizationId);

  const [company, trainings] = await Promise.all([
    db.teamsCompany.findFirstOrThrow(),
    db.teamsTraining.findMany({
      select: { cardId: true, id: true, policyHash: true },
      where: { id: { in: [...trainingIds] } },
    }),
  ]);

  const facts = toRequirementFacts(company);

  const signed = trainings.filter(
    ({ cardId, policyHash }) =>
      policyHash !== null || isSignedOnPaper(cardId ? findLawCard(cardId) : null, facts),
  );

  const started = await db.teamsWork.findMany({
    select: { id: true },
    where: {
      OR: [{ taughtOn: { not: null } }, { trainingId: { in: signed.map(({ id }) => id) } }],
      doneOn: null,
      kind: "training",
      personId: { in: [...personIds] },
      startedOn: { not: null },
      trainingId: { in: [...trainingIds] },
    },
  });

  const works = await readOpenWorks(db, { now, workIds: started.map(({ id }) => id) });

  return new Map(
    works.flatMap((open) => {
      const left = toWhatsLeft(listWorkNeeds(open), { wasTaught: open.work.taughtOn !== null });
      return left ? [[open.work.id, left] as const] : [];
    }),
  );
}
