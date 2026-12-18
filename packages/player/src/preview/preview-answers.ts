import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { segmentArrangeWords } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type LessonPlayerAnswer, type PlayableLanguageStep } from "../lesson/lesson-player-types";
import { activityAnswer, missedActivity } from "./activity-answers";

function builtSentence(step: PlayableLanguageStep): string[] | null {
  const { sentence } = step.exercise;

  if (
    !sentence ||
    (step.kind !== "listening" && step.kind !== "reading" && step.kind !== "reply")
  ) {
    return null;
  }

  return segmentArrangeWords({
    kind: step.kind,
    text: step.kind === "listening" ? sentence.translation : sentence.sentence,
  });
}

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

  const words = builtSentence(step);

  if (!words || (step.kind !== "listening" && step.kind !== "reading" && step.kind !== "reply")) {
    return null;
  }

  const [first = "", second = "", ...rest] = words;
  return { arrangedWords: missed ? [second, first, ...rest] : words, kind: step.kind };
}

function challengeAnswer(
  step: PlayableLibraryStep,
  quality: "strong" | "weak",
): LessonPlayerAnswer | null {
  if (step.kind !== "challenge") {
    return null;
  }

  const start = step.content.nodes.find((node) => node.id === step.content.startNodeId);
  const choice = start?.choices.find((item) => item.quality === quality);

  return choice ? { choiceIds: [choice.id], kind: "challenge" } : null;
}

export function rightAnswer(step: PlayableLibraryStep): LessonPlayerAnswer | null {
  if (step.kind === "challenge") {
    return challengeAnswer(step, "strong");
  }

  if ("exercise" in step) {
    return languageAnswer(step, false);
  }

  if (step.kind === "activity") {
    const answer = activityAnswer(step.content);
    return answer ? { answer, kind: "activity" } : null;
  }

  if (step.kind === "typedAnswer") {
    return { kind: "typedAnswer", text: step.content.sampleAnswer };
  }

  if (step.kind === "check") {
    const correct = step.content.options.find((option) => option.isCorrect);
    return correct ? { kind: "check", optionId: correct.id } : null;
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    const correct = step.content.options.find((option) => option.isCorrect);
    return correct ? { kind: "hook", optionId: correct.id } : null;
  }

  return null;
}

/** An answer the check marks wrong, close to the right one where the kind has parts. */
export function missedAnswer(step: PlayableLibraryStep): LessonPlayerAnswer | null {
  if (step.kind === "challenge") {
    return challengeAnswer(step, "weak");
  }

  if ("exercise" in step) {
    return languageAnswer(step, true);
  }

  if (step.kind === "activity") {
    const answer = missedActivity(step.content);
    return answer ? { answer, kind: "activity" } : null;
  }

  if (step.kind === "typedAnswer") {
    return { kind: "typedAnswer", text: step.content.sampleAnswer.split(" ").slice(2).join(" ") };
  }

  if (step.kind === "check") {
    const wrong = step.content.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "check", optionId: wrong.id } : null;
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    const wrong = step.content.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "hook", optionId: wrong.id } : null;
  }

  return null;
}
