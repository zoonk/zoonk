import { type LineStop } from "../_components/stops-line";
import { getBlockKind } from "./block-kind";
import { type StudyBlock } from "./session-types";

type Step = Pick<StudyBlock, "position" | "status"> & Parameters<typeof getBlockKind>[0];

/**
 * Where the day stands, as its line of stops: every step that wasn't skipped, extras included.
 * `next` is the index of the stop at `nextPosition`, or -1 when the day has none left.
 */
export function getDayStops({
  blocks,
  nextPosition,
}: {
  blocks: readonly Step[];
  nextPosition: number | null;
}): { done: number; next: number; stops: LineStop[] } {
  const shown = blocks.filter((step) => step.status !== "skipped");

  return {
    done: shown.filter((step) => step.status === "completed").length,
    next: shown.findIndex((step) => step.position === nextPosition),
    stops: shown.map((step) => ({ done: step.status === "completed", kind: getBlockKind(step) })),
  };
}
