import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { carriedStarts } from "../library/simulations/situation-carry";
import { runSituation } from "../library/simulations/situation-run";
import { worldAfterRun } from "./_utils/kept-run";
import {
  emptyWorld,
  findSituationStep,
  findWorld,
  storeWorld,
} from "./_utils/situation-world-rows";
import {
  type KeepSituationRunInput,
  type SituationWorld,
  keepSituationRunSchema,
  worldValueMap,
} from "./contract";

export type KeepSituationRunResult =
  | { status: "kept"; world: SituationWorld }
  | { status: "ignored" | "invalid" | "notFound" | "unauthorized" };

/**
 * Keeps one run of a situation as the learner's in their world: the server replays the moves on the
 * world's carried values (the client's moves are a claim) and stores what the situation carries.
 * The run never counts as an answer. A situation outside a world has nothing to keep.
 */
export async function keepSituationRun({
  goalId,
  input,
}: {
  goalId: string;
  input: KeepSituationRunInput;
}): Promise<KeepSituationRunResult> {
  const owned = await findOwnedGoal(goalId);
  const parsed = keepSituationRunSchema.safeParse(input);

  if (owned.status !== "ready") {
    return owned;
  }

  const step = parsed.success
    ? await findSituationStep({ stepId: parsed.data.stepId, userId: owned.userId })
    : null;

  if (!parsed.success || !step) {
    return { status: "notFound" };
  }

  const { world } = step.situation;

  if (!world) {
    return { status: "ignored" };
  }

  const stored =
    (await findWorld({ goalId: owned.goal.id, worldId: world.id })) ??
    emptyWorld({ ...step.situation, world });

  const { choices } = parsed.data;

  const run = runSituation(step.situation, choices, {
    starts: carriedStarts(step.situation, worldValueMap(stored)),
  });

  if (run.status !== "ended") {
    return { status: "invalid" };
  }

  const next = { ...worldAfterRun({ choices, run, step, world: stored }), title: world.title };
  await storeWorld({ goalId: owned.goal.id, userId: owned.userId, world: next });

  return { status: "kept", world: next };
}
