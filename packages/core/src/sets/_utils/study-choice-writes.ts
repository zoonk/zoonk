import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweMockPaper } from "../../exams/mocks/_utils/mock-supply-request";
import { type PlanSettings } from "../../plans/path/plan-state";
import { readPracticeAmount } from "../../plans/path/study-choices";
import { settleOpenSet } from "./settle-stop";

/**
 * A learner who takes practice out doesn't meet it at the end of the set they're in: its practice
 * or short fight goes when it hasn't started, and a set left with nothing to do finishes.
 */
export async function dropClosingStop(
  tx: TransactionClient,
  {
    after,
    before,
    goalId,
    today,
  }: { after: PlanSettings; before: PlanSettings; goalId: string; today: Date },
): Promise<void> {
  const turnsOff =
    readPracticeAmount({ settings: after, today }) === "off" &&
    readPracticeAmount({ settings: before, today }) !== "off";

  if (!turnsOff) {
    return;
  }

  const { count } = await tx.goalSetStop.deleteMany({
    where: {
      blockId: null,
      kind: { in: ["practice", "trickster"] },
      set: { finishedAt: null, goalId, kind: "lessons" },
      status: "todo",
    },
  });

  if (count > 0) {
    await settleOpenSet(tx, { goalId, now: new Date() });
  }
}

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
