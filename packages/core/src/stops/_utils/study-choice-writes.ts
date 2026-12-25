import "server-only";
import { type Goal, type TransactionClient, matching, tables } from "@zoonk/db";
import { oweMockPaper } from "../../exams/mocks/_utils/mock-supply-request";
import { listPathStages } from "../../plans/path/path-stages";
import { type PlanSettings } from "../../plans/path/plan-state";
import { readPracticeAmount } from "../../plans/path/study-choices";
import { type PathFacts, loadPathFacts } from "./path-facts";

/**
 * Saves as skipped the practices the learner's choice left out of blocks they're past, so a choice
 * that ends brings practice back to the blocks ahead and never sends them back to one behind.
 */
export async function settleHiddenPractices(
  tx: TransactionClient,
  facts: Pick<PathFacts, "hiddenPractices" | "items">,
): Promise<void> {
  if (facts.hiddenPractices.size === 0) {
    return;
  }

  const passed = listPathStages(facts.items).flatMap(({ blocks }) =>
    blocks.flatMap(({ closer, lessons }) =>
      closer?.id &&
      facts.hiddenPractices.has(closer.key) &&
      lessons.every((lesson) => lesson.status !== "todo")
        ? [closer.id]
        : [],
    ),
  );

  if (passed.length > 0) {
    await tx
      .update(tables.planItems)
      .set({ status: "skipped" })
      .where(matching.planItems({ id: { in: [...passed] }, status: "todo" }));
  }
}

/** A change to the learner's practice settles the block they just finished under the new choice. */
export async function settlePracticeChange(
  tx: TransactionClient,
  {
    after,
    before,
    goal,
    today,
  }: { after: PlanSettings; before: PlanSettings; goal: Goal; today: Date },
): Promise<void> {
  if (
    readPracticeAmount({ settings: after, today }) ===
    readPracticeAmount({ settings: before, today })
  ) {
    return;
  }

  const facts = await loadPathFacts({ client: tx, goal, now: new Date() });

  if (facts) {
    await settleHiddenPractices(tx, facts);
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
