import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

/** A law's course as we wrote it, which every company that takes it as it is follows. */
export type OurTraining = {
  /** Those whose lessons are all written. */
  languages: readonly string[];
  mark: number | null;
  version: number;
};

/** By the law's card, all of them or these. One whose lessons aren't written isn't here, so no company is ever offered it. */
export async function findOurTrainings(
  tx: TransactionClient = prisma,
  cardIds?: readonly string[],
): Promise<ReadonlyMap<string, OurTraining>> {
  const ours = await tx.organization.findUnique({
    select: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  const trainings = ours
    ? await systemDb(tx, ours.id).teamsTraining.findMany({
        include: { editions: { select: { language: true }, where: { readyAt: { not: null } } } },
        where: {
          cardId: cardIds ? { in: [...cardIds] } : { not: null },
          editions: { some: { readyAt: { not: null } } },
          state: "ready",
        },
      })
    : [];

  return new Map(
    trainings.flatMap(({ cardId, editions, mark, version }) =>
      cardId
        ? [
            [
              cardId,
              { languages: editions.map(({ language }) => language), mark, version },
            ] as const,
          ]
        : [],
    ),
  );
}
