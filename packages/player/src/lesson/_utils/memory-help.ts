import { type PlayableLibraryStep } from "../lesson-player-types";

/**
 * What a recording of a covered line says about it: whether the learner uncovered it first. Sent as
 * false too, since an app that shows the whole line sends nothing.
 */
export function readMemoryHelp({
  helped,
  step,
}: {
  helped: readonly string[];
  step: PlayableLibraryStep;
}): { usedHelp?: boolean } {
  return step.kind === "spokenAnswer" && step.fromMemory
    ? { usedHelp: helped.includes(step.id) }
    : {};
}
