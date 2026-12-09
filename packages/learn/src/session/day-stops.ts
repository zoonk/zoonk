import { type LineStop } from "../_components/stops-line";
import { getBlockKind } from "./block-kind";
import { type StudyBlock } from "./session-types";

type Step = Pick<StudyBlock, "position" | "status"> & Parameters<typeof getBlockKind>[0];

function getState(step: Step, nextPosition: number | null): LineStop["state"] {
  if (step.position === nextPosition) {
    return "next";
  }

  return step.status === "completed" ? "done" : "later";
}

/** Where the day stands, as its line of stops: every step that wasn't skipped, extras included. */
export function getDayStops({
  blocks,
  nextPosition,
}: {
  blocks: readonly Step[];
  nextPosition: number | null;
}): { done: number; stops: LineStop[] } {
  const shown = blocks.filter((step) => step.status !== "skipped");

  return {
    done: shown.filter((step) => step.status === "completed").length,
    stops: shown.map((step) => ({ kind: getBlockKind(step), state: getState(step, nextPosition) })),
  };
}
