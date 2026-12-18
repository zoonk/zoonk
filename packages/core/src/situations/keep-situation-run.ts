import "server-only";
import { carriedContext } from "../library/simulations/situation-carry";
import { runSituation } from "../library/simulations/situation-run";
import { worldAfterRun } from "./_utils/kept-run";
import { findStepWorld, storeWorld } from "./_utils/situation-world-rows";
import {
  type KeepSituationRunInput,
  type SituationWorld,
  keepSituationRunSchema,
  lessonStart,
} from "./contract";

export type KeepSituationRunResult =
  | { status: "kept"; world: SituationWorld }
  | { status: "ignored" | "invalid" | "notFound" | "unauthorized" };

/** The client's moves are a claim: the server replays them on the world it stored. */
export async function keepSituationRun({
  goalId,
  input,
}: {
  goalId: string;
  input: KeepSituationRunInput;
}): Promise<KeepSituationRunResult> {
  const parsed = keepSituationRunSchema.safeParse(input);
  const found = await findStepWorld({ goalId, stepId: parsed.data?.stepId ?? null });

  if (found.status !== "ready") {
    return found;
  }

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const { step, stored, world } = found;

  if (!world) {
    return { status: "ignored" };
  }

  const { choices } = parsed.data;

  const start = lessonStart(stored, step.lessonId);
  const run = runSituation(step.situation, choices, carriedContext(step.situation, start));

  if (run.status !== "ended") {
    return { status: "invalid" };
  }

  const next = worldAfterRun({ choices, run, start, step, world });
  await storeWorld({ goalId: found.goalId, userId: found.userId, world: next });

  return { status: "kept", world: next };
}
