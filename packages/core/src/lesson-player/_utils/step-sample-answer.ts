import { type PlayableLibraryStep } from "../playable-lesson";

export function getStepSampleAnswer(step: PlayableLibraryStep, format?: string): string | null {
  if (step.kind === "typedAnswer") {
    return step.content.sampleAnswer;
  }

  if (step.kind === "spokenAnswer") {
    return format === "listening" && step.listening?.sentence
      ? step.listening.sentence.translation
      : step.content.targetText;
  }

  if (step.kind === "check") {
    return step.content.options.find((option) => option.isCorrect)?.text ?? null;
  }

  if (!("exercise" in step)) {
    return null;
  }

  if (step.kind === "reading" || step.kind === "reply") {
    return step.exercise.sentence?.sentence ?? null;
  }

  if (step.kind === "listening") {
    return step.exercise.sentence?.translation ?? null;
  }

  if (step.kind === "translation") {
    return step.exercise.word?.word ?? null;
  }

  return null;
}
