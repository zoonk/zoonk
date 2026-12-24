import { playedTurns } from "@zoonk/core/lesson-player/lesson-run";
import {
  type LessonPlayerAnswer,
  type PlayableLanguageStep,
  type PlayableLibraryStep,
} from "../lesson-player-types";
import { isNumberAnswer } from "./number-answer";

export function isWritingStep(
  step: PlayableLibraryStep | undefined,
): step is Extract<PlayableLibraryStep, { kind: "typedAnswer" }> {
  return step?.kind === "typedAnswer" && !isNumberAnswer(step.content.acceptedAnswers);
}

type StepKind = PlayableLibraryStep["kind"];

const READ_KINDS = new Set<StepKind>([
  "alphabet",
  "explanation",
  "summary",
  "vocabulary",
  "workedExample",
]);

const EXPLAINING_KINDS = new Set<StepKind>(["explanation", "workedExample"]);

const QUESTION_KINDS = new Set<StepKind>(["activity", "check", "typedAnswer"]);

const WORD_BANK_KINDS = new Set<StepKind>(["fillBlank", "listening", "reading", "reply"]);

export function isSolution(answer: LessonPlayerAnswer | undefined) {
  return answer?.kind === "activity" && answer.answer.kind === "revealed";
}

export function isReadStep(step: PlayableLibraryStep): boolean {
  if (step.kind === "hook") {
    return step.content.variant === "text";
  }

  return READ_KINDS.has(step.kind);
}

export function isLanguageStep(step: PlayableLibraryStep): step is PlayableLanguageStep {
  return "exercise" in step;
}

type Answered = { answer: LessonPlayerAnswer | undefined; step: PlayableLibraryStep };

export function givenSpokenMode({ answer, step }: Answered) {
  if (step.kind !== "spokenAnswer") {
    return null;
  }

  if (answer?.kind === "spokenAnswer" && answer.text !== "") {
    return "type";
  }

  return answer?.kind === "listening" && step.listening ? "listen" : null;
}

export function hasWordBank(step: PlayableLibraryStep): boolean {
  return WORD_BANK_KINDS.has(step.kind);
}

export function canSelfCorrect({ answer, step }: Answered): boolean {
  return hasWordBank(step) || givenSpokenMode({ answer, step }) === "listen";
}

export function isQuestionStep(step: PlayableLibraryStep): boolean {
  return QUESTION_KINDS.has(step.kind);
}

/** An exploration and a shown solution are recorded without a grade of their own. */
function isUngradedPractice({ answer, step }: Answered): boolean {
  return (
    step.kind === "activity" &&
    step.content.practice !== undefined &&
    !playedTurns(answer) &&
    (step.content.check.kind === "explore" || isSolution(answer))
  );
}

export function isServerGradedAnswer({
  answer,
  isCorrect,
  step,
}: {
  answer: LessonPlayerAnswer;
  isCorrect: boolean | undefined;
  step: PlayableLibraryStep;
}): boolean {
  const ordersPending =
    (isLanguageStep(step) && step.exercise.sentence?.ordersPending) ||
    (step.kind === "spokenAnswer" && step.listening?.sentence?.ordersPending);

  // A reply no listed answer matches may still be right where it was sent, which only the server judges.
  return (
    (answer.kind === "activity" && isUngradedPractice({ answer, step })) ||
    step.kind === "typedAnswer" ||
    (step.kind === "spokenAnswer" && answer.kind === "spokenAnswer") ||
    (isCorrect === false && answer.kind === "reply") ||
    (isCorrect === false &&
      (answer.kind === "reading" || answer.kind === "listening") &&
      ordersPending === true)
  );
}

function isOtherSkill(a: PlayableLibraryStep, b: PlayableLibraryStep): boolean {
  return a.skillId !== null && b.skillId !== null && a.skillId !== b.skillId;
}

export function getExplanationsAfter({
  position,
  queue,
  steps,
}: {
  position: number;
  queue: string[];
  steps: Record<string, PlayableLibraryStep>;
}): string[] {
  const question = steps[queue[position] ?? ""];
  const following = queue.slice(position + 1);

  const firstOther = following.findIndex((id) => {
    const step = steps[id];
    return !step || !EXPLAINING_KINDS.has(step.kind) || (question && isOtherSkill(question, step));
  });

  return firstOther === -1 ? following : following.slice(0, firstOther);
}

export function getQuickCheckQueue({
  firstVerdicts,
  queue,
  steps,
}: {
  firstVerdicts: Record<string, boolean>;
  queue: string[];
  steps: Record<string, PlayableLibraryStep>;
}): string[] {
  const checks = queue.filter((id) => steps[id]?.kind === "check" && firstVerdicts[id] !== true);
  return [...new Set(checks)];
}
