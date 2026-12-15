import "server-only";
import { prisma } from "@zoonk/db";
import { type Reached } from "../../../sessions/reached";
import { reachedSchema } from "../../../sessions/reached-schema";

/**
 * A hand-in that fails after recording its answers is retried from a state that already holds
 * them. The first try's measures are kept on the mock, the first write winning, so the retry
 * shows the same change.
 */
export async function keepPreparationBefore({
  measured,
  mockId,
}: {
  measured: number;
  mockId: string;
}): Promise<number | null> {
  const [kept] = await prisma.$queryRaw<{ before: number }[]>`
    UPDATE mock_exams SET preparation_before = COALESCE(preparation_before, ${measured})
    WHERE id = ${mockId}::uuid
    RETURNING preparation_before AS before
  `;

  return kept?.before ?? null;
}

/** A retried settlement replays without its moment, so the first one's is kept. */
export async function keepSettledReached({
  mockId,
  reached,
}: {
  mockId: string;
  reached: Reached;
}): Promise<Reached> {
  const [kept] = await prisma.$queryRaw<{ reached: unknown }[]>`
    UPDATE mock_exams
    SET settled_reached = COALESCE(settled_reached, ${JSON.stringify(reached)}::jsonb)
    WHERE id = ${mockId}::uuid
    RETURNING settled_reached AS reached
  `;

  return reachedSchema.parse(kept?.reached);
}
