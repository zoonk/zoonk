import "server-only";
import { prisma } from "@zoonk/db";
import { loadPreparationInputs } from "../../../preparation/_utils/load-preparation-inputs";
import { measurePreparation } from "../../../preparation/section-preparation";
import { type MockSitting } from "./owned-mock";

type Moment = "after" | "before";

/** The first measure of each moment wins, so every try of one hand-in shows the same change. */
async function keepMeasure({
  measured,
  mockId,
  moment,
}: {
  measured: number;
  mockId: string;
  moment: Moment;
}): Promise<number | null> {
  const before = moment === "before" ? measured : null;
  const after = moment === "after" ? measured : null;

  const [kept] = await prisma.$queryRaw<{ after: number | null; before: number | null }[]>`
    UPDATE mock_exams
    SET preparation_before = COALESCE(preparation_before, ${before}::double precision),
      preparation_after = COALESCE(preparation_after, ${after}::double precision)
    WHERE id = ${mockId}::uuid
    RETURNING preparation_before AS before, preparation_after AS after
  `;

  return kept?.[moment] ?? null;
}

/**
 * The goal's preparation before the hand-in records its answers, or after it settles. A retry after
 * a failed finish reuses the first try's: its own "before" would count the answers already recorded,
 * and its "after" any decay since.
 */
export async function measureHandInPreparation({
  mock,
  moment,
}: {
  mock: MockSitting;
  moment: Moment;
}): Promise<number | null> {
  if (!mock.goalId) {
    return null;
  }

  const now = new Date();
  const inputs = await loadPreparationInputs({ goalId: mock.goalId, now, userId: mock.userId });
  const { value } = measurePreparation({ ...inputs, asOf: now });

  return keepMeasure({ measured: value, mockId: mock.id, moment });
}
