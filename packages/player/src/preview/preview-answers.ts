import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { showAssignment } from "@zoonk/core/library/activities/activity-templates";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { segmentArrangeWords } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type LessonPlayerAnswer, type PlayableLanguageStep } from "../lesson/lesson-player-types";
import { activityAnswer, missedActivity } from "./activity-answers";

/** A word-bank step's answer: the lesson's own, or with `missed` one word out of place. */
function languageAnswer(step: PlayableLanguageStep, missed: boolean): LessonPlayerAnswer | null {
  if (step.kind === "fillBlank") {
    const { answers } = parseStepContent("fillBlank", step.exercise.content);
    const other = step.exercise.fillBlankOptions.find((option) => !answers.includes(option.word));

    if (missed && !other) {
      return null;
    }

    return {
      kind: "fillBlank",
      userAnswers: missed && other ? [other.word, ...answers.slice(1)] : answers,
    };
  }

  const { sentence } = step.exercise;

  if (
    !sentence ||
    (step.kind !== "listening" && step.kind !== "reading" && step.kind !== "reply")
  ) {
    return null;
  }

  const words = segmentArrangeWords({
    kind: step.kind,
    text: step.kind === "listening" ? sentence.translation : sentence.sentence,
  });

  const [first = "", second = "", ...rest] = words;
  return { arrangedWords: missed ? [second, first, ...rest] : words, kind: step.kind };
}

/** The answer the check marks right, or with `missed` one it marks wrong, close to the right one where the kind has parts. */
export function previewAnswer({
  missed,
  step,
}: {
  missed: boolean;
  step: PlayableLibraryStep;
}): LessonPlayerAnswer | null {
  if ("exercise" in step) {
    return languageAnswer(step, missed);
  }

  if (step.kind === "activity") {
    const answer = missed ? missedActivity(step.content) : activityAnswer(step.content);
    return answer ? { answer, kind: "activity" } : null;
  }

  if (step.kind === "typedAnswer") {
    const { sampleAnswer } = step.content;

    return {
      kind: "typedAnswer",
      text: missed ? sampleAnswer.split(" ").slice(2).join(" ") : sampleAnswer,
    };
  }

  if (step.kind === "check") {
    const picked = step.content.options.find((option) => option.isCorrect !== missed);
    return picked ? { kind: "check", optionId: picked.id } : null;
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    const picked = step.content.options.find((option) => option.isCorrect !== missed);
    return picked ? { kind: "hook", optionId: picked.id } : null;
  }

  return null;
}

export function shownPreviewStep(step: PlayableLibraryStep) {
  return step.kind === "activity" ? { ...step, content: showAssignment(step.content, "pt") } : step;
}
