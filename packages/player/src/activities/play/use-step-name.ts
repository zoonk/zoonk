"use client";

import {
  type PlayScorePart,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import {
  useChordName,
  useChordSymbol,
  useNoteNames,
  useSungName,
} from "../_utils/use-music-labels";

/** The note or chord as the learner reads it: "Em", "D", or the syllable they sing. */
export function useStepName({ steps }: Pick<PlayScorePart, "steps">) {
  const symbol = useChordSymbol();
  const sung = useSungName();
  const { display } = useNoteNames();
  const isSung = steps.some((step) => step.kind === "note" && step.position.kind === "height");

  return (step: PlayScoreStep): string => {
    if (step.kind === "rest") {
      return "";
    }

    if (step.kind === "chord") {
      return symbol(step.root, step.quality);
    }

    return isSung ? sung(step.written) : display(step.written);
  };
}

/** The same name in full words, for a screen reader. */
export function useSpokenStepName(part: Pick<PlayScorePart, "steps">) {
  const nameOf = useStepName(part);
  const chordName = useChordName();
  const { spoken } = useNoteNames();

  return (step: PlayScoreStep): string => {
    if (step.kind === "chord") {
      return chordName(step.root, step.quality);
    }

    return step.kind === "note" && step.position.kind !== "height"
      ? spoken(step.written)
      : nameOf(step);
  };
}
