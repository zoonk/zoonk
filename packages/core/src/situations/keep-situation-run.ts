import "server-only";
import { carriedContext } from "../library/simulations/situation-carry";
import { runSituation } from "../library/simulations/situation-run";
import { decisionsAfter, keptWorld } from "./_utils/kept-run";
import { findKeptSteps, findStepWorld, storeWorld } from "./_utils/situation-world-rows";
import {
  type KeepSituationRunInput,
  type SituationWorld,
  keepSituationRunSchema,
  lessonStart,
} from "./contract";

export type KeepSituationRunResult =
  | { status: "kept"; world: SituationWorld }
  | { status: "ignored" | "invalid" | "notFound" | "unauthorized" };

/**
 * The client's moves are a claim: the server replays them on the world it stored, then replays the
 * decisions kept after this lesson's on what it now leaves.
 */
export async function keepSituationRun({
  goalId,
  input,
}: {
  goalId: string;
  input: KeepSituationRunInput;
}): Promise<KeepSituationRunResult> {
  const found = await findStepWorld({ goalId, input, schema: keepSituationRunSchema });

  if (found.status !== "ready") {
    return found;
  }

  const { step, stored, world } = found;

  if (!world) {
    return { status: "ignored" };
  }

  const { choices } = found.input;

  const start = lessonStart(stored, step.lessonId);
  const run = runSituation(step.situation, choices, carriedContext(step.situation, start));

  if (run.status !== "ended") {
    return { status: "invalid" };
  }

  const steps = await findKeptSteps({
    stepIds: decisionsAfter(world, step.lessonId).map((item) => item.stepId),
    userId: found.userId,
  });

  const next = keptWorld({ choices, run, start, step, steps, world });
  await storeWorld({ goalId: found.goalId, userId: found.userId, world: next });

  return { status: "kept", world: next };
}
