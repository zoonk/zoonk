import "server-only";
import { type Goal } from "@zoonk/db";
import { getRequestPlatform } from "../../analytics/request-platform";
import { requestStopQuestions } from "../../checkpoints/stop-questions";
import { type StartStopResult } from "../stop-action-contract";
import { type SetFacts } from "./set-facts";
import { type StopTarget } from "./stop-target";

/** Asks for the questions a stop still needs, unless a run already tried; null when nothing can write them. */
export async function requestStopWriting({
  attempt: { afterWriting, goal },
  facts,
  questions,
  skillIds,
  target,
}: {
  attempt: { afterWriting: boolean; goal: Goal };
  facts: Pick<SetFacts, "openSet">;
  questions: number;
  skillIds: readonly string[];
  target: Exclude<StopTarget, { kind: "changed" }>;
}): Promise<Extract<StartStopResult, { status: "writingNeeded" }> | null> {
  if (afterWriting || target.kind !== "stop") {
    return null;
  }

  const request = await requestStopQuestions({
    goal,
    platform: await getRequestPlatform(),
    skillIds,
    target: questions,
    targetId: target.stop.planItemId ?? facts.openSet?.id ?? goal.id,
  });

  return request && { status: "writingNeeded", writing: { kind: "questions", request } };
}
