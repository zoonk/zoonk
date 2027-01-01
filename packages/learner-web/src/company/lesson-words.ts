import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { toPlainLine } from "@zoonk/utils/text-repairs";

type Step = PlayableLibraryLesson["steps"][number];

function getStepLines(step: Step): string[] {
  if (step.kind === "explanation") {
    return [step.content.title, step.content.text].filter((line) => line !== undefined);
  }

  if (step.kind === "hook") {
    return step.content.variant === "guess"
      ? [step.content.question, step.content.reveal]
      : [step.content.text];
  }

  return [];
}

export const getStepWords = (step: Step) =>
  getStepLines(step)
    .map((line) => toPlainLine(line))
    .join(" ");

export function getLessonDescription({ description, steps }: PlayableLibraryLesson): string {
  return description.trim() || (steps[0] ? getStepWords(steps[0]) : "");
}
