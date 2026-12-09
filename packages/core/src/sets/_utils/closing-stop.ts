import { type PathItem } from "../../plans/path/path-items";
import { type SetCut, isLearnItem } from "./cut-set";

/** Every third set ends with the Trickster's short fight in the practice's place. */
const TRICKSTER_EVERY = 3;

export type ClosingStop =
  | { kind: "practice" | "trickster" }
  /** The phase's own challenge: its `boss` item on the path. */
  | { boss: PathItem; kind: "phaseEvent" };

/** The phase's challenge, when the set holds the last lessons its phase has left to study. */
function findPhaseEvent({
  cut,
  items,
}: {
  cut: SetCut;
  items: readonly PathItem[];
}): PathItem | undefined {
  const taken = new Set(cut.lessons.map((lesson) => lesson.key));

  const lessonsLeft = items.some(
    (item) =>
      isLearnItem(item) &&
      item.status === "todo" &&
      item.phase === cut.phase &&
      !taken.has(item.key),
  );

  return lessonsLeft
    ? undefined
    : items.find(
        (item) => item.kind === "boss" && item.phase === cut.phase && item.status === "todo",
      );
}

/**
 * What closes a set of lessons. A goal's first set closes with nothing, so a new learner meets
 * only lessons. `number` counts the goal's lesson sets from 1.
 */
export function getClosingStop({
  cut,
  items,
  number,
  phaseChallengesRequired,
}: {
  cut: SetCut;
  items: readonly PathItem[];
  number: number;
  /** False where the phase's challenge needs a plan the learner doesn't have. */
  phaseChallengesRequired: boolean;
}): ClosingStop | null {
  if (number <= 1) {
    return null;
  }

  const boss = phaseChallengesRequired ? findPhaseEvent({ cut, items }) : undefined;

  if (boss) {
    return { boss, kind: "phaseEvent" };
  }

  return { kind: number % TRICKSTER_EVERY === 0 ? "trickster" : "practice" };
}
