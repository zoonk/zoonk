import { getCaseProgress } from "../library/simulations/chapter-case-run";
import { type ChapterCase } from "../library/steps/contract/chapter-case-content";
import { type SituationChoice } from "../library/steps/contract/simulation-content";

/** A stored path's choice ids as the case's choices, each at the beat it was picked; null if off the case. */
export function toChoicesOfCase(
  value: ChapterCase,
  choiceIds: readonly string[],
): SituationChoice[] | null {
  const choices: SituationChoice[] = [];

  for (const move of choiceIds) {
    const progress = getCaseProgress(value, choices);

    if (progress.status !== "deciding" || !progress.beat.moves.some((item) => item.id === move)) {
      return null;
    }

    choices.push({ beat: progress.beat.id, inputs: {}, move });
  }

  return choices;
}
