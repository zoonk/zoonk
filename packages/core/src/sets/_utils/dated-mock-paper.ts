import "server-only";
import { type Goal } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { mockPaperKey, oweMockPaper } from "../../exams/mocks/_utils/mock-supply-request";
import { type StartStopInput, type StartStopResult } from "../stop-action-contract";
import { type SetFacts, loadSetFacts } from "./set-facts";
import { changedStop, writeStop } from "./write-stop";

/**
 * A dated mock whose paper isn't written yet asks for it once, while the turn still waits to start,
 * the same way a mock stop does.
 */
export async function oweDatedPaper({
  attempt,
  facts,
  paper,
  turnId,
}: {
  attempt: { goal: Goal; input: StartStopInput };
  facts: SetFacts;
  paper: Parameters<typeof mockPaperKey>[0];
  turnId: string;
}): Promise<StartStopResult> {
  const { goal, input } = attempt;

  const result = await writeStop({ facts, goal, timeZone: input.timeZone }, async (tx, locked) => {
    const current = await loadSetFacts({
      client: tx,
      currentOnly: true,
      goal: locked,
      now: new Date(),
    });

    const turn = current?.turns.find((candidate) => candidate.id === turnId);

    if (!turn || turn.status !== "due") {
      return null;
    }

    await oweMockPaper({ goal: locked, paper, planned: true, tx });
    return { status: "requested" as const };
  });

  if (result.status === "stale") {
    return changedStop(input);
  }

  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);

  return {
    status: "writingNeeded",
    writing: { goalId: goal.id, kind: "mock", paper: mockPaperKey(paper) },
  };
}
