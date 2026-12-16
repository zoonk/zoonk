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

/** The papers of mocks the learner just dated are written ahead, so each is ready on its day. */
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
  const added = after.mocks.turns.filter(
    (turn) => !before.mocks.turns.some((old) => old.id === turn.id),
  );

  for (const turn of added) {
    // oxlint-disable-next-line no-await-in-loop -- each request reads the one the last one saved
    await oweMockPaper({
      goal,
      paper: { area: null, day: turn.day, kind: "full" },
      planned: true,
      tx,
    });
  }
}
