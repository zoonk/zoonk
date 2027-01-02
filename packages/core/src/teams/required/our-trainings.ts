import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";

export type OurTraining = {
  /** The ones it's whole in. None before the first company gives it, and while it's written. */
  languages: readonly string[];
  mark: number | null;
  version: number;
};

/** By the law's card, all of them or these, written or not. */
export async function findOurTrainings(
  tx: TransactionClient = db,
  cardIds?: readonly string[],
): Promise<ReadonlyMap<string, OurTraining>> {
  const organizationId = await findOurCompany(tx);

  const trainings = organizationId
    ? await systemDb(tx, organizationId).query.teamsTrainings.findMany({
        where: {
          cardId: cardIds ? { in: [...cardIds] } : { isNotNull: true },
          state: { ne: "retired" },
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
