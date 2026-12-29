import {
  type SerializedStep,
  type WordBankOption,
} from "../../player/contracts/prepare-lesson-data";
import { type LessonStepAnswer } from "../contract";
import {
  type PlayableLanguageStep,
  type PlayableLibraryStep,
  type PlayableSpokenAnswerStep,
} from "../playable-lesson";

export function toListeningStep({
  listening,
  step,
}: {
  listening: SerializedStep;
  step: PlayableSpokenAnswerStep;
}): PlayableLanguageStep {
  return {
    exercise: listening,
    id: step.id,
    kind: "listening",
    position: step.position,
    skillId: step.skillId,
    wordHints: null,
  };
}

/** The same line built from tiles: what a learner who can't talk answers when it's from memory. */
export function toBuildingStep({
  listening,
  step,
  tiles = [],
}: {
  listening: SerializedStep;
  step: PlayableSpokenAnswerStep;
  tiles?: WordBankOption[];
}): PlayableLanguageStep {
  return {
    ...toListeningStep({
      listening: {
        ...listening,
        kind: "reading",
        readingPromptWords: toPlainPrompt(listening),
        wordBankOptions: tiles,
      },
      step,
    }),
    kind: "reading",
  };
}

/**
 * What a line means, without the translations its words open: one would hand over the word asked
 * for.
 */
export function toPlainPrompt({ sentence }: SerializedStep): SerializedStep["readingPromptWords"] {
  return sentence ? [{ translation: null, word: sentence.translation }] : [];
}

/**
 * The screen an answer was given on. A line to say is another one for a learner who built it from
 * tiles or put its meaning together, and everything that reads an answer has to see that one.
 */
export function toAnsweredStep({
  answer,
  step,
}: {
  answer: LessonStepAnswer;
  step: PlayableLibraryStep;
}): PlayableLibraryStep {
  if (step.kind !== "spokenAnswer" || !step.listening) {
    return step;
  }

  const { fromMemory, listening } = step;

  if (answer.kind === "reading") {
    return toBuildingStep({ listening, step, tiles: fromMemory?.tiles });
  }

  return answer.kind === "listening" ? toListeningStep({ listening, step }) : step;
}
