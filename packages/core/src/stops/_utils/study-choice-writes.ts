import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweMockPaper } from "../../exams/mocks/_utils/mock-supply-request";
import { type PlanSettings } from "../../plans/path/plan-state";

/**
 * The paper of the first mock the learner just dated is written ahead, so it's ready on its day. A
 * goal asks for one paper at a time, so the next one's is asked for once this one's sitting starts.
 */
export async function oweDatedPapers(
  tx: TransactionClient,
  {
    after,
    before,
    goal,
  }: {
    after: PlanSettings;
    before: PlanSettings;
    goal: Parameters<typeof oweMockPaper>[0]["goal"];
  },
): Promise<void> {
  const first = after.mocks.turns.find(
    (turn) => !turn.blockId && !before.mocks.turns.some((old) => old.id === turn.id),
  );

  if (first) {
    await oweMockPaper({
      goal,
      paper: { area: null, day: first.day, kind: "full" },
      planned: true,
      tx,
    });
  }
}
