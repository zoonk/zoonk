import "server-only";
import { prisma } from "@zoonk/db";
import { isSignedOnPaper } from "../../../requirements/certificate-fields";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { systemDb } from "../../access/system-db";
import { listWorkNeeds, readOpenWorks } from "../../work/_utils/open-works";
import { toRequirementFacts } from "../law-facts";
import { type WhatsLeft, toWhatsLeft } from "./whats-left";

/**
 * What's left of these trainings for the people this door reaches, by work, where there's something to say. It reads
 * how far each of them is, which is their own, so nothing but `toWhatsLeft` leaves here.
 */
export async function readWhatsLeft(
  db: PeopleDb,
  {
    now,
    organizationId,
    trainingIds,
  }: { now: Date; organizationId: string; trainingIds: readonly string[] },
): Promise<ReadonlyMap<string, WhatsLeft>> {
  const [company, started] = await Promise.all([
    db.teamsCompany.findFirstOrThrow(),
    db.teamsWork.findMany({
      select: {
        id: true,
        taughtOn: true,
        training: { select: { cardId: true, policyHash: true } },
      },
      where: {
        doneOn: null,
        kind: "training",
        startedOn: { not: null },
        trainingId: { in: [...trainingIds] },
      },
    }),
  ]);

  const facts = toRequirementFacts(company);

  const workIds = started
    .filter(
      ({ taughtOn, training }) =>
        taughtOn ||
        training?.policyHash ||
        isSignedOnPaper(training?.cardId ? findLawCard(training.cardId) : null, facts),
    )
    .map(({ id }) => id);

  if (workIds.length === 0) {
    return new Map();
  }

  const works = await readOpenWorks(systemDb(prisma, organizationId), { now, workIds });

  return new Map(
    works.flatMap((open) => {
      const left = toWhatsLeft(listWorkNeeds(open), {
        isLaw: open.card !== null,
        wasTaught: open.work.taughtOn !== null,
      });

      return left ? [[open.work.id, left] as const] : [];
    }),
  );
}
