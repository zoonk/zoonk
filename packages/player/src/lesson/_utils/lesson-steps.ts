import { isHeardStep } from "../heard/heard-step";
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

export type ExplainingStep = Extract<
  PlayableLibraryStep,
  { kind: "explanation" | "workedExample" }
>;

export function isExplaining(step: PlayableLibraryStep | null | undefined): step is ExplainingStep {
  return step?.kind === "explanation" || step?.kind === "workedExample";
}

type StepKind = PlayableLibraryStep["kind"];

const READ_KINDS = new Set<StepKind>([
  "alphabet",
  "explanation",
  "summary",
  "vocabulary",
  "workedExample",
]);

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

  if (answer?.kind === "said") {
    return "speak";
  }

  if (!step.listening) {
    return null;
  }

  if (answer?.kind === "reading" && step.fromMemory) {
    return "build";
  }

  return answer?.kind === "listening" ? "listen" : null;
}

export function hasWordBank(step: PlayableLibraryStep): boolean {
  return WORD_BANK_KINDS.has(step.kind);
}

export function canSelfCorrect({ answer, step }: Answered): boolean {
  const mode = givenSpokenMode({ answer, step });
  return hasWordBank(step) || isHeardStep(step) || mode === "listen" || mode === "build";
}

export function isQuestionStep(step: PlayableLibraryStep): boolean {
  return QUESTION_KINDS.has(step.kind);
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
  // A line no listed answer matches may still be right, which only the server judges.
  return (
    (step.kind === "activity" &&
      step.content.practice !== undefined &&
      answer.kind === "activity" &&
      (step.content.check.kind === "explore" || answer.answer.kind === "revealed")) ||
    step.kind === "typedAnswer" ||
    (step.kind === "spokenAnswer" && answer.kind === "spokenAnswer") ||
    (isCorrect === false &&
      (answer.kind === "reply" || answer.kind === "reading" || answer.kind === "listening"))
  );
}

export function isSameSkill(a: string | null, b: string | null): boolean {
  return a === null || b === null || a === b;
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
    return !isExplaining(step) || (question && !isSameSkill(question.skillId, step.skillId));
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

/** A company's lesson can end on a button into its product, and then there's no screen after it to turn to. */
export function endsInProduct(
  { queue }: { queue: readonly string[] },
  step: PlayableLibraryStep | null,
): boolean {
  return (
    step?.kind === "explanation" && step.content.action !== undefined && queue.at(-1) === step.id
  );
}
