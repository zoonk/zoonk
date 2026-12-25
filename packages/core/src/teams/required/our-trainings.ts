import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

export type OurTraining = { languages: readonly string[]; mark: number | null; version: number };

/** By the law's card, all of them or these. One whose lessons aren't written isn't here, so no company is ever offered it. */
export async function findOurTrainings(
  tx: TransactionClient = db,
  cardIds?: readonly string[],
): Promise<ReadonlyMap<string, OurTraining>> {
  const ours = await tx.query.organizations.findFirst({
    columns: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  const trainings = ours
    ? await systemDb(tx, ours.id).query.teamsTrainings.findMany({
        where: {
          cardId: cardIds ? { in: [...cardIds] } : { isNotNull: true },
          editions: { readyAt: { isNotNull: true } },
          state: "ready",
        },
        with: {
          editions: { columns: { language: true }, where: { readyAt: { isNotNull: true } } },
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
