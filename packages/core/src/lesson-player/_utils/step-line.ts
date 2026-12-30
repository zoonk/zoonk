import { fillBlankSentence } from "../../player/contracts/check-answer";
import { type PlayableLibraryStep } from "../playable-lesson";

/** The one line of the language a screen asks about, whatever the learner does with it. */
export function getStepLine(step: PlayableLibraryStep): string | null {
  if (step.kind === "spokenAnswer") {
    return step.content.targetText;
  }

  if (step.kind === "typedAnswer") {
    return step.content.sampleAnswer;
  }

  if (!("exercise" in step)) {
    return null;
  }

  const { content, sentence, word } = step.exercise;

  return "template" in content
    ? fillBlankSentence(content.template, content.answers)
    : (sentence?.sentence ?? word?.word ?? null);
}
